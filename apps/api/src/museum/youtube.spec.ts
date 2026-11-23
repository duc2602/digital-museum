import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { MuseumService } from './museum.service.js';
import { youtubeId } from './youtube.js';

const actor:AuthPrincipal={id:'00000000-0000-4000-8000-000000000001',sessionId:'test',displayName:'Editor',email:'editor@example.test',permissions:['media:write']};
const artifactId='00000000-0000-4000-8000-000000000002';

describe('documentary source links',()=>{
  afterEach(()=>vi.restoreAllMocks());
  it('accepts only canonicalizable HTTPS YouTube video links',()=>{
    expect(youtubeId('https://youtu.be/TnQYFiXX1Zg')).toBe('TnQYFiXX1Zg');
    expect(youtubeId('https://www.youtube.com/watch?v=TnQYFiXX1Zg&t=30s')).toBe('TnQYFiXX1Zg');
    for(const value of ['http://youtube.com/watch?v=TnQYFiXX1Zg','https://youtube.com.evil.test/watch?v=TnQYFiXX1Zg','javascript:alert(1)','https://www.youtube.com/playlist?list=test','<iframe src="x"></iframe>'])expect(()=>youtubeId(value)).toThrow(BadRequestException);
  });
  it('refuses a different editor before contacting the external publisher',async()=>{
    const fetch=vi.spyOn(globalThis,'fetch');
    const prisma={artifact:{findFirst:vi.fn().mockResolvedValue({assignedTo:artifactId})}};
    const service=new MuseumService(prisma as never);
    await expect(service.externalVideo({artifactId,url:'https://youtu.be/TnQYFiXX1Zg'},actor)).rejects.toThrow(ForbiddenException);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('stores verified attribution and canonical link without pretending to upload a video file',async()=>{
    vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(JSON.stringify({title:'Chiến dịch Hồ Chí Minh trong 4 phút | VTV24',author_name:'VTV24'}),{status:200,headers:{'Content-Type':'application/json'}}));
    const artifact={id:artifactId,assignedTo:actor.id};
    const tx={$queryRaw:vi.fn(),artifact:{findFirst:vi.fn().mockResolvedValue(artifact)},mediaFile:{findUnique:vi.fn().mockResolvedValue(null),create:vi.fn().mockResolvedValue({id:artifactId,status:'READY'})},auditEvent:{create:vi.fn()}};
    const prisma={artifact:{findFirst:vi.fn().mockResolvedValue(artifact)},$transaction:(fn:(client:typeof tx)=>Promise<unknown>)=>fn(tx)};
    const service=new MuseumService(prisma as never);
    await service.externalVideo({artifactId,url:'https://youtu.be/TnQYFiXX1Zg'},actor);
    expect(tx.mediaFile.create).toHaveBeenCalledWith({data:expect.objectContaining({externalUrl:'https://www.youtube.com/watch?v=TnQYFiXX1Zg',kind:'VIDEO',byteSize:0,credit:'VTV24',status:'READY'})});
    expect(tx.auditEvent.create).toHaveBeenCalled();
  });
});
