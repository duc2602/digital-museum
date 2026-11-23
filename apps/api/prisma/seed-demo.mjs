import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { argon2id } from 'hash-wasm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Client } from 'minio';
import sharp from 'sharp';

const prisma = new PrismaClient();
const bucket = process.env.MINIO_BUCKET ?? 'museum-assets';
const storage = new Client({
  endPoint: process.env.MINIO_ENDPOINT ?? 'localhost', port: Number(process.env.MINIO_PORT ?? 9000),
  useSSL: process.env.MINIO_USE_SSL === 'true', accessKey: process.env.MINIO_ACCESS_KEY ?? 'museum-minio',
  secretKey: process.env.MINIO_SECRET_KEY ?? 'museum-minio-password',
});
const demoPassword = `MuseumDemo-${randomBytes(7).toString('hex')}!`;
const accounts = [
  ['editor', 'Biên tập viên mẫu', ['EDITOR']],
  ['reviewer', 'Kiểm duyệt viên mẫu', ['REVIEWER']],
  ['publisher', 'Truyền thông mẫu', ['PUBLISHER']],
  ['manager', 'Quản lý mẫu', ['MANAGER']],
  ['other-editor', 'Biên tập viên khác', ['EDITOR']],
  ['locked', 'Tài khoản mẫu bị khóa', ['EDITOR']],
];
const samples = [
  {
    code: 'DEMO-001', title: 'Trống đồng – âm vang Đông Sơn', publicName: 'Trống đồng minh họa', type: 'Đồ đồng', shape: 'drum', color: '#92713c', status: 'PUBLISHED', owner: 'admin', term: 'BRONZE', oldVersion: true,
    description: 'Trống đồng là một biểu tượng nổi bật của văn hóa Đông Sơn. Những vòng hoa văn đồng tâm, hình chim và các mô-típ hình học gợi mở cách cư dân xưa quan sát thiên nhiên và tổ chức đời sống cộng đồng.\n\nTiếng trống gắn với không gian nghi lễ, sinh hoạt và ký ức văn hóa. Khi quan sát mặt trống, khách tham quan có thể chú ý sự cân đối của các dải trang trí và nhịp điệu lặp lại của hoa văn.\n\nĐây là hồ sơ và hình vẽ minh họa phục vụ trải nghiệm Museum CMS; không phải hồ sơ kiểm kê hay ảnh chụp một hiện vật khảo cổ cụ thể.',
  },
  {
    code: 'DEMO-002', title: 'Bình gốm – câu chuyện của đất và lửa', publicName: 'Bình gốm men xanh', type: 'Gốm sứ', shape: 'vase', color: '#527d84', status: 'PUBLISHED', owner: 'editor', term: 'CERAMIC',
    description: 'Nghề gốm kết hợp khả năng lựa chọn đất, tạo dáng, trang trí và điều khiển nhiệt độ lò nung. Từ một khối đất mềm, người thợ tạo nên đồ dùng vừa có giá trị sử dụng vừa thể hiện cảm quan thẩm mỹ.\n\nBình gốm trong bộ dữ liệu mẫu có dáng thân tròn, cổ thon và họa tiết lấy cảm hứng từ sóng nước. Hình minh họa giúp thử tính năng ảnh, chú thích và văn bản thay thế.\n\nNội dung giáo dục và hình vẽ minh họa; không khẳng định xuất xứ, niên đại hay tình trạng của một cổ vật thật.',
  },
  {
    code: 'DEMO-003', title: 'Đèn lồng – sắc màu không gian phố cổ', publicName: 'Đèn lồng thủ công', type: 'Thủ công truyền thống', shape: 'lantern', color: '#b54d3c', status: 'PUBLISHED', owner: 'admin', term: 'CRAFT',
    description: 'Ánh sáng và màu sắc của đèn lồng tạo nên không gian sinh hoạt ấm áp. Một chiếc đèn thủ công có thể kết hợp khung tre, lớp vải phủ và các chi tiết trang trí được làm bằng tay.\n\nHãy quan sát nhịp điệu của các nan khung và cách màu sắc thay đổi khi có ánh sáng. Trong ứng dụng mẫu, bạn có thể tìm hiện vật bằng từ khóa “đèn”, “phố cổ” hoặc “thủ công”.\n\nĐây là nội dung và hình vẽ minh họa dành cho bản demo, không phải tư liệu của một bộ sưu tập thật.',
  },
  {
    code: 'DEMO-004', title: 'Áo dài – bản nháp đang biên tập', publicName: 'Áo dài truyền thống', type: 'Trang phục', shape: 'dress', color: '#8d466a', status: 'DRAFT', owner: 'admin', term: 'TEXTILE', incomplete: true,
    description: 'Bản nháp minh họa để thử lưu nội dung chưa hoàn chỉnh. Bạn hãy thêm loại hiện vật, bổ sung phần giới thiệu và alt text trước khi gửi duyệt. Hình ảnh là tranh minh họa, không phải ảnh một trang phục thật.',
  },
  {
    code: 'DEMO-005', title: 'Khung cửi – nhịp điệu nghề dệt', publicName: 'Khung cửi thủ công', type: 'Công cụ sản xuất', shape: 'loom', color: '#a67a4c', status: 'PENDING', owner: 'editor', term: 'TEXTILE',
    description: 'Khung cửi hỗ trợ đan xen sợi dọc và sợi ngang để tạo thành tấm vải. Những thao tác đều đặn của người dệt kết nối kỹ thuật lao động với cách lựa chọn màu sắc, hoa văn và chất liệu.\n\nHồ sơ mẫu này đang chờ duyệt. Đăng nhập tài khoản kiểm duyệt để chấp thuận hoặc trả lại kèm lý do; biên tập viên có thể rút yêu cầu về bản nháp.\n\nNội dung và tranh minh họa phục vụ kiểm thử chức năng.',
  },
  {
    code: 'DEMO-006', title: 'Cồng chiêng – âm thanh cộng đồng', publicName: 'Chiêng đồng minh họa', type: 'Nhạc cụ', shape: 'gong', color: '#b28a45', status: 'APPROVED', owner: 'editor', term: 'BRONZE',
    description: 'Trong nhiều cộng đồng ở Tây Nguyên, cồng chiêng gắn với các dịp sinh hoạt và nghi lễ tập thể. Giá trị của nhạc cụ được cảm nhận cùng người diễn tấu, không gian và những câu chuyện mà cộng đồng lưu truyền.\n\nBản mẫu này đã được chấp thuận. Tài khoản truyền thông có thể xuất bản, cấp QR và kiểm tra nội dung trên trang khách tham quan.\n\nKhông có thông tin về niên đại hay xuất xứ một nhạc cụ cụ thể; ảnh là hình vẽ minh họa.',
  },
  {
    code: 'DEMO-007', title: 'Bản khắc gỗ – ký ức trên từng nét khắc', publicName: 'Bản khắc gỗ minh họa', type: 'Tư liệu', shape: 'woodblock', color: '#76513c', status: 'UNPUBLISHED', owner: 'admin', term: 'WOOD',
    description: 'Kỹ thuật khắc gỗ biến các nét chữ hoặc hình vẽ thành bề mặt có thể in lặp lại. Công việc đòi hỏi sự chính xác, kiên nhẫn và kinh nghiệm về vật liệu.\n\nBản demo này từng xuất bản nhưng đã được gỡ để bổ sung thông tin. QR vẫn tồn tại và hiển thị thông báo ngừng công khai. Để xuất bản lại, hãy sao chép thành bản nháp mới rồi gửi duyệt lại.\n\nTư liệu và hình ảnh minh họa phục vụ trải nghiệm ứng dụng.',
  },
  {
    code: 'DEMO-008', title: 'Giỏ mây – từ bàn tay người đan', publicName: 'Giỏ mây thủ công', type: 'Đồ dùng sinh hoạt', shape: 'basket', color: '#aa844e', status: 'DRAFT', owner: 'editor', term: 'CRAFT', returned: true,
    description: 'Đan lát sử dụng tính mềm dẻo của tre, mây và các vật liệu thực vật để tạo đồ dùng trong đời sống. Sự sắp xếp các nan mang lại độ bền, hình dáng và vẻ đẹp riêng của sản phẩm.\n\nBản nháp mẫu này đã được trả lại với yêu cầu bổ sung mô tả kỹ thuật. Biên tập viên có thể sửa, điều chỉnh chú thích và gửi duyệt lại.\n\nĐây là tranh và dữ liệu minh họa, không phải hồ sơ một hiện vật thật.',
  },
  {
    code: 'DEMO-009', title: 'Hũ gốm – hồ sơ mới tiếp nhận', publicName: 'Hũ gốm thủ công', type: 'Gốm sứ', shape: 'vase', color: '#a87551', status: null, owner: 'admin', term: 'CERAMIC',
    description: 'Hồ sơ kiểm kê mẫu chưa có nội dung biên tập. Dùng hồ sơ này để thử tải ảnh riêng, tạo phiên bản đầu tiên, giao việc cho biên tập viên hoặc lưu trữ hồ sơ. Nội dung này chưa công khai.',
  },
];

function illustration(sample, detail = false) {
  const { shape, color } = sample;
  const rings = [80,120,160,205].map((r) => `<circle cx="600" cy="380" r="${r}" fill="none" stroke="#ead9ac" stroke-width="${r === 205 ? 10 : 3}"/>`).join('');
  const artwork = {
    drum: `<ellipse cx="600" cy="470" rx="235" ry="180" fill="${color}"/><path d="M370 360v130q230 260 460 0V360" fill="url(#metal)"/><ellipse cx="600" cy="355" rx="240" ry="175" fill="#775b31" stroke="#e6cb8d" stroke-width="8"/><g transform="translate(0 90) scale(1 .7)">${rings}<path d="M600 260l25 80 80-25-55 65 55 65-80-25-25 80-25-80-80 25 55-65-55-65 80 25z" fill="#e0c991"/></g>`,
    vase: `<path d="M530 200h140l-15 130c0 40 130 100 130 220q0 110-185 110T415 550c0-120 130-180 130-220z" fill="url(#metal)" stroke="#d9e7df" stroke-width="5"/><ellipse cx="600" cy="200" rx="70" ry="18" fill="#284b4d" stroke="#aac6be" stroke-width="7"/><path d="M438 500q80-90 162 0t162 0M430 530q85-90 170 0t170 0M465 600q135-70 270 0" fill="none" stroke="#d4e6df" stroke-width="8"/>`,
    lantern: `<path d="M600 90v100" stroke="#dab46d" stroke-width="8"/><ellipse cx="600" cy="385" rx="205" ry="220" fill="${color}" stroke="#edbe78" stroke-width="8"/><ellipse cx="600" cy="385" rx="95" ry="220" fill="#de7950" stroke="#efc987" stroke-width="5"/><path d="M600 165v440M400 335h400M400 435h400" fill="none" stroke="#ffdb9e" stroke-width="5"/><path d="M535 175h130M535 600h130M600 610v100M570 660v65M630 660v65" stroke="#e7b563" stroke-width="14"/>`,
    dress: `<path d="M535 190l65 30 65-30 100 140-50 40-65-75 90 345-140-35-140 35 90-345-65 75-50-40z" fill="url(#metal)" stroke="#ecc5d6" stroke-width="5"/><path d="M600 220v385M535 190l65 80 65-80" fill="none" stroke="#f6d8a7" stroke-width="5"/><path d="M580 380q-100-80-80-5t80 50q-80 60 0 40" fill="none" stroke="#e4b3bd" stroke-width="8"/><circle cx="623" cy="285" r="6" fill="#f6d8a7"/>`,
    loom: `<path d="M370 200v450M830 200v450M350 230h500M350 580h500M420 180l-80 520M780 180l80 520" stroke="#bb8f5d" stroke-width="24"/>${Array.from({length:18},(_,i)=>`<path d="M${440+i*19} 245v320" stroke="${i%3===0?'#ac4e46':'#e7d5ad'}" stroke-width="9"/>`).join('')}<path d="M390 430h420M420 520h360" stroke="#7e5536" stroke-width="17"/>`,
    gong: `<path d="M380 190h440M400 170v490M800 170v490" stroke="#8c603b" stroke-width="25"/><path d="M530 210l-30 80M670 210l30 80" stroke="#d6b779" stroke-width="5"/><circle cx="600" cy="410" r="190" fill="url(#metal)" stroke="#efd08b" stroke-width="12"/><circle cx="600" cy="410" r="145" fill="none" stroke="#d1ae68" stroke-width="5"/><circle cx="600" cy="410" r="65" fill="#d4b670" stroke="#795a2f" stroke-width="12"/>`,
    woodblock: `<rect x="340" y="210" width="520" height="360" rx="20" fill="url(#metal)" stroke="#b98c5e" stroke-width="12"/>${Array.from({length:6},(_,r)=>Array.from({length:9},(_,c)=>`<path d="M${380+c*50} ${250+r*48}h24m-12-10v30m-10-3h20" fill="none" stroke="#e8c899" stroke-width="4"/>`).join('')).join('')}`,
    basket: `<path d="M430 350q0-230 170-230t170 230" fill="none" stroke="#c99c5b" stroke-width="24"/><path d="M380 340h440l-55 280q-165 65-330 0z" fill="url(#metal)" stroke="#e0b878" stroke-width="9"/>${Array.from({length:9},(_,i)=>`<path d="M${400+i*46} 350l-20 275" stroke="#e4bd7b" stroke-width="8"/>`).join('')}${[390,445,500,555,610].map(y=>`<path d="M410 ${y}h380" stroke="#e9c88e" stroke-width="9"/>`).join('')}`,
  }[shape];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><radialGradient id="bg"><stop stop-color="#eae3d3"/><stop offset="1" stop-color="#d1c7b1"/></radialGradient><linearGradient id="metal"><stop stop-color="${color}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="#3d493c"/></linearGradient><filter id="shadow"><feGaussianBlur stdDeviation="18"/></filter></defs><rect width="1200" height="800" fill="url(#bg)"/><rect x="28" y="28" width="1144" height="744" rx="12" fill="none" stroke="#fff" opacity=".6"/><ellipse cx="600" cy="680" rx="240" ry="30" fill="#4e4a3e" opacity=".18" filter="url(#shadow)"/><g transform="${detail?'translate(-180 -100) scale(1.3)':'translate(0 0)'}">${artwork}</g><rect x="60" y="65" width="160" height="8" fill="${color}"/><text x="60" y="110" font-family="sans-serif" font-size="21" fill="#534b3d">MUSEUM DEMO</text><text x="60" y="740" font-family="sans-serif" font-size="16" fill="#655d4e">${sample.code} / ${detail?'DETAIL':'ILLUSTRATION'}</text></svg>`;
}

async function createAccount(label, displayName, codes, passwordHash) {
  const email = `${label}@museum.demo.test`;
  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email } });
    const marker = await tx.systemSetting.findUnique({ where: { scope_key: { scope: 'demo', key: email } } });
    if (existing) {
      if (marker?.value?.userId !== existing.id) throw new Error(`Refusing to change an existing unmarked account: ${email}`);
      return { ...existing, fresh: false };
    }
    const roles = await tx.role.findMany({ where: { code: { in: codes } } });
    if (roles.length !== codes.length) throw new Error('Run db:seed before db:seed:demo');
    const user = await tx.user.create({ data: { email, displayName, passwordHash, status: label === 'locked' ? 'DISABLED' : 'ACTIVE', roles: { create: roles.map((role) => ({ roleId: role.id })) } } });
    await tx.systemSetting.upsert({ where: { scope_key: { scope: 'demo', key: email } }, create: { scope: 'demo', key: email, value: { userId: user.id } }, update: { value: { userId: user.id } } });
    await tx.auditEvent.create({ data: { actorType: 'SYSTEM', action: 'DEMO_USER_CREATED', resourceType: 'USER', resourceId: user.id } });
    return { ...user, fresh: true };
  });
}

try {
  const admin = await prisma.user.findFirst({ where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { code: 'ADMIN' } } } }, orderBy: { createdAt: 'asc' } });
  if (!admin) throw new Error('Create the first admin with db:seed before loading demo content.');
  if (!await storage.bucketExists(bucket)) await storage.makeBucket(bucket);
  const passwordHash = await argon2id({ password: demoPassword, salt: randomBytes(16), parallelism: 1, iterations: 2, memorySize: 19456, hashLength: 32, outputType: 'encoded' });
  const users = { admin };
  const newAccounts = [];
  for (const [label, displayName, codes] of accounts) {
    users[label] = await createAccount(label, displayName, codes, passwordHash);
    if (users[label].fresh) newAccounts.push(users[label].email);
  }
  if (newAccounts.length) {
    console.log('NEW DEMO ACCOUNTS:', newAccounts.join(', '));
    console.log('DEMO PASSWORD (new accounts only):', demoPassword);
  }
  const catalog = await prisma.catalog.upsert({ where: { code: 'GENERAL' }, create: { code: 'GENERAL', name: 'Danh mục chung' }, update: {} });
  const terms = {};
  for (const [code, label] of [['BRONZE','Đồ đồng'],['CERAMIC','Gốm sứ'],['CRAFT','Thủ công truyền thống'],['TEXTILE','Dệt may'],['WOOD','Đồ gỗ']]) {
    terms[code] = await prisma.term.upsert({ where: { catalogId_code: { catalogId: catalog.id, code: `DEMO_${code}` } }, create: { catalogId: catalog.id, code: `DEMO_${code}`, createdBy: admin.id, translations: { create: { locale: 'vi', label, description: 'Thuật ngữ minh họa cho bộ dữ liệu demo Museum CMS.' } } }, update: {} });
  }
  let added = 0;
  for (const [index, sample] of samples.entries()) {
    if (await prisma.artifact.findUnique({ where: { accessionNumber: sample.code } })) {
      console.log(`KEPT ${sample.code}: existing record unchanged`);
      continue;
    }
    const id = randomUUID();
    const owner = users[sample.owner];
    const images = [];
    if (sample.status) for (const detail of [false,true]) {
      const bytes = await sharp(Buffer.from(illustration(sample, detail))).png().toBuffer();
      const mediaId = randomUUID(); const objectKey = `demo/${id}/${mediaId}.png`;
      await storage.putObject(bucket, objectKey, bytes, bytes.length, { 'Content-Type': 'image/png' });
      images.push({ id: mediaId, objectKey, originalName: `${sample.code}-${detail?'chi-tiet':'toan-canh'}.png`, byteSize: BigInt(bytes.length), checksumSha256: createHash('sha256').update(bytes).digest('hex'), caption: detail ? 'Góc cận cảnh – hình vẽ minh họa, không phải ảnh hiện vật thật.' : 'Hình vẽ minh họa tự tạo cho bộ dữ liệu demo.', altText: sample.incomplete ? '' : `${sample.publicName}, ${detail?'góc cận cảnh':'toàn cảnh trên nền màu kem'}` });
    }
    await prisma.$transaction(async (tx) => {
      const createdAt = new Date(); createdAt.setMonth(createdAt.getMonth() - (index % 6));
      await tx.artifact.create({ data: {
        id, accessionNumber: sample.code, createdBy: owner.id, assignedTo: owner.id, createdAt,
        translations: { create: { locale: 'vi', title: sample.publicName, descriptionText: sample.description, descriptionRich: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: sample.description }] }] } } },
        terms: { create: { termId: terms[sample.term].id, assignedBy: admin.id } },
      } });
      for (const image of images) {
        await tx.mediaFile.create({ data: { id: image.id, artifactId: id, uploadedBy: owner.id, objectKey: image.objectKey, originalName: image.originalName, byteSize: image.byteSize, checksumSha256: image.checksumSha256, declaredMime: 'image/png', detectedMime: 'image/png', status: 'READY', finalizedAt: new Date() } });
      }
      let tick = 0;
      async function event(revisionId, fromStatus, toStatus, actorId, reason) {
        await tx.workflowEvent.create({ data: { revisionId, fromStatus, toStatus, actorId, reason, occurredAt: new Date(Date.now() - 86400000 + tick++ * 60000) } });
      }
      async function revision(number, status, old = false) {
        const row = await tx.artifactRevision.create({ data: { artifactId: id, revisionNumber: number, title: old ? `${sample.title} (bản giới thiệu trước)` : sample.title, publicName: sample.publicName, descriptionText: sample.incomplete ? '' : sample.description, artifactType: sample.incomplete ? '' : sample.type, createdBy: owner.id,
          media: { create: images.map((image, displayOrder) => ({ mediaId: image.id, displayOrder, caption: image.caption, altText: image.altText })) },
        } });
        await event(row.id, null, 'DRAFT', owner.id);
        let current = 'DRAFT'; let version = 1;
        async function move(to, actor, reason) {
          await tx.artifactRevision.update({ where: { id: row.id }, data: { status: to, version: { increment: 1 } } });
          await event(row.id, current, to, actor, reason); current = to; version++;
        }
        if (status !== 'DRAFT' || sample.returned) await move('PENDING', owner.id);
        if (sample.returned && !old) await move('DRAFT', users.reviewer.id, 'Bổ sung mô tả kỹ thuật đan và giải thích chi tiết hoa văn trước khi gửi lại.');
        else if (['APPROVED','PUBLISHED','UNPUBLISHED','SUPERSEDED'].includes(status)) {
          await move('APPROVED', users.reviewer.id);
          if (status !== 'APPROVED') {
            await move('PUBLISHED', users.publisher.id);
            await tx.publication.create({ data: { artifactId: id, revisionId: row.id, publishedBy: users.publisher.id, status: status === 'PUBLISHED' ? 'PUBLISHED' : 'UNPUBLISHED', ...(status !== 'PUBLISHED' ? { unpublishedAt: new Date(), unpublishReason: status === 'SUPERSEDED' ? 'Superseded' : 'Tạm gỡ để bổ sung thông tin cho bản giới thiệu mới.' } : {}) } });
            if (status !== 'PUBLISHED') await move(status, users.publisher.id, status === 'UNPUBLISHED' ? 'Tạm gỡ để bổ sung thông tin.' : 'Đã có phiên bản giới thiệu mới.');
          }
        }
        return { id: row.id, version };
      }
      if (sample.oldVersion) await revision(1, 'SUPERSEDED', true);
      if (sample.status) await revision(sample.oldVersion ? 2 : 1, sample.status);
      if (['PUBLISHED','UNPUBLISHED'].includes(sample.status)) await tx.qrCode.create({ data: { artifactId: id, token: randomUUID().replaceAll('-', ''), createdBy: users.publisher.id } });
      await tx.auditEvent.create({ data: { actorType: 'SYSTEM', action: 'DEMO_ARTIFACT_CREATED', resourceType: 'ARTIFACT', resourceId: id, redactedChanges: { demo: true, code: sample.code, initialState: sample.status ?? 'INVENTORY_ONLY' } } });
    });
    added++;
    console.log(`ADDED ${sample.code} | ${sample.status ?? 'INVENTORY_ONLY'} | ${sample.title} | assigned: ${owner.email}`);
  }
  console.log(`Demo ready: ${added} added. Existing records and passwords were preserved.`);
  console.log('Public site: http://localhost:8080/public');
} finally {
  await prisma.$disconnect();
}
