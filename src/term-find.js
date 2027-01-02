/*
 * 공고 본문에서 전문 용어 찾기 (2027-01-01). 이름과 검색어는 src/terms.js 에 있습니다. 쓰는 곳: src/v2/data.js · scripts/notify_delta.mjs
 * 회사 소개·복지·전형 안내에만 나온 말은 넣지 않으려고 본문은 하는 일·자격요건 쪽만 봅니다(coreText).
 */
import { BODY, CODE, SIMPLE } from './terms.js';
import { isContract } from './years.js';

export const FIND = {
  기능안전: /기능\s*안전|functional\s*safety|26262|\bASIL\b/i,
  aspice: /A-?\s?SPICE|automotive\s*spice/i,
  autosar: /autosar/i,
  can통신: /(?<![A-Za-z])CAN(?:\s*(?:통신|-?\s?FD|bus|버스|프로토콜|로그)|open|oe|ape)|(?<![A-Za-z])CAN\s*(?:[,\/·)]|등|분석)|[,\/·]\s*CAN(?![A-Za-z])|차량용?\s*(?:내부\s*)?(?:통신|네트워크)|자동차\s*네트워크|in-vehicle\s*(?:network|communication)/,
  이더넷: /이더넷|ethernet|SOME\/?IP|\bDoIP\b/i,
  uds: /\bUDS\b|차량\s*진단|진단\s*통신/,
  hils: /\bHILS?\b|\bSILS\b|\bSIL\b\s*[\/,]|hardware[-\s]*in[-\s]*the[-\s]*loop/i,
  인포테인먼트: /인포테인먼트|infotainment|\bIVI\b|\bAVNT?\b/i,
  ecu: /\bECUs?\b|(?:차량|자동차|전장)[^\n.]{0,14}제어기|제어기\s*또는\s*차량|통합\s*제어기|제어기[^\n.]{0,4}\((?:ECU|VCU)/,
  qnx: /\bQNX\b/i,
  ota: /\bF?OTA\b(?=[^\n]{0,25}(?:업데이트|update|릴리[즈스]|배포|패키징|프로세스|롤백|체계|기능|검증|신뢰|위협|진단|release|bootloader|설계))|(?:펌웨어|진단|차량|무선|소프트웨어|SDV|클라우드|양산|편의)[^\n]{0,12}\bF?OTA\b|over[-\s]the[-\s]air/i,
  '21434': /21434|UN\s*R\.?\s*155|차량\s*사이버\s*보안/i,
  텔레매틱스: /텔레매틱스|telematics|\bV2X\b/i,
  하네스: /(?:와이어링?|전장|케이블|cable|wir(?:e|ing))[^.\n]{0,10}(?:하네스|harness)|하네스\s*(?:설계|제작|개발|조립|점검|배선)|배선[·\/,\s]*하네스/i,
  라이다: /라이다|\blidar\b/i,
  레이더: /(?<!트)레이[더다](?!스)|\bradar\b/i,
  샤시: /샤시|섀시|chassis/i,
  조향: /조향|스티어링|steering\s*(?:sys|gear|col|wheel|control)|\bMDPS\b/i,
  제동: /(?<!경)제동(?!향)|브레이크(?!\s*다운)|\bbrak(?:e|ing)\b/i,
  현가: /(?<![가-힣])현가\s*(?:장치|계|시스템|부품|설계|[,·\/]|및)|서스펜션|\bsuspension\b/i,
  파워트레인: /파워\s*트레인|powertrain|(?<!로봇\s?|관절\s?|모터와\s|손\s?)구동계(?!통\s*제어)(?=[^\n]{0,40}(?:제동|섀시|샤시|차량|주행부|변속))/i,
  변속기: /변속(?:기|\s*시스템|\s*장치)|\bgear\s*box\b|트랜스미션|automatic\s*transmission/i,
  차체: /차체|의장\s*(?:설계|부품)|\bBIW\b/,
  전력변환: /(?<!BL)DC\s*[-–\/]?\s*DC|컨버터|(?<!data\s?|protocol\s?)\bconverters?\b|\bSMPS\b|\bLDC\b|\bOBC\b(?!\)?의?\s*비행)|전력\s*변환|전력\s*전자|power\s*electronics/i,
  인버터: /인버터|\binverters?\b/i,
  hvac: /(?<!가|제|업무|팀과\s|기관과도?\s)공조(?!\s*(?:달|건|하여|해|체계|를\s*통))(?=\s*(?:냉동|냉난방|설비|시스템|장치|기기|기사|기능|기술|제품|공학|부품|덕트|소방|제어|파워|CDU|랙|압축|급배수|편의|[,·\/()]|및|등|$))|공기\s*조화|냉동공조|\bHVAC\b/m,
  fmea: /FMEA/i,
  apqp: /\bAPQP\b|\bPPAP\b|core\s*tools?/i,
  iatf16949: /IATF|16949/,
  spc: /\bSPC\b|통계적\s*(?:공정|품질)|statistical\s*process\s*control|공정\s*능력\s*(?:분석|\()|\bCpk\b/i,
  '8d': /\b8D\b/,
  협력사품질: /\bSQ[EM]\b|협력\s*(?:사|업체)[^.\n]{0,6}품질|부품\s*품질|구매품\s*품질|외주\s*품질|(?<!\S)(?:부)?자재\s*(?:입고\s*)?품질|(?:외주\s*(?:생산|도금|제작)\s*업체|제강사|제조사)(?:의)?\s*(?:[가-힣]+[·\s]+){0,3}품질\s*(?:관리|보증|이슈)|supplier\s*(?:\w+\s*)?quality|공급\s*(?:사|업체)(?:\s*선정[·,]\s*감사[·,])?\s*품질|협력\s*(?:사|업체)[^.\n]{0,14}(?:(?:기술|지도)[·,]\s*품질|Audit)/i,
  fpcb: /\bFPCB?\b(?=[^\n]{0,40}(?:PCB|설계|기판|회로|제조|공정))|FPCB|연성\s*회로|rigid[-\s]*flex/i,
  pcb설계: /(?:pcb|기판|fpc|(?<!대시)보드)[^.\n]{0,14}(?:아트\s*웍|아트워크|art\s*work|레이아웃|layout)|PCB\s*(?:설계|design)|(?:allegro|orcad|altium|kicad)\b|\bPADS\b/i,
  디바이스드라이버: /(?:디바이스|커널|장치|주변장치|카메라|저수준|리눅스)\s*드라이버|(?<!모터\s?)드라이버\s*(?:개발|구현|작성|포팅)|(?:device|kernel|linux)\s*drivers?/i,
  smt: /\bSMT\b|표면\s*실장/,
  다이캐스팅: /다이\s*캐스팅|die\s*-?casting|주조/i,
  단조: /단조|\bforging\b/i,
  프레스: /(?<![가-힣])프레스(?![티토소센기 ]?(?:터|티|센터|릴리|기사))(?=\s*(?:금형|공정|가공|설비|라인|성형|물|제품|부품|[\/,·]))|스탬핑|\bstamping\b/i,
  도장공정: /도장\s*(?:공정|설비|라인|품질)|(?:용접|조립|가공|판금|프레스|의장|차체|기구|전장)\s*[,·\/]\s*도장|(?<!선|한)도금(?!액|융)|표면\s*처리|아노다이징/,
  열해석: /열\s*(?:·|\/|유동|전달)?\s*해석|방열\s*(?:설계|구조|성능)|thermal\s*(?:analysis|design|management)/i,
  협동로봇: /협동\s*로봇|\bcobots?\b|collaborative\s*robot/i,
  opcua: /OPC[-\s]?UA|SECS\s*[\/·]?\s*GEM/i,
  sta: /\bSTA\b(?!\s*\/\s*SoftAP)|static\s*timing|(?:타이밍|timing)\s*(?:분석|클로저|closure|sign-?off)(?!\))/i,
  포토공정: /포토\s*(?:공정|리소|마스크)|노광|lithograph|photo\s*(?:공정|litho|mask)|포토\s*레지스트\s*(?:개발|소재|공정|코팅)/i,
  반도체소자: /(?:반도체|전력|메모리|트랜지스터|시냅스|cmos|소재\s*[·\/])\s*소자|(?<!능동|수동)소자\s*(?:개발|특성|물리|설계|분석|평가|공학|구조|기초|성능)|device\s*physics|semiconductor\s*device(?!\s*(?:designers|manufactur))/i,
  수율: /(?<![가-힣])수율(?!\s*높)|(?:생산|공정|양산|제조|초기|불량)\s*수율|\byield\s*(?:improve|enhance|analysis|manage|engineer|ramp|problem)|(?:improve|cycle\s*time\s*and)\s*yield/i,
  패키징공정: /advanced\s*packag|(?:반도체|chip|칩|wafer|웨이퍼|\bdie\b|BGA|substrate|기판)[^\n]{0,40}(?:패키지|패키징|packag)|(?:패키지|패키징|packag\w*)[^\n]{0,30}(?:반도체|wafer|웨이퍼|substrate|BGA|기판|OSAT)|\bOSAT\b|FOWLP|CoWoS|플립\s*칩|flip\s*chip|wire\s*bond|와이어\s*본딩|반도체\s*후공정|첨단\s*패키징|전공정\s*\/\s*후공정|SoC\s*PKG|HBM\s*공정/i,
  광학: /(?<!관)광학|(?<!photon )\boptics\b|(?<!fiber )\boptical\b(?!\s*flow)/i,
  양극재: /양극재|양극\s*활물질|\bcathode\b/i,
  음극재: /음극재|음극\s*활물질|(?:실리콘|흑연|리튬|양[\/·])\s*음극|\banode\b/i,
  분리막: /분리막/,
  전해액: /전해액|전해질|electrolyte/i,
  연료전지: /연료\s*전지(?!\s*신?공장)|fuel\s*cell/i,
  코팅: /코팅\s*(?:공정|기술|설비|개발|소재(?=[^\n]{0,20}(?:전지|필름|반도체|박막|표면))|액|막|로\s|장비)|(?:표면\s*처리|타정|과립|혼합|믹싱|mixing)[^\n]{0,8}(?:코팅|coating)|\bcoating\s*(?:process|tech|develop|material|equip)/i,
  접착제: /접착제|점착제|\badhesives?\b/i,
  배양공정: /배양|cell\s*culture|bioreactor|바이오\s*리액터/i,
  제제연구: /(?<!전)제형\s*(?:연구|개발|설계|화|,|·|및|\/)|(?<!억|규|결)제제\s*(?:연구|개발|설계|,|·|및|\/)|(?:drug|cosmetic|pharmaceutical)\s*formulation|원액\s*조제/i,
  밸리데이션: /(?<!검증\s?[\/·(]\s?)밸리데이션|(?:process|cleaning|method|computer\s*system)\s*validation|(?:공정|세척|시험법|컴퓨터\s*시스템)\s*(?:밸리|validation)|(?<!공급사\s*선정·|공급업체\s*|도구의\s*|업무\s*|협력업체\s*)적격성\s*평가|\bIQ\s*[\/,]\s*OQ/i,
  haccp: /HACCP|해썹/i,
  ctd: /\be?CTD\b|품목\s*허가/,
  glp: /\bGLP\b(?!-?1)|비임상|전임상(?!\s*단계의\s*신약\s*후보물질\s*발굴)/,
  cdmo: /\bCDMO\b|\bCMO\b(?=[^\n]{0,30}(?:생산|바이오|제조|제약|수탁))|(?:의약품|바이오|제약|원료의약)[^\n]{0,15}위탁\s*생산/,
  bms: /배터리\s*관리\s*시스템|battery\s*management|\bBMS\b(?=[^\n]{0,50}(?:배터리|battery|cell|셀|회로|S\/?W|펌웨어|하드웨어|H\/?W|ESS|제어|알고리즘|PCS|인버터))|(?:배터리|battery|\b셀|전장|ECU|MCU|ESS|PCS|모터|전력)[^\n]{0,50}\bBMS\b/i,
  사이버보안: /사이버\s*(?:보안|위협|공격|침해)|cyber\s*(?:security|threat)/i,
  isms: /(?<![a-z])ISMS|(?<!\d)27001|정보보호\s*관리\s*체계/i,
  모의해킹: /모의\s*해킹|침투\s*테스트|penetration\s*test|pen-?test/i,
  취약점진단: /취약점\s*(?:진단|점검|분석|연구|헌팅|발굴|관리|대응|평가|조치|개선\s*과제|스캔|부터)|(?<![가-힣])보안\s*취약점|미조치\s*취약점|취약점\s*\((?:XSS|CVE)|취약점에\s*대한\s*조치|vulnerability\s*(?:assess|research|manage|scan|response)|(?:emerging|cloud)\s*vulnerabilities\s*(?:and\s*CVE|,\s*and\s*control)/i,
  ifrs: /IFRS(?!\w*[A-Za-z]{2})|연결\s*(?:회계|결산|재무제표)/,
  비즈니스영어: /비[즈지]니스[^.\n]{0,12}영어|비[즈지]니스\s*(?:커뮤니케이션이?|이메일|협상|환경에서)[^.\n]{0,26}영어|영어[^.\n]{0,12}비[즈지]니스\s*(?:레벨|수준|회화|커뮤니케이션)|영어로\s*(?:[가-힣·, ]{0,14})비[즈지]니스|영어[^.\n]{0,22}비[즈지]니스\s*(?:커뮤니케이션|메일|미팅|의사소통|소통|구사)|영어\s*\(?\s*비[즈지]니스|business[-\s]*(?:level\s*)?(?:in\s*|of\s*)?english(?!\s*class)|english[^.\n]{0,24}business\s*(?:level|email|writing|purpose)|english\s*for\s*business/i,
  사대보험: /(?:4대\s*(?:사회\s*)?|사회\s*)보험[^\n]{0,18}(?:신고|업무|취득|처리|실무|정산|납부|관리|payroll|연말|퇴직)|급여[^\n]{0,8}4대\s*보험(?!은)/i,
  원천세: /원천세|원천\s*징수(?!\s*(?:영수|증명|부\b|\)))|연말\s*정산/,
  원가관리: /원가\s*(?:관리|분석|회계|계산|산정|결산)|제조\s*원가|cost\s*accounting/i,
  원가절감: /원가(?:\s*\/\s*품질)?\s*(?:절감|개선|혁신|경쟁력|율\s*개선)|제조\s*비용\s*(?:절감|관리)|생산\s*비용\s*절감|\bVA\s*\/?\s*VE\b|cost\s*reduction/i,
  plm: /(?<!LLMs?[,·\/]\s?)\bPLM\b(?!s?[,·\/]?\s*(?:임베딩|embedding))|(?<!구글\s|Google\s|얼라이언스\/)\bPDM\b(?!팀|\/PSM|\s*\(Partner)|[Tt]eam\s?[Cc]enter|windchill/,
  esg: /\bESG\b|지속\s*가능\s*경영|탄소\s*중립/,
  cctv: /\bCCTV\b|물리\s*보안/,
  차량이더넷: /automotive\s*ethernet|차량[^\n]{0,25}(?:이더넷|ethernet)|SOME\/?IP|\bDoIP\b|(?:CAN|LIN|FlexRay|UDS)(?:\s?FD)?\s*[,\/·]\s*(?:이더넷|ethernet)/i,
  감속기: /감속기|harmonic\s*(?:drive|reducer)|하모닉/i,
  구동계: /구동계|파워\s*트레인|powertrain/i,
  액추에이터: /[액엑][추츄]에이터|\bactuators?\b|구동\s*모듈|(?:모터[·\/]|위치제어\s*|메커니즘\s*및\s*|위한\s*)구동기|구동기\s*(?:\(모터|설계|개발|사양|제어)/i,
  서보모터: /(?<![가-힣])서보(?!이|다)|\bservo\b/i,
  센서퓨전: /센서\s*(?:퓨전|융합)|sensor[-\s]*fusion|멀티\s*센서|multi[-\s]*sensor/i,
  gnss: /\bGNSS\b|\bRTK\b|\bIMU\b[^\n]{0,20}GPS|GPS[^\n]{0,12}(?:IMU|INS|항법|수신|측위)|관성\s*항법|항법\s*(?:유도|시스템|알고리즘|필터)/,
  sic: /\bSiC\b|실리콘\s*카바이드|탄화\s*규소|silicon\s*carbide|\bGaN\b/,
  휴머노이드용어: /휴머노이드|humanoid/i,
  파운드리: /파운드리|\bfoundr(?:y|ies)\b/i,
  유압: /유압|공압|hydraulic|pneumatic/i,
  로봇팔: /매니퓰레이(?:터|션)|머니퓰레이터|로봇\s*(?:팔|암)(?![가-힣])|다관절\s*로봇|(?<!data\s)(?<!(?:extraction|analysis)\s*and\s)\bmanipulat(?:ors?|ion)\b|robot(?:ic)?\s*arms?\b/i,
  반도체장비: /반도체(?:\s*(?:및|또는|와|과|중고|검사|계측|제조|공정|전공정|후공정|디스플레이|진공|부품|박막|치수|식각|증착|세정|에피택시|FEP|PE|CVD|ALD|ETCH|키트|양산|신규|이설|\([A-Za-z]+\)|eBeam\(SEM\)|[·\/,&])){0,5}\s*(?:장비|설비)|semiconductor\s*(?:\w+\s+){0,2}equipment|(?:식각|증착|에칭|etch|CVD|ALD|PVD|CMP|이온주입|세정|노광)\)?\s*(?:공정\s*(?:및|\/)?\s*)?(?:장비|설비)/i,
  이차전지: /(?:이|2)차\s*전지|리튬\s*(?:이온|메탈|폴리머)?\s*(?:전지|배터리|이온)|배터리\s*(?:셀|팩|모듈|공장|소재|공정|제조|개발|설계|시스템)|[양음]극\s*(?:재|활물질)|li-?ion|lithium|battery\s*(?:cell|pack|module|manufact|material|system)/i,
  전고체: /전고체|고체\s*전해질|solid[-\s]*state\s*(?:batter(?!y\s*company|ies\s*to\s*major)|electrolyte)|(?<!lithium[-\s]*metal\s)solid[-\s]*state\s*cells?/i,
  cnc용어: /\bCNC\b|\bMCT\b|머시닝\s*센터|machining\s*center/,
  고객품질: /고객사?\s*품질|customer\s*quality|필드\s*품질|시장\s*품질/i,
  메카트로닉스: /메카트로닉스|mechatronics?/i,
  전장: /(?<![가-힣])전장(?=$|[^가-힣]|품|부|팀|기구|설계|제어|용|회로|조립|배선)|차량용?\s*전자\s*(?:부품|장치|제어)|automotive\s*electronic/im,
  전장설계: /(?<![가-힣])전장\s*(?:부품|시스템|품|부|보드)?\s*(?:[·,\/()]\s*\S{1,6}\s*)?(?:또는\s*제어기\s*|시스템\s*|아키텍처\s*|제어기\s*|기구\s*)?(?:설계|개발|회로|H\/?W|하드웨어|배선)|(?<![가-힣])전장부\s*엔지니어|차량용?\s*전자\s*(?:부품|장치|제어)[^\n]{0,10}(?:설계|개발)/i,
  pmic: /\bPMIC\b|\bLDO\b|전원\s*(?:관리)?\s*(?:IC|칩)|power\s*management\s*(?:IC|integrated)/i,
  열관리: /열\s*관리|열\s*제어|냉각수\s*(?:모듈|밸브|펌프)|(?:전동\s*)?컴프레서|thermal\s*(?:management|control|system)|히트\s*펌프|(?:배터리|모터|차량|구동팩|수냉|로봇)\s*[\/·]?\s*냉각\s*(?:시스템|회로)|\beWP\b|\bCompressor\s*부품/i,
  포워딩: /포워딩|포워더|freight\s*forward|국제\s*물류\s*주선/i,
  전산회계: /전산\s*(?:회계|세무)|재경\s*관리사|회계\s*관리\s*[12]급/,
  외국인: /외국인(?:의\s*경우|\s*지원자|도?\s*(?:지원|채용|근로|환영))|\bforeigners?\b|E-7\s*비자/i,
  데이터입력: /(?:데이터|자료|전산|정보)\s*입력|data\s*entry/i,
  배차: /(?<![가-힣])배차|\bdispatch(?:er|ing)\s*(?:of|team|operat|truck|vehicle)?/i,
  야간: /야간\s*(?:근무(?!\s*(?:시|없))|조(?![가-힣])|교대|전담|작업|운영|당직|\(|1일|포함|및\s*교대|(?:[,·\/&]|&middot;)\s*(?:새벽|주말|휴일|공휴일)(?!\s*\)?\s*(?:근무\s*시|근로수당)))|\(야간\)|야간\s*:\s*\d|주[\/·,\s]*야간|주간\s*[·,\/]\s*야간|주주야|주야비|주야\s*(?:교대|2교대|3교대)|night\s*shift/i,
  csv: /\bCSV\b(?![^\n]{0,8}(?:파일|file|형식|추출))|[Cc]omputer(?:i[sz]ed)?\s*[Ss]ystems?\s*[Vv]alidation|컴퓨터\s*시스템\s*밸리/,
  경량화: /모델\s*(?:경량화|최적화|압축)|경량화\s*(?:모델|기법|기술|및)|양자화|quantiz|\bpruning\b|model\s*(?:optimi|compress)|knowledge\s*distill/i,
  현미경: /현미경|microscop|\bSEM\b(?=[^\n]{0,20}(?:TEM|분석|측정|장비|EDS|XRD))/i,
  전기안전: /전기\s*안전\s*(?:관리|담당)|전기\s*안전관리자/,
  비자지원: /비자\s*(?:지원|스폰서?십?)\s*(?:이|을|도)?\s*(?:가능|제공|해|합니다|드)|visa\s*(?:sponsorship|support)\s*(?:can\s*be|is\s*(?:available|provided)|available|provided)|E-7\s*비자\s*(?:취득|전환)?\s*지원/i,
  정수기: /정수기|water\s*purifier/i,
};
/* SIMPLE(src/terms.js) 은 적어 둔 말에서 바로 모양을 만듭니다. 다른 낱말 속에 들어가거나 뜻이 여럿인 말만 여기 적습니다 */
const NOT_IN = {
  '@유지보수': ['as'], '@앱': ['app'], '@안전': ['안전점검'], '@세미나': [], 전원회로: [], 수리: ['수리'], 조리: ['주방', '요리'],
  공시: ['dart'], 동물실험: ['마우스'], ipo: ['상장'], 부적합: ['capa'], ai에이전트: ['agent'], 프롬프트: ['prompt'], pos시스템: ['pos'], 계약서검토: ['계약서 작성'], pop디자인: ['pop'], 계측: ['계측'], 용해: ['합금'], 온보딩: [], 단백질: ['protein'], 리텐션: ['retention'], 스토리지: ['san', 'nas', 'storage'], 아마존셀러: ['amazon'], 뮤직비디오: ['mv'], 보일러: [], tms: [],
};
/* 아무 공고의 자격요건에나 적히는 말. 하는 일이나 제목에 있을 때만 봅니다 */
const DUTY_ONLY = new Set(['보행', '블로그', '시니어케어', '크롤링', '무균', 'iaas', '홈페이지', '본인확인', '분석장비', '퍼스널케어', '신규영업', 'rpg용어', '아이콘', '국제중재', '서비스메시', 'usgaap', '방산용어', '수익성', '투자유치', '관리회계', '고주파', '정비사업', '자산관리용어', '전선', '개인화', '랭킹', '온프레미스', '마이그레이션', '스트리밍', '오픈소스', '백오피스', '장애대응', '기획전', '가맹점', '해외법인', '현지화', '원자재', '직매입', '멤버십', '쿠폰', '배선', '챗봇', '식음', '조리', '골프', '숙박', '수출입용어', '데이터품질', '이벤트기획', '기술문서', '시공관리', '상업화', '수리', '법률자문', '내부통제', 'sdk', '인증인가', '위성', '국가과제', '사업계획', '예산', '경쟁사분석', '시장조사', '전시회', '전표', '노사', '사무실관리', '부자재', '색조', '필러', '자사몰', '결제시스템', '폐기물', '일탈', '손익관리', '견적', '재고관리용어', '행사운영', '온보딩', '논문', '제안서', '입점', '발주', '납기', '도면', '대시보드', '스프레드시트', '자료조사', '실사', '성과관리', '약관', '소송', '비품', '원료', '포장', '조립', '조명', '방송', '음원', 'voc', '수주', '총판', '입찰', '신뢰성시험', '시제품', '이사회', '온보딩', '복리후생', '근태', '라이브운영', '사용성테스트', '체험단', '상세페이지', '인테리어', '가구', '위생', '의료진', '계약서검토', '숏폼', '단백질', '피부미용', '스킨케어', '생산계획']);
/* 이 말 바로 뒤에 이런 글자가 오면 다른 낱말입니다 (「모니터」 ≠ 모니터링, 「의사」 ≠ 의사결정) */
const NEXT = { 모니터: '링', 의사: '결정|소통', 웹: '툰|소설', 카드: '\\s*뉴스', 세트: '업', 콘솔: '\\s*관리', 주차: '별|마다', 모델: '링', 회원: '사', 해운: '대' };
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const simpleRe = (n, ws) => new RegExp(ws.split('|').filter((w) => !(NOT_IN[n] || []).includes(w)).map((w) => {
  const body = w.split(/[\s-]+/).map(esc).join('[\\s-]*');
  return /^[a-z0-9]/i.test(w) ? `(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])` : `(?<![가-힣${w === '주차' ? '0-9' : ''}])${body}${Object.prototype.hasOwnProperty.call(NEXT, w) ? `(?!${NEXT[w]})` : ''}`;
}).join('|'), 'i');
const SIMPLE_RE = Object.entries(SIMPLE).map(([n, ws]) => [n, simpleRe(n, ws)]);
/* BODY 는 두 낱말 이상으로 찾을 때만 쓰는 흔한 말이라 제목·한 줄·하는 일에서만 찾습니다 */
const BODY_RE = Object.entries(BODY).map(([n, ws]) => [n, simpleRe(n, ws)]);
const plain = (html) => String(html || '').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/<(?:br|\/p|\/li|\/div|\/h\d|\/tr)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
const HEAD = /^[^\n]{0,24}(?:담당\s*업무|주요\s*업무|업무\s*(?:내용|소개)|수행\s*업무|하게\s*(?:될|되)|이런\s*(?:일|업무)|담당할|합류하(?:면|시면)|모집\s*(?:부문|분야|직무)|직무\s*(?:내용|소개|상세)|자격\s*(?:요건|조건)|지원\s*자격|필요\s*(?:역량|경험)|responsibilit|requirement|qualification|what\s*you|key\s*(?:role|dut)|your\s*(?:role|impact)|job\s*(?:desc|dut)|the\s*role|role\s*(?:desc|over))/im;
const TAIL = /\n[^\n]{0,20}(?:복리\s*후생|복지|혜택|benefits?\b|전형\s*(?:절차|방법|과정)|채용\s*(?:절차|프로세스|전형)|유의\s*사항|기타\s*(?:안내|사항)|접수\s*(?:방법|기간)|제출\s*서류|hiring\s*process|equal\s*opportunity|about\s*(?:us|kla))[^\n]{0,30}\n/i;
/* 본문에서 하는 일·자격요건 쪽만. 머리글을 못 찾으면 본문 전체 */
export const coreText = (html) => {
  const t = plain(html); const m = HEAD.exec(t); if (!m) return t;
  const rest = t.slice(m.index); const e = TAIL.exec(rest);
  return e && e.index > 120 ? rest.slice(0, e.index) : rest;
};
/* 지원 조건·자격증처럼 어느 자리에 적혀도 되는 말은 본문 전체에서 */
const ANYWHERE = new Set(['외국인', '비자지원', '야간', '전산회계', '포워딩']);
export const termWords = (title, s, html) => {
  const x = s || {};
  const text = [title, x.gist, ...(x.duties || []), ...(x.quals || []), ...(x.prefs || []), coreText(html)].filter(Boolean).join('\n');
  const all = `${text}\n${plain(html)}`;
  /* SIMPLE 은 요약(한 줄·하는 일·자격요건)에서만 봅니다. 요약이 없으면 본문의 하는 일·자격요건에서 */
  const core = s && !s.skip ? [title, x.gist, ...(x.duties || []), ...(x.quals || [])].filter(Boolean).join('\n') : text;
  const duty = s && !s.skip ? [title, x.gist, ...(x.duties || [])].filter(Boolean).join('\n') : text;
  return Object.entries(FIND).filter(([n, re]) => re.test(ANYWHERE.has(n) ? all : text))
    .concat(SIMPLE_RE.filter(([n, re]) => re.test(DUTY_ONLY.has(n) ? duty : core)), BODY_RE.filter(([, re]) => re.test(duty))).map(([n]) => CODE[n]).join('') + (isContract(title, s) ? CODE.계약직표시 : '');
};
