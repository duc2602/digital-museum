import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Client } from 'minio';
import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import { makeRadioGlb, makeDemoWav, makeDemoPdf, makeDemoVideo } from './demo-multimedia.mjs';
import { validateResource } from '../dist/content/resource-validation.js';

const prisma=new PrismaClient();
const storage=new Client({endPoint:process.env.MINIO_ENDPOINT??'localhost',port:Number(process.env.MINIO_PORT??9000),useSSL:false,accessKey:process.env.MINIO_ACCESS_KEY,secretKey:process.env.MINIO_SECRET_KEY});
const bucket=process.env.MINIO_BUCKET??'museum-assets';
const disclaimer='\n\nHồ sơ, tranh, mô hình và tệp kèm theo là dữ liệu minh họa tự tạo để trải nghiệm phần mềm; không phải hồ sơ kiểm kê, ảnh tư liệu hoặc bản ghi lịch sử đã được xác thực.';
const records=[
  {code:'VN-HIS-001',name:'Nhật ký người lính',english:'A soldier’s diary',type:'Tài liệu',period:'Kháng chiến chống Pháp',from:1946,to:1954,shape:'diary',state:'PUBLISHED',description:'Những trang nhật ký và thư từ giúp người xem tiếp cận đời sống tinh thần của người lính. Khi giới thiệu tư liệu cá nhân, bảo tàng cần làm rõ nguồn tiếp nhận, niên đại, người sở hữu và bối cảnh lịch sử.\n\nHồ sơ minh họa này dành cho việc tìm kiếm theo giai đoạn 1946–1954 và xây dựng câu chuyện về ký ức chiến tranh.',englishDescription:'Diaries and letters offer a personal perspective on wartime life. This educational demonstration explores memory, provenance and historical context. The images are original illustrations, not authenticated archive documents.'},
  {code:'VN-HIS-002',name:'Máy vô tuyến liên lạc minh họa',english:'Illustrative field radio',type:'Thông tin liên lạc',period:'Kháng chiến chống Mỹ',from:1954,to:1975,shape:'radio',state:'PUBLISHED',description:'Thông tin liên lạc có vai trò kết nối chỉ huy, vận tải và các đơn vị trong điều kiện địa hình phức tạp. Máy vô tuyến, ăng-ten và nguồn điện là những thành phần có thể được giới thiệu cùng sơ đồ và lời thuyết minh.\n\nHồ sơ này có đủ ảnh, video mẫu, âm thanh thử trình phát, PDF và mô hình 3D tự tạo. Mô hình không sao chép thông số kỹ thuật của một thiết bị quân sự cụ thể.',englishDescription:'Communications connect people and units across difficult terrain. This illustrative radio record demonstrates images, a short video, an audio test clip, a PDF and an original interactive 3D model. It does not represent a specific historical device.'},
  {code:'VN-HIS-003',name:'Xe đạp thồ – dấu ấn hậu cần',english:'Transport bicycle and logistics',type:'Phương tiện',period:'Kháng chiến chống Pháp',from:1954,to:1954,shape:'bicycle',state:'PUBLISHED',description:'Trong câu chuyện về hậu cần của Chiến dịch Điện Biên Phủ, xe đạp thồ thường được nhắc đến như một hình ảnh gắn với công sức vận chuyển và sự sáng tạo trong điều kiện khó khăn.\n\nBản ghi minh họa liên kết hiện vật với sự kiện Điện Biên Phủ năm 1954. Các chi tiết về tải trọng, chủ sở hữu hoặc hành trình cụ thể cần được bổ sung từ tư liệu xác thực trước khi dùng cho trưng bày thật.',englishDescription:'Transport bicycles are closely associated with the logistics story of the 1954 Dien Bien Phu campaign. This demonstration record illustrates how a museum can connect an object to an event, date range and exhibition story without inventing a specific provenance.'},
  {code:'VN-HIS-004',name:'Mũ tai bèo – quân trang và đời sống',english:'Soft field hat',type:'Quân trang',period:'Kháng chiến chống Mỹ',from:1954,to:1975,shape:'hat',state:'PENDING',description:'Quân trang có thể kể câu chuyện về điều kiện sinh hoạt, môi trường và cách sử dụng vật liệu. Hồ sơ mũ tai bèo minh họa đang chờ kiểm duyệt; người duyệt có thể chấp thuận hoặc trả lại kèm phản hồi.',englishDescription:'This field hat illustration introduces clothing, everyday life and material culture. The Vietnamese revision is pending review.'},
  {code:'VN-HIS-005',name:'Bản đồ chiến dịch minh họa',english:'Illustrative campaign map',type:'Bản đồ',period:'Kháng chiến chống Pháp',from:1954,to:1954,shape:'map',state:'APPROVED',description:'Bản đồ hỗ trợ giải thích không gian lịch sử và mối liên hệ giữa địa hình, địa điểm và diễn biến sự kiện. Bản vẽ này chỉ mang tính minh họa giao diện, không phải bản đồ tác chiến hoặc bản đồ lưu trữ có thật.\n\nPhiên bản đã được duyệt để thử thao tác xuất bản và cấp QR.',englishDescription:'Maps can explain historical space and connect places to events. This original decorative illustration is not an operational or archival map.'},
  {code:'VN-HIS-006',name:'Huân chương – ghi nhận và ký ức',english:'Commemorative medal illustration',type:'Huân chương',period:'Việt Nam hiện đại',from:1975,to:2000,shape:'medal',state:'DRAFT',description:'Hồ sơ minh họa một biểu trưng khen thưởng để thử biên tập metadata, chú thích và phiên bản. Hình vẽ không đại diện cho một mẫu huân chương chính thức; thông tin về quyết định trao tặng và người nhận cần có nguồn xác thực.',englishDescription:'This original decorative medal is a software demonstration, not a depiction of an official decoration or an authenticated award record.'},
];
function drawing(record){
  const shapes={
    diary:'<path d="M340 180h460v430H340q-45-10-45-40V210q0-30 45-30" fill="#775b42" stroke="#c7ad7b" stroke-width="12"/><path d="M345 200v390" stroke="#342c22" stroke-width="13"/><path d="M410 285h300M410 340h250M410 395h290M410 450h220" stroke="#d2b786" stroke-width="8"/>',
    radio:'<rect x="280" y="275" width="640" height="310" rx="28" fill="#3b4d35" stroke="#273225" stroke-width="12"/><rect x="340" y="325" width="250" height="200" rx="15" fill="#202b22"/><path d="M370 350v150M410 350v150M450 350v150M490 350v150M530 350v150" stroke="#62745b" stroke-width="12"/><circle cx="740" cy="370" r="48" fill="#bcb28b"/><circle cx="740" cy="500" r="43" fill="#bcb28b"/><path d="M820 265V100M470 265v-45h260v45" fill="none" stroke="#4a4d43" stroke-width="22"/>',
    bicycle:'<circle cx="350" cy="520" r="145" fill="none" stroke="#343d32" stroke-width="18"/><circle cx="850" cy="520" r="145" fill="none" stroke="#343d32" stroke-width="18"/><path d="M350 520l130-235 150 235H350l225-175 55 175 170-230 50 230M800 290l-50-70h-80M440 270h110" fill="none" stroke="#687345" stroke-width="19"/><rect x="420" y="180" width="340" height="155" rx="12" fill="#978663" stroke="#5c503c" stroke-width="8"/><path d="M470 180v155M690 180v155" stroke="#d4c49b" stroke-width="15"/>',
    hat:'<ellipse cx="600" cy="500" rx="330" ry="100" fill="#596c40"/><path d="M390 480q-10-260 210-260t210 260z" fill="#72865a" stroke="#495b38" stroke-width="10"/><path d="M400 445q200 60 400 0" fill="none" stroke="#465a36" stroke-width="35"/><path d="M370 530q230 170 460-10" fill="none" stroke="#a6aa75" stroke-width="8"/>',
    map:'<path d="M250 170l240 40 230-40 240 40v420l-240-40-230 40-240-40z" fill="#d8ca9d" stroke="#94845b" stroke-width="9"/><path d="M490 210v420M720 170v420" stroke="#b6a477" stroke-width="6"/><path d="M300 510q100-200 190-100t150-70 200-20" fill="none" stroke="#648f99" stroke-width="15"/><path d="M320 310q180 160 300 0t200 160" fill="none" stroke="#9b5c47" stroke-width="8" stroke-dasharray="16 12"/><circle cx="600" cy="370" r="18" fill="#9b5c47"/>',
    medal:'<path d="M460 150h120l20 240-130-70zM620 150h120l-10 170-130 70z" fill="#a64236" stroke="#d3b76b" stroke-width="12"/><circle cx="600" cy="490" r="155" fill="#bd9a48" stroke="#e6cf84" stroke-width="15"/><path d="M600 375l25 80 85 2-67 50 24 80-67-48-67 48 24-80-67-50 85-2z" fill="#f3dfa0"/>',
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><radialGradient id="bg"><stop stop-color="#eee8d8"/><stop offset="1" stop-color="#c8c3ac"/></radialGradient></defs><rect width="1200" height="800" fill="url(#bg)"/><rect x="25" y="25" width="1150" height="750" rx="12" fill="none" stroke="#f8f5e8" stroke-width="3"/><ellipse cx="600" cy="690" rx="320" ry="25" fill="#5c634d" opacity=".14"/>${shapes[record.shape]}</svg>`;
}
try{
  const admin=await prisma.user.findFirst({where:{status:'ACTIVE',deletedAt:null,roles:{some:{role:{code:'ADMIN'}}}},orderBy:{createdAt:'asc'}});
  const reviewer=await prisma.user.findFirst({where:{email:'reviewer@museum.demo.test'}});const publisher=await prisma.user.findFirst({where:{email:'publisher@museum.demo.test'}});const editor=await prisma.user.findFirst({where:{email:'editor@museum.demo.test'}});
  if(!admin||!reviewer||!publisher||!editor)throw new Error('Run db:seed and db:seed:demo first to prepare role-specific demo users.');
  const groups=[
    {code:'HISTORY_PERIODS',name:'Giai đoạn lịch sử',labels:['Kháng chiến chống Pháp','Kháng chiến chống Mỹ','Việt Nam hiện đại']},
    {code:'MILITARY_EVENTS',name:'Chiến dịch & sự kiện',labels:['Chiến dịch Điện Biên Phủ','Chiến dịch Hồ Chí Minh']},
    {code:'ARTIFACT_TYPES',name:'Loại hiện vật',labels:['Tài liệu','Thông tin liên lạc','Phương tiện','Quân trang','Bản đồ','Huân chương']},
    {code:'MATERIALS',name:'Chất liệu hiện vật',labels:['Giấy','Vải','Kim loại','Vật liệu hỗn hợp']},
    {code:'HISTORICAL_PLACES',name:'Địa danh & di tích',labels:['Việt Nam','Điện Biên','Hà Nội','Thành phố Hồ Chí Minh']},
    {code:'HISTORICAL_UNITS',name:'Nhân vật & đơn vị',labels:['Quân đội nhân dân Việt Nam','Lực lượng hậu cần','Lực lượng thông tin liên lạc']},
  ];
  const termIndex=new Map();
  for(const group of groups){
    const catalog=await prisma.catalog.upsert({where:{code:group.code},create:{code:group.code,name:group.name},update:{}});
    for(const[index,label]of group.labels.entries()){
      const term=await prisma.term.upsert({where:{catalogId_code:{catalogId:catalog.id,code:`VN_${group.code}_${index+1}`}},create:{catalogId:catalog.id,code:`VN_${group.code}_${index+1}`,createdBy:admin.id,translations:{create:{locale:'vi',label,description:'Thuật ngữ phân loại cho bảo tàng lịch sử/quân sự Việt Nam.'}}},update:{}});
      termIndex.set(label,term.id);
    }
  }
  const selected=[];let added=0;
  for(const record of records){
    const existing=await prisma.artifact.findUnique({where:{accessionNumber:record.code}});if(existing){selected.push(existing.id);console.log(`KEPT ${record.code}`);continue}
    const id=randomUUID();const owner=['PENDING','APPROVED'].includes(record.state)?editor:admin;const image=await sharp(Buffer.from(drawing(record))).png().toBuffer();
    const files=[{name:`${record.code}.png`,mime:'image/png',bytes:image,caption:'Tranh minh họa tự tạo, không phải ảnh tư liệu lịch sử.'}];
    if(record.shape==='radio')files.push(
      {name:'radio-illustration.glb',mime:'model/gltf-binary',bytes:makeRadioGlb(),caption:'Mô hình 3D minh họa hình dáng máy liên lạc; không phải bản sao kỹ thuật hiện vật thật.'},
      {name:'player-demo.wav',mime:'audio/wav',bytes:makeDemoWav(),caption:'Ba âm báo tự tạo để kiểm tra trình phát; không phải âm thanh lịch sử hay lời thuyết minh.'},
      {name:'museum-record.pdf',mime:'application/pdf',bytes:await makeDemoPdf(),caption:'Phiếu giới thiệu minh họa bằng tiếng Anh, không phải tài liệu lưu trữ.'},
      {name:'radio-demo.mp4',mime:'video/mp4',bytes:await makeDemoVideo(image),caption:'Clip 3 giây từ tranh minh họa để thử trình phát; không phải phim tư liệu.'},
    );
    const prepared=[];
    for(const file of files){const checksum=createHash('sha256').update(file.bytes).digest('hex');const output=await validateResource(file.bytes,{size:BigInt(file.bytes.length),checksum,mime:file.mime});const mediaId=randomUUID();const key=`history-demo/${id}/${mediaId}`;await storage.putObject(bucket,key,output.bytes,output.bytes.length,{'Content-Type':output.mime});prepared.push({...file,id:mediaId,key,checksum,output,kind:file.mime.startsWith('image/')?'IMAGE':file.mime.startsWith('video/')?'VIDEO':file.mime.startsWith('audio/')?'AUDIO':file.mime==='application/pdf'?'PDF':'MODEL'})}
    const campaign=record.shape==='bicycle'||record.shape==='map';
    const metadata={artifactType:record.type,period:record.period,yearFrom:record.from,yearTo:record.to,event:campaign?'Chiến dịch Điện Biên Phủ':'',location:campaign?'Điện Biên':'Việt Nam',material:record.shape==='diary'||record.shape==='map'?'Giấy':record.shape==='hat'?'Vải':'Vật liệu hỗn hợp',dimensions:'Chưa xác định – mẫu minh họa',provenance:'Dữ liệu tự tạo để trải nghiệm Museum Digital CMS'};
    await prisma.$transaction(async(tx)=>{
      await tx.artifact.create({data:{id,accessionNumber:record.code,metadata,createdBy:owner.id,assignedTo:owner.id,translations:{create:[{locale:'vi',title:record.name,descriptionText:record.description+disclaimer,descriptionRich:{type:'doc',content:[]}},{locale:'en',title:record.english,descriptionText:record.englishDescription,descriptionRich:{type:'doc',content:[]}}]}}});
      for(const file of prepared)await tx.mediaFile.create({data:{id:file.id,artifactId:id,uploadedBy:owner.id,objectKey:file.key,originalName:file.name,declaredMime:file.mime,detectedMime:file.output.mime,byteSize:BigInt(file.bytes.length),checksumSha256:file.checksum,status:'READY',kind:file.kind,title:file.name,description:file.caption,credit:'Museum Digital CMS — tranh/tệp minh họa tự tạo',license:'Dữ liệu demo nội bộ',durationSeconds:file.output.duration,finalizedAt:new Date()}});
      for(const locale of record.state==='PUBLISHED'?['vi','en']:['vi']){
        const revision=await tx.artifactRevision.create({data:{artifactId:id,locale,revisionNumber:1,title:locale==='vi'?record.name:record.english,publicName:locale==='vi'?record.name:record.english,descriptionText:locale==='vi'?record.description+disclaimer:record.englishDescription,artifactType:record.type,metadata,createdBy:owner.id,media:{create:prepared.map((file,displayOrder)=>({mediaId:file.id,displayOrder,caption:file.caption,altText:locale==='vi'?`Minh họa: ${record.name}`:`Illustration: ${record.english}`}))}}});
        const stages=['DRAFT',...(['PENDING','APPROVED','PUBLISHED'].includes(record.state)?['PENDING']:[]),...(['APPROVED','PUBLISHED'].includes(record.state)?['APPROVED']:[]),...(record.state==='PUBLISHED'?['PUBLISHED']:[])];
        for(let index=0;index<stages.length;index++){const stage=stages[index];await tx.workflowEvent.create({data:{revisionId:revision.id,fromStatus:stages[index-1]??null,toStatus:stage,actorId:stage==='APPROVED'?reviewer.id:stage==='PUBLISHED'?publisher.id:owner.id,reason:'Khởi tạo dữ liệu demo lịch sử/quân sự',occurredAt:new Date(Date.now()-3600000+index*60000)}})}
        await tx.artifactRevision.update({where:{id:revision.id},data:{status:record.state,version:stages.length}});
        if(record.state==='PUBLISHED')await tx.publication.create({data:{artifactId:id,revisionId:revision.id,locale,publishedBy:publisher.id}});
      }
      if(record.state==='PUBLISHED')await tx.qrCode.create({data:{artifactId:id,token:randomUUID().replaceAll('-',''),createdBy:publisher.id}});
      await tx.auditEvent.create({data:{actorType:'SYSTEM',action:'HISTORY_DEMO_CREATED',resourceType:'ARTIFACT',resourceId:id,redactedChanges:{code:record.code,demo:true}}});
    });selected.push(id);added++;console.log(`ADDED ${record.code}: ${record.name} (${record.state})`);
  }
  for(const id of selected){
    await prisma.$transaction(async(tx)=>{
      if(await tx.artifactTerm.count({where:{artifactId:id}}))return;
      const artifact=await tx.artifact.findUnique({where:{id},select:{metadata:true}});if(!artifact)return;
      const labels=['artifactType','period','event','location','material'].map(key=>artifact.metadata?.[key]);
      const ids=[...new Set(labels.map(label=>termIndex.get(label)).filter(Boolean))];
      if(!ids.length)return;
      await tx.artifactTerm.createMany({data:ids.map(termId=>({artifactId:id,termId,assignedBy:admin.id})),skipDuplicates:true});
      await tx.artifact.update({where:{id},data:{version:{increment:1}}});
      await tx.auditEvent.create({data:{actorType:'SYSTEM',action:'HISTORY_DEMO_CLASSIFIED',resourceType:'ARTIFACT',resourceId:id}});
    });
  }
  if(!await prisma.collection.findUnique({where:{code:'VN-THEME-KY-UC'}})){
    const collection=await prisma.collection.create({data:{code:'VN-THEME-KY-UC',title:'Ký ức người lính và công tác hậu cần',titleEn:'Soldiers’ memories, communications and logistics',description:'Chuyên đề minh họa kết nối nhật ký, phương tiện thông tin và xe đạp thồ. Các tệp được tạo để trải nghiệm ứng dụng, không phải tư liệu đã được xác thực.',descriptionEn:'An educational demonstration linking diaries, communications and transport. The media are original illustrations and software test resources, not authenticated historical archives.',createdBy:admin.id,status:'PUBLISHED',version:4,artifacts:{create:selected.slice(0,3).map((artifactId,displayOrder)=>({artifactId,displayOrder}))}}});
    const assets=await prisma.mediaFile.findMany({where:{artifactId:selected[1],status:'READY'}});for(const[displayOrder,media]of assets.entries())await prisma.collectionMedia.create({data:{collectionId:collection.id,mediaId:media.id,displayOrder}});
    await prisma.auditEvent.create({data:{actorType:'SYSTEM',action:'HISTORY_DEMO_COLLECTION_CREATED',resourceType:'COLLECTION',resourceId:collection.id}});
  }
  console.log(`Historical demo ready: ${added} records added, existing records preserved.`);
}finally{await prisma.$disconnect()}
