import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { ContentService } from './content.service.js';

const actor: AuthPrincipal = { id: '00000000-0000-4000-8000-000000000001', sessionId: 'test', email: 'test@example.test', displayName: 'Test', permissions: ['workflow:review', 'workflow:submit'] };
const revisionId = '00000000-0000-4000-8000-000000000002';
function setup(revision: Record<string, unknown>, assigned = actor.id) {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValueOnce([{ artifactId: revision.artifactId }]).mockResolvedValueOnce([{ id: revision.artifactId, assigned_to: assigned }]).mockResolvedValueOnce([revision]),
    $executeRaw: vi.fn(),
    auditEvent: { create: vi.fn() },
  };
  const prisma = { $transaction: (fn: (input: typeof tx) => Promise<unknown>) => fn(tx) };
  return { service: new ContentService(prisma as never, {} as never), tx };
}
const base = { id: revisionId, artifactId: revisionId, status: 'PENDING', version: 2, createdBy: actor.id, title: 'A', publicName: 'A', description: 'A', artifactType: 'A' };
describe('workflow authorization and concurrency', () => {
  it('rejects self-approval without mutating state', async () => {
    const { service, tx } = setup(base);
    await expect(service.transition(revisionId, 'approve', { expectedVersion: 2 }, actor)).rejects.toThrow(ForbiddenException);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('rejects stale version and cannot modify approved content', async () => {
    const { service } = setup({ ...base, status: 'APPROVED' });
    await expect(service.transition(revisionId, 'approve', { expectedVersion: 1 }, actor)).rejects.toThrow(ConflictException);
    const next = setup({ ...base, status: 'APPROVED' });
    await expect(next.service.updateRevision(revisionId, { title: 'Changed', media: [], expectedVersion: 2 }, actor)).rejects.toThrow(ConflictException);
  });
  it('requires reason when returning a pending draft', async () => {
    const { service } = setup({ ...base, createdBy: revisionId });
    await expect(service.transition(revisionId, 'reject', { expectedVersion: 2 }, actor)).rejects.toThrow(BadRequestException);
  });
  it('prevents another editor withdrawing an assigned draft', async () => {
    const { service } = setup(base, revisionId);
    await expect(service.transition(revisionId, 'withdraw', { expectedVersion: 2 }, actor)).rejects.toThrow(ForbiddenException);
  });
});
