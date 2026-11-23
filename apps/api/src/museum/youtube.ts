import { BadRequestException } from '@nestjs/common';

export function youtubeId(value: string) {
  let url: URL;
  try { url=new URL(value); } catch { throw new BadRequestException('Nhập URL video YouTube hợp lệ.'); }
  if(url.protocol!=='https:'||url.username||url.password||url.port)throw new BadRequestException('Video phải dùng URL YouTube HTTPS.');
  let id:string|null=null;
  if(url.hostname==='youtu.be')id=url.pathname.slice(1);
  else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)){
    if(url.pathname==='/watch')id=url.searchParams.get('v');
    else if(/^\/(embed|shorts)\//.test(url.pathname))id=url.pathname.split('/')[2];
  }
  if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))throw new BadRequestException('Chỉ hỗ trợ liên kết video YouTube, không nhận iframe hoặc URL tùy ý.');
  return id;
}
