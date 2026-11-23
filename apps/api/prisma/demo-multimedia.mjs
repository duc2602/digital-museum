import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function makeRadioGlb() {
  const boxes = [
    { center:[0,0,0],size:[1.8,1.1,.65],color:[.19,.27,.18,1] },
    { center:[-.4,.05,.37],size:[.65,.65,.12],color:[.08,.1,.08,1] },
    { center:[.5,.15,.4],size:[.22,.22,.16],color:[.65,.61,.43,1] },
    { center:[.5,-.25,.4],size:[.22,.22,.16],color:[.65,.61,.43,1] },
    { center:[.7,1,.0],size:[.04,1.2,.04],color:[.5,.5,.5,1] },
    { center:[0,.68,0],size:[.8,.12,.12],color:[.11,.12,.1,1] },
  ];
  const chunks=[];const views=[];const accessors=[];const meshes=[];const materials=[];let offset=0;
  const add=(typed,target)=>{const bytes=Buffer.from(typed.buffer);chunks.push(bytes);const index=views.length;views.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target});offset+=bytes.length;return index};
  for(const box of boxes){
    const [cx,cy,cz]=box.center;const [sx,sy,sz]=box.size.map(n=>n/2);
    const vertices=[[-sx,-sy,sz],[sx,-sy,sz],[sx,sy,sz],[-sx,sy,sz],[sx,-sy,-sz],[-sx,-sy,-sz],[-sx,sy,-sz],[sx,sy,-sz],[-sx,-sy,-sz],[-sx,-sy,sz],[-sx,sy,sz],[-sx,sy,-sz],[sx,-sy,sz],[sx,-sy,-sz],[sx,sy,-sz],[sx,sy,sz],[-sx,sy,sz],[sx,sy,sz],[sx,sy,-sz],[-sx,sy,-sz],[-sx,-sy,-sz],[sx,-sy,-sz],[sx,-sy,sz],[-sx,-sy,sz]].map(([x,y,z])=>[x+cx,y+cy,z+cz]);
    const normals=[[0,0,1],[0,0,-1],[-1,0,0],[1,0,0],[0,1,0],[0,-1,0]].flatMap(n=>[n,n,n,n]).flat();
    const indices=Array.from({length:6},(_,face)=>[0,1,2,0,2,3].map(i=>i+face*4)).flat();
    const position=accessors.length;accessors.push({bufferView:add(new Float32Array(vertices.flat()),34962),componentType:5126,count:24,type:'VEC3',min:[cx-sx,cy-sy,cz-sz],max:[cx+sx,cy+sy,cz+sz]});
    const normal=accessors.length;accessors.push({bufferView:add(new Float32Array(normals),34962),componentType:5126,count:24,type:'VEC3'});
    const index=accessors.length;accessors.push({bufferView:add(new Uint16Array(indices),34963),componentType:5123,count:36,type:'SCALAR'});
    materials.push({pbrMetallicRoughness:{baseColorFactor:box.color,metallicFactor:.15,roughnessFactor:.7}});
    meshes.push({primitives:[{attributes:{POSITION:position,NORMAL:normal},indices:index,material:materials.length-1}]});
  }
  const bin=Buffer.concat(chunks);const doc={asset:{version:'2.0',generator:'Museum CMS original educational illustration'},scene:0,scenes:[{nodes:boxes.map((_,i)=>i)}],nodes:boxes.map((_,i)=>({mesh:i})),meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:bin.length}]};
  const json=Buffer.from(JSON.stringify(doc));const jsonPad=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);const binPad=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]);
  const header=Buffer.alloc(12);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonPad.length+binPad.length,8);
  const jsonHeader=Buffer.alloc(8);jsonHeader.writeUInt32LE(jsonPad.length);jsonHeader.writeUInt32LE(0x4e4f534a,4);
  const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(binPad.length);binHeader.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,jsonHeader,jsonPad,binHeader,binPad]);
}

export function makeDemoWav() {
  const rate=22050;const samples=rate*3;const out=Buffer.alloc(44+samples*2);
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++){const t=i/rate;const frequency=t<1?440:t<2?523.25:659.25;out.writeInt16LE(Math.round(Math.sin(t*2*Math.PI*frequency)*7000*Math.min(1,(t%1)*10,(1-t%1)*10)),44+i*2)}
  return out;
}

export async function makeDemoPdf() {
  const doc=await PDFDocument.create();const page=doc.addPage([595,842]);const font=await doc.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({x:0,y:0,width:595,height:842,color:rgb(.96,.95,.9)});
  const lines=['VIETNAM HISTORY & MILITARY MUSEUM','Educational demonstration record','Communications and daily life','This is an original illustrative PDF for testing.','It is not an authenticated historical document.','Use the CMS to attach sources and verified descriptions.'];
  lines.forEach((text,i)=>page.drawText(text,{x:45,y:760-i*55,size:i===0?20:14,font,color:rgb(.15,.25,.17)}));
  return Buffer.from(await doc.save());
}

export async function makeDemoVideo(image) {
  const folder=await mkdtemp(join(tmpdir(),'museum-demo-'));
  try{const input=join(folder,'scene.png');const output=join(folder,'scene.mp4');await writeFile(input,image);
    await promisify(execFile)('ffmpeg',['-v','error','-y','-loop','1','-i',input,'-t','3','-vf','scale=640:426','-r','15','-c:v','libx264','-pix_fmt','yuv420p',output],{timeout:30000});return await readFile(output);
  }finally{await rm(folder,{recursive:true,force:true})}
}
