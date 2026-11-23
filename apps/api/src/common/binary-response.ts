import type { Request, Response } from 'express';

export function sendBinary(request: Request, response: Response, bytes: Buffer, mime: string) {
  response.type(mime).set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' });
  const range = request.headers.range;
  if (!range) { response.setHeader('Content-Length', bytes.length); response.send(bytes); return; }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  let start = match?.[1] ? Number(match[1]) : 0;
  let end = match?.[2] ? Number(match[2]) : bytes.length - 1;
  if (match && !match[1] && match[2]) { start = Math.max(0, bytes.length - Number(match[2])); end = bytes.length - 1; }
  if (!match || (!match[1] && !match[2]) || (!match[1] && Number(match[2]) === 0) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= bytes.length || end < start) {
    response.status(416).setHeader('Content-Range', `bytes */${bytes.length}`); response.end(); return;
  }
  end = Math.min(end, bytes.length - 1);
  response.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${bytes.length}`, 'Content-Length': String(end-start+1) }).send(bytes.subarray(start,end+1));
}
