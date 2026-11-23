import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import { getRedisConnection } from './config/redis.config.js';
import { MUSEUM_QUEUE } from './queue/queue.service.js';
import { StorageService } from './storage/storage.service.js';
import { validateResource } from './content/resource-validation.js';

const logger = new Logger('MuseumWorker');
const prisma = new PrismaClient();
const storage = new StorageService();
let stopping = false;
const worker = new Worker(MUSEUM_QUEUE, async (job) => {
  if (job.name !== 'system.ping') throw new Error(`Unknown job: ${job.name}`);
  return { pong: new Date().toISOString() };
}, { connection: getRedisConnection() });
worker.on('error', (error) => logger.error(error.message));

async function processMedia() {
  await prisma.$transaction(async (tx) => {
    const jobs = await tx.$queryRaw<Array<{ media_id: string }>>`SELECT media_id FROM media_jobs WHERE completed_at IS NULL ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`;
    if (!jobs[0]) return;
    const id = jobs[0].media_id;
    const rows = await tx.$queryRaw<Array<{ object_key: string; declared_mime: string; checksum_sha256: string; byte_size: bigint }>>`SELECT object_key,declared_mime,checksum_sha256,byte_size FROM media_files WHERE id=${id}::uuid AND status='UPLOADED'`;
    if (rows[0]) {
      const row = rows[0];
      // Storage/network errors are retried; invalid content is a terminal rejection.
      let validated: Awaited<ReturnType<typeof validateResource>> | undefined;
      try {
        const input = await storage.readObject(row.object_key);
        validated = await validateResource(input, { size: row.byte_size, checksum: row.checksum_sha256, mime: row.declared_mime });
      } catch (error) {
        // Retry unavailable storage, but make oversized/invalid content a terminal rejection.
        if (error && typeof error === 'object' && 'code' in error) throw error;
        await tx.$executeRaw`UPDATE media_files SET status='REJECTED',rejection_reason=${error instanceof Error ? error.message.slice(0,300) : 'Invalid file'} WHERE id=${id}::uuid`;
      }
      if (validated) {
        const key = `processed/${id}`;
        await storage.putObject(key, validated.bytes, validated.mime);
        await tx.$executeRaw`UPDATE media_files SET status='READY',detected_mime=${validated.mime},duration_seconds=${validated.duration},object_key=${key} WHERE id=${id}::uuid`;
      }
      await tx.auditEvent.create({ data: { actorType: 'WORKER', action: validated ? 'MEDIA_READY' : 'MEDIA_REJECTED', resourceType: 'MEDIA', resourceId: id } });
    }
    await tx.$executeRaw`UPDATE media_jobs SET completed_at=NOW() WHERE media_id=${id}::uuid`;
  }, { timeout: 180000 });
}

async function loop() {
  while (!stopping) {
    try { await processMedia(); } catch (error) { logger.error(error instanceof Error ? error.message : 'Media processing failed'); }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { stopping = true; });
await worker.waitUntilReady();
logger.log('Worker ready (Redis ping + durable media jobs)');
await loop();
await worker.close();
await prisma.$disconnect();
