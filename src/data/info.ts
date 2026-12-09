/**
 * 독립 정보 페이지 원고 (신규 디자인 · 원고 초안)
 * - 운영 시간, 요금처럼 자주 바뀌는 수치는 적지 않는다. 공식 채널 확인을 안내한다.
 * - 사실 확인이 필요한 항목은 verify: true로 표시했다. 발표 전 사용자 확인이 필요하다.
 */
export interface Lang {
  h: string;
  p: string[];
  rows?: [string, string][];
}
export interface InfoSection {
  id: string;
  ko: Lang;
  en: Lang;
  verify?: boolean;
}
export interface InfoPage {
  slug: string;
  ko: { title: string; lede: string };
  en: { title: string; lede: string };
  image: { base: string; widths: number[]; w: number; h: number; position: string; alt: string };
  sections: InfoSection[];
}

const panorama = { base: '/images/ch01-panorama', widths: [960, 1440, 2228], w: 2228, h: 705 };
const park = { base: '/images/ch03-park-bright', widths: [960, 1440, 2172], w: 2172, h: 724 };
const tree = { base: '/images/ch05-magic-tree', widths: [960, 1280, 1672], w: 1672, h: 941 };

export const INFO: Record<string, InfoPage> = {
  animals: {
    slug: 'animals',
    ko: { title: '동물 이야기', lede: '동지의 밤에 나타난 호랑이처럼, 에버랜드에는 가까이에서 만날 수 있는 동물들이 살고 있습니다.' },
    en: { title: 'Meet the Animals', lede: 'Like the tiger that appeared on the longest night, many animals live at Everland, close enough to meet.' },
    image: { ...park, position: '78% 40%', alt: '자개빛으로 빛나는 보석나무와 그 아래의 정원' },
    sections: [
      {
        id: 'safari',
        ko: { h: '사파리월드', p: ['차를 타고 호랑이, 사자, 곰 같은 맹수들이 사는 곳을 가까이 지나가는 사파리 투어입니다. 이 이야기 속 수호신 호랑이도 이곳에서 왔습니다.'] },
        en: { h: 'Safari World', p: ['A ride through the home of big animals such as tigers, lions and bears, seen up close from a vehicle. The guardian tiger in this story comes from here.'] },
      },
      {
        id: 'lost-valley',
        ko: { h: '로스트밸리', p: ['물과 땅을 함께 달리는 수륙양용 차량을 타고 기린, 코끼리, 코뿔소 같은 초식동물을 만나는 탐험입니다.'] },
        en: { h: 'Lost Valley', p: ['An expedition in an amphibious vehicle that crosses land and water to meet herbivores such as giraffes, elephants and rhinos.'] },
      },
      {
        id: 'panda',
        ko: { h: '판다월드', p: ['자이언트판다 가족이 살고 있는 공간입니다. 판다가 쉬거나 대나무를 먹는 모습을 유리 너머로 조용히 지켜볼 수 있습니다.'] },
        en: { h: 'Panda World', p: ['Home to a family of giant pandas. Watch them rest or eat bamboo, quietly, from behind the glass.'] },
      },
      {
        id: 'manners',
        ko: {
          h: '동물을 만날 때',
          p: ['동물들이 편안하게 지낼 수 있도록 함께 지켜 주세요.'],
          rows: [
            ['먹이', '정해진 체험이 아니면 먹이를 주지 않습니다.'],
            ['소리', '큰 소리를 내거나 유리를 두드리지 않습니다.'],
            ['사진', '플래시를 끄고 찍어 주세요.'],
          ],
        },
        en: {
          h: 'When You Visit',
          p: ['Help the animals feel at ease.'],
          rows: [
            ['Food', 'Do not feed the animals outside official programs.'],
            ['Noise', 'Keep voices low and do not tap on the glass.'],
            ['Photos', 'Please turn off your flash.'],
          ],
        },
      },
    ],
  },

  attractions: {
    slug: 'attractions',
    ko: { title: '볼거리', lede: '정문에서 시작해 다섯 개의 구역을 지나며, 겨울밤의 에버랜드를 천천히 둘러보세요.' },
    en: { title: 'Things to See', lede: 'Starting at the main gate, wander through five zones of Everland on a winter night.' },
    image: { ...panorama, position: '30% 60%', alt: '금빛 조명이 켜진 성과 롤러코스터, 회전목마가 보이는 에버랜드의 밤 풍경' },
    sections: [
      {
        id: 'global-fair',
        ko: { h: '글로벌 페어', p: ['정문을 지나 처음 만나는 거리입니다. 상점과 식당이 모여 있어 하루의 시작과 끝이 이곳을 지납니다.'] },
        en: { h: 'Global Fair', p: ['The first street past the main gate, lined with shops and restaurants. Every visit begins and ends here.'] },
      },
      {
        id: 'american-adventure',
        ko: { h: '아메리칸 어드벤처', p: ['개척 시대 미국을 떠올리게 하는 구역으로, 속도감 있는 놀이기구들이 모여 있습니다.'] },
        en: { h: 'American Adventure', p: ['A zone inspired by frontier-era America, home to some of the faster rides.'] },
      },
      {
        id: 'magic-land',
        ko: { h: '매직랜드', p: ['동화 속 마을처럼 꾸민 구역입니다. 아이와 함께 타기 좋은 놀이기구가 많습니다.'] },
        en: { h: 'Magic Land', p: ['A storybook village with many rides that children and families can enjoy together.'] },
      },
      {
        id: 'european-adventure',
        ko: { h: '유러피언 어드벤처', p: ['유럽 마을 풍경 속에 나무 롤러코스터 티익스프레스(T Express)가 있는 구역입니다.'] },
        en: { h: 'European Adventure', p: ['European village streets and the wooden roller coaster T Express.'] },
      },
      {
        id: 'zootopia',
        ko: { h: '주토피아', p: ['사파리월드, 로스트밸리, 판다월드처럼 동물을 만나는 공간이 모인 구역입니다. 자세한 내용은 ‘동물 이야기’에서 볼 수 있습니다.'] },
        en: { h: 'Zootopia', p: ['The animal zone, with Safari World, Lost Valley and Panda World. See “Meet the Animals” for more.'] },
      },
    ],
  },

  guide: {
    slug: 'guide',
    ko: { title: '이용안내', lede: '방문 전에 알아 두면 좋은 기본 정보입니다. 운영 시간과 요금은 날짜에 따라 달라지므로 꼭 공식 채널에서 확인해 주세요.' },
    en: { title: 'Park Info', lede: 'The basics to know before you visit. Hours and prices change by date, so please check official channels.' },
    image: { ...tree, position: '40% 30%', alt: '자개 장식으로 빛나는 매직트리' },
    sections: [
      {
        id: 'hours',
        ko: { h: '운영 시간', p: ['운영 시간은 계절과 요일, 행사에 따라 달라집니다. 방문하는 날의 시간을 에버랜드 공식 홈페이지나 앱에서 확인해 주세요.'] },
        en: { h: 'Opening Hours', p: ['Hours vary with the season, the day of the week and special events. Check the hours for your date on the official Everland website or app.'] },
      },
      {
        id: 'tickets',
        ko: { h: '이용권', p: ['이용권의 종류와 요금, 할인 조건은 공식 채널에서 안내합니다. 이 프로토타입에서는 이용권을 판매하지 않습니다.'] },
        en: { h: 'Tickets', p: ['Ticket types, prices and discounts are listed on official channels. This prototype does not sell tickets.'] },
      },
      {
        id: 'facilities',
        verify: true,
        ko: {
          h: '편의 시설',
          p: ['필요한 시설의 위치는 공원 안내도에서 확인할 수 있습니다.'],
          rows: [
            ['대여', '유모차, 휠체어'],
            ['보관', '물품 보관함'],
            ['돌봄', '수유실, 의무실'],
          ],
        },
        en: {
          h: 'Facilities',
          p: ['Find each facility on the park map.'],
          rows: [
            ['Rental', 'Strollers, wheelchairs'],
            ['Storage', 'Lockers'],
            ['Care', 'Nursing rooms, first aid'],
          ],
        },
      },
      {
        id: 'rules',
        ko: {
          h: '함께 지킬 일',
          p: ['놀이기구마다 키와 나이 기준이 다릅니다. 탑승 전 안내를 확인하고, 직원의 안내를 따라 주세요. 동물에게 먹이를 주지 말아 주세요.'],
        },
        en: {
          h: 'Park Rules',
          p: ['Each ride has its own height and age limits. Check before you ride and follow staff instructions. Please do not feed the animals.'],
        },
      },
    ],
  },

  directions: {
    slug: 'directions',
    ko: { title: '오시는 길', lede: '경기도 용인의 에버랜드까지 오는 방법입니다.' },
    en: { title: 'Getting Here', lede: 'How to reach Everland in Yongin, Gyeonggi-do.' },
    image: { ...panorama, position: '96% 70%', alt: '에버랜드 정문과 다리 위를 지나는 기차' },
    sections: [
      {
        id: 'address',
        ko: { h: '주소', p: [], rows: [['주소', '경기도 용인시 처인구 포곡읍 에버랜드로 199']] },
        en: { h: 'Address', p: [], rows: [['Address', '199 Everland-ro, Pogok-eup, Cheoin-gu, Yongin-si, Gyeonggi-do, Korea']] },
      },
      {
        id: 'rail',
        verify: true,
        ko: { h: '전철', p: ['용인경전철 에버라인 ‘전대·에버랜드역’에서 내려 에버랜드행 셔틀버스로 갈아탑니다.'] },
        en: { h: 'By Rail', p: ['Take the Yongin EverLine to Jeondae·Everland Station, then transfer to the shuttle bus to Everland.'] },
      },
      {
        id: 'bus',
        verify: true,
        ko: { h: '버스', p: ['서울 강남역 등에서 에버랜드로 가는 광역버스(예: 5002번)가 운행합니다. 노선과 시간은 방문 전에 확인해 주세요.'] },
        en: { h: 'By Bus', p: ['Express buses (for example, No. 5002) run to Everland from places such as Gangnam Station in Seoul. Check routes and times before you go.'] },
      },
      {
        id: 'car',
        ko: { h: '자가용', p: ['영동고속도로 마성IC에서 나와 에버랜드 방면으로 이동합니다. 주차 요금과 주차장 위치는 공식 채널에서 확인해 주세요.'] },
        en: { h: 'By Car', p: ['Leave the Yeongdong Expressway at Maseong IC and follow the signs to Everland. Check parking fees and lots on official channels.'] },
      },
    ],
  },
};
