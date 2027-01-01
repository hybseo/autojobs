/*
 * 직무 분류 규칙 (src/lib.js 에서 옮겨 왔습니다 · 2026-11-06)
 * ============================================================
 * 알림 발송 스크립트(scripts/notify_delta.mjs)도 같은 규칙으로 공고의 직무를 구해야
 * 「내 키워드」알림이 맞게 갑니다. lib.js 는 Astro 에서만 불러올 수 있어서(JSON 가져오기),
 * 규칙만 이 파일로 빼고 lib.js 가 다시 가져다 씁니다. 직무 규칙을 고칠 때는 여기만 고치세요.
 * 이 파일은 다른 파일을 불러오지 않습니다(Node 에서 그대로 실행 가능해야 합니다).
 */
export const ROLE_RULES = [
  ['backend',   '백엔드',        /Full-?\s*Stack|풀\s*스택|서버\s*프로그래머|백엔드|back-?end|서버\s*개발|서버\s*엔지니어|Spring|Node\.?js/i],
  ['frontend',  '프론트엔드',     /프론트(?!\s*(데스크|오피스|홀))|front-?end|Full-?\s*Stack|풀\s*스택|웹\s*개발|(웹|UI|마크업)\s*퍼블리[셔싱]|퍼블리셔\s*(모집|채용|경력|신입|\()|React\b|Vue\b/i],
  ['mobile',    '모바일',        /\bAndroid\b|\biOS\b|모바일\s*앱|앱\s*개발|Flutter/i],
  ['embedded',  '임베디드·펌웨어',  /\bKernel\b|커널|Driver\s*Engineer|임베디드|펌웨어|firmware|\bBSP\b|디바이스\s*드라이버|\bMCU\b|\bEmbedded\b|\bF\/?W\s*(개발|엔지니어)/i],
  ['sw',        '소프트웨어개발',   /프로그래머|\bProgrammer\b|Systems?\s*Engineer(?!ing\s*Manager)|\bSW\s*(개발|엔지니어)|소프트웨어\s*(개발|엔지니어)|Software\s*(Engineer|Development)|개발자|\bDeveloper\b|Platform\s*Engineer|Product\s*Engineer(?!ing)|Forward\s*Deployed\s*Engineer|\bFDE\b(?!팀)|Full-?\s*Stack|풀\s*스택|SW\s*(통합|검증|플랫폼)|\bS\/W\s*(개발|엔지니어)|소프트웨어(를|\s*플랫폼)|Library\s*Engineer|(?<!Mechanical\s)Engineering\s*Manager|개발\s*리더|\bSAP\b[^\n]{0,12}개발/i],
  ['ai',        'AI·머신러닝',    /\bML\b\s*(Engineer|Platform|Researcher|Performance)|\bAI\s*(자동화|Consult|Transformation|Governance|Evangelist)|\bAI\s*(솔루션|Solution|Safety|Data|데이터|학습)|Physical\s*AI|\bVLA\b|\bAI\s*(엔지니어|개발|모델|연구|플랫폼|서비스|알고리즘|기술|도입|전환|사업|에이전트|Engineer|Research|Platform|Scientist|Agent|Lab)|인공지능|머신러닝|딥러닝|\bML\s*(엔지니어|파이프라인|Ops)|\bLLM\b|Perception|Computer\s*Vision|Machine\s*Learning|비전\s*알고리즘|\bVSLAM\b|Deep\s*Learning|생성형\s*AI|\bAI\s*\/\s*ML\b/i],
  ['data',      '데이터',        /\bAnalytics\b|데이터\s*(기획|수집|거버넌스)|Data\s*(Collection|Governance)|Ontology|온톨로지|데이터\s*(분석|엔지니어|사이언|플랫폼)|빅데이터|\bDBA\b|Data\s*(Engineer|Scientist|Analyst|Platform|Manager|Architect)/i],
  ['devops',    '인프라·DevOps', /IT\s*서비스\s*(운영|관리)|데이터\s*센터|\bIDC\b|\bDev(Sec)?Ops\b|(?<!배송\s*)(?<!Science\s*)인프라(?!\s*(법규|관련|공무|공사|시공|건설|토목|투자|금융|펀드)|·대체투자)|(Solutions?|Technical|Application)\s*Architect|솔루션\s*아키텍트|\b(AWS|Azure)\s*SA\b|클라우드|\bVDI\b|\bCloud\s*(Engineer|Architect|Managed\s*Engineer)|\bSRE\b|쿠버네티스|시스템\s*엔지니어|Infrastructure\s*Engineer|Network\s*Engineer|네트워크\s*(엔지니어|운영|관리|설계)|\bIT\s*(Manager|Admin|Operations|Support|Assistant|Planning)|영업\s*전산|IT\s*(Administrator|기획|운영|자산|인프라)|시스템\s*운영\s*관리|System\s*Admin/i],
  ['security',  '보안',          /정보\s*보호|개인\s*정보|\bPrivacy\b|위협\s*(분석|연구)|보안|시큐리티|Security|취약점|모의해킹|DevSecOps/i],
  ['gamedev',   '게임개발',       /던전|(전투|몬스터|레벨|밸런스|퀘스트|파밍|성장\/파밍)\s*기획|(전투|캐릭터|몬스터|레벨|밸런스|퀘스트|스킬|시스템|컨텐츠|콘텐츠)\s*(기획자|디자이너)(?=[\s\S]*(게임|던전|몬스터|전투|RPG|플레이))|게임\s*(개발|클라이언트|서버|기획)|클라이언트\s*개발|\bUnity\b|언리얼|\bRPG\b|Game\s*(Design|Client|Server)/i],
  ['circuit',   '회로·전장설계',   /Hardware\s*System|전장\s*\/|케이블\s*개발|\bPLC\b\s*(엔지니어|제어)|회로\s*설계|아날로그\s*설계|전장\s*(설계|개발)|제어\s*회로도|전기\s*설계\s*담당|\bPCB\b|전력\s*변환|\bHW\s*(개발|설계|Engineer)|하드웨어\s*(설계|개발|엔지니어)|Hardware\s*Engineer/i],
  ['semi',      '반도체설계',      /\bFPGA\b|\bASIC\b|반도체\s*설계|\bSoC\b|\bRTL\b|Verilog|물리\s*설계|\bDFT\b|\bNPU\b\s*(아키텍처|설계|Core|Architect)|AI\s*반도체\s*(아키텍|설계)/i],
  // 2026-12-26: 「포토」가 포토샵·포토그래퍼에, 「패키징·공정 개발」이 화장품·의약품에 걸려
  // 파마리서치 디자이너가 「반도체공정」이 됐습니다. 공정 개발·기술은 반도체·전기전자 회사일 때만
  // 이 직무로 두고, 아니면 생산·제조로 봅니다(아래 GENERIC_PROCESS).
  ['process',   '반도체공정',      /반도체\s*공정|포토\s*(공정|리소|마스크)|식각|에칭|\bEtch\b|증착|\bC?VD\b|\bPVD\b|\bCMP\b|수율|\bYield\b|(반도체|후공정|칩|웨이퍼)\s*패키징|공정\s*(개발|기술|엔지니어)|Process\s*(Engineer|Integration|Development|Support)/i],
  ['mech',      '기구설계',       /기구\s*메커니즘|로봇\s*설계|(열|구조|응력|Thermal|Mechanical)\s*해석|기구를\s*설계|광학\s*(설계|측정)|기구\s*(설계|개발)|금형|구조\s*해석|\bCAE\b|선행\s*설계|(2D\/3D|3D\/2D)\s*(도면|승인도)/i],
  ['control',   '제어·로보틱스',   /제어\s*(개발|알고리즘|엔지니어)|로봇\s*측위|로봇\s*제어|모션\s*제어|\bSLAM\b|로보틱스|Control\s*Algorithm|Path\s*Planning|경로\s*계획|\bRobot\s*(Engineer|Behavior|Planning|Perception)|\bRobotics\s*(Software\s*|S\/W\s*|Systems\s*)?(Engineer|Architect)/i],
  ['chem',      '화학·소재',      /소재\s*(개발|연구)|화학\s*합성|고분자|촉매|전해질|Formulation/i],
  ['bio',       '바이오·신약',     /신약|후보물질|비임상|전임상|세포\s*배양|항체|\bCMC\b|(?<!전)제형/i],
  ['clinical',  '임상·인허가',     /임상(?!\s*(진단\s*사업|기반))|Real-?World\s*Evidence|\bRWE\b|Epidemiolog|역학\s*연구|\bCRA\b|인허가|허가\s*담당|\bMSL\b|약물감시/i],
  ['qa',        '품질·QA',       /시험\s*(엔지니어|담당)|\bTest\s*Engineer|\bV&V\b|SW\s*(검증|테스트)|테스트\s*(엔지니어|담당)|\bCQC\b|\bQA\b|\bQC\b|품질\s*(관리|보증)|신뢰성|\bGMP\b|밸리데이션|품질팀|품질\s*(경영|기획|혁신|담당|엔지니어)|\bLQA\b|테스터|\bTester\b|Vehicle\s*Validation|품질\s*(고문|체계)|Quality\s*(Assurance|Engineer|Control|Manager)/i],
  ['prod',      '생산·제조',      /생산\s*\d+\s*(실|팀|파트)|생산\s*(신입|경력|직원|인력|담당)|제조할|생산원|제조원|가공\s*(기술|담당|직|경력)|설비\s*운영|통합\s*보전|예방\s*보전|자동화\s*설계|공무팀|생산\s*설비|주조|자재\s*(관리|부문|담당)|생산\s*(관리|기술|직|기능|계획|운영|팀)|제조\s*(기술|관리|직|공정|자동화)|공정\s*관리|기술직|기능직|설비\s*(엔지니어|관리|보전|유지|기술)|오퍼레이터|현장직|기계\s*보전|테크니션|\bTechnician\b|조립|스마트\s*팩토리|Smart\s*Factory|Manufacturing|Equipment\s*Engineer|\b(CNC|MCT)\b|생산\s*(기획|인턴|\()|(?<!Animation\s)Production\s*(Manager|Operator|Planner)/i],
  ['safety',    '안전·환경',      /보건\s*관리자|소방|안전\s*(관리|보건)|\bEHS\b|환경\s*안전|산업\s*안전/i],
  // 2026-12-26 새 직무 일곱 가지. 직무가 비어 있던 공고 1,284건을 읽어 보고, 우리 공고에
  // 실제로 많은데 담을 칸이 없던 일을 넣었습니다.
  ['field',     '장비·필드엔지니어', /Service\s*Engineer|Installation\s*Engineer|설치\s*엔지니어|Field\s*Engineer|Field\s*(Service|Application|Support)|Customer\s*(Support\s*)?Engineer|(Technical|Process|Software|Product)\s*Support|필드\s*(엔지니어|서비스)|\bCS\s*엔지니어|\bCE\s*엔지니어|장비\s*(엔지니어|셋업|유지\s*보수|설치)|서비스\s*엔지니어|기술\s*지원|Applications?\s*Engineer|\bFAE\b|A\/?S\s*(내근\s*)?(기사|기술|엔지니어|수리)|고객\s*지원\s*엔지니어|보호\s*필름\s*장착|정비사|차량\s*정비/i],
  ['build',     '건설·시공',      /\bConstruction\b|건설\s*견적|시공(?!하고\s*차량)|현장\s*소장|공무(?!원|팀)|건축|토목|플랜트\s*(전기\s*|기계\s*|배관\s*)?(설계|공사|건설)|공사\s*(관리|담당|감독)|전기\s*공사|건설\s*(현장|사업|관리)|감리/i],
  ['logis',     '물류·유통운영',   /물류|풀필먼트|Fulfillment|Logistics|\bSCM\b|Supply\s*Chain|입출고|배송\s*(관리|운영|기사|품질|인프라)|Last\s*Mile|S&OP|공급망\s*(관리|계획|운영|담당)|재고\s*(가용성|운영)|홀\/주방|포워딩|수출입|통관|매장\s*(운영|관리|매니저)|Warehouse|\bMFC\b/i],
  ['md',        '상품기획·MD',    /\b[AV]?MD\b(?!\s*(플랫폼|메디|학위|[/,·]\s*(PhD|PharmD|Ph\.D)))(?<!(PhD|PharmD)\s*[/,·]\s*MD)|(?<!(여신|파생|금융|수신)\s*)상품\s*(기획|소싱|운영)|바잉|\bBuyer\b|바이어|Merchandis/i],
  ['cs',        '고객상담·CS',    /고객\s*성공|Customer\s*Hero|소비자\s*상담|\bCSM\b|전화\s*상담|상담을?\s*(담당|진행)|고객\s*(상담|센터|응대|지원)(?!\s*엔지니어)|시승(?!\s*차량)|상담(원|사|팀|교사|\s*(직|운영|매니저))|\bC[SX]\b\s*(담당|운영|매니저|기획|전략|관리|Manager|Planning|Risk)|컨시어지|리셉션|Customer\s*(Service|Experience|Success|Care)|\bVOC\b/i],
  ['content',   '콘텐츠·제작',    /\bProducer\b|(?<!(사용자|미션|테스트|검증|실습|운영|시험|주행|고장|공격)\s*)시나리오(?!\s*(기반|검증|에\s*따라|편집|테스트|·))|테크니컬\s*라이터|Technical\s*Writer|(?<!히|메이플)스토리(?!지)|사운드\s*엔지니어|포토그래퍼|\bPhotographer\b|아티스트\s*의전|연습생|퍼포먼스\s*디렉터|(AI|영상|드라마)\s*크리에이터|콘텐츠\s*(기획|제작|운영|에디터|마케터|매니저)|컨텐츠\s*(기획|제작)|\bPD\b|영상\s*(편집|제작|PD)|에디터|\bA&R\b|웹툰|웹소설|애니메이션|아티스트\s*(매니|운영)|방송|통번역|번역|통역|Linguist|Translator|공연/i],
  ['finance',   '금융·투자',      /리스크\s*관리|Investment|벤처\s*투자|상품\s*개발\s*담당자(?=.*(보험|과장))|투자\s*(심사|운용|관리|전략|분석)|전략\s*투자|지분\s*투자|M&A|\bETF\b|외환\s*(운용|관리|리스크)|금융\s*사기|이상\s*거래|여신|수신\s|심사역|(증권|리서치|투자|주식|채권|퀀트)[^\n]{0,12}애널리스트|리서치\s*센터|자산\s*운용|파생|펀드|신탁|\bPB\b(?=\s*(\(|경력|채용|영업|\d))|\bAML\b|\bSTR\b|자금\s*세탁|결제\s*(정산|업무)|Settlement|보험\s*(심사|상품|계리)|계리|언더라이|Underwrit|\bFDS\b|신용\s*(평가|리스크)|기업\s*금융|\bIB\b\s*(영업|부문|본부|팀)/i],
  ['sales',     '영업',          /영업(?!\s*전산)|세일즈|\bSales\b|사업\s*개발|Account\s*(Manager|Management|Executive)|Business\s*Development|제휴|사업\s*(담당|실장|부장|총괄|운영)|Commercial\s*(Director|Solutions)|수주|판매/i],
  ['marketing', '마케팅',        /브랜딩|\bBranding\b|\bIMC\b|\bGrowth\b|(?<!로켓)그로스|광고\s*(운영|기획|집행)|\bAd\s*(Operation|Measurement|Ops)|마케팅|마케터|브랜드\s*(매니저|전략|기획|담당)|홍보|\bPR\b|Communications?\s*Manager|\bMarketing\b|\bMarketer\b|Brand\s*(Manager|Operations)|프로모션(?!\s*엔진)|커뮤니케이션팀(?!\s*소비자)|(Strategic|Corporate)\s*Communications|크리에이터\s*(운영|프로그램|커머스|파트너)/i],
  ['pm',        '기획·PM',       /(?<!시승|\[한국)서비스\s*운영|운영\s*(리더|정책)|Strategy|Strategic\s*Planning|Business\s*Operations|Product\s*Operations|서비스\s*기획|프로덕트(?!\s*본부)|\bPM\b|\bPO\b|사업\s*기획|전략\s*기획|Product\s*(Manager|Owner|Management)|제품\s*(전략|매니저)|정부\s*(지원\s*)?(과제|사업)|국책\s*과제|Program\s*(Manager|Management)|Project\s*Manager|경영\s*기획|사업\s*전략|전략\s*사업|전략\s*(담당|팀|수립)|Corporate\s*(Strategy|Planning)|(컨텐츠|콘텐츠|시스템)\s*기획자|기획\s*담당|업무\s*개발/i],
  ['design',    '디자인',        /애니메이터|\bAnimator\b|스타일\s*디렉|(?<![이자단])원화(?!\s*[·\/,]?\s*(외화|자금|대출|환율|예금|입출금))|디자인(?!\s*(검증|을\s*통합))|디자이너|\bUX\b|유저\s*리서|User\s*Research|그래픽|아트(?!\s*(센터|홀))|아티스트(?!\s*(매니|운영|관리|의|와|음악|별|를|을|가|에게|에\s*맞|곡|계약|육성|케어|IP|스케줄|활동|지원|사업))|(?<!AI\s*)모델러|일러스트|\bDesigner\b|\bArtist\b|\bVFX\b/i],
  // 2026-11-04 추가, 같은 날 수정. 변호사는 국내/해외 변호사 자격이
  // 서로 다른 채용 시장이라 하나로 묶으면 안 됩니다. "변호사" 단독
  // (자격 불명시)은 대표님 지시로 국내로 간주합니다 — 해외/영미권/
  // 국제/외국/미국/뉴욕주 같은 수식어가 "변호사" 바로 앞에 없으면
  // 전부 국내입니다. title 에서 이미 한 번 걸러지므로(rolesOf 가
  // title 매치가 있으면 본문은 보지 않음), 회사 소개문에 "변호사
  // 회원" "개업 변호사" 식으로 스쳐 지나가는 본문 오탐은 title 에
  // 아무 직무도 안 걸리는 공고(예: "AI Engineer")에서만 날 수 있는데,
  // 실제 오픈 공고로 확인했을 때 그런 오탐은 없었습니다.
  ['lawyer_kr',       '변호사(국내)', /(?<!해외\s*)(?<!영미권\s*)(?<!국제\s*)(?<!외국\s*)(?<!미국\s*)(?<!뉴욕주\s*)(?<!영미법\s*)변호사(?!\s*\(미국\))/],
  ['lawyer_intl',     '변호사(해외)', /해외\s*변호사|영미[권법]\s*변호사|국제\s*변호사|외국\s*변호사\s*자격|변호사\s*\(미국\)|미국\s*변호사|뉴욕주\s*변호사|\bJD\b\s*학위/i],
  // CPA 는 마케팅에서 Cost Per Action(또는 Acquisition)을 뜻하기도
  // 합니다. "CPA/ROAS 광고 효율" 처럼 붙어 나오면 그쪽입니다. 확인:
  // 2026-11-04 기준 CPA 로 걸린 공고 중 키다리스튜디오 퍼포먼스
  // 마케팅 1건이 "CPA/ROAS 광고 효율 개선"으로 그쪽이었습니다.
  ['cpa',             '회계사',      /공인\s*회계사|AICPA|\bCPA\b(?!\s*\/\s*ROAS)(?<!ROAS\s*\/\s*)/i],
  ['tax_accountant',  '세무사',      /세무사/],
  ['labor_attorney',  '노무사',      /노무사/],
  ['patent_attorney', '변리사',      /변리사/],
  ['legal_scrivener', '법무사',      /법무사/],
  ['hr',        '경영지원',       /(?<!통합\s)(?<!공동)(?<!재)구매(?!\s*(전환|고객|여정|자|로))|통합\s*구매|Sourcing\s*Manager|소싱\s*(경력|담당|업무)|자금\s*(담당|운영|관리)|\bFinance\b|Treasury|정산\s*담당|조직\s*문화|\bAudit|시설\s*(관리|담당)|\bFM\s*매니저|Real\s*Estate|임대차(?!\s*계약\s*중개)|원가\s*관리|부동산\s*(자산|관리|개발)|\bERM\b|인사(?!이트)|\bHR(BP)?\b|Talent\s*Acquisition|Payroll|Total\s*Rewards|(평가|성과)\s*보상|보상\s*(담당|제도)|재무|회계|세무(?!\s*사)|\bTax\b|총무|법무|\bIR\b|구매\s*담당|재경|감사(?!합니다)|변리사|Procurement|Purchasing|Accounting|Accountant|Recruit|Sourcer|채용\s*(담당|업무|전략|면접)|채용지원|비서|Executive\s*Assistant|준법|컴플라이언스|(?<!호환성·)Compliance|대관|대외\s*협력|Financial\s*Planning|FP&A|노무|급여|Legal|\bCounsel\b|경영\s*(지원|관리)|사무\s*(보조|지원)/i],
  ['research',  '연구개발',       /연구팀|연구직(?!군)|Research\s*(Engineer|Scientist)|연구원|연구소|\bR&D\b|연구\s*개발|선행\s*연구/i],
];

const ROLE_NAME = Object.fromEntries(ROLE_RULES.map(([k, label]) => [k, label]));

/** 공고 하나의 직무 코드들. 없으면 빈 배열입니다. */
/*
 * 본문에서 태그와 엔티티를 걷어내고 글자만 남깁니다.
 * 직무 분류가 본문 앞부분을 볼 때 씁니다.
 */
export const stripTags = (s) =>
  String(s || '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/*
 * 제목 → 요약 → 본문 순서로 봅니다 (2026-12-26 고침).
 *
 * 전에는 제목에 없으면 본문 앞 600자를 봤습니다. 그 600자는 대개 회사 소개라
 * 엉뚱한 직무가 붙거나(소개문의 「클라우드」「보안」), 아무것도 안 걸려 1,284건이
 * 비어 있었습니다. 요약의 한 줄(gist)은 「무엇을 할 누구」라 훨씬 정확합니다.
 *
 *   1. 제목         걸린 것 모두 (최대 3)
 *   2. 요약 한 줄    「…할 담당자」 꼴이라 뒤쪽에 나온 말이 본업입니다. 뒤에서부터 2개
 *   3. 요약 업무     두 번 넘게 나온 것 가운데 가장 많은 것 1개
 *   4. 본문 앞부분   요약이 아예 없는 공고만 (예전 방식)
 *
 * ctx.sum   그 공고의 요약 { gist, duties } 또는 null
 * ctx.inds  그 공고의 산업 이름들. 「공정 개발」이 반도체인지 가리는 데 씁니다
 */
const GENERIC_PROCESS = /공정\s*(개발|기술|엔지니어)|Process\s*(Engineer|Development|Support|Integration)|수율|\bYield\b/i;
const SEMI_WORD = /반도체|웨이퍼|식각|에칭|\bEtch\b|증착|\bC?VD\b|\bPVD\b|\bCMP\b|포토\s*(공정|리소|마스크)|\bFAB\b|OLED|디스플레이/i;
const SEMI_IND = new Set(['반도체', '전기전자']);

const LICENSE = new Set(['lawyer_kr', 'lawyer_intl', 'cpa', 'tax_accountant', 'labor_attorney', 'patent_attorney', 'legal_scrivener']);
const GAME_MAKER = new Set(['sw', 'backend', 'frontend', 'mobile', 'pm', 'design', 'content', 'qa']);
const GAME_WORD = /게임|\bM{0,2}O?RPG\b|던전|슈터|언리얼|\bUnity\b|몬스터|플레이어/i;

/*
 * 낱말 하나만으로는 믿을 수 없는 직무 (2027-01-01 「이어서 고쳐 줘」).
 * 「인허가」는 의약품·의료기기·화장품 이야기가 있을 때만 임상·인허가입니다. 건물 도면의 인허가로
 * 플랜트 전기설계와 부동산 개발이 이 직무였습니다.
 * 「시스템 엔지니어」는 로봇·차량·위성 이야기가 있으면 서버를 돌보는 일이 아닙니다.
 */
const CLINICAL_SURE = /임상(?!\s*(진단\s*사업|기반))|Real-?World\s*Evidence|\bRWE\b|Epidemiolog|역학\s*연구|\bCRA\b|\bMSL\b|약물감시/i;
const MEDICAL = /의료|의약|제약|식약|바이오|임상|화장품|건강기능|식품|임플란트|신약|허가\s*담당|\bRA\b|\bG?RA\b|\bFDA\b|\bMFDS\b|해외\s*허가/i;
const MED_IND = /제약|바이오|의료|화장품|뷰티|헬스/;
const MACHINE = /자율\s*주행|로봇|로보틱스|무인기|드론|차량|위성|발사체/;
const SYS_ENG = /시스템\s*엔지니어(링)?/g;
const DEVOPS = ROLE_RULES.find(([k]) => k === 'devops')[2];
const weak = (k, text, inds) =>
  (k === 'clinical' && !CLINICAL_SURE.test(text) && !MEDICAL.test(text) && !(inds || []).some((x) => MED_IND.test(x)))
  || (k === 'sw' && /Engineering\s*Manager/i.test(text) && !/소프트웨어|개발|플랫폼|서비스|Software|Platform|Service|Backend|Frontend/i.test(text))
  || (k === 'devops' && MACHINE.test(text) && !DEVOPS.test(text.replace(SYS_ENG, ' ')));

const lastAt = (re, text) => {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let at = -1;
  for (const m of text.matchAll(g)) at = m.index + m[0].length;
  return at;
};
const countOf = (re, text) => {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  return [...text.matchAll(g)].length;
};

/*
 * 제목과 요약에서 회사 이름을 지우고 봅니다 (2027-01-01 전체 검수).
 * 「[메가존클라우드] DELL Inside Sales」의 클라우드를 직무로 읽어 그 회사 공고 124건이 영업·디자인까지
 * 모두 인프라·DevOps 였습니다. 지우고 나서 아무 직무도 안 나오면 전처럼 제목 그대로 봅니다.
 */
/* 공고의 회사명 칸과 제목 앞 [회사]의 적는 법이 다른 곳 */
const TITLE_NAME = { 'NAVER WEBTOON': '\\[네이버웹툰\\]', 쿠팡: '\\[쿠팡풀필먼트서비스\\]' };
const nameOut = (company) => {
  const n = String(company || '').replace(/㈜|\(주\)|주식회사/g, '').trim();
  if (n.length < 2 || /건축$/.test(n)) return (x) => x;   // 「해안건축」은 이름이 곧 하는 일입니다
  const re = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*') + (TITLE_NAME[n] ? `|${TITLE_NAME[n]}` : ''), 'gi');
  return (x) => String(x || '').replace(re, ' ');
};

export const rolesOf = (job, ctx = {}) => {
  const cut = nameOut(job.company);
  const whole = job.title || '';
  const title = cut(whole);
  const sum = ctx.sum ? { ...ctx.sum, gist: cut(ctx.sum.gist) } : null;
  let from = title;
  const sure = (text) => (k) => !weak(k, `${whole}\n${(ctx.sum || {}).gist || ''}\n${text}`, ctx.inds);
  let got = ROLE_RULES.filter(([, , re]) => re.test(title)).map(([k]) => k).filter(sure(title)).slice(0, /Full-?\s*Stack|풀\s*스택/i.test(title) ? 4 : 3);
  if (!got.length && sum && sum.gist) {
    from = sum.gist;
    got = ROLE_RULES.map(([k, , re]) => [k, lastAt(re, from)]).filter(([, at]) => at >= 0)
      .sort((a, b) => b[1] - a[1]).map(([k]) => k).filter(sure(from)).slice(0, 2);
  }
  if (!got.length && sum && (sum.duties || []).length) {   // 한 번만 스친 말은 믿지 않습니다
    from = sum.duties.join('\n');
    got = ROLE_RULES.map(([k, , re]) => [k, countOf(re, from)]).filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1]).map(([k]) => k).filter(sure(from)).slice(0, 1);
  }
  if (!got.length && !sum) {
    // 태그를 먼저 벗기고 자릅니다 (2026-10-28). HTML 600자의 절반이 태그였습니다.
    from = stripTags(job.description).slice(0, 600);
    if (from) got = ROLE_RULES.filter(([, , re]) => re.test(from)).map(([k]) => k).slice(0, 3);
  }
  if (!got.length && title !== whole) {
    from = whole;
    got = ROLE_RULES.filter(([, , re]) => re.test(whole)).map(([k]) => k).slice(0, 3);
  }
  if (!got.length && /시스템\s*(엔지니어|Engineer)/i.test(whole) && MACHINE.test(whole)) got = ['control'];
  const p = got.indexOf('process');
  if (p >= 0 && GENERIC_PROCESS.test(from) && !SEMI_WORD.test(from)
      && ctx.inds && !ctx.inds.some((x) => SEMI_IND.has(x))) {
    if (got.includes('prod')) got.splice(p, 1); else got[p] = 'prod';
  }
  /* 자격은 제목에 없어도 답니다. 세무사를 찾는 사람에게는 「세무 담당자(세무사 자격)」도 그 자리입니다. */
  if (got.includes('hr') && !got.some((k) => LICENSE.has(k)) && sum && sum.gist) {
    for (const [k, , re] of ROLE_RULES) {
      if (LICENSE.has(k) && got.length < 3 && re.test(sum.gist)) got.push(k);
    }
  }
  /* 게임 회사의 개발·기획·그래픽 공고는 「게임개발」에서도 찾을 수 있게 함께 답니다.
     본업(첫 번째)은 그대로 둡니다. 글에 게임 이야기가 있을 때만입니다. */
  if (got.length && got.length < 3 && !got.includes('gamedev')
      && (ctx.inds || []).some((x) => x.startsWith('게임')) && GAME_MAKER.has(got[0])
      && GAME_WORD.test(`${whole}\n${ctx.sum ? ctx.sum.gist || '' : ''}`)) got.push('gamedev');
  return got;
};

export const roleName = (code) => ROLE_NAME[code] || code;
