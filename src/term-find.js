/*
 * 공고 본문에서 전문 용어 찾기 (2027-01-01). 이름과 검색어는 src/terms.js 에 있습니다. 쓰는 곳: src/v2/data.js · scripts/notify_delta.mjs
 * 회사 소개·복지·전형 안내에만 나온 말은 넣지 않으려고 본문은 하는 일·자격요건 쪽만 봅니다(coreText).
 */
import { CODE } from './terms.js';

const FIND = {
  기능안전: /기능\s*안전|functional\s*safety|26262|\bASIL\b/i,
  aspice: /A-?\s?SPICE|automotive\s*spice/i,
  autosar: /autosar/i,
  can통신: /\bCAN\s*(?:통신|-?\s?FD|bus|버스|프로토콜)|\bCAN\s*[,\/·]\s*(?:LIN|Ethernet|FlexRay|UDS|SPI|UART|I2C|이더넷)|\b(?:LIN|Ethernet|UART|SPI|I2C|UDS|이더넷)\s*[,\/·]\s*CAN\b|차량\s*(?:내부\s*)?(?:통신|네트워크)/,
  이더넷: /이더넷|ethernet|SOME\/?IP|\bDoIP\b/i,
  uds: /\bUDS\b|차량\s*진단|진단\s*통신/,
  hils: /\bHILS?\b|\bSILS\b|\bSIL\b\s*[\/,]|hardware[-\s]*in[-\s]*the[-\s]*loop/i,
  인포테인먼트: /인포테인먼트|infotainment|\bIVI\b|\bAVNT?\b/i,
  ecu: /\bECUs?\b|차량용?\s*제어기/,
  qnx: /\bQNX\b/i,
  ota: /\bF?OTA\b/,
  '21434': /21434|UN\s*R\.?\s*155|차량\s*사이버\s*보안/i,
  텔레매틱스: /텔레매틱스|telematics|\bV2X\b/i,
  하네스: /(?:와이어링?|전장|케이블|cable|wir(?:e|ing))[^.\n]{0,10}(?:하네스|harness)|하네스\s*(?:설계|제작|개발|조립|점검|배선)|배선[·\/,\s]*하네스/i,
  라이다: /라이다|\blidar\b/i,
  레이더: /(?<!트)레이더(?!스)|\bradar\b/i,
  샤시: /샤시|섀시|chassis/i,
  조향: /조향|스티어링|steering\s*(?:sys|gear|col|wheel|control)|\bMDPS\b/i,
  제동: /제동|브레이크(?!\s*다운)|\bbrak(?:e|ing)\b/i,
  현가: /(?<![가-힣])현가\s*(?:장치|계|시스템|부품|설계|[,·\/]|및)|서스펜션|\bsuspension\b/i,
  파워트레인: /파워\s*트레인|powertrain|구동계/i,
  변속기: /변속기|감속기|automatic\s*transmission/i,
  차체: /차체|의장\s*(?:설계|부품)|\bBIW\b/,
  전력변환: /DC\s*[-–\/]?\s*DC|컨버터|(?<!data\s?)\bconverters?\b|\bSMPS\b|\bLDC\b|\bOBC\b|전력\s*변환|전력\s*전자|power\s*electronics/i,
  인버터: /인버터|\binverters?\b/i,
  hvac: /공조|\bHVAC\b/i,
  fmea: /FMEA/i,
  apqp: /\bAPQP\b|\bPPAP\b|core\s*tools?/i,
  iatf16949: /IATF|16949/,
  spc: /\bSPC\b|통계적\s*공정\s*관리|\bC?PK\b(?=[^\n]{0,20}(?:공정|관리|분석))/,
  '8d': /\b8D\b/,
  협력사품질: /\bSQ[EM]\b|협력\s*(?:사|업체)[^.\n]{0,6}품질|부품\s*품질|구매품\s*품질|외주\s*품질|supplier\s*(?:\w+\s*)?quality/i,
  fpcb: /\bFPCB?\b(?=[^\n]{0,40}(?:PCB|설계|기판|회로|제조|공정))|FPCB|연성\s*회로|rigid[-\s]*flex/i,
  pcb설계: /(?:pcb|기판|회로)[^.\n]{0,14}(?:아트\s*웍|아트워크|art\s*work|레이아웃|layout)|PCB\s*(?:설계|design)|(?:allegro|orcad|altium|pads)\b/i,
  디바이스드라이버: /디바이스\s*드라이버|device\s*drivers?|커널\s*드라이버|kernel\s*driver/i,
  smt: /\bSMT\b|표면\s*실장/,
  다이캐스팅: /다이\s*캐스팅|die\s*-?casting|주조/i,
  단조: /단조|\bforging\b/i,
  프레스: /(?<![가-힣])프레스(?![티토소센기 ]?(?:터|티|센터|릴리|기사))(?=\s*(?:금형|공정|가공|설비|라인|성형|물|제품|부품|[\/,·]))|스탬핑|\bstamping\b/i,
  도장공정: /도장\s*(?:공정|설비|라인|품질)|도금|표면\s*처리/,
  열해석: /열\s*(?:·|\/|유동|전달)?\s*해석|방열\s*(?:설계|구조|성능)|thermal\s*(?:analysis|design|management)/i,
  협동로봇: /협동\s*로봇|\bcobots?\b|collaborative\s*robot/i,
  opcua: /OPC[-\s]?UA|SECS\s*[\/·]?\s*GEM/i,
  sta: /\bSTA\b|static\s*timing/,
  포토공정: /포토\s*(?:공정|리소|마스크|레지스트)|노광|\blithograph|photo\s*(?:공정|litho|resist)/i,
  반도체소자: /(?:반도체|전력|메모리|트랜지스터|cmos|소재\s*[·\/])\s*소자|소자\s*(?:개발|특성|물리|설계|분석|평가|공학)|device\s*physics|semiconductor\s*device/i,
  수율: /수율|\byield\s*(?:improve|enhance|analysis|manage|engineer|ramp)/i,
  패키징공정: /advanced\s*packag|(?:반도체|chip|칩|wafer|웨이퍼|\bdie\b|BGA|substrate|기판)[^\n]{0,40}(?:패키지|패키징|packag)|(?:패키지|패키징|packag\w*)[^\n]{0,30}(?:반도체|wafer|웨이퍼|substrate|BGA|기판|OSAT)|\bOSAT\b|FOWLP|CoWoS|플립\s*칩|flip\s*chip|wire\s*bond|와이어\s*본딩|반도체\s*후공정/i,
  광학: /광학|\boptic(?:s|al)\b/i,
  양극재: /양극재|양극\s*활물질|\bcathode\b/i,
  음극재: /음극재|음극\s*활물질|\banode\b/i,
  분리막: /분리막/,
  전해액: /전해액|전해질|electrolyte/i,
  연료전지: /연료\s*전지|fuel\s*cell/i,
  코팅: /코팅\s*(?:공정|기술|설비|개발|소재|액|막)|\bcoating\s*(?:process|tech|develop|material)/i,
  접착제: /접착제|점착제|\badhesives?\b/i,
  배양공정: /배양|cell\s*culture|bioreactor|바이오\s*리액터/i,
  제제연구: /(?<!전)제형\s*(?:연구|개발|설계|화|,|·|및|\/)|제제\s*(?:연구|개발|설계|,|·|및|\/)|(?:drug|cosmetic|pharmaceutical)\s*formulation/i,
  밸리데이션: /밸리데이션|(?:process|cleaning|method|computer\s*system)\s*validation|(?:공정|세척|시험법|컴퓨터\s*시스템)\s*(?:밸리|validation)|적격성\s*평가|\bIQ\s*[\/,]\s*OQ/i,
  haccp: /HACCP|해썹/i,
  ctd: /\be?CTD\b|품목\s*허가/,
  glp: /\bGLP\b|비임상/,
  cdmo: /\bCD?MO\b(?=[^\n]{0,30}(?:생산|바이오|제조|제약|수탁|사업|고객))|위탁\s*생산/,
  bms: /배터리\s*관리\s*시스템|battery\s*management|\bBMS\b(?=[^\n]{0,50}(?:배터리|battery|cell|셀|회로|S\/?W|펌웨어|하드웨어|H\/?W|ESS|제어|알고리즘|PCS|인버터))|(?:배터리|battery|\b셀|전장|ECU|MCU|ESS|PCS|모터|전력)[^\n]{0,50}\bBMS\b/i,
  사이버보안: /사이버\s*보안|cyber\s*security/i,
  isms: /ISMS|27001/i,
  모의해킹: /모의\s*해킹|침투\s*테스트|penetration\s*test|pen-?test/i,
  취약점진단: /취약점\s*(?:진단|점검|분석|연구|헌팅|발굴)|vulnerability\s*(?:assess|research|manage)/i,
  ifrs: /\bIFRS\b|연결\s*(?:회계|결산|재무제표)/i,
  비즈니스영어: /비즈니스\s*(?:수준의?\s*|레벨의?\s*)?영어|영어[^.\n]{0,12}비즈니스\s*(?:레벨|수준|회화)|business[-\s]*(?:level\s*)?english|english[^.\n]{0,20}business\s*level/i,
  사대보험: /4대\s*(?:사회\s*)?보험[^\n]{0,18}(?:신고|업무|취득|처리|실무|정산|납부)/,
  원천세: /원천세|연말\s*정산/,
  원가관리: /원가\s*(?:관리|분석|회계|계산|산정|결산)|제조\s*원가|cost\s*accounting/i,
  원가절감: /원가\s*(?:절감|개선|혁신)|\bVA\s*\/?\s*VE\b|cost\s*reduction/i,
  plm: /\bPLM\b|\bPDM\b|teamcenter/i,
  esg: /\bESG\b|지속\s*가능\s*경영|탄소\s*중립/,
  cctv: /\bCCTV\b|물리\s*보안/,
};
const plain = (html) => String(html || '').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/<(?:br|\/p|\/li|\/div|\/h\d|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
const HEAD = /^[^\n]{0,24}(?:담당\s*업무|주요\s*업무|업무\s*(?:내용|소개)|수행\s*업무|하게\s*(?:될|되)|이런\s*(?:일|업무)|담당할|합류하(?:면|시면)|모집\s*(?:부문|분야|직무)|직무\s*(?:내용|소개|상세)|자격\s*(?:요건|조건)|지원\s*자격|필요\s*(?:역량|경험)|responsibilit|requirement|qualification|what\s*you|key\s*(?:role|dut)|your\s*(?:role|impact)|job\s*(?:desc|dut)|the\s*role|role\s*(?:desc|over))/im;
const TAIL = /\n[^\n]{0,20}(?:복리\s*후생|복지|혜택|benefits?\b|전형\s*(?:절차|방법|과정)|채용\s*(?:절차|프로세스|전형)|유의\s*사항|기타\s*(?:안내|사항)|접수\s*(?:방법|기간)|제출\s*서류|hiring\s*process|equal\s*opportunity|about\s*us)[^\n]{0,30}\n/i;
/* 본문에서 하는 일·자격요건 쪽만. 머리글을 못 찾으면 빈 글자(요약만 봅니다) */
export const coreText = (html) => {
  const t = plain(html); const m = HEAD.exec(t); if (!m) return '';
  const rest = t.slice(m.index); const e = TAIL.exec(rest);
  return e && e.index > 120 ? rest.slice(0, e.index) : rest;
};
export const termWords = (title, s, html) => {
  const x = s || {};
  const text = [title, x.gist, ...(x.duties || []), ...(x.quals || []), ...(x.prefs || []), coreText(html)].filter(Boolean).join('\n');
  return Object.entries(FIND).filter(([, re]) => re.test(text)).map(([n]) => CODE[n]).join('');
};
