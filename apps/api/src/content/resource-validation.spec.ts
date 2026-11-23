import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { validateGlb, validateResource } from './resource-validation.js';
import { parseMetadata } from '../common/museum-metadata.js';

describe('museum metadata and resource validation',()=>{
  it('rejects invalid date ranges and unexpected metadata fields',()=>{
    expect(()=>parseMetadata({yearFrom:1975,yearTo:1954})).toThrow();
    expect(()=>parseMetadata({internalSecret:'x'})).toThrow();
    expect(parseMetadata({period:'Kháng chiến',yearFrom:1946,yearTo:1954})).toEqual({period:'Kháng chiến',yearFrom:1946,yearTo:1954});
    expect(parseMetadata({yearFrom:1954})).toEqual({yearFrom:1954,yearTo:1954});
  });
  it('parses actual PDFs and rejects spoofed document content',async()=>{
    const doc=await PDFDocument.create();doc.addPage();const bytes=Buffer.from(await doc.save());
    await expect(validateResource(bytes,{size:BigInt(bytes.length),checksum:createHash('sha256').update(bytes).digest('hex'),mime:'application/pdf'})).resolves.toMatchObject({mime:'application/pdf'});
    const bad=Buffer.from('not a pdf');await expect(validateResource(bad,{size:BigInt(bad.length),checksum:createHash('sha256').update(bad).digest('hex'),mime:'application/pdf'})).rejects.toThrow();
  });
  it('rejects invalid GLB headers and external dependencies',()=>{
    expect(()=>validateGlb(Buffer.from('glTF'))).toThrow('header');
    const doc={asset:{version:'2.0'},meshes:[{}],nodes:[{}],scenes:[{}],buffers:[{byteLength:4,uri:'https://example.test/tracker.bin'}]};
    const raw=Buffer.from(JSON.stringify(doc));const json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]);const bytes=Buffer.alloc(28+json.length+4);bytes.write('glTF');bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(json.length,12);bytes.writeUInt32LE(0x4e4f534a,16);json.copy(bytes,20);bytes.writeUInt32LE(4,20+json.length);bytes.writeUInt32LE(0x004e4942,24+json.length);
    expect(()=>validateGlb(bytes)).toThrow('external');
  });
});
