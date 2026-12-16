export interface NavItem {
  href: string;
  ko: string;
  en: string;
}

/**
 * 상단 메뉴 (2026-12-17 수정 요청 2절: 두 항목만).
 * 동물 이야기·볼거리·이용안내 페이지는 지우지 않았지만 메뉴에서는 뺐다.
 */
export const NAV: NavItem[] = [
  { href: '/', ko: '동지의 밤', en: 'Dongji Night' },
  { href: '/directions/', ko: '오시는 길', en: 'Directions' },
];

/**
 * 햄버거(전체 메뉴) 시트 (2026-12-18 최종 수정 3절): 상단 두 항목 + 독립 정보 페이지 '한국의 동지 풍습'.
 * 동지 풍습 설명은 메인 체험 과정에서 빼서 이 페이지로 옮겼다.
 */
export const SHEET_NAV: NavItem[] = [
  NAV[0],
  { href: '/traditions/', ko: '한국의 동지 풍습', en: 'Dongji Traditions' },
  NAV[1],
];

export const DISCLAIMER = {
  ko: '이 웹사이트는 대학 브랜디드 콘텐츠 수업의 기말 프로젝트로 만든 학업 목적의 비공식 브랜드 경험 프로토타입입니다. 에버랜드의 공식 웹사이트가 아니며, 운영 정보는 방문 전 에버랜드 공식 채널에서 확인해 주세요.',
  en: 'This is an unofficial brand-experience prototype made for a university branded-content course. It is not the official Everland website. Please check official Everland channels for current visitor information.',
};
