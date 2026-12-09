export interface NavItem {
  href: string;
  ko: string;
  en: string;
}

/** Figma 프레임 1의 메뉴 4개. 영문 "Getting Her"는 오타로 보고 "Getting Here"로 고쳤다. */
export const NAV: NavItem[] = [
  { href: '/animals/', ko: '동물 이야기', en: 'Meet the Animals' },
  { href: '/attractions/', ko: '볼거리', en: 'Things to See' },
  { href: '/guide/', ko: '이용안내', en: 'Park Info' },
  { href: '/directions/', ko: '오시는 길', en: 'Getting Here' },
];

export const DISCLAIMER = {
  ko: '이 웹사이트는 대학 브랜디드 콘텐츠 수업의 기말 프로젝트로 만든 학업 목적의 비공식 브랜드 경험 프로토타입입니다. 에버랜드의 공식 웹사이트가 아니며, 운영 정보는 방문 전 에버랜드 공식 채널에서 확인해 주세요.',
  en: 'This is an unofficial brand-experience prototype made for a university branded-content course. It is not the official Everland website. Please check official Everland channels for current visitor information.',
};
