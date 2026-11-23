import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileTypeFromBuffer } from 'file-type';
import { PDFDocument } from 'pdf-lib';
import { validateImage } from './image-validation.js';

export const RESOURCE_TYPES: Record<string, { kind: string; max: number }> = {
  'image/jpeg': { kind: 'IMAGE', max: 10485760 }, 'image/png': { kind: 'IMAGE', max: 10485760 },
  'video/mp4': { kind: 'VIDEO', max: 104857600 }, 'video/webm': { kind: 'VIDEO', max: 104857600 },
  'audio/mpeg': { kind: 'AUDIO', max: 26214400 }, 'audio/wav': { kind: 'AUDIO', max: 26214400 }, 'audio/ogg': { kind: 'AUDIO', max: 26214400 },
  'application/pdf': { kind: 'PDF', max: 26214400 }, 'model/gltf-binary': { kind: 'MODEL', max: 52428800 },
};
const execute = promisify(execFile);

export function validateGlb(bytes: Buffer) {
  if (bytes.length < 28 || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Invalid GLB header');
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || jsonLength % 4 !== 0 || jsonLength > 4194304 || 20 + jsonLength > bytes.length) throw new Error('Invalid GLB JSON chunk');
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  if (doc.asset?.version !== '2.0' || !Array.isArray(doc.meshes) || !doc.meshes.length || !Array.isArray(doc.nodes) || !Array.isArray(doc.scenes)) throw new Error('GLB must contain a glTF 2.0 scene');
  const binOffset = 20 + jsonLength;
  if (binOffset + 8 > bytes.length || bytes.readUInt32LE(binOffset + 4) !== 0x004e4942 || binOffset + 8 + bytes.readUInt32LE(binOffset) !== bytes.length) throw new Error('Invalid GLB buffer');
  const binLength = bytes.readUInt32LE(binOffset);
  if (!Array.isArray(doc.buffers) || doc.buffers.length !== 1 || !Number.isSafeInteger(doc.buffers[0].byteLength) || doc.buffers[0].byteLength > binLength) throw new Error('Invalid GLB buffer size');
  const stack: unknown[] = [doc]; let entries = 0;
  while (stack.length) {
    const item = stack.pop();
    if (++entries > 200000) throw new Error('GLB structure is too large');
    if (item && typeof item === 'object') for (const [key, value] of Object.entries(item)) {
      if (key === 'uri') throw new Error('Use a self-contained GLB without external resources');
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  for (const view of doc.bufferViews ?? []) if (view.buffer !== 0 || !Number.isSafeInteger(view.byteLength) || view.byteLength < 0 || (view.byteOffset ?? 0) < 0 || (view.byteOffset ?? 0) + view.byteLength > binLength) throw new Error('GLB buffer view out of bounds');
  for (const accessor of doc.accessors ?? []) if (!Number.isSafeInteger(accessor.count) || accessor.count < 0 || accessor.count > 2000000) throw new Error('GLB accessor is too large');
}

export async function validateResource(bytes: Buffer, expected: { size: bigint; checksum: string; mime: string }) {
  const policy = RESOURCE_TYPES[expected.mime];
  if (!policy || !bytes.length || bytes.length > policy.max || BigInt(bytes.length) !== expected.size) throw new Error('File size does not match the upload policy');
  if (createHash('sha256').update(bytes).digest('hex') !== expected.checksum) throw new Error('File checksum does not match');
  if (policy.kind === 'IMAGE') return { ...await validateImage(bytes, expected), duration: null };
  if (policy.kind === 'MODEL') { validateGlb(bytes); return { bytes, mime: 'model/gltf-binary', duration: null }; }
  const detected = await fileTypeFromBuffer(bytes);
  if (policy.kind === 'PDF') {
    if (detected?.mime !== 'application/pdf') throw new Error('Not a PDF document');
    const document = await PDFDocument.load(bytes);
    if (document.getPageCount() < 1 || document.getPageCount() > 1000) throw new Error('PDF must contain 1–1000 pages');
    return { bytes, mime: 'application/pdf', duration: null };
  }
  const mime = detected?.mime === 'audio/x-wav' ? 'audio/wav' : detected?.mime === 'audio/opus' ? 'audio/ogg' : detected?.mime;
  if (mime !== expected.mime) throw new Error('File content does not match its declared type');
  const folder = await mkdtemp(join(tmpdir(), 'museum-media-'));
  try {
    const input = join(folder, 'input'); const output = join(folder, policy.kind === 'VIDEO' ? 'output.mp4' : 'output.mp3');
    await writeFile(input, bytes);
    const probe = await execute('ffprobe', ['-v','error','-show_format','-show_streams','-of','json',input], { timeout: 20000, maxBuffer: 1048576 });
    const info = JSON.parse(probe.stdout);
    const duration = Number(info.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 1800 || !info.streams?.some((stream: { codec_type: string }) => stream.codec_type === (policy.kind === 'VIDEO' ? 'video' : 'audio'))) throw new Error('Invalid duration or media stream (maximum 30 minutes)');
    const options = policy.kind === 'VIDEO'
      ? ['-map','0:v:0','-map','0:a:0?','-vf','scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2','-c:v','libx264','-preset','veryfast','-crf','24','-c:a','aac','-movflags','+faststart']
      : ['-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','128k'];
    await execute('ffmpeg', ['-nostdin','-v','error','-y','-i',input,...options,'-sn','-dn','-map_metadata','-1',output], { timeout: 120000, maxBuffer: 1048576 });
    const result = await readFile(output);
    if (result.length > 104857600) throw new Error('Processed media is too large');
    return { bytes: result, mime: policy.kind === 'VIDEO' ? 'video/mp4' : 'audio/mpeg', duration };
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') throw error;
    throw new Error('Media could not be decoded or exceeds its duration limit');
  } finally { await rm(folder, { recursive: true, force: true }); }
}
