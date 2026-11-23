import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Client } from 'minio';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { validateResource } from '../dist/content/resource-validation.js';

const prisma = new PrismaClient();
const storage = new Client({
  endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
  port: Number(process.env.MINIO_PORT ?? 9000),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY ?? 'museum-minio',
  secretKey: process.env.MINIO_SECRET_KEY ?? 'museum-minio-password',
});
const bucket = process.env.MINIO_BUCKET ?? 'museum-assets';
const commonsApi = 'https://commons.wikimedia.org/w/api.php';
const userAgent = 'MuseumDigitalCMS/1.0 (local sample-data seed)';
const publicationReason = 'Bản ghi mẫu lịch sử quân sự Việt Nam; thông tin hiện vật cần đối chiếu hồ sơ bảo tàng.';

const records = [
  {
    code: 'VN-MIL-101',
    name: 'Dải đạn 12,7 mm tại Điện Biên Phủ',
    english: '12.7 mm ammunition belt at Dien Bien Phu',
    type: 'Trang bị quân sự',
    period: 'Kháng chiến chống Pháp',
    from: 1946,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Belt of French 12.7 mm Ammunition - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159150466).jpg',
    description: 'Ảnh tham khảo dải đạn được trưng bày tại Bảo tàng Chiến thắng Điện Biên Phủ. Hồ sơ mẫu minh họa cách ghi nhận trang bị quân sự; không xác định đơn vị sử dụng hay số kiểm kê.',
    descriptionEn: 'Reference photo of an ammunition belt displayed at the Dien Bien Phu Victory Museum. This sample record demonstrates military-equipment cataloguing and does not identify a unit or accession number.',
  },
  {
    code: 'VN-MIL-102',
    name: 'Ảnh trưng bày trận đánh qua cầu Mường Thanh',
    english: 'Exhibition photo of the Muong Thanh Bridge battle',
    type: 'Tư liệu ảnh',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Contemporary Photo of Vietnminh Storming across Muong Thanh Bridge (1954) - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159225792).jpg',
    description: 'Ảnh chụp tư liệu được trưng bày tại Bảo tàng Chiến thắng Điện Biên Phủ, gắn với trận đánh qua cầu Mường Thanh năm 1954. Tệp ảnh là ảnh chụp hiện vật trưng bày, không phải bản gốc của ảnh lịch sử.',
    descriptionEn: 'A historical photograph displayed at the Dien Bien Phu Victory Museum, associated with the 1954 battle at Muong Thanh Bridge. The asset is a photo of the display, not the original historical print.',
  },
  {
    code: 'VN-MIL-103',
    name: 'Hòm đạn trưng bày tại Điện Biên Phủ',
    english: 'Ammunition cases displayed at Dien Bien Phu',
    type: 'Trang bị quân sự',
    period: 'Kháng chiến chống Pháp',
    from: 1946,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Detail of Ammunition Cases - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159149021).jpg',
    description: 'Ảnh chi tiết các hòm đạn tại Bảo tàng Chiến thắng Điện Biên Phủ. Chất liệu, niên đại chính xác và nguồn gốc hiện vật cần được xác minh với hồ sơ của bảo tàng.',
    descriptionEn: 'Detail photo of ammunition cases at the Dien Bien Phu Victory Museum. Their exact material, date and provenance should be verified against the museum record.',
  },
  {
    code: 'VN-MIL-104',
    name: 'Mô hình công sự phòng ngự Điện Biên Phủ',
    english: 'Dien Bien Phu defensive-position diorama',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Detail of Diorama of French Defensive Emplacement - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159223847).jpg',
    description: 'Ảnh một phần mô hình công sự phòng ngự tại Bảo tàng Chiến thắng Điện Biên Phủ. Đây là mô hình trưng bày, không phải ảnh chụp hiện trường năm 1954.',
    descriptionEn: 'A detail of a defensive-position diorama at the Dien Bien Phu Victory Museum. It is an exhibit model, not a photograph of the 1954 battlefield.',
  },
  {
    code: 'VN-MIL-105',
    name: 'Diorama chiến sĩ tại Điện Biên Phủ',
    english: 'Soldier diorama at Dien Bien Phu',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of French Soldier - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159233362).jpg',
    description: 'Ảnh mô hình người lính trong không gian trưng bày về Điện Biên Phủ. Bản ghi được dùng để thử ảnh, chú thích và quy trình xuất bản; không nhận diện một cá nhân lịch sử cụ thể.',
    descriptionEn: 'Photo of a soldier figure in the Dien Bien Phu exhibition. This sample record tests media, captions and publishing and does not identify a specific historical person.',
  },
  {
    code: 'VN-MIL-106',
    name: 'Diorama Bộ chỉ huy chiến dịch Điện Biên Phủ',
    english: 'Dien Bien Phu campaign command diorama',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of Ho Chi Minh and Vo Nguyen Giap - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159219597).jpg',
    description: 'Ảnh mô hình trưng bày Chủ tịch Hồ Chí Minh và Đại tướng Võ Nguyên Giáp tại Bảo tàng Chiến thắng Điện Biên Phủ. Ảnh thể hiện mô hình, không phải ảnh tư liệu về một cuộc họp cụ thể.',
    descriptionEn: 'Photo of an exhibit diorama depicting Ho Chi Minh and General Vo Nguyen Giap at the Dien Bien Phu Victory Museum. It is a model, not an archival photograph of a particular meeting.',
  },
  {
    code: 'VN-MIL-107',
    name: 'Diorama hậu phương hỗ trợ chiến dịch',
    english: 'Civilian support for the campaign diorama',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of Peasants Assisting Struggle - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159219187).jpg',
    description: 'Mô hình trưng bày về sự tham gia của người dân trong kháng chiến. Bản ghi nhấn mạnh vai trò hậu phương và cần được bổ sung nguồn tư liệu chuyên môn nếu dùng cho nội dung triển lãm chính thức.',
    descriptionEn: 'An exhibit model about civilian participation in the resistance. The record highlights the home-front contribution and should be supplemented with specialist sources before formal exhibition use.',
  },
  {
    code: 'VN-MIL-108',
    name: 'Diorama vận chuyển lương thực, vật tư',
    english: 'Supplies transport diorama',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of Peasants Bearing Supplies - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159218732).jpg',
    description: 'Ảnh mô hình người dân vận chuyển hàng tiếp tế trong chiến dịch Điện Biên Phủ. Các con số về khối lượng, tuyến đường hoặc cá nhân cụ thể không được suy diễn từ ảnh.',
    descriptionEn: 'Photo of a diorama showing civilians carrying supplies during the Dien Bien Phu campaign. Specific quantities, routes and individuals are not inferred from the image.',
  },
  {
    code: 'VN-MIL-109',
    name: 'Diorama lá cờ chiến thắng',
    english: 'Victory-flag diorama',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of Soldiers with Battle Flag - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159232817).jpg',
    description: 'Ảnh mô hình các chiến sĩ cùng lá cờ trong không gian trưng bày về chiến thắng Điện Biên Phủ. Đây là hình ảnh mô hình, không khẳng định lá cờ trong ảnh là hiện vật gốc.',
    descriptionEn: 'Photo of a soldier-and-flag diorama in the Dien Bien Phu victory exhibition. It is a model and does not claim that the depicted flag is an original artifact.',
  },
  {
    code: 'VN-MIL-110',
    name: 'Diorama hỏa lực bộ binh tại Điện Biên Phủ',
    english: 'Infantry-firepower diorama at Dien Bien Phu',
    type: 'Mô hình trưng bày',
    period: 'Kháng chiến chống Pháp',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Diorama of Soldiers with Machine Gun - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159232267).jpg',
    description: 'Ảnh mô hình trưng bày có súng máy trong bối cảnh chiến dịch Điện Biên Phủ. Bản ghi chỉ phục vụ giới thiệu lịch sử và không phải hướng dẫn sử dụng vũ khí.',
    descriptionEn: 'Photo of a machine-gun diorama in the Dien Bien Phu campaign exhibition. This is historical context, not a guide to operating a weapon.',
  },
  {
    code: 'VN-MIL-111',
    name: 'Tượng Đại tướng Võ Nguyên Giáp tại Điện Biên Phủ',
    english: 'Statue of General Vo Nguyen Giap at Dien Bien Phu',
    type: 'Tượng và phù điêu',
    period: 'Việt Nam hiện đại',
    from: 1954,
    to: 1954,
    event: 'Chiến dịch Điện Biên Phủ',
    file: 'File:Sculpture of Gen. Vo Nguyen Giap - Dien Bien Phu Victory Museum - Dien Bien Phu - Vietnam (48159211597).jpg',
    description: 'Ảnh tượng Đại tướng Võ Nguyên Giáp tại Bảo tàng Chiến thắng Điện Biên Phủ. Ngày tạo tác và thông tin về tác giả cần được xác nhận từ đơn vị lưu giữ.',
    descriptionEn: 'Photo of a statue of General Vo Nguyen Giap at the Dien Bien Phu Victory Museum. Its creation date and artist should be confirmed with the holding institution.',
  },
  {
    code: 'VN-MIL-112',
    name: 'Máy bay MiG-21 trưng bày tại bảo tàng',
    english: 'MiG-21 on display at the museum',
    type: 'Phương tiện hàng không',
    period: 'Kháng chiến chống Mỹ',
    from: 1954,
    to: 1975,
    event: 'Phòng không trong kháng chiến chống Mỹ',
    file: 'File:MiG-21 Display - Vietnam Military History Museum - Hanoi - Vietnam (48072153141).jpg',
    video: 'https://www.youtube.com/watch?v=KqXNuFrAX_c',
    description: 'Ảnh máy bay MiG-21 trong khu trưng bày của Bảo tàng Lịch sử Quân sự Việt Nam. Kèm video tham quan bảo tàng của Thông tấn xã Việt Nam; video được nhúng từ YouTube, không sao chép tệp.',
    descriptionEn: 'Photo of a MiG-21 display at the Vietnam Military History Museum. Includes a museum-tour video from Vietnam News Agency, embedded from YouTube rather than copied.',
  },
  {
    code: 'VN-MIL-113',
    name: 'Máy bay cường kích tại Bảo tàng Lịch sử Quân sự',
    english: 'Attack aircraft at the Vietnam Military History Museum',
    type: 'Phương tiện hàng không',
    period: 'Kháng chiến chống Mỹ',
    from: 1954,
    to: 1975,
    event: 'Lịch sử hàng không quân sự',
    file: 'File:ARMY MUSEUM HANOI VIETNAM FEB 2012 (6827846146).jpg',
    description: 'Ảnh tư liệu của khu trưng bày máy bay tại Bảo tàng Lịch sử Quân sự Việt Nam; trang nguồn ghi nhận các máy bay Douglas A-1 và UH-1. Cần xác minh số hiệu của từng hiện vật trước khi lập hồ sơ kiểm kê.',
    descriptionEn: 'Reference photo of aircraft displays at the Vietnam Military History Museum; the source page categorizes Douglas A-1 and UH-1 aircraft. Individual serial numbers require verification.',
  },
  {
    code: 'VN-MIL-114',
    name: 'Mảnh vỡ B-52 tại Bảo tàng Lịch sử Quân sự',
    english: 'B-52 wreckage at the Vietnam Military History Museum',
    type: 'Di vật chiến tranh',
    period: 'Kháng chiến chống Mỹ',
    from: 1972,
    to: 1972,
    event: 'Chiến dịch phòng không cuối năm 1972',
    file: 'File:ARMY MUSEUM HANOI VIETNAM FEB 2012 (7012013749).jpg',
    description: 'Ảnh khu trưng bày có mảnh vỡ B-52 tại Bảo tàng Lịch sử Quân sự Việt Nam. Hồ sơ mẫu không khẳng định bộ phận, địa điểm rơi hay số hiệu máy bay nếu chưa có tài liệu xác nhận.',
    descriptionEn: 'Photo of B-52 wreckage displayed at the Vietnam Military History Museum. The sample record does not assert a specific part, crash location or aircraft number without supporting documentation.',
  },
  {
    code: 'VN-MIL-115',
    name: 'Xe đạp thồ tại Bảo tàng Lịch sử Quân sự',
    english: 'Transport bicycle at the Vietnam Military History Museum',
    type: 'Phương tiện hậu cần',
    period: 'Kháng chiến chống Pháp',
    from: 1946,
    to: 1954,
    event: 'Hậu cần chiến dịch Điện Biên Phủ',
    file: 'File:Vietnam Military History Museum in 2014 A 23.jpg',
    description: 'Ảnh trong bộ sưu tập của Bảo tàng Lịch sử Quân sự Việt Nam được Commons phân loại là xe đạp thồ/quân dụng. Tải trọng và lịch sử sử dụng của chiếc xe trong ảnh chưa được xác minh.',
    descriptionEn: 'A Vietnam Military History Museum collection photo categorized on Commons as a military freight bicycle. The pictured bicycle’s load capacity and service history are unverified.',
  },
  {
    code: 'VN-MIL-116',
    name: 'Trang bị quân sự thời kháng chiến chống Pháp',
    english: 'Military equipment from the First Indochina War period',
    type: 'Trang bị quân sự',
    period: 'Kháng chiến chống Pháp',
    from: 1946,
    to: 1954,
    event: 'Chiến tranh Đông Dương lần thứ nhất',
    file: 'File:Vietnam Military History Museum in 2014 A 24.jpg',
    description: 'Ảnh trang bị trong bộ sưu tập Bảo tàng Lịch sử Quân sự Việt Nam; nguồn Commons xếp ảnh vào nhóm trang bị thời Chiến tranh Đông Dương lần thứ nhất. Tên, công năng và niên đại chính xác cần đối chiếu hồ sơ bảo tàng.',
    descriptionEn: 'Photo of equipment in the Vietnam Military History Museum collection, categorized by Commons under First Indochina War equipment. Exact object name, function and date need museum verification.',
  },
  {
    code: 'VN-MIL-117',
    name: 'Xe tăng M48 Patton thu được năm 1975',
    english: 'M48 Patton tank captured in 1975',
    type: 'Phương tiện mặt đất',
    period: 'Việt Nam hiện đại',
    from: 1975,
    to: 1975,
    event: 'Kết thúc chiến tranh năm 1975',
    file: 'File:004 USA M-48 Patton main battle tank captured 060175.jpg',
    description: 'Ảnh xe tăng M48 trong bộ sưu tập Bảo tàng Lịch sử Quân sự Việt Nam; trang Commons ghi nhận đây là xe tăng Mỹ bị thu giữ. Số hiệu và lịch sử riêng của chiếc xe cần được xác minh từ nguồn bảo tàng.',
    descriptionEn: 'Photo of an M48 tank in the Vietnam Military History Museum collection; the Commons page identifies it as a captured U.S. tank. The vehicle’s individual number and provenance require museum confirmation.',
  },
  {
    code: 'VN-MIL-118',
    name: 'Xe tăng T-34 và T-54B trong sự kiện 30/4/1975',
    english: 'T-34 and T-54B tanks in the 30 April 1975 events',
    type: 'Phương tiện mặt đất',
    period: 'Việt Nam hiện đại',
    from: 1975,
    to: 1975,
    event: 'Sự kiện 30 tháng 4 năm 1975',
    file: 'File:250 T-34 and 985 T-54B used to capture the South Vietnam HQ.jpg',
    description: 'Ảnh hai xe tăng được trang Commons gắn với sự kiện tiến vào cơ quan đầu não tại Sài Gòn ngày 30/4/1975. Nội dung mẫu giữ nguyên cách mô tả từ nguồn ảnh; thông tin kiểm kê cần đối chiếu với bảo tàng.',
    descriptionEn: 'Photo of two tanks described by the Commons source in connection with the 30 April 1975 events in Saigon. The sample follows the source caption; accession details should be checked with the museum.',
  },
  {
    code: 'VN-MIL-119',
    name: 'Xe tăng lội nước PT-76 số hiệu 555',
    english: 'PT-76 amphibious tank No. 555',
    type: 'Phương tiện mặt đất',
    period: 'Kháng chiến chống Mỹ',
    from: 1954,
    to: 1975,
    event: 'Lịch sử xe tăng trong kháng chiến chống Mỹ',
    file: 'File:555 PT-76 tank.jpg',
    description: 'Ảnh xe tăng PT-76 số hiệu 555 trong bộ sưu tập quân sự Việt Nam. Mô tả mẫu chỉ ghi nhận định danh theo trang nguồn; lịch sử hoạt động và tình trạng hiện vật cần được xác minh.',
    descriptionEn: 'Photo of PT-76 tank No. 555 in a Vietnamese military collection. This sample uses the source-page identification; its service history and current condition are unverified.',
  },
  {
    code: 'VN-MIL-120',
    name: 'Xe tăng T-54B số hiệu 843',
    english: 'T-54B tank No. 843',
    type: 'Phương tiện mặt đất',
    period: 'Việt Nam hiện đại',
    from: 1975,
    to: 1975,
    event: 'Sự kiện 30 tháng 4 năm 1975',
    file: 'File:843 T-54B tank - one of two that breached the Independence Palace 30th April 1975.jpg',
    description: 'Ảnh xe tăng T-54B số hiệu 843, được trang nguồn gắn với sự kiện tại Dinh Độc Lập ngày 30/4/1975. Bản ghi mẫu không thay thế hồ sơ hiện vật và cần được đối chiếu trước khi dùng cho trưng bày chính thức.',
    descriptionEn: 'Photo of T-54B tank No. 843, associated by the source page with the 30 April 1975 events at Independence Palace. This sample is not an accession record and should be verified before formal exhibition use.',
  },
];

const artifactSeedText = await readFile(
  new URL('./data/vietnam_military_artifacts_seed.json', import.meta.url),
  'utf8',
);
const artifactSeed = JSON.parse(artifactSeedText);
const categoryNames = new Map(artifactSeed.categories.map((item) => [item.slug, item.name]));
const eraNames = new Map(artifactSeed.eras.map((item) => [item.slug, item.name]));
const eraRanges = {
  'co-dai-trung-dai': [-600, 1800],
  'khang-chien-chong-phap': [1945, 1954],
  'khang-chien-chong-my': [1954, 1975],
};

const artifactSeedRecords = artifactSeed.artifacts.map((item) => {
  const [from, to] = eraRanges[item.era_slug] ?? [1945, 1975];
  return {
    code: item.code,
    name: item.name,
    english: item.name,
    type: categoryNames.get(item.category_slug) ?? item.category_slug,
    period: eraNames.get(item.era_slug) ?? item.era_slug,
    from,
    to,
    event: item.year_or_period,
    illustration: true,
    description: `${item.summary}\n\n${item.historical_story}\n\nNguồn dữ liệu: ${item.origin}. Vị trí tham khảo: ${item.current_location}.`,
    descriptionEn: `${item.summary} Historical museum demo record. Verify all specifications, provenance and media against the holding institution before formal publication.`,
    structured: {
      origin: item.origin,
      yearOrPeriod: item.year_or_period,
      isNationalTreasure: item.is_national_treasure,
      currentLocation: item.current_location,
      coordinates: item.coordinates,
      specifications: item.specifications,
      hotspots: item.hotspots,
      mediaPaths: item.media,
    },
  };
});
records.push(...artifactSeedRecords);

function stripHtml(value = '') {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchCommonsImage(fileTitle) {
  const query = new URLSearchParams({
    action: 'query',
    titles: fileTitle,
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: '1280',
    format: 'json',
  });
  const response = await fetch(`${commonsApi}?${query}`, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Wikimedia Commons metadata request failed (${response.status}): ${fileTitle}`);
  const result = await response.json();
  const page = Object.values(result.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  if (!info || !['image/jpeg', 'image/png'].includes(info.mime) || !info.thumburl || !info.descriptionurl) {
    throw new Error(`Wikimedia Commons file is missing or is not a JPG/PNG image: ${fileTitle}`);
  }

  const metadata = info.extmetadata ?? {};
  const licenseName = stripHtml(metadata.LicenseShortName?.value ?? '');
  const licenseUrl = stripHtml(metadata.LicenseUrl?.value ?? '');
  if (
    !/^(?:CC0|Public domain|CC BY(?:-SA)?\s+\d+(?:\.\d+)?)$/i.test(licenseName) ||
    (licenseName !== 'CC0' && licenseName !== 'Public domain' && !licenseUrl)
  ) {
    throw new Error(`Unsupported or unverified image license "${licenseName}" for ${fileTitle}`);
  }

  const imageResponse = await fetch(info.thumburl, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(30000),
  });
  if (!imageResponse.ok) throw new Error(`Wikimedia Commons image download failed (${imageResponse.status}): ${fileTitle}`);
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new Error(`Image is empty or exceeds 10 MB: ${fileTitle}`);
  const checksum = createHash('sha256').update(bytes).digest('hex');
  const validated = await validateResource(bytes, {
    size: BigInt(bytes.length),
    checksum,
    mime: info.mime,
  });

  const artist = stripHtml(metadata.Artist?.value ?? '');
  const credit = `${artist || 'Artist not listed'} — Wikimedia Commons, ${fileTitle}`;
  const license = licenseUrl ? `${licenseName} (${licenseUrl})` : licenseName;
  return {
    bytes: validated.bytes,
    mime: validated.mime,
    checksum: createHash('sha256').update(validated.bytes).digest('hex'),
    sourceUrl: info.descriptionurl,
    credit,
    license,
    title: fileTitle.replace(/^File:/, ''),
  };
}

async function fetchVideoMetadata(url) {
  const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`YouTube video is unavailable for embedding (${response.status}): ${url}`);
  const metadata = await response.json();
  if (typeof metadata.title !== 'string' || typeof metadata.author_name !== 'string') {
    throw new Error(`YouTube returned incomplete embed metadata: ${url}`);
  }
  return metadata;
}

async function main() {
  const [admin, editor, reviewer, publisher] = await Promise.all([
    prisma.user.findFirst({
      where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { code: 'ADMIN' } } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.user.findFirst({ where: { email: 'editor@museum.demo.test', status: 'ACTIVE', deletedAt: null } }),
    prisma.user.findFirst({ where: { email: 'reviewer@museum.demo.test', status: 'ACTIVE', deletedAt: null } }),
    prisma.user.findFirst({ where: { email: 'publisher@museum.demo.test', status: 'ACTIVE', deletedAt: null } }),
  ]);
  if (!admin || !editor || !reviewer || !publisher) {
    throw new Error('Run db:seed and db:seed:demo before db:seed:military-media.');
  }
  if (!await storage.bucketExists(bucket)) await storage.makeBucket(bucket);

  const existing = await prisma.artifact.findMany({
    where: { accessionNumber: { in: records.map((record) => record.code) } },
    select: { accessionNumber: true },
  });
  const existingCodes = new Set(existing.map((record) => record.accessionNumber));
  const pending = records.filter((record) => !existingCodes.has(record.code));
  if (!pending.length) {
    console.log('Military media demo already exists; no records changed.');
    return;
  }

  const preparedRecords = [];
  for (const record of pending) {
    let image;
    if (record.illustration) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="bg"><stop stop-color="#f1eadb"/><stop offset="1" stop-color="#b8b09a"/></linearGradient></defs><rect width="1200" height="800" fill="url(#bg)"/><rect x="30" y="30" width="1140" height="740" rx="18" fill="none" stroke="#fff" opacity=".7"/><ellipse cx="600" cy="650" rx="310" ry="45" fill="#4e4a3e" opacity=".18"/><path d="M310 570h580l-70-120H380z" fill="#4b5547" stroke="#252f28" stroke-width="16"/><circle cx="420" cy="590" r="75" fill="#252f28"/><circle cx="780" cy="590" r="75" fill="#252f28"/><path d="M430 450l120-210h240l80 210" fill="#65705d" stroke="#252f28" stroke-width="18"/><path d="M540 330h360" stroke="#252f28" stroke-width="24"/><text x="60" y="90" font-family="sans-serif" font-size="28" fill="#3d4638">${record.code}</text><text x="60" y="130" font-family="sans-serif" font-size="38" font-weight="bold" fill="#1d2a34">${record.name}</text><text x="60" y="730" font-family="sans-serif" font-size="18" fill="#5a5549">HÌNH MINH HỌA DEMO – KHÔNG PHẢI TÀI LIỆU LỊCH SỬ ĐÃ XÁC THỰC</text></svg>`;
      const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
      const checksum = createHash('sha256').update(bytes).digest('hex');
      image = {
        bytes,
        mime: 'image/png',
        checksum,
        sourceUrl: 'Museum Digital CMS demo asset',
        credit: 'Museum Digital CMS — tranh minh họa tự tạo',
        license: 'Nội bộ demo',
        title: `${record.code}-${record.name}`,
      };
    } else {
      console.log(`Verifying open image source for ${record.code}...`);
      image = await fetchCommonsImage(record.file);
    }
    const media = [{
      ...image,
      kind: 'IMAGE',
      name: `${record.code}.${image.mime === 'image/png' ? 'png' : 'jpg'}`,
      description: 'Ảnh tham khảo; nội dung, tác giả và giấy phép được ghi tại nguồn Commons.',
    }];
    const video = record.video ? await fetchVideoMetadata(record.video) : undefined;
    if (video) {
      media.push({
        kind: 'VIDEO',
        name: `youtube-${record.video.split('v=')[1]}`,
        description: `Video nhúng từ kênh YouTube ${video.author_name}; quyền nội dung thuộc chủ kênh.`,
        credit: video.author_name,
        license: 'YouTube embed; quyền nội dung thuộc chủ sở hữu kênh.',
        sourceUrl: record.video,
        externalUrl: record.video,
        title: video.title,
      });
    }
    preparedRecords.push({ record, media });
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  let added = 0;
  for (const { record, media } of preparedRecords) {
    const artifactId = randomUUID();
    const preparedMedia = [];
    for (const file of media) {
      const id = randomUUID();
      const objectKey = file.externalUrl ? `external/youtube/${id}` : `military-open/${artifactId}/${id}`;
      if (!file.externalUrl) {
        await storage.putObject(bucket, objectKey, file.bytes, file.bytes.length, {
          'Content-Type': file.mime,
        });
      }
      preparedMedia.push({
        id,
        objectKey,
        originalName: file.name,
        byteSize: file.externalUrl ? 0n : BigInt(file.bytes.length),
        checksumSha256: file.checksum ?? '',
        declaredMime: file.externalUrl ? 'video/youtube' : file.mime,
        detectedMime: file.externalUrl ? 'video/youtube' : file.mime,
        kind: file.kind,
        title: file.title ?? file.name,
        description: file.description,
        credit: file.credit,
        license: file.license,
        sourceUrl: file.sourceUrl,
        externalUrl: file.externalUrl,
        bytes: file.bytes,
      });
    }

    const metadata = {
      artifactType: record.type,
      period: record.period,
      yearFrom: record.from,
      yearTo: record.to,
      event: record.event,
      location: record.structured?.currentLocation ?? (record.event.includes('Điện Biên') ? 'Điện Biên' : 'Việt Nam'),
      material: record.structured?.specifications?.material ?? 'Chưa xác định',
      dimensions: record.structured?.specifications?.length ?? record.structured?.specifications?.diameter ?? 'Chưa xác định',
      provenance: record.structured?.origin ?? 'Bản ghi mẫu; đối chiếu hồ sơ hiện vật của bảo tàng trước khi sử dụng chính thức.',
      ...(record.structured ?? {}),
    };

    try {
      await prisma.$transaction(async (tx) => {
        await tx.artifact.create({
          data: {
            id: artifactId,
            accessionNumber: record.code,
            createdBy: editor.id,
            assignedTo: editor.id,
            metadata,
            translations: {
              create: [
                {
                  locale: 'vi',
                  title: record.name,
                  descriptionText: record.description,
                  descriptionRich: { type: 'doc', content: [] },
                },
                {
                  locale: 'en',
                  title: record.english,
                  descriptionText: record.descriptionEn,
                  descriptionRich: { type: 'doc', content: [] },
                },
              ],
            },
          },
        });

        for (const file of preparedMedia) {
          await tx.mediaFile.create({
            data: {
              id: file.id,
              artifactId,
              uploadedBy: editor.id,
              objectKey: file.objectKey,
              originalName: file.originalName,
              declaredMime: file.declaredMime,
              detectedMime: file.detectedMime,
              byteSize: file.byteSize,
              checksumSha256: file.checksumSha256,
              status: 'READY',
              kind: file.kind,
              title: file.title,
              description: file.description,
              credit: file.credit,
              license: file.license,
              sourceUrl: file.sourceUrl,
              externalUrl: file.externalUrl,
              finalizedAt: new Date(),
            },
          });
        }

        for (const locale of ['vi', 'en']) {
          const title = locale === 'vi' ? record.name : record.english;
          const description = locale === 'vi' ? record.description : record.descriptionEn;
          const revision = await tx.artifactRevision.create({
            data: {
              artifactId,
              locale,
              revisionNumber: 1,
              title,
              publicName: title,
              descriptionText: description,
              artifactType: record.type,
              metadata,
              createdBy: editor.id,
              media: {
                create: preparedMedia.map((file, displayOrder) => ({
                  mediaId: file.id,
                  displayOrder,
                  caption: file.description,
                  altText: `${title} — ${file.title}`,
                })),
              },
            },
          });

          const stages = [
            { status: 'DRAFT', actorId: editor.id },
            { status: 'PENDING', actorId: editor.id },
            { status: 'APPROVED', actorId: reviewer.id },
            { status: 'PUBLISHED', actorId: publisher.id },
          ];
          for (let index = 0; index < stages.length; index += 1) {
            await tx.workflowEvent.create({
              data: {
                revisionId: revision.id,
                fromStatus: stages[index - 1]?.status ?? null,
                toStatus: stages[index].status,
                actorId: stages[index].actorId,
                reason: publicationReason,
              },
            });
          }
          await tx.artifactRevision.update({
            where: { id: revision.id },
            data: { status: 'PUBLISHED', version: stages.length },
          });
          await tx.publication.create({
            data: {
              artifactId,
              revisionId: revision.id,
              locale,
              publishedBy: publisher.id,
            },
          });
        }

        await tx.qrCode.create({
          data: {
            artifactId,
            token: randomUUID().replaceAll('-', ''),
            createdBy: publisher.id,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorType: 'SYSTEM',
            action: 'MILITARY_MEDIA_DEMO_CREATED',
            resourceType: 'ARTIFACT',
            resourceId: artifactId,
            redactedChanges: { code: record.code, source: record.illustration ? 'Museum demo artwork' : 'Wikimedia Commons' },
          },
        });
      });
    } catch (error) {
      const uploaded = preparedMedia.filter((file) => !file.externalUrl);
      const cleanup = await Promise.allSettled(
        uploaded.map((file) => storage.removeObject(bucket, file.objectKey)),
      );
      cleanup.forEach((result, index) => {
        if (result.status === 'rejected') {
          console.error(`Could not clean up ${uploaded[index].objectKey}:`, result.reason);
        }
      });
      throw error;
    }

    added += 1;
    console.log(`ADDED ${record.code}: ${record.name}`);
  }

  console.log(`Military media demo ready: ${added} records added; existing records preserved.`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
