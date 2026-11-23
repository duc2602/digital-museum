import { createHash } from 'node:crypto';
import sharp from 'sharp';

export async function validateImage(bytes: Buffer, expected: { size: bigint; checksum: string; mime: string }) {
  if (bytes.length > 10485760 || BigInt(bytes.length) !== expected.size) throw new Error('Image size does not match');
  if (createHash('sha256').update(bytes).digest('hex') !== expected.checksum) throw new Error('Image checksum does not match');
  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const mime = jpeg ? 'image/jpeg' : png ? 'image/png' : null;
  if (!mime || mime !== expected.mime) throw new Error('Image content does not match JPG/PNG type');
  // Full decode and re-encode rejects corrupt images and removes metadata/trailing payloads.
  const image = sharp(bytes, { failOn: 'warning', limitInputPixels: 40000000 });
  const output = png ? await image.png().toBuffer() : await image.jpeg({ quality: 90 }).toBuffer();
  return { bytes: output, mime };
}
