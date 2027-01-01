/*
 * 전문 용어 (2027-01-01 열한째 검색 점검)
 * ------------------------------------------------------------
 * 검색은 제목·회사·태그·근무지만 봅니다. 그래서 「FMEA」·「HILS」·「인포테인먼트」·「CAN 통신」·「SQE」처럼
 * 본문의 하는 일·자격요건에만 적히는 말은 공고가 수십 건 있어도 0건이었습니다.
 * 본문에서 이 말들을 찾아 검색 칸(src/tools.js 의 이름들 뒤)에 용어마다 정해 둔 글자 하나(CODE, 사람이 칠 수 없는 글자)로
 * 넣습니다. 이름으로 넣으면 「통신」을 찾을 때 「can통신」에도 걸렸습니다. 화면에는 보이지 않습니다.
 *
 * 회사 소개·복지·전형 안내에만 나온 말은 넣지 않습니다.
 * 이름: 검색할 때 쓰는 말들(|로 나눔. 띄어쓰기·- 는 있어도 없어도 됩니다)
 *
 * 이 파일은 화면에도 실리므로 검색어만 적고, 본문에서 찾을 모양은 src/term-find.js 에 둡니다.
 */
export const TERMS = {
  기능안전: '기능 안전|functional safety|iso 26262|iso26262|asil',
  aspice: 'a-spice|aspice|automotive spice',
  autosar: 'autosar|오토사|classic autosar|adaptive autosar',
  can통신: 'can 통신|can fd|can-fd|차량 통신|차량 네트워크|can lin',
  이더넷: '이더넷|ethernet',
  uds: 'uds|진단 통신|차량 진단',
  hils: 'hils|hil|sils|sil|hil 시뮬레이션|hils 시험',
  인포테인먼트: '인포테인먼트|차량용 인포테인먼트|infotainment|ivi|avn|avnt',
  ecu: 'ecu|차량 제어기|ecu 개발',
  qnx: 'qnx',
  ota: 'ota|무선 업데이트',
  '21434': 'iso 21434|iso/sae 21434|차량 사이버보안|자동차 사이버보안|unr 155',
  텔레매틱스: '텔레매틱스|telematics|tcu|v2x',
  하네스: '하네스|와이어링 하네스|와이어 하네스|하네스 설계|harness|wire harness',
  라이다: '라이다|lidar',
  레이더: '레이더|레이다|radar',
  샤시: '샤시|섀시|chassis|샤시 설계|섀시 설계|샤시설계',
  조향: '조향|조향 장치|조향 시스템|스티어링|eps|mdps',
  제동: '제동|제동 장치|제동 시스템|브레이크|brake',
  현가: '현가|서스펜션|suspension|현가 장치',
  파워트레인: '파워트레인|powertrain|파워트레인 설계',
  변속기: '변속기|transmission',
  차체: '차체|차체 설계|의장 설계|body in white|biw',
  전력변환: 'dc-dc|dcdc|dc/dc|dc-dc 컨버터|dcdc 컨버터|dc/dc 컨버터|ldc dc-dc 컨버터|ldc|obc|컨버터|converter|smps|전력 변환|전력변환장치|전력전자|파워 일렉트로닉스|power electronics',
  인버터: '인버터|inverter',
  hvac: '공조|공조 시스템|hvac|공조 설비',
  fmea: 'fmea|dfmea|pfmea',
  apqp: 'apqp|ppap|apqp ppap|core tool|core tools|코어툴',
  iatf16949: 'iatf 16949|iatf|ts 16949|ts16949',
  spc: 'spc|통계적 공정관리|cpk',
  '8d': '8d|8d report|8d 리포트|품질 클레임',
  협력사품질: 'sqe|sqm|협력사 품질|협력업체 품질|부품 품질|외주 품질|구매품 품질|협력사 품질관리|supplier quality',
  fpcb: 'fpcb|연성회로기판|연성 회로 기판|rigid flex|flexible pcb',
  pcb설계: 'pcb 설계|아트웍|아트워크|artwork|pcb artwork 설계|pcb 아트웍|pcb 아트워크|아트웍 설계|pcb artwork|pcb layout|pcb 레이아웃|pcb design',
  디바이스드라이버: '디바이스 드라이버|device driver|드라이버 개발|커널 드라이버|kernel driver',
  smt: 'smt|표면실장|표면 실장',
  다이캐스팅: '다이캐스팅|die casting|diecasting|주조',
  단조: '단조|forging',
  프레스: '프레스|프레스 금형|프레스 공정|프레스 가공|스탬핑|stamping',
  도장공정: '도장 공정|도장 설비|도료 도장|도금|도금 공정|표면처리|표면 처리',
  열해석: '열해석|열유동 해석|열유동해석|방열 설계|방열설계|thermal',
  협동로봇: '협동로봇|협동 로봇|cobot',
  opcua: 'opc ua|opc-ua|opcua|secs/gem|secs gem',
  sta: 'sta|정적 타이밍 분석|static timing',
  포토공정: '포토 공정|포토공정 엔지니어|photo 공정|노광|lithography|포토리소그래피',
  반도체소자: '소자|반도체 소자|소자 개발|소자 엔지니어|device engineer',
  수율: '수율|수율 분석|수율 개선|yield',
  패키징공정: '반도체 패키지|반도체 패키징|패키징 공정|패키지 개발|advanced packaging|첨단 패키징|osat|후공정|반도체 후공정|플립칩|와이어 본딩',
  광학: '광학|광학 설계|광학설계|렌즈 설계|optics|optical',
  양극재: '양극재|양극 활물질|cathode',
  음극재: '음극재|음극 활물질|anode',
  분리막: '분리막|separator',
  전해액: '전해액|전해질|electrolyte',
  연료전지: '연료전지|수소 연료전지|수소연료전지|fuel cell',
  코팅: '코팅|코팅 공정|coating',
  접착제: '접착제|점착제|adhesive',
  배양공정: '배양|배양 공정|바이오 배양|바이오 배양 공정|세포 배양 공정|세포배양 공정|cell culture|bioreactor|바이오리액터',
  제제연구: '제제 연구|제제 개발|제제|제형|제형 연구|제형 개발|제제연구원|제제 연구원|formulation',
  밸리데이션: '밸리데이션|공정 밸리데이션|밸리데이션 담당자|process validation|적격성 평가',
  haccp: 'haccp|해썹',
  ctd: 'ctd|ectd|품목허가|품목 허가',
  glp: 'glp|비임상|비임상 시험',
  cdmo: 'cdmo|cmo|위탁생산',
  bms: 'bms|배터리 관리 시스템|battery management',
  사이버보안: '사이버보안|사이버 보안|cyber security|cybersecurity',
  isms: 'isms|isms-p|isms p|iso 27001|iso27001',
  모의해킹: '모의해킹|모의 해킹|침투테스트|침투 테스트|pentest|penetration test',
  취약점진단: '취약점 진단|취약점진단|취약점 점검|취약점 분석',
  ifrs: 'ifrs|k-ifrs|연결회계|연결 결산|연결결산',
  비즈니스영어: '비즈니스 영어|business english',
  사대보험: '4대보험|4대 보험|사대보험',
  원천세: '원천세|원천징수|연말정산',
  원가관리: '원가관리|원가 관리|원가 분석|원가분석|원가회계|원가 회계|제조원가',
  원가절감: '원가절감|원가 절감|va/ve|vave|원가개선|원가 개선',
  plm: 'plm|pdm|teamcenter|팀센터',
  esg: 'esg|지속가능경영|지속가능 경영|탄소중립',
  cctv: 'cctv|영상보안|물리보안|물리 보안',
  /* 열두째 점검에서 더한 것 */
  차량이더넷: '차량용 이더넷|차량 이더넷|automotive ethernet|some/ip|someip|doip',
  감속기: '감속기|하모닉 감속기|하모닉 드라이브|reducer|harmonic drive',
  구동계: '구동계',
  액추에이터: '액추에이터|액츄에이터|엑추에이터|엑츄에이터|actuator|구동모듈|로봇 액추에이터',
  서보모터: '서보모터|서보 모터|서보|servo|servo motor|서보 드라이브',
  센서퓨전: '센서 퓨전|센서퓨전|센서 융합|sensor fusion',
  gnss: 'gnss|gps 항법|rtk|항법|gnss/ins|관성항법',
  sic: 'sic|실리콘카바이드|실리콘 카바이드|탄화규소|silicon carbide|sic 반도체|gan',
  휴머노이드용어: '휴머노이드|휴머노이드 로봇|humanoid|humanoid robot',
  파운드리: '파운드리|foundry|반도체 파운드리',
  유압: '유압|유압 시스템|공압|유공압|hydraulic|pneumatic',
  로봇팔: '로봇팔|로봇 팔|로봇암|robot arm|매니퓰레이터|매니퓰레이션|머니퓰레이터|manipulator|manipulation',
  반도체장비: '반도체장비업종|semiconductor equipment',
  이차전지: '이차전지|이차 전지|2차전지|2차 전지|배터리 셀|리튬이온|리튬 이온|secondary battery|lithium ion',
  전고체: '전고체|전고체 배터리|전고체 전지|solid state battery|solid-state battery|고체전해질',
  cnc용어: 'cnc 가공기|머시닝센터|머시닝 센터|machining center',
  고객품질: '고객품질|고객 품질|customer quality|필드 품질|시장 품질',
  메카트로닉스: '메카트로닉스|mechatronics',
  전장: '전장|전장부품|전장 부품|전장 시스템|automotive electronics',
  전장설계: '전장설계|전장 설계|전장 개발|전장 회로|전장회로|전장 하드웨어',
  pmic: 'pmic|ldo|전원관리 ic|전원 ic|power management ic',
  열관리: '열관리|열 관리|thermal management|열제어|열 제어',
  포워딩: '포워딩|포워더|freight forwarding|forwarder|국제물류주선',
  전산회계: '전산회계|전산세무|전산 회계|전산 세무|재경관리사|회계관리 1급|전산회계 1급|전산세무 2급',
  외국인: '외국인|외국인 채용|외국인 지원 가능|외국인 가능',
  데이터입력: '데이터 입력|데이터입력|자료 입력|data entry|문서 입력',
  배차: '배차|배차 관리|배차관리|배차 담당자|dispatcher',
  야간: '야간|야간 근무|야간근무|야간조|야간직|night shift',
  비자지원: '비자 지원|비자지원|visa sponsorship|visa support|취업비자|비자 스폰서',
  csv: 'csv|csv 담당자|computer system validation|컴퓨터 시스템 밸리데이션',
  경량화: '경량화|모델 경량화|양자화|모델 최적화|quantization|model compression|ai 경량화|모델 압축|pruning',
  현미경: '현미경|microscope|전자현미경|sem',
  전기안전: '전기안전|전기 안전|전기안전관리자|전기 안전관리자|전기안전관리|전기안전 관리',
  정수기: '정수기|정수기 회사|water purifier|정수기 개발',
};
/* 용어 → 글자 하나. 공고 자료와 이 파일은 늘 함께 올라가므로 차례가 바뀌어도 됩니다 */
export const CODE = Object.fromEntries(Object.keys(TERMS).map((n, i) => [n, String.fromCharCode(0xE000 + i)]));
export const CODES = /[\uE000-\uF8FF]/g;
/* 묶음 태그(「회로설계·PCB」·「수율·불량분석」)나 넓은 직무로는 찾지 않고 본문에 그 말이 있는 공고만 보여 줄 용어 */
export const STRICT = new Set(['비자지원', 'csv', '경량화', '현미경', '전기안전', '수율', 'pcb설계', '인버터', '전력변환', '디바이스드라이버', 'ota', '변속기', '차량이더넷', '이차전지', '전고체', '전장', '전장설계', 'pmic', '열관리', '포워딩', '전산회계', '로봇팔', '고객품질', '데이터입력', '배차', '외국인', '광학']);
const words = Object.entries(TERMS).map(([n, ws]) => [n, ws.split('|')]);
const key = (w) => String(w).toLowerCase().replace(/[\s\-/]/g, '');
/* 검색어 → 용어 이름. 「dc-dc 컨버터」처럼 여러 낱말로 된 말은 한 낱말로 붙입니다 */
export const TERM_OF = Object.fromEntries(words.flatMap(([n, ws]) => ws.map((w) => [key(w), n])));
const PHRASES = words.flatMap(([, ws]) => ws).filter((w) => /[\s\-/]/.test(w)).sort((a, b) => b.length - a.length)
  .map((w) => [new RegExp(`(^|\\s)${w.split(/[\s\-/]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-/]*')}(?=\\s|$)`, 'g'), key(w)]);
export const joinTerms = (q) => PHRASES.reduce((t, [re, k]) => t.replace(re, `$1${k}`), q);
