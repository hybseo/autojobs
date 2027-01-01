/*
 * 사람이 공고를 직접 열어 보고 정한 근무지 (2027-01-01 대표님)
 * =====================================================================
 * 회사가 근무지 칸에 적은 곳과 본문이 서로 다른 공고입니다. 어느 쪽이 맞는지 규칙으로는 알 수 없어
 * 대표님이 공고를 하나씩 보고 정했습니다. 하루 두 번 수집이 근무지 칸을 다시 가져와도 여기 적은 것이
 * 먼저입니다 (src/place.js placeOf). 공고 번호로만 맞추므로 공고가 내려가면 저절로 쓰이지 않습니다.
 *
 *   place  화면·지역 필터·알림 조건에 쓰는 근무지. 여러 곳이면 「·」로 잇고 「 복수 지역」을 붙입니다.
 *   words  검색으로도 찾을 수 있게 할 동네 이름
 */
export const PLACE_FIXED = {
  'greeting-auton-238827': { place: '경북 칠곡', words: '칠곡 왜관' },
  'greeting-auton-238615': { place: '충북 충주', words: '충주' },
  'greeting-kbds-246019': { place: '경기 김포', words: '김포' },
  'cnccosmetic-T26-0112': { place: '서울', words: '강남구 강남 청담' },
  'greenhouse-toss-8101130003': { place: '경기 안산', words: '안산 원곡동 원곡' },
  'greenhouse-toss-7627894003': { place: '경기 고양', words: '고양 일산' },
  'greenhouse-toss-7342236003': { place: '경기 평촌·경기 김포·서울 논현 복수 지역', words: '안양 평촌 김포 논현' },
  'greenhouse-coupang-8516997': { place: '경남 창원', words: '창원 진해구 진해' },
  'workday-danaher-Field-Service-Engineer_R1323601': { place: '인천', words: '송도' },
  'ninehire-9b0e4b20-8c7a-11': { place: '서울·경기 과천 복수 지역', words: '강남구 강남 역삼 과천' },
  'ninehire-98d18ae0-0303-11': { place: '서울·경기 과천 복수 지역', words: '강남구 강남 역삼 과천' },
  'soop-ALWAYS-2428-116': { place: '경기 성남', words: '판교 분당구 분당' },
  'ninehire-db1adf80-18fd-11': { place: '인천', words: '청라' },
};
