import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Client } from 'minio';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { campaigns, overviews } from './campaign-content.mjs';
import { validateResource } from '../dist/content/resource-validation.js';

const prisma=new PrismaClient();
const bucket=process.env.MINIO_BUCKET??'museum-assets';
const storage=new Client({endPoint:process.env.MINIO_ENDPOINT??'localhost',port:Number(process.env.MINIO_PORT??9000),useSSL:process.env.MINIO_USE_SSL==='true',accessKey:process.env.MINIO_ACCESS_KEY,secretKey:process.env.MINIO_SECRET_KEY});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const verifiedChannels={'VTV24':'https://www.youtube.com/@vtv24','VTV4':'https://www.youtube.com/@vtv4go','Báo Quân đội nhân dân':'https://www.youtube.com/@baoquandoinhandan','QPVN - Truyền Hình Quốc Phòng Việt Nam':'https://www.youtube.com/@quocphongvietnamqpvn'};

function chunks(text){
  const result=[];let current='';
  for(const word of text.split(/\s+/)){if((current+' '+word).trim().length>170){result.push(current);current=word}else current=(current+' '+word).trim()}
  if(current)result.push(current);return result;
}

async function narration(text){
  const folder=await mkdtemp(join(tmpdir(),'museum-narration-'));
  try{
    const paths=[];
    for(const[index,part]of chunks(text).entries()){
      const url=new URL('https://translate.google.com/translate_tts');
      for(const[key,value]of Object.entries({ie:'UTF-8',client:'tw-ob',tl:'vi',q:part}))url.searchParams.set(key,value);
      let bytes;
      for(let attempt=0;attempt<3;attempt++){
        try{const response=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(20000)});if(!response.ok||!response.headers.get('content-type')?.startsWith('audio/'))throw new Error('TTS did not return audio');bytes=Buffer.from(await response.arrayBuffer());break}catch(error){if(attempt===2)throw error;await pause(1500)}
      }
      const name=`part-${index}.mp3`;await writeFile(join(folder,name),bytes);paths.push(`file '${name}'`);await pause(350);
    }
    await writeFile(join(folder,'parts.txt'),paths.join('\n'));
    await promisify(execFile)('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','0','-i',join(folder,'parts.txt'),'-c:a','libmp3lame','-b:a','128k','-map_metadata','-1',join(folder,'narration.mp3')],{timeout:60000});
    return await readFile(join(folder,'narration.mp3'));
  }finally{await rm(folder,{recursive:true,force:true})}
}

async function illustration(entry){
  const bronze=entry.period==='Kháng chiến chống Pháp';
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${bronze?'#e9ddc3':'#dce4d4'}"/><stop offset="1" stop-color="${bronze?'#c7ac7a':'#8fa18a'}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#bg)"/><rect x="30" y="30" width="1140" height="740" rx="20" fill="none" stroke="#fff" opacity=".6"/><path d="M0 470L160 320 300 440 490 240 700 410 870 260 1200 450v350H0z" fill="#5e7153" opacity=".7"/><path d="M0 580l230-160 210 120 210-110 180 140 220-130 150 170v190H0z" fill="#344c3c" opacity=".8"/><path d="M180 610q160-230 370-80t420-250" fill="none" stroke="#e7c883" stroke-width="12" stroke-dasharray="25 16"/><circle cx="210" cy="560" r="22" fill="#a54535" stroke="#f4e5b7" stroke-width="8"/><circle cx="550" cy="530" r="22" fill="#a54535" stroke="#f4e5b7" stroke-width="8"/><circle cx="930" cy="340" r="22" fill="#a54535" stroke="#f4e5b7" stroke-width="8"/><path d="M930 170v150M930 170l120 32-120 32" fill="#a54535" stroke="#714333" stroke-width="6"/></svg>`)).png().toBuffer();
}

function description(entry){
  return entry.description+(entry.timeline?'\n\nMỐC THỜI GIAN\n'+entry.timeline.join('\n'):'')+'\n\nNGUỒN VÀ THUYẾT MINH\nBài giới thiệu biên soạn phục vụ giáo dục, tham khảo các phim được ghi rõ nguồn bên dưới. File thuyết minh dùng giọng đọc máy tổng hợp, không phải bản ghi nhân chứng. Đồ họa trang bìa là minh họa tự tạo, không phải bản đồ tác chiến hay ảnh tư liệu.';
}

async function prepareFile(artifactId,name,mime,input,caption,credit,sourceUrl){
  const checksum=createHash('sha256').update(input).digest('hex');
  const output=await validateResource(input,{size:BigInt(input.length),checksum,mime});
  const id=randomUUID();const objectKey=`campaigns/${artifactId}/${id}`;
  await storage.putObject(bucket,objectKey,output.bytes,output.bytes.length,{'Content-Type':output.mime});
  return {id,artifactId,objectKey,originalName:name,declaredMime:mime,detectedMime:output.mime,byteSize:BigInt(input.length),checksumSha256:checksum,status:'READY',kind:mime.startsWith('audio/')?'AUDIO':'IMAGE',title:caption,description:caption,credit,license:'Nội dung giới thiệu/đồ họa biên soạn cho đồ án; giọng đọc tổng hợp',sourceUrl,durationSeconds:output.duration,caption};
}

try{
  const admin=await prisma.user.findFirst({where:{status:'ACTIVE',deletedAt:null,roles:{some:{role:{code:'ADMIN'}}}},orderBy:{createdAt:'asc'}});
  const reviewer=await prisma.user.findUnique({where:{email:'reviewer@museum.demo.test'}});const publisher=await prisma.user.findUnique({where:{email:'publisher@museum.demo.test'}});
  if(!admin||!reviewer||!publisher)throw new Error('Prepare demo roles with db:seed:demo first.');
  if(!await storage.bucketExists(bucket))await storage.makeBucket(bucket);
  let added=0;
  for(const entry of [...campaigns,...overviews]){
    let artifact=await prisma.artifact.findUnique({where:{accessionNumber:entry.code}});
    if(!artifact){
      const id=randomUUID();console.log(`Preparing ${entry.title}`);
      const image=await illustration(entry);const audio=await narration(entry.narration);
      const files=[
        await prepareFile(id,`${entry.code}-narration.mp3`,'audio/mpeg',audio,`Thuyết minh tổng hợp: ${entry.title}`,'Nội dung Museum Digital CMS; giọng đọc Google Translate tiếng Việt (tổng hợp)','https://translate.google.com/'),
        await prepareFile(id,`${entry.code}-cover.png`,'image/png',image,'Đồ họa minh họa chuyên đề, không phải ảnh tư liệu hoặc bản đồ tác chiến.','Museum Digital CMS — đồ họa tự tạo',''),
      ];
      const videos=[];
      for(const[videoId,expectedTitle,expectedAuthor]of entry.videos??[]){
        const source=`https://www.youtube.com/watch?v=${videoId}`;
        const response=await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(source)}`,{signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw new Error(`Source unavailable: ${source}`);
        const metadata=await response.json();if(metadata.author_url?.toLowerCase()!==verifiedChannels[expectedAuthor])throw new Error(`Video publisher changed: ${source}`);
        videos.push({id:randomUUID(),artifactId:id,objectKey:`external/youtube/${randomUUID()}`,originalName:`youtube-${videoId}`,declaredMime:'video/youtube',detectedMime:'video/youtube',byteSize:0n,checksumSha256:'',status:'READY',kind:'VIDEO',title:(metadata.title||expectedTitle).slice(0,300),description:'Phim tư liệu/video thuyết minh từ kênh phát hành gốc; có liên kết để xem trên YouTube.',credit:metadata.author_name,license:'Nhúng từ kênh gốc; bản quyền nội dung thuộc đơn vị phát hành',sourceUrl:source,externalUrl:source});
      }
      const metadata={artifactType:'Tư liệu chuyên đề',period:entry.period,yearFrom:entry.year??entry.yearFrom,yearTo:entry.year??entry.yearTo,event:entry.title,location:entry.location??'Việt Nam',provenance:'Bài giới thiệu biên soạn phục vụ giáo dục; video được liên kết từ VTV/QPVN/Báo Quân đội nhân dân'};
      await prisma.$transaction(async(tx)=>{
        artifact=await tx.artifact.create({data:{id,accessionNumber:entry.code,metadata,createdBy:admin.id,assignedTo:admin.id,translations:{create:[{locale:'vi',title:entry.title,descriptionText:description(entry),descriptionRich:{type:'doc',content:[]}},{locale:'en',title:entry.titleEn,descriptionText:entry.descriptionEn,descriptionRich:{type:'doc',content:[]}}]}}});
        for(const file of files){const{caption,...data}=file;await tx.mediaFile.create({data:{...data,uploadedBy:admin.id,finalizedAt:new Date()}})}
        for(const video of videos)await tx.mediaFile.create({data:{...video,uploadedBy:admin.id}});
        for(const locale of ['vi','en']){
          const revision=await tx.artifactRevision.create({data:{artifactId:id,locale,revisionNumber:1,title:locale==='vi'?entry.title:entry.titleEn,publicName:locale==='vi'?entry.title:entry.titleEn,descriptionText:locale==='vi'?description(entry):entry.descriptionEn,artifactType:'Tư liệu chuyên đề',metadata,createdBy:admin.id,media:{create:[...files,...videos].map((media,displayOrder)=>({mediaId:media.id,displayOrder,caption:media.kind==='VIDEO'?media.title:media.caption,altText:media.kind==='IMAGE'?'Đồ họa minh họa cho '+entry.title:media.title}))}}});
          for(const[index,state]of ['DRAFT','PENDING','APPROVED','PUBLISHED'].entries())await tx.workflowEvent.create({data:{revisionId:revision.id,fromStatus:[null,'DRAFT','PENDING','APPROVED'][index],toStatus:state,actorId:state==='APPROVED'?reviewer.id:state==='PUBLISHED'?publisher.id:admin.id,reason:'Khởi tạo chuyên đề giáo dục có nguồn, video nhúng và thuyết minh tổng hợp',occurredAt:new Date(Date.now()-3600000+index*60000)}});
          await tx.artifactRevision.update({where:{id:revision.id},data:{status:'PUBLISHED',version:4}});
          await tx.publication.create({data:{artifactId:id,revisionId:revision.id,locale,publishedBy:publisher.id}});
        }
        await tx.qrCode.create({data:{artifactId:id,token:randomUUID().replaceAll('-',''),createdBy:publisher.id}});
        await tx.auditEvent.create({data:{actorType:'SYSTEM',action:'CAMPAIGN_CONTENT_CREATED',resourceType:'ARTIFACT',resourceId:id,redactedChanges:{code:entry.code,externalVideos:videos.length,syntheticNarration:true}}});
      },{timeout:60000});added++;
    }else console.log(`KEPT ${entry.code}: existing content preserved`);
    const code=`COL-${entry.code}`;
    if(!await prisma.collection.findUnique({where:{code}})){
      const related=await prisma.artifact.findMany({where:{accessionNumber:{in:entry.related??entry.campaignCodes??[]},deletedAt:null},select:{id:true}});
      const ids=[artifact.id,...related.map(item=>item.id)];
      const media=await prisma.mediaFile.findMany({where:{status:'READY',OR:[{artifactId:artifact.id},...(entry.campaignCodes?[{artifactId:{in:related.map(item=>item.id)},externalUrl:{not:null}}]:[])]},orderBy:[{createdAt:'asc'},{id:'asc'}]});
      const priorities={AUDIO:0,IMAGE:1,VIDEO:2};media.sort((a,b)=>(priorities[a.kind]??3)-(priorities[b.kind]??3));
      await prisma.$transaction(async(tx)=>{
        const collection=await tx.collection.create({data:{code,title:entry.title,titleEn:entry.titleEn,description:description(entry),descriptionEn:entry.descriptionEn,createdBy:admin.id,status:'PUBLISHED',version:4,artifacts:{create:ids.map((artifactId,displayOrder)=>({artifactId,displayOrder}))},media:{create:media.map((item,displayOrder)=>({mediaId:item.id,displayOrder}))}}});
        await tx.auditEvent.create({data:{actorType:'SYSTEM',action:'CAMPAIGN_COLLECTION_CREATED',resourceType:'COLLECTION',resourceId:collection.id,redactedChanges:{code:entry.code,sourceVerifiedAt:'2026-11-07'}}});
      });
    }
    console.log(`Ready: ${entry.title}`);
  }
  console.log(`Campaign content ready: ${added} new bilingual records, 6 campaigns + 2 overviews; 12 original-channel videos and 8 synthesized Vietnamese introductions.`);
}finally{await prisma.$disconnect()}
