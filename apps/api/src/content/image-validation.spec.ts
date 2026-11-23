import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { validateImage } from './image-validation.js';

describe('uploaded image validation', () => {
  it('fully decodes valid PNG, checks checksum and re-encodes it', async () => {
    const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const result = await validateImage(bytes, { size: BigInt(bytes.length), checksum: createHash('sha256').update(bytes).digest('hex'), mime: 'image/png' });
    expect((await sharp(result.bytes).metadata()).width).toBe(2);
    expect(result.mime).toBe('image/png');
  });
  it('rejects spoofed content, corrupt images and checksum mismatch', async () => {
    const bytes = Buffer.from('not an image');
    await expect(validateImage(bytes, { size: BigInt(bytes.length), checksum: createHash('sha256').update(bytes).digest('hex'), mime: 'image/png' })).rejects.toThrow('type');
    const corrupt = Buffer.from([137,80,78,71,13,10,26,10,0,0]);
    await expect(validateImage(corrupt, { size: BigInt(corrupt.length), checksum: createHash('sha256').update(corrupt).digest('hex'), mime: 'image/png' })).rejects.toThrow();
    await expect(validateImage(bytes, { size: BigInt(bytes.length), checksum: '0'.repeat(64), mime: 'image/png' })).rejects.toThrow('checksum');
  });
});
