/*
 * 검색어 맞추기 (2026-12-27)
 * ------------------------------------------------------------
 * 공고 검색(src/v2/views.js)과 저장 검색 알림(worker/index.js)이 같이 씁니다.
 * 전에는 친 글자가 공고에 그대로 있어야만 나왔습니다. 「자바」·「웹개발자」·「엘지전자」는
 * 공고가 있는데도 0건이었고, 「신입」은 경력 칸을 보지 않아 제목에 적힌 것만 나왔습니다.
 *
 * 띄어 쓴 낱말은 모두 맞아야 합니다. 낱말 하나는 아래 가운데 하나라도 맞으면 됩니다.
 *   1) 글자 그대로          2) 띄어쓰기만 다른 것 (시스템엔지니어 = 시스템 엔지니어)
 *   3) 같은 뜻의 다른 표기 (SAME)   4) 직무를 가리키는 말이면 그 직무가 본업인 공고 (JOB)
 *      본업은 직무 가운데 첫째입니다. 둘째 직무까지 보면 「마케터」에 개발 공고가 섞였습니다.
 * 영문 세 글자 이하(AI·IT·HR·PM)는 낱말 첫머리에서만 찾습니다. 「AI」에 affairs 가,
 * 「IT」에 security 가 걸렸습니다. 두 글자는 낱말 전체가 같아야 합니다(TWO 에 적은 꼬리만 허용).
 * 「RA」에 RAG·Radar 가, 「PO」에 Pool·Policy 가, 「SK」에 sketchup 이 걸렸습니다 (2027-01-01).
 *
 * 다른 파일을 불러오지 않습니다(워커와 브라우저에서 함께 씁니다).
 *
 * 2027-01-01 전체 검수에서 고친 것 (대표님 승인 「모두 고쳐 줘」)
 *   · 동네 이름  「판교」·「역삼동」·「강남역」은 셋째 칸(places, src/place.js placeWords)에서 찾습니다.
 *     공고의 근무지 칸에 적힌 말만 들어 있어, 본문에 스친 지명에는 걸리지 않습니다.
 *   · 정식 이름  「서울시」·「부산광역시」·「경상남도」·「수원시」
 *   · 쉼표·빗금  「쿠팡, 물류」·「UX/UI」도 두 낱말로 봅니다.  「삼성전자채용」은 채용을 떼고 찾습니다.
 *   · 다른 낱말에 들어 있는 회사 이름  「테스」에 테스트가, 「토스」에 판토스가 걸리던 것 (INSIDE)
 *   · 산업 이름  「자동차부품」은 그 산업에 넣은 회사의 공고입니다. 공고에는 그 말이 없어 0건이었습니다.
 *   · 프로그램 이름  「포토샵」·「피그마」·「파이토치」. 공고마다의 목록은 src/tools.js 가 만듭니다.
 */
/* 게임개발은 뺐습니다 — 그림·효과 직무도 들어 있습니다. 게임 프로그래머는 제목이나 다른 직무로 걸립니다. */
const DEV = ['백엔드', '프론트엔드', '모바일', '소프트웨어개발', '임베디드·펌웨어'];
/* 낱말 → 직무 이름(src/roles.js). 직무 분류가 그대로 그 뜻인 것만 둡니다. */
const JOB = {
  개발자: DEV, 프로그래머: DEV, developer: DEV, 개발팀: DEV, 개발: DEV,
  웹개발자: ['프론트엔드', '백엔드'], 웹개발: ['프론트엔드', '백엔드'],
  앱개발자: ['모바일'], 앱개발: ['모바일'],
  프론트: ['프론트엔드'], frontend: ['프론트엔드'], backend: ['백엔드'], 서버개발자: ['백엔드'], 서버개발: ['백엔드'],
  디자이너: ['디자인'], designer: ['디자인'], 마케터: ['마케팅'], marketer: ['마케팅'], marketing: ['마케팅'],
  기획자: ['기획·PM'], 기획팀: ['기획·PM'], 영업사원: ['영업'], sales: ['영업'], 세일즈: ['영업'], 연구원: ['연구개발'], 연구직: ['연구개발'],
  정보보안: ['보안'], 정보보호: ['보안'], mle: ['AI·머신러닝'],
  fe: ['프론트엔드'], be: ['백엔드'], 프론트엔드: ['프론트엔드'], 백엔드: ['백엔드'], 'front-end': ['프론트엔드'], 'back-end': ['백엔드'],
  콜센터: ['고객상담·CS'], 상담원: ['고객상담·CS'], 상담사: ['고객상담·CS'], 고객지원: ['고객상담·CS'], 고객센터: ['고객상담·CS'],
  환경안전: ['안전·환경'], 안전환경: ['안전·환경'], 안전보건: ['안전·환경'], 산업안전: ['안전·환경'], 안전관리: ['안전·환경'], ehs: ['안전·환경'], hse: ['안전·환경'], esh: ['안전·환경'],
  경영지원: ['경영지원'], 기구설계: ['기구설계'], 기계설계: ['기구설계'],
  javascript: ['프론트엔드'], 자바스크립트: ['프론트엔드'],
};
/* 낱말 → 산업 이름(companies.json). 공고에 잘 안 적히는 산업 이름만 둡니다. */
const IND = { 의약품: ['제약바이오'], 반도체: ['반도체'], 바이오: ['제약바이오'], 제약: ['제약바이오'], 금융: ['금융'], 로봇: ['로봇'], robot: ['로봇'], 자동차: ['자동차부품'], 바이오업계: ['제약바이오'], 제약회사: ['제약바이오'], 제약업계: ['제약바이오'], 바이오회사: ['제약바이오'], 반도체회사: ['반도체'], 반도체기업: ['반도체'], 로봇회사: ['로봇'], 금융회사: ['금융'], 금융권: ['금융'], it회사: ['IT'], it기업: ['IT'], 자동차부품회사: ['자동차부품'], 건설회사: ['건설·운송·에너지'], 건설사: ['건설·운송·에너지'], 화학회사: ['중공업·화학·소재'], 전자회사: ['전기전자'], 자동차부품: ['자동차부품'], 자동차부품사: ['자동차부품'], 제약바이오: ['제약바이오'], 전기전자: ['전기전자'] };
/* 낱말 → 같은 뜻으로 함께 찾을 표기 */
const PART = ['아르바이트', '알바', '파트타임', '파트 타임', '파트타이머', '단시간', 'part-time', 'part time', 'parttime'];
const SAME = {
  개발자: ['프로그래머', 'programmer'], 디자이너: ['designer', 'デザイナー'], buyer: ['구매 담당', '구매담당'], 바이어: ['구매 담당', '구매담당'], 운전: ['forklift driver'], db: ['데이터베이스', 'database'],
  데이터분석가: ['data analyst', 'data analysis', '데이터 분석가', '데이터 애널리스트'], dataanalyst: ['data analyst', '데이터 분석가'],
  프로덕트매니저: ['product manager', '프로덕트 매니저'], productmanager: ['product manager', '프로덕트 매니저'],
  프로덕트오너: ['product owner', '프로덕트 오너', 'po'], productowner: ['product owner', '프로덕트 오너', 'po'], po: ['product owner', '프로덕트 오너'],
  프로젝트매니저: ['project manager', '프로젝트 매니저'], projectmanager: ['project manager', '프로젝트 매니저'],
  안드로이드: ['android'], android: ['안드로이드'], 데브옵스: ['devops'], devops: ['데브옵스'], k8s: ['kubernetes', '쿠버네티스'], kubernetes: ['쿠버네티스', 'k8s'],
  인턴: ['intern'], 인턴십: ['intern', '인턴'], intern: ['인턴'], internship: ['intern', '인턴'],
  알바: PART, 아르바이트: PART, 파트타임: PART, 디스플레이: ['display', '=oled', '=lcd'], display: ['디스플레이'],
  'part-time': PART, parttime: PART, '3dsmax': ['3ds max'], powerbi: ['power bi'], skshieldus: ['sk쉴더스'], im뱅크: ['im 뱅크'],
  ra: ['regulatory affairs', '허가제목'], 산업디자인: ['산업 디자인', 'industrial design', '제품 디자인', '제품디자인', 'cmf'], 경력직: ['경력'], 하계인턴: ['인턴', 'intern'], 동계인턴: ['인턴', 'intern'], 여름인턴: ['인턴', 'intern'], 겨울인턴: ['인턴', 'intern'], adt캡스: ['sk쉴더스'], 캡스: ['sk쉴더스'], 일러스트: ['illustrator', '일러스트레이터'], 포폴: ['포트폴리오'], 신입사원: ['신입'], 대졸신입: ['신입'], 코딩: ['개발'], 임원: ['chief', '본부장', '=cfo', '=cto', '=cso', '=cmo', '=coo', '=ceo', '총괄'], 일러스트레이션: ['일러스트'], go: ['go·rust', 'golang'], nc소프트: ['=nc'],
  자바: ['java'], 파이썬: ['python'], 스프링: ['spring'], 리액트: ['react'], 코틀린: ['kotlin'], 스위프트: ['swift'], 플러터: ['flutter'],
  도커: ['docker'], 쿠버네티스: ['kubernetes', 'k8s'], javascript: ['node.js'], 자바스크립트: ['javascript', 'node.js'], 타입스크립트: ['typescript'],
  unity: ['유니티'], unreal: ['언리얼'], 오토사: ['autosar'], 인공지능: ['ai'], 온라인: ['online'], ml: ['머신러닝'], 엑셀: ['excel'], excel: ['엑셀'],
  소프트웨어: ['sw', 's/w'], sw: ['소프트웨어', 's/w'], 하드웨어: ['hw', 'h/w'], hw: ['하드웨어', 'h/w'],
   품질관리: ['제조품질', '=qc', 'quality control'], 회계: ['결산·세무', 'accounting'], accounting: ['회계', '결산·세무'], 해외근무: ['주재원', '해외'], 해외취업: ['주재원', '해외'],
  인사: ['hr'], hr: ['인사'], 피엠: ['pm'], 엠디: ['md'], 큐에이: ['qa'], 세일즈: ['sales'],
  현대차: ['현대자동차'], 기아차: ['기아'], 당근마켓: ['당근'], 네이버: ['naver'], kakao: ['카카오'], toss: ['토스'], samsung: ['삼성'], hyundai: ['현대'],
  엔씨소프트: ['=nc'], ncsoft: ['=nc'],   // = 는 그 낱말과 똑같을 때만
  티빙: ['tving'], 아프리카tv: ['soop'], 노션: ['notion'], 펍지: ['pubg'], krafton: ['크래프톤'], coupang: ['쿠팡'],
  /* 프로그램·언어 이름 (src/tools.js 의 이름과 같게 적습니다) */
  포토샵: ['photoshop'], 일러스트레이터: ['illustrator'], 인디자인: ['indesign'], 프리미어: ['premiere'], 프리미어프로: ['premiere'], 애프터이펙트: ['aftereffects'],
  피그마: ['figma'], 파이토치: ['pytorch'], 텐서플로: ['tensorflow'], 텐서플로우: ['tensorflow'], 솔리드웍스: ['solidworks'], 오토캐드: ['autocad'],
  카티아: ['catia'], 크레오: ['creo'], 매트랩: ['matlab'], 태블로: ['tableau'], 지라: ['jira'], 블렌더: ['blender'], 스케치업: ['sketchup'],
  nodejs: ['node.js'], 노드js: ['node.js'], golang: ['go·rust'], 카프카: ['kafka'], 레디스: ['redis'], 오라클: ['oracle'], 테라폼: ['terraform'], 토익: ['toeic'], 오픽: ['opic'],
};
/*
 * 서로 바꿔 쓰는 말 (2027-01-01 검색어 2,148개 점검)
 * 한 줄에 적은 말은 어느 것으로 쳐도 모두 찾습니다. 위 SAME 은 한쪽 방향만 찾습니다.
 * 「linux」 4건·「리눅스」 325건처럼 표기에 따라 건수가 크게 달랐습니다.
 */
const EQ = [
  ['fae', 'field application engineer', '필드 애플리케이션'],  ['엔지니어', 'engineer'], ['엔지니어링', 'engineering'], ['사이언티스트', 'scientist'], ['애플리케이션', 'application'], ['커스터머', 'customer'], ['프로그램', 'program'], ['프로세스', 'process'], ['어카운트', 'account'], ['이그제큐티브', '이그제큐티브', 'executive'],
  ['하드웨어개발', '하드웨어엔지니어', 'hw engineer', 'hardware engineer'], ['웹', 'web'], ['앱', 'app'],
  ['패션', '의류', 'fashion'], ['바이어', 'buyer'], ['포토그래퍼', 'photographer', '사진작가', '사진제목'], ['클리니컬', 'clinical'], ['리서치', 'research'], ['프리세일즈', 'presales', 'pre-sales', 'pre sales', '프리 세일즈'],
  ['디자인', 'design'], ['로봇', 'robot', '로보틱스'], ['재무', 'finance', 'financial', 'treasury'], ['구매', 'procurement', 'purchasing', 'sourcing'], ['물류', 'logistics'], ['품질', 'quality'], ['마케팅', 'marketing'], ['영업', 'sales'], ['개발자', 'developer'],
  ['데이터베이스', 'database', 'dba', '디비', 'db 관리', 'db관리', 'db 운영', 'db 엔지니어', 'db engineer', 'db 설계', 'db 개발', 'db admin'], ['소프트웨어', 'software', 'sw', 's/w'], ['하드웨어', 'hardware', 'hw', 'h/w'], ['uiux', 'ui/ux', 'ux/ui', 'ui·ux', 'ux·ui', 'uxui', 'ui ux', 'ux ui'], ['r&d', 'rnd', 'research and development'],
  ['운전기사', '수행기사', '운전직', '운전원', '배송기사', '드라이버', 'driver'], ['프론트', '프런트'], ['프론트데스크', '프런트데스크', '프런트팀', '프론트팀', 'front desk'], ['쿠팡이츠', 'coupang eats', '이츠'], ['skon', '=sk on', 'sk온'],
  ['영상편집', '영상편집자', '영상제작', 'video editor'], ['통번역', '통·번역', '통역', '번역', '통번역사', '통역사', '번역가', 'translator', 'interpreter'], ['경기광주', '경기 광주'],
  ['몽고디비', 'mongodb'], ['앤시스', 'ansys'], ['베릴로그', 'verilog'], ['장고', 'django'], ['현장직', '생산직', '기능직', '오퍼레이터', 'operator', '생산 사원'], ['기술지원', 'technical support'], ['머신러닝', 'machine learning', 'ml'], ['정보보안', '정보보호', 'information security'],
  ['리눅스', 'linux'], ['아키텍트', 'architect'], ['스페셜리스트', 'specialist'], ['애널리스트', 'analyst'], ['디렉터', 'director'], ['헤드', 'head of', 'head,'],
  ['코디네이터', 'coordinator'], ['컨설턴트', 'consultant'], ['매니저', 'manager'], ['어시스턴트', 'assistant'], ['프로듀서', 'producer', '피디', '=pd', 'pd'],
  ['솔루션아키텍트', '솔루션 아키텍트', 'solution architect', 'solutions architect'], ['데이터사이언티스트', '데이터 사이언티스트', 'data scientist', '데이터 과학자'],
  ['데이터엔지니어', '데이터 엔지니어', 'data engineer'], ['비즈니스애널리스트', '비즈니스 애널리스트', 'business analyst'], ['메디컬라이터', '메디컬 라이터', 'medical writer'],
  ['리크루터', 'recruiter', 'recruiting', 'talent acquisition', '채용·hr 운영'], ['조종사', '파일럿', 'pilot'], ['지게차', 'forklift'],
  ['컴퓨터비전', '컴퓨터 비전', 'computer vision', 'vision ai', '비전모델'], ['자연어처리', '자연어 처리', 'nlp', 'natural language'],
  ['무역', '수출입', '포워딩'], ['cpa', '회계사', '공인회계사'], ['일본어', '일어', 'japanese'], ['중국어', 'chinese'], ['영어', 'english'],
  ['법무', 'legal', '변호사', 'counsel', 'lawyer'], ['프론트엔드', 'frontend', 'front-end', 'front end', 'fe', '프론트 엔드'], ['백엔드', 'backend', 'back-end', 'back end', 'be', '백 엔드'],
  ['채용담당자', '채용담당', '리크루팅', '채용 담당', '채용담당자', 'recruiter', 'recruiting', 'talent acquisition', '채용·hr 운영'], ['감사', 'audit', 'auditor'], ['검증', 'verification', 'validation'], ['아날로그', 'analog'], ['반도체', 'semiconductor'], ['로보틱스', 'robotics', '로봇공학'],
  ['재택근무', '재택', '원격근무', '리모트', 'remote', '원격 근무'], ['경력무관', '무관', '경력 무관'], ['콘텐츠', '컨텐츠', 'content'], ['보안', 'security'],
  ['풀스택', '풀 스택', 'fullstack', 'full stack', 'full-stack'], ['스프링부트', 'springboot', 'spring boot', 'spring'], ['vue.js', 'vuejs', '뷰js', 'vue'], ['nextjs', 'next.js', '넥스트js'],
  ['리액트네이티브', 'reactnative', 'react native', 'flutter·rn'], ['닷넷', '.net', 'dotnet'], ['씨샵', 'c#'], ['세일즈포스', 'salesforce'], ['캐드', 'cad'], ['애저', 'azure'], ['ts', 'typescript'],
  ['ros2', 'ros'], ['systemverilog', 'verilog'], ['러스트', 'rust'], ['스파크', 'spark'], ['병특', '병역특례'], ['데이터', 'data'], ['알고리즘', 'algorithm'], ['레이저', 'laser'],
  ['유튜브', 'youtube'], ['더존', 'douzone'], ['파워bi', 'powerbi'], ['3교대', '교대근무', '2교대'], ['마야', 'maya'], ['ga4', '구글애널리틱스', 'googleanalytics'],
  ['인턴십', '인턴'], ['물류센터', '풀필먼트센터', 'fulfillment center'], ['판매', '판매직', '판매사원'], ['기계설계', '기구설계', 'mechanical design'],
  /* 셋째 점검(많이 치는 말 329개, 2027-01-01) */
  ['일반사무', '사무직', '사무보조', '사무 보조', '사무행정', '사무지원', '사무 지원', '행정 지원', '행정지원'], ['조리사', '요리사', '조리', '조리원', '셰프', '쉐프', 'chef', '찬모', '주방', '파티셰'], ['은행원', '텔러', 'teller', '수신창구', '영업점 파트'],
  ['무역사무', '수출입', '무역', '수출입·통관'], ['제품디자이너', '프로덕트디자이너', '프로덕트 디자이너', '제품 디자이너', 'product designer', '제품디자인'], ['테스터', 'tester'], ['바리스타', 'barista'], ['강사', 'instructor', '트레이너', 'trainer'],
  ['에디터', 'editor'], ['작가', '라이터', 'writer', '시나리오'], ['홍보', '=pr', 'public relations'], ['sre', 'site reliability', '사이트 신뢰성'], ['생산기술', 'manufacturing engineer', 'production engineer', '제조기술'],
  ['품질보증', 'quality assurance', 'qa제목'], ['연구원', '연구직', 'researcher', '리서처', 'research scientist'], ['사업개발', 'business development', '=bd', '비즈니스 개발'], ['텔레마케터', '텔레마케팅', '전화상담', '전화 상담', '아웃바운드', 'telemarketing'],
  ['배송', '배달', 'delivery'], ['계약직', '기간제', 'fixed-term', 'fixed term'],
  /* 넷째 점검(새 말 356개): 한글 이름과 영문 제목, 줄임말, 옛 이름 */
  ['공정기술', '공정엔지니어', 'process engineer', 'process engineering', '공정개발', '공정 개발', '공정 엔지니어'], ['소싱', 'sourcing'], ['조달', 'procurement', '구매조달'], ['핀테크', 'fintech'], ['내부감사', '내부 감사', 'internal audit', 'it auditor', 'it audit'],
  ['평가보상', '평가·보상', '평가/보상', 'c&b', 'compensation', '성과보상', '보상기획'], ['cx', '고객경험', '고객 경험', 'customer experience'], ['영업지원', '영업 지원', 'sales operation', 'sales admin', 'sales support'],
  ['입출고', '입/출고', '입·출고', '출고', '입고'], ['제빵', '베이커리', '파티셰', '제과', 'bakery', '제빵사', '베이커'], ['제제연구', '제제', '제형', 'formulation', '제제공정'], ['모터제어', '모터 제어', 'motor control', '모터 설계·제어', '전동기 제어'],
  ['굿즈', '=merch', 'merchandise', '캐릭터상품', '캐릭터 상품'], ['야간', '심야', '=night', 'night shift'], ['항공우주', '우주항공', '발사체', '인공위성', '위성', 'aerospace', '우주', 'satellite'], ['점장', '매장매니저', '매장관리자', '부점장', '스토어매니저', '스토어 매니저', 'store manager'],
  ['3d디자이너', '3d 디자이너', '3d 모델러', '3d 아티스트', '3d artist', '3d modeler', '3d 디자인', '3d 그래픽', '모델러'], ['칩검증', '칩 검증', 'design verification', 'rtl 검증', 'soc 검증', 'soc verification', '설계 검증', 'silicon validation'], ['레이아웃', 'layout', 'physical design'],
  ['펀드매니저', '운용역', '자산운용', 'fund manager', '펀드 매니저', 'portfolio manager'], ['여신', '대출', 'credit', 'lending', 'loan'], ['esg', 'sustainability', '지속가능'], ['조직문화', 'culture'], ['인플루언서', 'influencer'], ['호텔', 'hotel'], ['계리사', '계리', 'actuary', 'actuarial'],
  ['현장소장', '현장대리인', '현장 소장'], ['헬스케어', 'healthcare'], ['시니어', 'senior', '=sr'], ['주니어', 'junior', '=jr'], ['팀장', 'team lead', 'team leader', '팀리더', '팀 리더'], ['개인정보보호', '개인정보', 'privacy', 'cpo'], ['임상시험', '임상제목', 'clinical trial', 'clinical research'],
  ['테크니컬아티스트', '테크니컬 아티스트', 'technical artist'], ['추천시스템', '추천 시스템', '추천·검색', 'recommendation', 'recommender', '추천 모델', '추천알고리즘'], ['정비사', '정비', '설비보전', 'maintenance technician', '정비원'],
  ['손해사정사', '손해사정', '손해 사정', 'claims adjuster'], ['수석', 'principal'], ['책임', '책임연구원', '책임급'], ['그로스', 'growth'], ['퍼포먼스', 'performance'], ['전기차', 'electric vehicle', '=ev', '전동화'], ['사이버보안', '사이버 보안', 'cybersecurity', 'cyber security'], ['공급망', 'supply chain'], ['번역가', '통번역', 'linguist', 'localization', '로컬라이제이션'],
  ['고객성공', '고객 성공', 'customer success', '=csm'], ['세무', 'tax'], ['급여', 'payroll'], ['가격', 'pricing', '프라이싱'], ['자율주행', 'autonomous driving', 'autonomous', 'autonomy', 'self-driving'], ['커뮤니케이션', 'communications'], ['정책', 'policy'], ['자동화', 'automation'], ['통합', 'integration'], ['펌웨어', 'firmware'], ['임베디드', 'embedded'],
  ['인프라', 'infrastructure', 'infra'], ['컴플라이언스', 'compliance', '준법감시'], ['머천다이저', 'merchandiser', '=md'], ['플래너', 'planner'], ['휴머노이드', 'humanoid'], ['파트너십', 'partnership', '제휴'], ['공공', 'public sector'], ['의료', 'medical'], ['디지털', 'digital'], ['전략', 'strategy', 'strategic'], ['운영', 'operations'], ['연구', 'research'], ['관리', 'management'],
  /* 여덟째 점검(처음 보는 말 300개) */
  ['채용매니저', '채용 매니저', '채용담당자', '채용 담당', 'recruiter', 'recruiting', 'talent acquisition', '채용·hr 운영'], ['언론홍보', '언론 홍보', '홍보', '=pr', 'public relations'], ['데이터기획', '데이터기획자', '데이터기획제목'],
  ['아티스트매니저', '아티스트 매니저', '아티스트 매니지먼트', '아티스트매니지먼트', 'artist management', 'artist manager', '아티스트 운영'], ['리스크', 'risk'], ['regulatoryaffairs', 'regulatory affairs', 'ra', '허가제목'], ['pmm', 'productmarketingmanager', 'product marketing manager', 'product marketing'],
  ['uidesigner', 'ui designer', 'ui디자이너', 'ui 디자이너'], ['uxdesigner', 'ux designer', 'ux디자이너', 'ux 디자이너'], ['신용분석', '신용 분석', '여신심사', '여신 심사', '여신·심사'], ['사내커뮤니케이션', '사내 커뮤니케이션', '사내소통', '조직문화', '조직문화·사내소통'],
  ['블록체인개발자', '블록체인 개발자', '블록체인엔지니어', '블록체인 엔지니어', 'blockchain engineer', 'blockchain developer'], ['음향', '사운드', '오디오', 'sound', 'audio'], ['진동', 'nvh'], ['약무', '약사', 'pharmacist'], ['채권관리', '채권 관리', '채권제목'],
  ['warehouse', '물류센터', 'fulfillment center'], ['nurse', '간호사'], ['qm', 'quality management', '품질경영제목'], ['ug', 'nx', 'ugnx', 'ug nx', 'ug/nx'], ['시간선택제', '시간제', '파트타임', '단시간', 'part-time'], ['학력무관', '학력 무관', '학력제한없음'], ['연구원', '연구보조원'],
  /* 일곱째 점검(처음 보는 말 300개) */
  ['컴파일러', 'compiler'], ['커널', 'kernel'], ['재무기획', 'fp&a', 'financial planning', 'fp & a'], ['ai리서처', 'research engineer', 'ai researcher', 'ai research', '리서치 엔지니어'], ['풀스택', 'full-stack', 'fullstack', 'full stack', '풀 스택'], ['풀스택개발자', '풀스택', 'full-stack', 'fullstack', 'full stack', '풀 스택'], ['풀스택엔지니어', '풀스택', 'full-stack', 'fullstack', 'full stack'],
  ['전기엔지니어', '전기 엔지니어', 'electrical engineer', '전기설계', '전기 설계', '전장설계'], ['법인영업', '기업영업', '기업 영업', 'b2b 영업', 'b2b영업', 'b2b sales'], ['채용형인턴', '채용형 인턴', '채용연계형', '채용 연계형', '채용전제형', '채용전환형', '전환형 인턴', '채용연계'], ['리드', 'lead', '리더제목'], ['파트장', '파트리더', '파트 리더', '파트리드', '파트 리드', 'part lead', '파트 lead'], ['idc', '데이터센터', 'data center', 'datacenter', '데이터 센터'],
  ['패션마케팅', '패션 마케팅', '패션마케터'], ['캘리포니아', 'california'], ['iso9001', 'iso 9001', '품질경영 iso'], ['iso13485', 'iso 13485'], ['6시그마', '식스시그마', 'six sigma', '6sigma'], ['전문대졸', '초대졸', '전문대', '전문학사'],
  ['실리콘밸리', '실리콘벨리', 'silicon valley', '서니베일', '마운틴뷰', '팔로알토', '산타클라라', '산호세', '멘로파크', '쿠퍼티노'], ['대덕연구단지', '대덕특구', '대덕'], ['오송생명과학단지', '오송'], ['여수산단', '여수국가산단', '여수'], ['피플펀드', 'pfct', '피에프씨티'], ['swe', 'software engineer'], ['sdet', '테스트 자동화', 'test automation'], ['dx', '디지털 전환', 'digital transformation', '디지털전환'],
  ['원자재구매', '원료구매', '원료 구매', '원자재 구매', 'raw material'], ['주간근무', '주간제목'], ['필드서비스엔지니어', '필드 서비스 엔지니어', 'field service engineer'],
  /* 여섯째 점검(처음 보는 말 1,160개) */
  ['에칭', '식각', 'etch', 'etching', '식각(etch)'], ['시간제', '파트타임', '파트타이머', '단시간', 'part-time', 'part time'], ['4조2교대', '4조3교대', '3조2교대', '2조2교대', '4조 2교대', '4조 3교대', '3조 2교대', '교대근무', '교대 근무', '교대'], ['야간근무', '야간 근무', '야간', '심야'], ['국가유공자', '유공자', '보훈'], ['공개채용', '공채'],
  ['as', 'a/s', 'as기사', 'a/s기사', '수리기사', '서비스기사', 'after service', '애프터서비스'], ['설치기사', '설치 기사', '설치'], ['용접사', '용접'], ['밀링', 'mct', '선반가공', '선반 가공', 'cnc', '선반밀링'], ['원가회계', '원가관리', '원가'], ['연결결산', '연결회계', '연결 결산', '연결 회계'], ['준법감시인', '준법감시'], ['사내변호사', '사내 변호사', '변호사', 'counsel', 'in-house'], ['hrbp', 'hr business partner', 'people partner', 'hr bp'],
  ['hrd', '교육담당', '교육담당자', '인재육성', '인재개발', '교육 담당', '교육팀', 'talent development', 'learning'], ['테크리크루터', '테크 리크루터', 'tech recruiter', 'technical recruiter', '리크루터', '채용 담당', '채용담당'], ['병원영업', '병원 영업', '병의원영업', '병·의원영업', '병의원 영업', '제약영업·mr'], ['키어카운트', '키어카운트매니저', 'key account', 'kam'], ['ae', 'account executive', '어카운트 이그제큐티브'], ['tpm', 'technical program manager', '테크니컬 프로그램 매니저'],
  ['gui디자이너', 'gui', 'ui 디자이너', 'ui디자이너', 'ui 아티스트'], ['모션그래픽', '모션 그래픽', '모션디자이너', '모션 디자이너', '모션디자인', 'motion graphic', 'motion designer'], ['아트디렉터', '아트 디렉터', 'art director'], ['이펙터', '이펙트', 'vfx', 'effect artist', 'fx artist'], ['모델러', '모델링 담당', '모델링담당', 'modeler', '3d 모델링', '모델링제목'], ['게임운영자', '게임 운영자', '게임운영', '게임 운영'],
  ['음악', '뮤직', '음원', '음반', 'music'], ['만화', '웹툰'], ['엘라스틱서치', 'elasticsearch', '엘라스틱 서치'], ['에어플로우', 'airflow'], ['앰플리튜드', 'amplitude'], ['챗지피티', '챗gpt', 'chatgpt', 'gpt'], ['포스트그레스', 'postgres', 'postgresql', '포스트그레sql'], ['그라파나', 'grafana'], ['브레이즈', 'braze'], ['랭체인', 'langchain'], ['스노우플레이크', '스노플레이크', 'snowflake'], ['고랭', 'golang', 'go언어'], ['시샵', 'c#', '씨샵'],
  ['앤서블', 'ansible'], ['쇼피', 'shopee'], ['큐텐', 'qoo10'], ['라자다', 'lazada'], ['컴퓨터활용능력', '컴활'], ['신소재공학', '재료공학', '신소재'], ['소방안전관리자', '소방안전', '소방 안전', '소방'], ['건물관리', '빌딩관리', '건물 관리', '시설관리', '시설관리·fm'], ['검사원', '검사 담당', '검사담당', '품질검사', '검사제목'], ['유틸리티', 'utility'], ['클린룸', 'cleanroom', 'clean room'], ['원료의약품', '원료qa', '의약(api)', 'api생산', '원료 의약품'],
  ['치과', '덴탈', 'dental', '임플란트'], ['침해사고대응', '침해대응', '침해사고', 'cert', '침해 대응', '침해사고 대응'], ['화이트해커', '모의해킹', '모의해킹·취약점진단'], ['네트워크관리자', '네트워크 관리자', '네트워크관리', '네트워크 엔지니어', '네트워크엔지니어', 'network engineer', '네트워크 운영', '네트워크 담당'], ['오픈스택', 'openstack'], ['자금세탁방지', 'aml', '자금세탁'], ['선박', '해운', '조선소', '조선해양', '선사', 'ship'], ['cse', 'customer engineer', 'customer support engineer', 'cust supp', 'c/e'],
  ['니케', 'nikke', '승리의 여신', '시프트업'], ['자이', 'gs건설'], ['카이', 'kai', '한국항공우주'], ['케뱅', '케이뱅크'], ['카카오t', '카카오택시', '카카오내비', '카카오모빌리티'], ['롯데리아', '엔제리너스', '롯데지알에스', '롯데grs'], ['롯데택배', '롯데글로벌로지스'], ['벅스', 'bugs'], ['숲', 'soop', '아프리카tv'], ['k-water', 'kwater', '케이워터', '한국수자원공사', '수자원공사'], ['한화큐셀', '큐셀', 'qcells'], ['한국지엠', '한국gm', '지엠', 'gm 한국사업장'], ['gc셀', '지씨셀'], ['나이스평가정보', 'nice평가정보'],
  ['쿠팡플레이', 'coupang play', '쿠팡 플레이'], ['cfs', '쿠팡풀필먼트서비스', '쿠팡풀필먼트', '쿠팡 풀필먼트'], ['cls', '쿠팡로지스틱스서비스', '쿠팡로지스틱스', '쿠팡 로지스틱스'], ['지그재그', '카카오스타일'], ['정규직전환', '정규직 전환', '전환형', '정규전환', '정규직전환형'], ['틱톡', 'tiktok'], ['웹프론트', '웹 프론트', '프론트엔드', 'frontend', 'front-end'], ['보건관리자', '보건관리', '보건 관리자', '보건제목', '산업보건·간호'],
  /* 다섯째 점검(처음 보는 말 269개) */
  ['시각디자인', '시각디자이너', '그래픽디자인', '그래픽 디자인', '그래픽디자이너', '그래픽 디자이너', 'graphic design'], ['슬랙', 'slack'], ['젠킨스', 'jenkins'], ['깃허브', 'github'], ['깃랩', 'gitlab'], ['구글애즈', 'googleads', '구글 애즈', '구글광고'], ['호텔리어', '호텔', 'hotel'],
  ['행사기획', '행사 기획', '이벤트 기획', '이벤트기획', '공연', '공연기획', '행사 운영', 'event planner', 'event manager'], ['인재풀', '인재 pool', '인재 풀', 'talent pool', '인재db', '인재 db', '인력풀'], ['던전앤파이터', '던파'], ['it지원', '전산', '전산직', '전산담당자', '전산운영', 'it 지원', 'it운영', 'it 운영', 'it support', 'helpdesk', 'help desk', '헬프데스크'],
  ['빅데이터', 'big data', 'hadoop'], ['배터리', 'battery', '2차전지', '이차전지', '전고체'], ['기계엔지니어', '기계 엔지니어', 'mechanical engineer', 'mechanicalengineer', 'mechanical design', '기구설계 엔지니어', '기구 설계 엔지니어'], ['기구설계엔지니어', '기구설계', '기구 설계', 'mechanical design', 'mechanical engineer'], ['편의점', 'gs25'], ['빕스', 'vips'], ['시장조사', 'market research', '시장 조사', '마켓 리서치'], ['안내데스크', '안내 데스크', '고객안내', '고객 안내', '안내요원', '리셉션', 'receptionist', '컨시어지', '안내원'],
  ['웹퍼블리셔', '웹 퍼블리셔', '퍼블리셔제목', 'html·css', '퍼블리싱 개발'], ['매장직원', '매장 직원', '매장직', '매장 판매', '판매사원', '판매직', '매장 스태프', '매장 운영', '매장관리'], ['홀서빙', '홀 서빙', '서빙직원', '홀 서비스', '홀파트', '홀 파트', '홀/주방'], ['파워포인트', 'powerpoint', 'ppt', '피피티'], ['챗봇', 'chatbot'], ['mssql', 'ms-sql', 'sqlserver', 'sql server'],
  ['슈퍼바이저', 'supervisor'], ['방탄소년단', 'bts'], ['보안요원', '출동', '방호', '경비', '경비원', '시설경비', 'security guard'], ['전자회로', '회로설계', '회로 설계', '회로설계·pcb', 'circuit design'], ['음성인식', '음성 인식', 'speech', 'asr'], ['무경력', '경력없음', '초보가능', '초보', '경력무관', '경력 무관', '무관'],
  ['서버관리자', '서버관리', '서버운영', '서버 운영', '서버 관리', '시스템운영', '시스템 운영', '시스템관리자', '시스템 관리자', 'system administrator', '인프라 운영'], ['기아', '기아자동차', '기아차'], ['그래픽', 'graphic'], ['네트워크', 'network'], ['브랜드', 'brand'], ['프로덕트', 'product'], ['글로벌', 'global'],
];
const EQ_OF = {};
EQ.forEach((g) => g.forEach((w) => { const k = w.replace(/[\s=,]/g, ''); EQ_OF[k] = (EQ_OF[k] || []).concat(g); }));
/* 시·도 정식 이름 → 화면에 적는 짧은 이름 */
const SIDO = { 서울: '서울', 부산: '부산', 대구: '대구', 인천: '인천', 광주: '광주', 대전: '대전', 울산: '울산', 세종: '세종',
  경기: '경기', 강원: '강원', 제주: '제주', 충청북: '충북', 충청남: '충남', 전라북: '전북', 전라남: '전남', 경상북: '경북', 경상남: '경남', 전북: '전북' };
const SIDO_LONG = /^(.+?)(특별시|광역시|특별자치시|특별자치도|시|도)$/;
/* 시·군 이름. 「수원시」로 쳐도 「경기 수원」이 나오게 합니다. */
const CITY = new Set(('수원 성남 용인 고양 화성 부천 남양주 안산 평택 안양 시흥 파주 김포 의정부 광명 하남 군포 오산 이천 안성 구리 의왕 포천 양주 여주 동두천 과천 가평 양평 연천 '
  + '춘천 원주 강릉 동해 속초 삼척 태백 청주 충주 제천 음성 진천 증평 괴산 보은 옥천 영동 단양 천안 아산 서산 당진 논산 공주 보령 계룡 홍성 예산 금산 부여 서천 청양 태안 '
  + '전주 익산 군산 정읍 남원 김제 완주 고창 부안 여수 순천 목포 광양 나주 무안 영암 화순 장성 담양 고흥 해남 영광 포항 구미 경주 경산 안동 김천 영주 영천 상주 문경 칠곡 성주 고령 영덕 울진 '
  + '창원 김해 진주 양산 거제 통영 사천 밀양 함안 창녕 고성 하동 남해 산청 함양 거창 합천 서귀포 기장 달성 울주').split(' '));
/* 다른 낱말 안에 들어 있어 엉뚱한 공고가 걸리던 이름. 앞이나 뒤에 이 글자가 붙으면 다른 낱말입니다. */
const INSIDE = {
  risk: '(?<![a-z])risk', 품질경영제목: '^[^|]*품질 ?경영', 데이터기획제목: '^[^|]*(?:데이터|(?<![a-z])data) ?(?:기획|pm(?![a-z])|product (?:owner|manager)|planner)', 건축사: '건축사(?!업|무소)', 기능사: '(?<!생산 ?)기능사(?!원|양)', 채권제목: '^[^|]*채권', 진동: '진동(?!벨)', sound: '(?<![a-z])sound', audio: '(?<![a-z])audio', 오디오: '오디오(?!북)',
  테스: '테스(?![트터])', 토스: '(?<!판)토스', 노션: '(?<!이)노션', 약사: '(?<!계)약사',
  라인: '(?<!온|프|드|임|스|이|파이프|헤드|데드|아웃|핫)라인(?!드)', 엑셀: '(?<!하이퍼)엑셀(?!러)', excel: '(?<![a-z])excel(?!l)',
  intern: '(?<![a-z])intern(?:s|ship)?(?![a-z])', 생산관리: '(?<!mes·)생산\\s?관리', po: '(?<![a-z]|기획·)po(?![a-z])',
  /* 태그 이름이나 다른 낱말 속의 글자 (2027-01-01): 일본어·무신사·위버스·소비자·사무환경·기능안전·일러스트·퍼스트스파크 */
  일본: '일본(?!어)', 중국: '중국(?!어)', 환경: '(?<!사무|협업 |개발 )환경', 안전: '(?<!기능\\s?)안전(?!문가)', 모델: '(?<!비전|데이터 )모델', 진단: '(?<!취약점\\s?)진단', 회계: '회계(?!사)|^[^|]*회계사',
  해외: '^[^|]*해외|해외(?!영업(?: \\||$))', 개발: '(?<!사업\\s?)개발', sales: 'sales(?!force)', 세일즈: '세일즈(?!포스)', soc: '(?<![a-z]|보안관제·)soc(?![a-z])',
  신사: '(?<!무)신사(?!업|옥|규)', 버스: '(?<!위|메타|유니|셔틀)버스', 비자: '(?<!소|준)비자', 러스트: '(?<!일|트)러스트', golang: 'golang|(?<![a-z])go언어', 스파크: '(?<!퍼스트)스파크', rust: '(?<![a-z]|go·)rust', line: '(?<![a-z])line(?![a-z])',
  can: '(?<![a-z])can(?![a-z])', 전기: '(?<!일진)전기(?!통신금융|로|공학)', 교육: '(?<!메가스터디|임상 )교육', 리더: '리더(?!십)', 데이타: '(?<!kb)데이타', ros: '(?<![a-z])ros(?![a-z]|·)', cad: '(?<![a-z])(?:auto)?cad(?![a-z])',
  redis: '(?<!플)(?<![a-z])redis', 레디스: '(?<!플)레디스', 대졸: '(?<!초|문)대졸', lead: '^[^|]*(?<![a-z])lead(?![a-z])', 리더제목: '^[^|]*(?<!파트|기 )리더(?!십)', idc: '(?<![a-z])idc(?![a-z])', dx: '(?<![a-z])dx(?![a-z부])(?! ?부문)', swe: '(?<![a-z])swe(?![a-z])', 주간제목: '^[^|]*주간', 가산동: '가산동', spark: '(?<![a-z])spark(?! ?ads)', 대덕: '(?<![가-힣])대덕(?!전자)',
  as: '(?<![a-z/])a/?s(?![a-z/])(?! ?(?:is|a) )', ae: '(?<![a-z])ae(?![a-z])', tpm: '(?<![a-z])tpm(?![a-z])', gui: '(?<![a-z])gui(?![a-z])', 검사제목: '^[^|]*검사(?!팀장|님)', 보건제목: '^[^|]*보건', 모델링제목: '^[^|]*모델링(?= ?(?:담당|아티스트|디자이너|$|\\|))', 니케: '(?<![가-힣])니케', 자이: '(?<![가-힣])자이(?![가-힣])', 카이: '(?<![가-힣])카이(?![가-힣])', kai: '(?<![a-z])kai(?![a-z])', 모레: '(?<!아)모레(?!퍼)', 벅스: '(?<!스타)벅스', 숲: '(?<![가-힣])숲(?![가-힣])', cse: '(?<![a-z])cse(?![a-z])', cert: '(?<![a-z])cert(?![a-z])', ship: '(?<![a-z])ship(?![a-z])', aml: '(?<![a-z])aml(?![a-z])', 치과: '치과', cfs: '(?<![a-z])cfs(?![a-z])', cls: '(?<![a-z])cls(?![a-z])', mct: '(?<![a-z])mct(?![a-z])', effect: 'effect', 야간: '야간', 설치: '설치', 음악: '음악', kam: '(?<![a-z])kam(?![a-z])', bugs: '(?<![a-z])bugs', hrd: '(?<![a-z])hrd(?![a-z])', learning: '^[^|]*(?<!machine |deep |reinforcement )learning(?! platform| engineer)', counsel: '(?<![a-z])counsel(?![a-z])',
  사진제목: '^[^|]*사진', 퍼블리셔제목: '^[^|]*퍼블리셔', 공장: '(?<!마녀)공장', 워드: '(?<![가-힣])워드', 한국사: '한국사(?!업|람|회|무|이버)', cnc: '(?<![a-z&])cnc(?![a-z])', 독일: '독일(?!어)', 베트남: '베트남(?!어)', 프랑스: '프랑스(?!어)', 스페인: '스페인(?!어)', 태국: '태국(?!어)', 러시아: '러시아(?!어)', 인도네시아: '인도네시아(?!어)', 헝가리: '헝가리(?!어)', 폴란드: '폴란드(?!어)', 이탈리아: '이탈리아(?!어)',
  포장: '포장(?!·|재?\\s*디자인)', 통신: '(?<!차량)통신(?!금융| 프로토콜)', 무경력: '(?<![가-힣])무경력', 초보: '초보', 서빙: '^[^|]*(?<!모델 ?)서빙', 서빙제목: '^[^|]*(?<!모델 ?)서빙', 공연: '공연', bts: '(?<![a-z])bts(?![a-z])', asr: '(?<![a-z])asr(?![a-z])', speech: '(?<![a-z])speech', 방호: '방호', 경비: '경비(?!율|\\s*(?:정산|처리|집행|지출))', 출동: '출동', 전산: '전산(?!화)', ppt: '(?<![a-z])ppt(?![a-z])', vr: '(?<![a-z])vr(?![a-z])', 호텔: '호텔', 조선: '조선(?!해양)|조선해양', 허가제목: '^[^|]*허가', 임상제목: '^[^|]*임상(?!병리)', qa제목: '^[^|]*(?<![a-z])qa(?![a-z])', db: '(?<![a-z]|인재\\s?|인력\\s?|talent\\s?)db(?:a|ms)?(?![a-z])', 웹: '웹(?!툰|소설|젠)', system: '(?<![a-z])system', 드라이버: '(?<!디바이스\\s?|서보\\s?|커널\\s?|리눅스\\s?|디스플레이\\s?)드라이버(?!\\s?개발|\\s?ic)', driver: '^[^|]*(?<![a-z]|device |display |kernel |linux |gpu )driver(?!s? dev|\\s?ic|s? 개발|s? eng)', 기간제: '기간제',
  sap: '(?<![a-z])sap(?![a-z])', rtl: '(?<![a-z])rtl(?![a-z])', operator: '(?<![a-z])operator', tester: '(?<![a-z])tester', writer: '(?<![a-z])writer', editor: '(?<![a-z])editor', trainer: '(?<![a-z])trainer', chef: '(?<![a-z])chef(?![a-z])', financial: '^[^|]*(?<![a-z])financial', delivery: '^[^|]*(?<![a-z])delivery(?! manager)',
  텔러: '(?<![가-힣])텔러', teller: '(?<![a-z])teller', 라이터: '(?<!언더)라이터', 기자: '(?<![전가-힣])기자(?!전|재)', 레벨: '레벨(?!업)', merchandise: '(?<![a-z])merchandise(?!r)', 우주: '우주(?!베)', 위성: '위성(?!도시)', 정비: '정비(?!된)', layout: '(?<![a-z])layout', credit: '(?<![a-z])credit', loan: '(?<![a-z])loan', culture: '(?<![a-z])culture', 추천: '추천(?!인|\\)?\\s*전형)',
  tax: '(?<![a-z])tax(?![a-z])', privacy: '(?<![a-z])privacy', growth: '(?<![a-z])growth', 제제: '(?<!억|규)제제(?!약)', 허가: '허가', 출고: '출고', 데이터: '(?<!sql·)데이터(?!센터)', 의료: '의료', strategy: '(?<![a-z])strategy', operations: '^[^|]*(?<![a-z])operations', management: '^[^|]*(?<![a-z])management', integration: '^[^|]*(?<![a-z])integration', policy: '(?<![a-z])policy', medical: '(?<![a-z])medical', 통합: '통합(?! 채용)', 책임: '책임(?!감|자)', 대출: '대출', 모델러: '모델러',
  조리: '조리(?!개)', 강사: '강사', 작가: '작가', 시나리오: '^[^|]*시나리오|시나리오·', 무역: '무역(?!영어)', 기획: '^[^|]*기획|기획·pm', 오퍼레이터: '오퍼레이터', 트레이너: '트레이너', 아웃바운드: '아웃바운드',
  기계: '기계(?!약|공학)', 공사: '(?<!공)공사(?!업)', 셀: '(?<!엑|픽)셀(?!프|러|링|트)', 리서치: '(?<!파마)리서치', 가스: '(?<!메)가스(?!터디)', 박사: '(?<!여행)박사', 레디스: '(?<!플)레디스', seo: '(?<![a-z])seo(?!ul)',
  app: '(?<![a-z])apps?(?![a-z])', web: '(?<![a-z])web(?!toon)', dev: '(?<![a-z])dev', snow: '(?<![a-z])snow(?!flake)', 타일: '(?<!스)타일', 단기: '(?<!차)단기', 인사: '인사(?!이트)', 송파: '(?<!운)송파', 화학: '(?<!강)화학(?!공학)', 제조: '(?<!국)제조', 원화: '(?<!자|이)원화', 운전: '운전(?!면허)', 투자: '(?<!금융·)투자',
  product: '(?<![a-z])product(?!ion|iv)', application: '(?<![a-z])application', program: '(?<![a-z])program(?!m)', process: '(?<![a-z])process', account: '(?<![a-z])account(?!ing|ant|ab)', research: '(?<![a-z])research', data: '(?<![a-z])data(?! ?cent)', design: '(?<![a-z])design', robot: '(?<![a-z])robot', quality: '(?<![a-z])quality', finance: '(?<![a-z])finance', 이츠: '(?<![가-힣])이츠',
  교대: '교대(?!근무)', unity: '(?<![a-z])unity(?! catalog)', 유니티: '(?<!커뮤)유니티', maya: '(?<![a-z])maya', 마야: '(?<![가-힣])마야',
  산업기능요원: '산업기능요원(?!·)', 병역특례: '병역특례', 판매: '판매(?!량|가)', legal: '(?<![a-z])legal', brand: '(?<![a-z])brand(?!ing partner)', vue: '(?<![a-z])vue(?![a-z])',
  r: "(?<![a-z&/'’])r(?![a-z]|\\s*&|/)", go: '(?<![a-z-])go(?=\\s*(?:언어|개발|백엔드|서버|backend|server|developer|engineer|[/,)]))',
};
/* 두 글자 영문 뒤에 붙어도 같은 뜻인 꼬리 */
const TWO = {
  ai: 'x|ops|ot|dd', hr: 'bp|d|m|is|er', sk: 't|c|iet|bp|on|ons', ml: 'ops|e', it: 'sm|o', ui: 'ux', ux: 'ui|r|w', pm: 'o|p', qa: 'e|c', db: 'a|ms|as',
  rf: 'ic', nc: 'soft|ai', kt: 'ng|ds|h', lg: 'e|es|u|cns|d', cs: 'm', bi: 'm', ev: 's', pr: '', ip: 's', va: '', md: 's', gs: 'eps', ls: 'i',
};
/* 회사 이름 앞머리의 한글 표기 → 영문 */
const HEAD = [['엘지', 'lg'], ['에스케이', 'sk'], ['씨제이', 'cj'], ['케이티', 'kt'], ['엘에스', 'ls'], ['지에스', 'gs'], ['에이치디', 'hd'], ['케이비', 'kb'], ['엔에이치', 'nh']];
/* 다른 낱말과 함께 쓰면 뜻이 없는 말 */
const EMPTY = new Set(['회사', '기업', '업체', '그룹', '계열사', '엔터', '본사', '채용', '공고', '채용공고', '모집', '구인', '일자리', '취업', '근무', '근무지', '근무자']);
/* 다른 낱말과 함께 쓰면 뜻이 없는 꼬리: 「인사 담당자」 = 「인사담당자」 */
const ROLE_END = new Set(['담당자', '담당', '직원', '사원', '업무', '직무', '분야', '부문', '관련', '직군', '포지션', '가능자', '가능', '우대', '능통자', '능통', '회화', '필수', '공채', '수시']);
/* 「데이터엔지니어」 = 「데이터 엔지니어」, 「생산관리」 = 「생산 관리」 (2027-01-01)
   앞말과 뒷말이 제목 또는 태그 하나에 함께 있으면 맞습니다. 앞뒤 어느 쪽도 아래에 없으면 글자 그대로 찾습니다. */
const FRONT = ['바이오', '금형', '신약', '소방', '모터', '배터리', '센서', '레벨', '이커머스', '편집', '조달', '공공', 'pcb', 'aws', 'sap', '3d', '2d', '생산', '물류', '품질', '설비', '안전', '사업', '전략', '영업', '재무', '재고', '데이터', '서버', '서비스', '로봇', '게임', '네트워크', '브랜드', '보안', '콘텐츠', '공정', '그래픽', '소프트웨어', '프로덕트', '제품', '글로벌', '해외',
  '반도체', '모션', '웹', '앱', '인사', '회계', '구매', '마케팅', '상품', '경영', '시설', '기구', '회로', '기계', '전기', '자재', '임상', '연구', '시스템', '인프라', '클라우드', 'ai', '머신러닝', '백엔드', '프론트엔드', '매장', '광고', '퍼포먼스',
  '그로스', '사무', '교육', '투자', '법무', '환경', '산업', '배터리', '자율주행', '임베디드', '펌웨어', '하드웨어', '기술', '건설', '건축', 'it', 'ui', 'ux', 'qa', '플랫폼', '솔루션', '프로젝트', '공간', '패션', '영상', '편집', '출판', '원가', '수율', '장비', '필드', '세일즈', '국내', '제약', '병원', '의료기기', '모바일', '풀스택',
  'ml', 'llm', 'crm', 'sns', '온라인', '디지털', '영상', '설비보전', '구조', '제어', '테스트', '리스크', '여신', '현장', '뷰티', '식품', '화장품', '상품기획', '의약품', '가전', '안드로이드', 'ios', '검증', 'uiux', '웹툰', '카드', '보험', '약국', '인테리어', '전장'];
const BACK = { 정비: ['정비', '보전', 'maintenance'], 클라이언트: ['클라이언트', 'client'], 설비: ['설비', '장비', 'equipment', 'maintenance'], 엔지니어: ['엔지니어', 'engineer'], 디자이너: ['디자이너', '디자인', 'designer'], 디자인: ['디자인', '디자이너', 'design'], 마케터: ['마케터', '마케팅', 'marketer', 'marketing'], 마케팅: ['마케팅', '마케터', 'marketing'],
  기획자: ['기획'], 기획: ['기획'], 개발자: ['개발', 'developer', '프로그래머', 'engineer', '엔지니어'], 개발: ['개발', 'develop'], 프로그래머: ['프로그래머', '개발', 'programmer', 'developer', '프로그래밍'], 관리자: ['관리', '운영', 'manager'], 관리: ['관리', 'management', '운영'], 매니저: ['매니저', 'manager', '관리자'],
  운영: ['운영', 'operation', '관리'], 회계: ['회계', 'accounting'], 설계: ['설계', 'design'], 제어: ['제어', 'control'], 장비: ['장비', '설비', 'equipment'], 지원: ['지원', 'support'], 근무: ['근무'], 분석: ['분석', 'analy'], 분석가: ['분석', 'analyst'], 영업: ['영업', 'sales'], 전략: ['전략', 'strategy'],
  기술: ['기술'], 그래픽: ['그래픽', 'graphic'], 연구원: ['연구', 'research'], 팀장: ['팀장', '리더', 'lead'], 인턴: ['인턴', 'intern'], 센터: ['센터'], md: ['md', '머천다이저', 'merchandis', '상품기획'], 심사: ['심사'], 제작: ['제작', 'production', '촬영'], 편집: ['편집', 'edit'], 강사: ['강사'], 리더: ['리더', 'lead', '팀장'], 컨설턴트: ['컨설턴트', '컨설팅', 'consultant'] };
/* 꼬리가 직무를 가리키면, 앞말이 제목에 있고 본업이 그 직무인 것도 맞습니다 (브랜드 디자이너) */
const BACK_JOB = { 디자이너: '디자인', 디자인: '디자인', 마케터: '마케팅', 마케팅: '마케팅', 기획자: '기획·PM', 영업: '영업', md: '상품기획·MD' };
const FRONT_EN = { 화장품: ['뷰티', '코스메틱', 'cosmetic', 'beauty'], 설비: ['equipment', '장비', 'maintenance'], qa: ['quality', '품질', 'test', '테스트'], ml: ['머신러닝', 'machine learning'], llm: ['생성형'], ios: ['iphone'], 안드로이드: 'android', 검증: ['verification', 'validation'], 테스트: 'test', 제어: 'control', 디지털: 'digital', 온라인: 'online', uiux: ['ui/ux', 'ux/ui', 'ui·ux', 'ux·ui'], 의약품: ['제약', '병원', '약국'], 패션: 'fashion', 현장: ['field', 'site'], 데이터: 'data', 로봇: 'robot', 로보틱스: 'robotics', 소프트웨어: 'software', 네트워크: 'network', 보안: 'security', 공정: 'process', 서비스: 'service', 브랜드: 'brand', 콘텐츠: '컨텐츠', 그래픽: 'graphic', 프로덕트: 'product', 제품: 'product', 글로벌: 'global',
  해외: '글로벌', 게임: 'game', 서버: ['server'], 반도체: 'semiconductor', 웹: 'web', 클라우드: 'cloud', 시스템: 'system', 인프라: 'infra', 하드웨어: 'hardware', 펌웨어: 'firmware', 임베디드: 'embedded', 기구: 'mechanical', 사업: 'business', 머신러닝: 'machine learning', 모션: 'motion', 백엔드: 'backend', 프론트엔드: 'frontend', 생산: 'production', 품질: 'quality', 영업: 'sales', 플랫폼: 'platform', 솔루션: 'solution', 필드: 'field' };
const FRONT_IND = { 바이오: ['제약바이오'], 제약: ['제약바이오'], 의약품: ['제약바이오'], 의료기기: ['의료기기'], it: ['IT'], 반도체: ['반도체'], 로봇: ['로봇'], 게임: ['게임'] };
const FRONT_SET = new Set(FRONT);
/* 낱말 하나를 [앞말, 뒷말] 로. 나눌 수 없으면 null */
const cut = (w) => {
  for (const b of Object.keys(BACK).sort((x, y) => y.length - x.length)) if (w.length > b.length && w.endsWith(b) && FRONT_SET.has(w.slice(0, -b.length))) return [w.slice(0, -b.length), b];
  return null;
};
const TYPO = [[/^구디(?=$|역)/, '구로디지털단지'], [/^가디(?=$|역)/, '가산디지털단지'], [/벡앤드|백앤드|벡엔드/g, '백엔드'], [/프로트엔드|프론트엔트|프론트앤드/g, '프론트엔드'], [/기획쟈/g, '기획자'], [/^회개/, '회계'], [/안드로이트/g, '안드로이드'], [/개발쟈/g, '개발자'], [/반두체/g, '반도체'], [/올리브용/g, '올리브영'], [/테이터/g, '데이터'], [/^영엄/g, '영업'], [/에프터이펙트|애프터이팩트|에프터이팩트/g, '애프터이펙트'], [/^에펙$/, '애프터이펙트'], [/마케텅|마케딩/g, '마케팅'], [/엔지니여|엔지리어/g, '엔지니어'], [/디자이어|디자이녀/g, '디자이너'], [/프로그레밍/g, '프로그래밍'], [/메니지|메네저|매니저저/g, '매니저'], [/디지탈/g, '디지털'], [/마켓터/g, '마케터'], [/로보트/g, '로봇'], [/엔지니아/g, '엔지니어'], [/메니지먼트/g, '매니지먼트'], [/컨텐츠/g, '콘텐츠'], [/어시스턴드/g, '어시스턴트'], [/^(?:sw|s\/w)(?=개발|엔지니어|프로그래머|설계|아키텍트|검증)/, '소프트웨어'], [/^(?:hw|h\/w)(?=개발|엔지니어|설계|검증)/, '하드웨어'], [/벡엔드/g, '백엔드'], [/풀스텍/g, '풀스택'], [/임베이드|임베디트/g, '임베디드'], [/디자이나/g, '디자이너'], [/베터리/g, '배터리'], [/파이선|파이쎤/g, '파이썬'], [/인턴쉽/g, '인턴십'], [/^rnd$/, 'r&d'],
  [/^(영어|일본어|중국어|베트남어|독일어)(?:가능자?|우대|능통자?|회화|필수)$/, '$1'], [/^s\/w$/, 'sw'], [/^h\/w$/, 'hw'], [/^(?:ui[\/·]ux|ux[\/·]?ui)/, 'uiux'], [/^디비$/, '데이터베이스'],
  [/마캐팅/g, '마케팅'], [/싸이언티스트/g, '사이언티스트'], [/그로쓰/g, '그로스'], [/쿠버네티즈|쿠버내티스/g, '쿠버네티스'], [/^([가-힣]{2,4})국제도시$/, '$1'],
  [/^데이타/g, '데이터'], [/프런트/g, '프론트'], [/(프론트|백)앤드/g, '$1엔드'], [/매니져|메니저|메니져/g, '매니저'], [/마켓팅/g, '마케팅'], [/프로그레머|프로그래머스?$/g, '프로그래머'], [/앤지니어|엔지너어/g, '엔지니어'], [/컨설턴드/g, '컨설턴트'], [/디쟈이너|디자니어/g, '디자이너'], [/어플리케이션/g, '애플리케이션'],
  [/^(가산|구로)디지털단지역?$/g, '$1'], [/^dmc(역)?$/g, '상암'], [/^front[\s-]?end$/g, 'frontend'], [/^back[\s-]?end$/g, 'backend'], [/^(기아)자동차$/g, '$1']];
const fixTypo = (w) => TYPO.reduce((x, [re, to]) => x.replace(re, to), w);
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : []);
const tight = (s) => s.replace(/\s+/g, '');
/* 쉼표는 늘, 빗금과 가운뎃점은 양쪽이 두 글자 이상일 때만 띄어쓰기로 봅니다 (S/W·C/S 는 그대로). */
const split = (q) => String(q || '').trim().toLowerCase().replace(/(\d+)\s*년\s*(이상|차)/g, '$1년$2').replace(/[,，、]/g, ' ').replace(/ui\s*[/·]\s*ux|ux\s*[/·]\s*ui/g, 'uiux').replace(/경기도?\s+광주시?(?=\s|$)/g, '경기광주')
  .replace(/신입\/경력/g, '신입_경력').replace(/(?<=[^\s/·]{2})[/·](?=[^\s/·]{2})/g, ' ').replace(/신입_경력/g, '신입/경력').split(/\s+/).filter(Boolean);
/* 「삼성전자채용」 → 삼성전자. 「채용담당자」처럼 앞에 오는 것은 그대로 둡니다. */
const WORK = /^(.{2,}?)근무(?:지)?$/;
const WORK_KEEP = /^(?:야간|주간|재택|원격|교대|[2-4]조[2-4]?교?대?|유연|자율|현장|상시|단기|해외|주말|오전|오후|시간제|파견|탄력|외부|전일|순환|통상|하이브리드)$/;
/* 「회계사원」「마케팅직」 → 회계·마케팅 */
const STAFF = /^(회계|경리|총무|인사|구매|마케팅|물류|비서|품질|자재|무역|홍보|기획|법무|재무|디자인|설계|연구개발|사무|상담|안전관리|시설관리|생산관리|품질관리|영업|영업관리|영업지원)(사원|직|직원|직군|실|부서|대표|담당직|정규직)$/;
const trim = (w0) => {
  const wk = WORK.exec(w0); const w1 = wk && !WORK_KEEP.test(wk[1]) ? wk[1] : w0;
  const st = STAFF.exec(w1); const w = st && !['영업사원', '사무직', '상담직', '상담직원', '설계실', '연구개발직', '기획실', '디자인실'].includes(w1) ? st[1] : w1;
 const m = /^(.{2,}?)(채용공고|채용정보|채용|공고|모집|구인)$/.exec(w); return m && !EMPTY.has(w) ? m[1] : w; };
/* 동네 이름: 근무지에 적힌 말과 똑같을 때만 맞습니다. 「강남역」·「역삼동」은 강남·역삼으로도 찾습니다. */
const LANDS = { 유럽: ['독일', '프랑스', '헝가리', '폴란드', '영국', '스페인', '이탈리아', '네덜란드', '스위스', '스웨덴', '아일랜드', '체코', '슬로바키아', '튀르키예', '포르투갈', '벨기에', '오스트리아'], 동남아: ['베트남', '태국', '싱가포르', '말레이시아', '인도네시아', '필리핀'], 동남아시아: ['베트남', '태국', '싱가포르', '말레이시아', '인도네시아', '필리핀'], 북미: ['미국', '캐나다'], 중화권: ['중국', '대만', '홍콩'] };
const spots = (w) => { if (own(LANDS, w).length) return [w].concat(LANDS[w]); const m = /^([가-힣]{2,})(역|동|구)$/.exec(w); return m ? [w, m[1]] : [w]; };

const jobOf = (w) => own(JOB, w);
/* 앞말·뒷말을 찾는 함수 */
const headOf = (h, b = '') => { const fs = [h].concat(h === '서버' && /개발|엔지니어|프로그래머/.test(b) ? ['백엔드', 'backend', 'back-end'] : []).concat(own(FRONT_EN, h)).concat(own(SAME, h)).map(finder); return (c) => fs.some((f) => f(c, tight(c))); };
/* 「LLM 연구원」에 「전문연구요원」(병역)이 걸리지 않게 */
const tailOf = (b) => { const fs = BACK[b]; return (c0) => { const c = b === '연구원' ? c0.replace(/전문\s*연구\s*요원/g, '') : c0; return fs.some((x) => c.indexOf(x) >= 0); }; };
function expand(w, deep = true) {
  const text = new Set([w]);
  const jobs = new Set(jobOf(w));
  own(SAME, w).concat(own(EQ_OF, w)).forEach((x) => text.add(x));
  own(EQ_OF, w).forEach((x) => jobOf(tight(x)).forEach((r) => jobs.add(r)));   // 「data engineer」도 「데이터엔지니어」와 같게
  HEAD.forEach(([k, e]) => { if (w.indexOf(k) === 0) text.add(e + w.slice(k.length)); });
  const sd = SIDO_LONG.exec(w);
  if (sd && own(SIDO, sd[1]).length) text.add(SIDO[sd[1]]);
  const ct = /^(.{2,})[시군]$/.exec(w);
  if (ct && CITY.has(ct[1])) text.add(ct[1]);
  /* 「인사팀」·「회계담당자」 → 인사 · 회계,  「백엔드개발자」 → 백엔드 */
  const two = cut(w);
  const list = [];
  own(EQ_OF, w).forEach((x) => { const c = cut(tight(x)); if (c) list.push(pairOf(c)); });
  const m = (!jobs.size && !own(EQ_OF, w).length && /^(.{2,})(팀|담당자|담당)$/.exec(w)) || (!jobs.size && (!two || jobOf(two[0]).length) && /^(.{2,})개발자$/.exec(w));
  const dev = /개발자$/.test(w) && m && !jobOf(m[1]).length;
  if (dev) { const x = expand(m[1], false); const d = jobOf('개발자'); list.push((hay, sq, roles, its) => d.indexOf(roles[0]) >= 0 && x.text.some((f) => f(hay, sq, roles, its))); }   // 「카카오개발자」 = 「카카오 개발자」
  if (m && !dev && !EMPTY.has(m[1])) {
    text.add(m[1]);
    own(SAME, m[1]).concat(own(EQ_OF, m[1])).forEach((x) => text.add(x));
    jobOf(m[1]).forEach((x) => jobs.add(x));
    const inner = cut(m[1]);   // 「생산관리담당자」
    if (inner) list.push(pairOf(inner));
  }
  if (two) list.push(pairOf(two));
  /* 「품질관리자」 → 품질관리 */
  if (/관리자$/.test(w) && w.length > 4) { const b = w.slice(0, -1); text.add(b); jobOf(b).forEach((x) => jobs.add(x)); const t2 = cut(b); if (t2) list.push(pairOf(t2)); }
  /* 「쿠팡물류센터」 → 쿠팡 + 물류센터,  「판교개발자」 → 판교 + 개발자,  「백엔드신입」 → 백엔드 + 신입 */
  if (deep && !KEEP.has(w) && w.length >= 4 && !own(EQ_OF, w).length && !own(SAME, w).length && !CITY.has(w)) {
    for (let i = 2; i <= w.length - 2; i += 1) {
      const [l, r] = [w.slice(0, i), w.slice(i)];
      const border = /[a-z0-9+#.]$/.test(l) && /^[가-힣]/.test(r) && !GROUP_EN.has(l);   // 「aws엔지니어」·「react프론트엔드」·「3d디자이너」
      if (!isWork(r) && !(isKnown(r) && (STATUS.has(l) || isPlace(l) || border))) continue;
      if (isPlace(l) || isKnown(l) || STATUS.has(l) || border) { if (!jobs.size && !two) list.push(both(l, r)); } else list.push(isWork(r) && l.length >= 3 && !SIDO_NAME.has(l.slice(0, 2)) ? both(l, r) : companyAnd(l, r));
      break;
    }
  }
  return { text: [...text].map(finder).concat(list), jobs: [...jobs], inds: own(IND, w), spots: spots(w).map((x) => ` ${x} `) };
}
const KEEP = new Set(['서울로보틱스', '부산은행', '제주은행', '경남은행', '광주은행', '대구은행', '전북은행', '인천공항', '안산도시공사', '보령제약', '이천공장']);   // 지명으로 시작하는 회사 이름
const STATUS = new Set(['신입', '경력', '인턴', '계약직', '정규직', '알바', '단기', '대졸', '고졸', '재택']);
const AREA = new Set(['판교', '분당', '정자', '야탑', '동탄', '기흥', '광교', '향남', '평촌', '위례', '수지', '강남', '역삼', '선릉', '논현', '신논현', '청담', '압구정', '양재', '서초', '교대', '수서', '잠실', '송파', '문정', '성수', '여의도', '영등포', '신도림', '구로', '가산', '금천', '마곡', '강서', '상암', '마포',
  '용산', '을지로', '광화문', '종로', '명동', '강동', '관악', '송도', '청라', '부평', '해운대', '센텀', '오창', '오송']);
const isPlace = (w) => AREA.has(w) || CITY.has(w) || own(SIDO, w).length > 0 || SIDO_NAME.has(w);
const SIDO_NAME = new Set(['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주', '해외']);
const isWork = (w) => jobOf(w).length > 0 || w in BACK || STATUS.has(w) || cut(w) !== null || ['간호사', '약사', '비서', '총무', '경리', '물류센터', '물류', '배송', '배달', '택배', '생산직', '사무직', '공채', '채용', 'md', 'pm', 'po'].includes(w);
const isKnown = (w) => jobOf(w).length > 0 || own(EQ_OF, w).length > 0 || own(SAME, w).length > 0 || FRONT_SET.has(w) || w in BACK;
/* 펼친 낱말 하나가 이 공고에 맞는가 */
const test = (x, hay, sq, roles, its, at) => x.jobs.indexOf(roles[0]) >= 0 || x.inds.some((v) => its.indexOf(v) >= 0) || (at && x.spots.some((v) => at.indexOf(v) >= 0)) || x.text.some((f) => f(hay, sq, roles, its, at));
function both(l, r) {
  const [a, b] = [expand(l, false), expand(r, false)];
  return (hay, sq, roles, its, at) => test(a, hay, sq, roles, its, at) && test(b, hay, sq, roles, its, at);
}
function companyAnd(co, rest) {
  const x = expand(rest, false);
  return (hay, sq, roles, its, at) => {
    /* 1·2번 칸은 회사 이름, 3번 칸은 다른 이름(없으면 근무지라서 시·도로 시작하면 보지 않습니다) */
    const cells = sq.split('|').slice(1, 4);
    if (!cells.some((c, i) => (c.indexOf(co) === 0 || (co.length >= 3 && c.indexOf(co) > 0)) && (i < 2 || !SIDO_NAME.has(c.slice(0, 2))))) return false;
    return test(x, hay, sq, roles, its, at);
  };
}
/*
 * 앞말과 뒷말 맞추기. 붙여 쓰든 띄어 쓰든 같은 규칙입니다.
 *   1) 칸 하나(제목 또는 태그 하나)에 함께 있거나
 *   2) 뒷말은 제목이나 본업이 말해 주고, 앞말은 태그·회사 이름에 있거나 (「자율주행 개발자」 = 자율주행 태그가 있는 개발 공고)
 *   3) 앞말이 산업이면 그 산업 회사의 뒷말 공고 (「제약 영업」·「IT 영업」)
 * 「데이터」·「AI」·「서비스」처럼 아무 공고에나 붙는 앞말은 2)를 쓰지 않습니다.
 */
const WIDE_HEAD = new Set(['ai', 'it', 'ui', 'ux', 'qa', '데이터', '서비스', '제품', '시스템', '기술', '사업', '글로벌', '소프트웨어', '플랫폼', '솔루션', '프로젝트', '상품', '산업', '연구', '생산', '품질', '운영', '설비', '고객', '기획']);
/* 산업 이름이 넓어 회사 이름으로 가르는 것 */
const DEVICE_CO = /덴티움|오스템|클래시스|루트로닉|바텍|이우소프트|레이언스|리브스메드|씨어스|엔젤로보틱스|메디칼|메디텍|큐렉소|필립스|알콘|bd 코리아|에스디바이오센서|룰루랩|제이브이엠|엠아이텍|뷰노|루닛|딥노이드|휴비츠|스카이랩스|제이앤피메디|세나클|디에이아이|gc녹십자em|레스메드|다나허|프로티나|비올|제이시스|웰다/i;
const HEAD_CO = { 화장품: /에이피알|달바|마녀공장|아로마티카|씨앤씨인터내셔널|아모레|이니스프리|아이패밀리|씨엠에스랩|콜마|코스맥스|코스비전|올리브영/i, 식품: /풀무원|제일제당|푸드빌|샘표|오리온|롯데웰푸드|매일유업|다논|bgf푸드|대상|농심|빙그레|동원|삼양식품/i, 의료기기: DEVICE_CO };
const INDUSTRY_BACK = new Set(['연구원', '엔지니어', '장비', '설비', '영업', '기획', '기획자', '마케팅', '마케터', '디자인', '디자이너']);
const HEAD_NOT = { 서버: '리눅스·서버|windows 서버', 네트워크: '네트워크 보안·' };
const GROUP_EN = new Set(['lg', 'sk', 'cj', 'kt', 'ls', 'gs', 'hd', 'kb', 'nh', 'nc', 'nhn', 'hl', 'sm', 'db', 'dl', 'gc', 'kcc', 'oci', 'bgf', 'jyp', 'sc', 'ok', 'im', 'ibk', 'bnk', 'kg', 'jw', 'hk', 'sg', 'kd', 'f&f', 'lx']);
const NO_CO = { 클라우드: [1], 웹: [1], 웹툰: [1] };   // 회사 이름에 흔히 들어 있는 앞말
function pairOf([h, b]) {
  const head = headOf(h, b); const tail = tailOf(b);
  const inds = b in BACK && (h === '제약' || h === '의약품' || h === '의료기기' || INDUSTRY_BACK.has(b)) ? own(FRONT_IND, h) : [];
  const jobs = [...new Set(jobOf(b).concat(BACK_JOB[b] || []))];
  return (hay, sq, roles, its) => {
    /* 태그 「MES·생산관리 시스템」은 도구, 「리눅스·서버 운영」은 서버 개발이 아니고, 「네트워크 보안」은 보안 일입니다 */
    const coCell = hay.split(' | ', 3).slice(1).join(' ');
    const raw = hay.split(' | ').filter((c) => c.indexOf('mes·') !== 0 && !(own(HEAD_NOT, h).length && new RegExp(HEAD_NOT[h]).test(c)));
    /* 제목에 적힌 회사 이름은 빼고 봅니다 ([메가존클라우드] …) */
    const cells = raw.map((c, i) => (i === 0 && raw[1] && raw[1].length >= 3 ? c.split(raw[1]).join(' ') : c));
    if (tail(cells[0]) && head(cells[0])) return true;
    const mine = BACK_JOB[b];   // 「브랜드 마케터」: 태그가 「브랜드 마케팅」이어도 본업이 디자인이면 뺍니다
    if ((!mine || roles.indexOf(mine) >= 0) && cells.slice(1).some((c) => tail(c) && head(c))) return true;
    if (own(NO_CO, h).length) cells.splice(1, 2);
    const role = jobs.indexOf(roles[0]) >= 0;
    if (role && head(cells[0])) return true;
    if (!role && !tail(cells[0])) return false;
    if (h in HEAD_CO && HEAD_CO[h].test(coCell)) return true;
    if ((h === '제약' || h === '의약품') && DEVICE_CO.test(coCell)) return false;
    return (!WIDE_HEAD.has(h) && cells.some(head)) || inds.some((x) => its.indexOf(x) >= 0);
  };
}
function finder(v) {
  if (own(INSIDE, v).length) { const re = new RegExp(INSIDE[v]); return (hay) => re.test(hay); }
  if (v[0] === '=') { const re = new RegExp(`(?<![a-z])${v.slice(1)}(?![a-z])`); return (hay) => re.test(hay); }
  if (/^[a-z]{1,3}$/.test(v)) {
    const tail = own(TWO, v);
    const re = new RegExp(`(?<![a-z])${v}${v.length === 3 ? '(?:s|ed)?(?![a-z])' : tail.length ? `(?:${tail})?(?![a-z])` : '(?![a-z])'}`);   // seo → Seoul, sta → Staff 에 걸리지 않게
    return (hay) => re.test(hay);
  }
  /* 영문은 띄어쓰기·줄표만 건너뛰고, 낱말 첫머리에서 시작해야 합니다 (「lunit」이 「unreal unity」에 걸렸습니다) */
  if (v !== 'java' && /^[a-z]{4,}$/.test(v)) { const re = new RegExp(`(?<![a-z])${v.split('').join('[\\s-]?')}`); return (hay) => hay.indexOf(v) >= 0 || re.test(hay); }
  return v === 'java' ? (hay) => /java(?!script)/.test(hay)
    : (hay, sq) => hay.indexOf(v) >= 0 || (v.length >= 3 && sq.indexOf(v) >= 0);
}

/*
 * 두 가지 이름을 함께 적은 태그 (2027-01-01 셋째 점검)
 * 「CATIA·3D CAD」 태그는 SolidWorks 만 쓰는 공고에도 붙습니다. 그래서 「카티아」로 찾으면 102건 가운데 77건에 카티아가 없었습니다.
 * 공고에 적힌 이름이 프로그램 이름 칸(src/tools.js)에 하나라도 있으면 이 태그 대신 그 칸을 봅니다.
 */
const PAIR_TAG = { 'SAP·ERP': 'sap erp', 'Kubernetes·Docker': 'kubernetes docker', 'Java·Spring': 'java spring kotlin', 'Node.js·TypeScript': 'node.js typescript', 'Azure·GCP': 'azure gcp', 'React·Next.js': 'react next.js', 'Go·Rust': 'golang rust',
  'Vue·Nuxt': 'vue', 'Android·Kotlin': 'android kotlin', 'iOS·Swift': 'ios swift', 'C#·.NET': 'c# .net', 'C·C++': 'c언어 c++', 'GraphQL·gRPC': 'graphql grpc', 'HTML·CSS': 'html css', 'CATIA·3D CAD': 'catia solidworks autocad creo nx inventor',
  'MATLAB·Simulink': 'matlab simulink', 'RTL·Verilog': 'rtl verilog', 'Salesforce·CRM': 'salesforce crm', '정밀가공·용접': '용접 가공' };
const PAIR_OF = Object.fromEntries(Object.entries(PAIR_TAG).map(([t, v]) => [t, v.split(' ')]));
const KW = 6;   // cells 에서 프로그램 이름 칸의 자리 (제목·회사·회사 이름·다른 이름·근무지·경력 다음)
/* 하는 일에 적혀 있어야 믿는 태그. 근거가 되는 말은 src/tools.js 가 「~구매」처럼 물결을 붙여 적습니다 (검색에는 쓰지 않습니다) */
const DUTY_TAG = { '재무·자금': { 재무: '~재무', 자금: '~자금' }, '건축·토목 설계': { 건축: '~건축', 토목: '~토목' }, '생산·공정관리': { 생산관리: '~생산관리', 공정관리: '~공정관리' }, '구매·SCM': { 구매: '~구매', scm: '~scm' }, '대외협력·대관': { 대외협력: '~대외협력' } };
const dropPair = (cells) => {
  if (!cells[KW]) return cells;
  const kw = cells[KW].split(' ');
  return cells.map((c, i) => {
    if (i === KW) return kw.filter((x) => x[0] !== '~').join(' ');
    if (i < KW) return c;
    if (own(PAIR_OF, c).some((x) => kw.indexOf(x) >= 0)) return '';
    /* 「재무·자금」 태그 가운데 근거가 있는 쪽 이름만 남깁니다 */
    const d = own(DUTY_TAG, c);
    return Array.isArray(d) ? c : Object.keys(d).filter((w) => kw.indexOf(d[w]) >= 0).join(' ');
  });
};
/*
 * 글자만으로는 가려지지 않는 말. (칸들, 직무 이름들) 로 직접 정합니다.
 *   게임 개발자  게임 회사의 공고 가운데 제목이 프로그래머·개발인 것 (원화·기획·연출도 직무가 「게임개발」이라 섞였습니다)
 *   DevOps      직무 이름 「인프라·DevOps」에 걸려 네트워크·전산 운영까지 나왔습니다
 *   CS          태그 「고객상담·CS」는 고객 응대가 곁가지인 공고에도 붙습니다. 제목이나 직무로만 봅니다
 */
const has = (re, c) => re.test(String(c || ''));
const GAME_CO = /게임|games?(?:works)?\b|넥슨|네오플|데브캣|딜로퀘스트|민트로켓|넷마블|크래프톤|unknown worlds|네오위즈|시프트업|컨트롤나인|슈퍼센트|마상소프트|드림에이지|뒤끝|111퍼센트|에임드|펄어비스|컴투스|위메이드|웹젠|스마일게이트|^nc$/i;
const isGame = (c, roles) => roles.indexOf('게임개발') >= 0 || has(/게임|\bgame/i, c[0]) || has(GAME_CO, c[1]) || has(GAME_CO, c[2]);
const gameDev = (c, roles) => isGame(c, roles) && (has(/프로그래머|프로그래밍|programmer|개발자|developer|engineer|엔지니어|(?:클라이언트|서버|엔진|시스템|콘텐츠|컨텐츠|게임|프론트엔드|백엔드|웹|앱|sw)\s?개발/i, c[0]) && !has(/기획|아티스트|artist|디자이너|개발\s?pm|사업/i, c[0]));
const gamePlan = (c, roles) => isGame(c, roles) && has(/기획|디자이너\s?\(레벨|game designer|level design|planner/i, c[0]) && !has(/영업\s?기획|인사|재무|경영\s?기획|마케팅 기획|상품\s?기획/, c[0]);
const devops = (c, roles) => has(/devops|데브옵스|devsecops|\bsre\b|site reliability/i, c[0]) || (roles.indexOf('인프라·DevOps') >= 0 && c.slice(KW + 1).some((t) => t === 'CI/CD·IaC' || t === 'Kubernetes·Docker'));
const cs = (c, roles) => has(/(?<![a-z])cs(?:m|manager)?(?![a-z])|고객\s?(?:상담|지원|센터|응대|만족)|customer (?:service|support|success|care)/i, c[0]) || roles.indexOf('고객상담·CS') >= 0;
const AREA_GROUP = { 충청도: '충북|충남|대전|세종', 충청: '충북|충남|대전|세종', 충청권: '충북|충남|대전|세종', 경상도: '경북|경남|부산|대구|울산', 경상: '경북|경남|부산|대구|울산', 영남: '경북|경남|부산|대구|울산', 영남권: '경북|경남|부산|대구|울산', 전라도: '전북|전남|(?<!경기 )광주', 전라: '전북|전남|(?<!경기 )광주', 호남: '전북|전남|(?<!경기 )광주', 호남권: '전북|전남|(?<!경기 )광주', 수도권: '서울|경기|인천' };
const PLACE = 4;   // cells 에서 근무지 칸의 자리
const areaIs = (re) => (c) => new RegExp(re).test(String(c[PLACE] || ''));
/* 「3년차」는 최소 연차가 1~3년인 경력 공고, 「5년이상」은 5년부터 요구하는 공고 */
const yearIs = (w) => {
  let m = /^(\d{1,2})년차$/.exec(w);
  if (m) { const n = +m[1]; return (c, roles, y) => y > 0 && y <= n && y >= Math.max(1, n - 2); }
  m = /^(\d{1,2})년이상$/.exec(w);
  if (m) { const n = +m[1]; return (c, roles, y) => y >= n || String(c[0]).replace(/\s/g, '').indexOf(w) >= 0; }
  return null;
};
const inCal = (c, roles, y, at) => has(/캘리포니아|california|서니베일|마운틴뷰|팔로알토|산타클라라|산호세|샌호세|멘로파크|쿠퍼티노|어바인|샌프란시스코|로스앤젤레스|샌디에이고|프리몬트|샌마테오|sunnyvale|mountain view|palo alto|santa clara|san jose|menlo park|cupertino|irvine|san francisco|los angeles|san diego|fremont|san mateo/i, `${c[PLACE]} ${at || ''}`);
const inValley = (c, roles, y, at) => has(/서니베일|마운틴뷰|팔로알토|산타클라라|산호세|샌호세|멘로파크|쿠퍼티노|sunnyvale|mountain view|palo alto|santa clara|san jose|menlo park|cupertino/i, `${c[PLACE]} ${at || ''}`);
const firmMan = (c, roles) => has(/펌웨어|firmware|(?<![a-z])f\/?w(?![a-z])|임베디드|embedded|\bbsp\b|bootloader|부트로더/i, c[0]) || roles[0] === '임베디드·펌웨어';
const opsMan = (c) => has(/operations?|운영|오퍼레이션/i, c[0]) && has(/manager|매니저|관리자|담당|리드|lead|팀장|책임/i, c[0]);
const MKT = /마케팅|마케터|marketing|marketer/i;
const fashionMkt = (c, roles) => (has(MKT, c[0]) || roles[0] === '마케팅') && has(/무신사|f&f|신원|삼성물산|한섬|이랜드|패션|에이블리|브랜디|지그재그|카카오스타일|29cm/i, `${c[0]} ${c[1]} ${c[2]}`);
const gameGlobalMkt = (c, roles) => isGame(c, roles) && has(MKT, c[0]) && has(/글로벌|해외|global|일본|중국|대만|북미|아시아|미주|유럽/i, c[0]);
const batteryLab = (c) => has(/배터리|2차전지|이차전지|battery|전고체|양극|음극|전해질|\b셀\b/i, c[0]) && has(/연구|research|r&d|개발/i, c[0]);
const semiSales = (c, roles) => (has(/영업|sales|account/i, c[0]) || roles[0] === '영업') && has(/어플라이드|kla|hpsp|테스|asml|램리서치|주성|원익|유진테크|피에스케이|에이피시스템|한미반도체|하이츠|하나머티|인테그리스|엑시콘|디바이스이엔지|넥스틴|파크시스템/i, `${c[1]} ${c[2]}`);
const overseasBiz = (c) => has(/(?:해외|글로벌|global|overseas|international|아시아|북미|유럽|일본|중국|베트남)[^|]{0,16}(?:사업|비즈니스|business|\bbd\b|세일즈|영업|sales)|사업개발[^|]{0,10}(?:해외|글로벌)|(?:사업|business)[^|]{0,14}(?:해외|글로벌|global)/i, c[0]);
const fightPlan = (c, roles) => isGame(c, roles) && has(/(?:전투|배틀|combat|battle)[^|]{0,8}(?:기획|디자이너|디자인|designer|design)/i, c[0]);
const openstackOnly = (c) => c.some((x) => /openstack|오픈\s*스택/i.test(String(x || '')) && !/가상화·/.test(x));
const serverMan = (c) => has(/서버\s*(?:관리|운영|엔지니어)|시스템\s*(?:관리|운영|엔지니어)|system\s*(?:admin|engineer|operation)|인프라|infra|\bit\s*(?:운영|지원|operations|ops|support|system)|전산|\bsre\b|site\s*reliab|devops|서버실|idc|데이터\s*센터/i, c[0]);
const storeManOnly = (c) => has(/점장|(?:스토어|store|shop)\s*(?:매니저|manager)|매장.{0,6}매니저|파트장.{0,4}매장/i, c[0]) && !has(/시승/, c[0]);
const inspect = (c) => has(/검수|검사(?!팀장|님|실장)|inspect/i, c[0]);
const buyPlan = (c, roles) => has(/구매|procurement|purchas|sourcing|소싱/i, c[0]) && (has(/기획|전략|plan|strateg/i, c[0]) || roles[0] === '구매·SCM' || has(/구매/, c[0]));
const gameFx = (c) => has(/이펙트|이펙터|vfx|(?<![a-z])fx\s*(?:artist|아티스트|디자이너|designer)|effect(?!ive)|エフェクト/i, c[0]);
const spiceTool = (c) => c.some((x) => /(?:h|lt|p)-?spice|(?<!automotive\s?|a-?)(?<![a-z])spice\s*(?:시뮬|모델|sim|model)/i.test(String(x || '')));
/* 현대엔지니어링은 제목 끝마다 「인재영입」을 붙입니다 */
const talentMan = (c) => has(/talent acquisition|recruiter|recruiting|리크루|채용\s*(?:담당|매니저|팀|기획|운영)|인재\s*영입(?!\s*[)\]]?\s*$)/i, c[0]);
const gameCo = (c, roles) => isGame(c, roles);
const storeMan = (c) => has(/점장|시승|매장.{0,10}(?:매니저|관리|운영|직원|판매|사원)|(?:스토어|store|shop|리테일|retail)\s*(?:매니저|manager|운영)|매니저.{0,8}매장/i, c[0]);
/* 업종을 부르는 말 → 회사 이름으로 (2027-01-01 다섯째 점검). 회사 이름과 제목만 봅니다. */
const KIND = [
  [['항공사', '항공업', '항공회사'], /항공(?!우주)|에어프레미아|에어로케이|진에어|에어부산|에어서울/],
  [['보험회사', '보험사', '보험업', '생명보험', '손해보험'], /생명(?!과학)|화재|손해보험|손보|라이나|보험/], [['증권사', '증권회사', '증권업', '증권'], /증권/],
  [['여행사', '여행업', '여행회사'], /여행|여기어때|야놀자|투어|트립/], [['조선소', '조선업', '조선사', '조선회사', '조선'], /중공업|조선|한화오션|hd현대삼호|미포|해양플랜트/i],
  [['공기업', '공공기관', '공사공단', '공단'], /수자원공사|동발전|부발전|중부발전|한국전력|한전|공사$|공단|진흥원|도로공사|철도공사/], [['광고대행사', '광고회사', '광고업', '에이전시'], /이노션|차이커뮤니케이션|와이즈버즈|레뷰코퍼레이션|에코마케팅|나스미디어|nasmedia|제일기획|대홍기획|hsad|sm c&c/i],
  [['엔터테인먼트', '엔터회사', '엔터사', '연예기획사', '기획사', '엔터업계'], /엔터테인먼트|entertainment|하이브|빅히트|빌리프|위버스(?!브레인)|쏘스뮤직|플레디스|koz|^abd$|에스엠$|와이지|jyp|라포네|samg/i], [['편의점'], /gs리테일|bgf(?!에코)|gs25|편의점|세븐일레븐/i], [['호텔'], /호텔|hotel|안테룸/i],
  [['핀테크회사', '핀테크기업'], /토스|카카오페이|핀다|pfct|뱅크샐러드|트래블월렛|네이버파이낸셜|페이/i], [['화장품회사', '화장품기업', '뷰티회사'], /에이피알|달바|마녀공장|아로마티카|씨앤씨인터내셔널|아모레|이니스프리|아이패밀리|씨엠에스랩|콜마|코스맥스|코스비전|올리브영/], [['식품회사', '식품기업'], /풀무원|제일제당|푸드|샘표|오리온|롯데웰푸드|매일유업|다논|코카콜라|동아오츠카|롯데지알에스/],
  [['자동차회사', '완성차'], /현대자동차|^기아$|지엠|(?<![a-z])gm(?![a-z])|(?<!아)르노|kg모빌리티/i], [['은행권', '시중은행'], /은행|뱅크(?!샐러드)/], [['저축은행'], /저축은행/], [['카드사', '카드회사'], /카드$|카드\(/],
];
const kindOf = (w) => { const k = KIND.find(([n]) => n.indexOf(w) >= 0); return k ? (c) => k[1].test(String(c[1] || '')) || k[1].test(String(c[2] || '')) || String(c[0]).toLowerCase().indexOf(w) >= 0 || (w === '호텔' && has(/호텔|hotel/i, c[0])) : null; };
const gameArt = (c, roles) => isGame(c, roles) && has(/그래픽|아트|아티스트|artist|원화|모델러|모델링|이펙트|애니메이|배경|캐릭터 ?디자|ui ?디자|일러스트|연출/i, c[0]);
const ONLY = { 검수: inspect, 구매기획: buyPlan, 펌웨어: firmMan, firmware: firmMan, vfx: gameFx, 이펙터: gameFx, 이펙트: gameFx, spice: spiceTool, 인재영입: talentMan, talentacquisition: talentMan, 서버관리자: serverMan, 서버관리: serverMan, 서버운영: serverMan, 시스템관리자: serverMan, 시스템운영: serverMan, 바텍: (c) => has(/바텍|vatech|이우소프트|레이언스/i, `${c[1]} ${c[2]} ${c[3]} ${c[0]}`), 덴티움: (c) => has(/덴티움|dentium/i, `${c[1]} ${c[2]} ${c[3]} ${c[0]}`), 치과: (c) => has(/치과|덴탈|dental|임플란트/i, c[0]) || has(/덴티움|바텍|오스템임플란트|이우소프트|레이언스/, `${c[1]} ${c[2]}`), 캘리포니아: inCal, 실리콘밸리: inValley, 실리콘벨리: inValley, california: inCal, 펌웨어엔지니어: firmMan, 펌웨어개발자: firmMan, operationsmanager: opsMan, 패션마케팅: fashionMkt, 게임해외마케팅: gameGlobalMkt, 게임글로벌마케팅: gameGlobalMkt, 해외게임마케팅: gameGlobalMkt, 배터리연구원: batteryLab, 이차전지연구원: batteryLab, '2차전지연구원': batteryLab, 반도체장비영업: semiSales, 양산: (c) => has(/양산(?!차|형|성|\s*(?:개발|품질|공정|기술|관리|단계|검증|라인|적용|이관|준비|SW|QA|설계|제품|프로젝트|시스템|테스트|까지|경험|을|를|화|·))/i, c[0]) || has(/양산/, `${c[4]} ${c[5]} ${c[6]} ${c[7]}`), 해외사업: overseasBiz, 해외사업개발: overseasBiz, 글로벌사업: overseasBiz, 임상개발: (c, r) => has(/임상|clinical|\bcra\b|\bcrc\b/i, c[0]), 전투기획자: fightPlan, 전투기획: fightPlan, 오픈스택: openstackOnly, openstack: openstackOnly, 게임그래픽: gameArt, 게임아트: gameArt, 게임아티스트: gameArt, 게임원화: gameArt, 점장: storeManOnly, 부점장: storeManOnly, 게임회사: gameCo, 게임업계: gameCo, 게임사: gameCo, 매장매니저: storeMan, 매장관리자: storeMan, 게임개발자: gameDev, 게임프로그래머: gameDev, 게임개발: gameDev, 게임기획자: gamePlan, 게임기획: gamePlan, devops: devops, 데브옵스: devops, 데브옵스엔지니어: devops, devopsengineer: devops, devops엔지니어: devops, cs: cs };

/*
 * matcher(검색어) → (칸들, 직무 이름들, 동네 이름들, 산업들) => 맞는가
 *   칸들        제목·회사·태그·근무지·경력 같은 글자 배열. 칸을 넘어 이어 붙은 글자에는 걸리지 않습니다.
 *   산업들      회사의 산업 이름. 없어도 됩니다(마지막 칸).
 *   동네 이름들  근무지에 적힌 지명을 띄어쓰기로 이은 글자 (src/place.js placeWords). 없어도 됩니다.
 */
export function matcher(q) {
  const all = split(q).map(trim).map(fixTypo);
  /* 「웹 개발자」처럼 띄어 써도 「웹개발자」와 같게. 두 낱말이 따로 떨어져 있는 공고도 그대로 나옵니다. */
  const pair = new Map();
  for (let i = 0; i + 1 < all.length; i += 1) {
    const one = fixTypo(all[i] + all[i + 1]);
    const known = own(EQ_OF, one).length || cut(one);
    if (known || own(JOB, one).length || own(SAME, one).length || own(IND, one).length || typeof own(ONLY, one) === 'function' || kindOf(one)) { if (!known) pair.set(one, [all[i], all[i + 1]].map(finder)); all.splice(i, 2, one); }
  }
  const named = all.filter((w) => !EMPTY.has(w));
  const core = named.filter((w) => !ROLE_END.has(w));   // 「인사 담당자」 → 인사
  const real = core.length ? core : named;
  const words = (real.length ? real : all).map((w) => {
    const x = expand(w);
    if (pair.has(w)) x.text.push((hay, sq) => pair.get(w).every((f) => f(hay, sq)));
    return x;
  });
  /* 「bear robotics」 → 회사 주소 이름 bearrobotics */
  const real2 = real.length ? real : all;
  const only = real2.map((w) => own(ONLY, w)).map((f, i) => (typeof f === 'function' ? f : typeof own(AREA_GROUP, real2[i]) === 'string' ? areaIs(AREA_GROUP[real2[i]]) : kindOf(real2[i]) || yearIs(real2[i])));
  for (let i = 0; i + 1 < real2.length; i += 1) if (/^[a-z]+$/.test(real2[i] + real2[i + 1])) [i, i + 1].forEach((k) => words[k].spots.push(` ${real2[i] + real2[i + 1]} `));
  return (given, roles, places = '', inds = [], minYears = 0) => {
    if (!words.length) return true;
    const cells = dropPair(given);
    const at = places ? ` ${places} ` : '';
    const hay = cells.concat(roles).filter(Boolean).join(' | ').toLowerCase();
    let sq = null;
    return words.every((w, i) => {
      if (only[i]) return only[i](cells, roles, minYears, at);
      if (w.jobs.indexOf(roles[0]) >= 0) return true;
      if (sq === null) sq = hay.split(' | ').map(tight).join('|');
      return test(w, hay, sq, roles, inds, at);
    });
  };
}

/* 영문으로 적는 회사의 한글 이름. 회사 이름(공고에 적힌 그대로) → 함께 찾을 말. src/lib.js 에서 옮겨 왔습니다. */
const NAME_ALIAS = {
  /* 옛 이름·줄임말로 찾으면 0건이던 회사 (2027-01-01) */
  '케이뱅크': 'k뱅크 kbank', '토스뱅크': 'tossbank toss bank', '에이피알': '메디큐브 medicube apr', '뷰노': 'vuno', '뉴로메카': 'neuromeca', 'GC녹십자': '지씨녹십자', '한화오션': '대우조선해양', '리가켐바이오': '레고켐바이오 레고켐',
  'SM C&C': 'SMC&C', 'GS리테일': 'GS25 지에스25 편의점', 'BGF휴먼넷': 'CU 씨유', '컬리': '마켓컬리', '트리니티항공': '티웨이 티웨이항공 tway', 'iM뱅크': '대구은행 DGB대구은행 아이엠뱅크', '네오플': 'neople', 'SK쉴더스': 'shieldus ADT캡스',
  'CJ올리브영': '올영 oliveyoung olive young', 'KLA 코리아': '케이엘에이', 'NHN': '엔에이치엔', '3M 코리아': '쓰리엠', 'F&F': '에프앤에프',
  '에스엠': 'SM엔터 SM엔터테인먼트 에스엠엔터테인먼트', '와이지엔터테인먼트': 'YG엔터 YG엔터테인먼트', 'JYP Ent.': 'JYP엔터 JYP엔터테인먼트 제이와이피', '한컴': '한글과컴퓨터', '보령': '보령제약',
  '현대엔지니어링': '현대ENG 현엔', '빅히트 뮤직': '빅히트뮤직 bighit music', '당근': '당근마켓', '기아': '기아자동차 기아차',
  '토스': '비바리퍼블리카',
  '삼성전자 DX부문': '삼전',
  'LG에너지솔루션': 'LG엔솔 엘지엔솔 엔솔',
  'LG유플러스': 'LGU+ LG U+ 엘지유플러스 유플러스',
  'LG CNS': '엘지씨엔에스 LG씨엔에스',
  '오늘의집': '버킷플레이스',
  '어플라이드 머티어리얼즈 코리아': 'AMAT 어플라이드머티리얼즈 Applied Materials',
  'NAVER': '네이버',
  'NAVER Cloud': '네이버 네이버클라우드 클라우드',
  'NAVER LABS': '네이버 네이버랩스 랩스',
  'NAVER WEBTOON': '네이버 네이버웹툰 웹툰',
  'SNOW': '스노우 네이버',
  'SK on': '에스케이온 SK온',
  'SK ons': '에스케이오앤에스 SK오앤에스',
  'SK ecoplant': '에스케이에코플랜트 SK에코플랜트 에코플랜트',
  'SK oceanplant': '에스케이오션플랜트 SK오션플랜트 오션플랜트',
  'SK D&D': '에스케이디앤디 SK디앤디',
  'SK gas': '에스케이가스 SK가스',
  'SK siltron': '에스케이실트론 SK실트론',
  /*
   * 2026-11-26 대표님이 「SK텔레콤」으로 검색했는데 안 나온다고 하셔서 추가.
   * SK 통합 채용은 회사명을 영문으로 줍니다(SK telecom). 한글로 치면 걸리지 않았습니다.
   * SK하이닉스도 같은 문제였습니다. SK 계열사 영문 표기를 모두 넣습니다.
   */
  'SK telecom': '에스케이텔레콤 SK텔레콤 SKT 텔레콤',
  'SK broadband': '에스케이브로드밴드 SK브로드밴드 브로드밴드',
  'SK hynix': '에스케이하이닉스 SK하이닉스 하이닉스 하닉',
  'SK chemicals(GC)': '에스케이케미칼 SK케미칼',
  'SK chemicals(LS)': '에스케이케미칼 SK케미칼',
  'SK energy': '에스케이에너지 SK에너지',
  'SK innovation': '에스케이이노베이션 SK이노베이션',
  'SK materials': '에스케이머티리얼즈 SK머티리얼즈',
  'SK specialty': '에스케이스페셜티 SK스페셜티',
  'SK magic': '에스케이매직 SK매직',
  'SK geo centric': '에스케이지오센트릭 SK지오센트릭',
  'SK enmove': '에스케이엔무브 SK엔무브',
  'SK earthon': '에스케이어스온 SK어스온',
  'SK IE Technology': '에스케이아이이테크놀로지 SK아이이테크놀로지 SKIET',
  'LG Magna': '엘지마그나 LG마그나',
  'HL Klemove': '에이치엘클레무브 HL클레무브 만도',
  '42dot': '포티투닷 42닷',
  'OCI': '오씨아이',
};
const ALIAS_BY_LOWER = Object.fromEntries(Object.entries(NAME_ALIAS).map(([k, v]) => [k.toLowerCase(), v]));
export const searchAlias = (name) => ALIAS_BY_LOWER[String(name || '').toLowerCase()] || '';

/*
 * 회사 주소 이름(slug)으로 찾기: 「nexon」·「musinsa」·「bear robotics」 (2027-01-01)
 * 회사 이름이 한글로만 적힌 곳은 영문으로 치면 0건이었습니다. 동네 이름처럼 낱말이 똑같을 때만 맞습니다.
 */
const NOT_NAME = new Set(['cnc', 'hr', 'career', 'careers', 'recruit', 'recruiter', 'recruiting', 'korea', 'group', 'holdings', 'infra', 'app', 'dev', 'tech', 'engine', 'solution', 'new', 'old', 'the', 'ai', 'it', 'pharma', 'bio', 'motor', 'motors', 'electric', 'chemical', 'food', 'games', 'game', 'energy', 'securities', 'bank', 'auto', 'all', 'works', 'planet', 'dot', 'ware', 'enc', 'deck', 'robotics', 'lab', 'labs', 'seoul', 'data']);
const SLUG_EXTRA = { bucketplace: 'ohouse', daangn: 'karrot', pfct: 'pfct', hanwha: 'hanwha' };
const slugMemo = {};
export const slugWords = (slug) => {
  if (!slug) return '';
  if (slugMemo[slug] !== undefined) return slugMemo[slug];
  const parts = (slug === 'sk-on' ? 'sk' : String(slug)).toLowerCase().split(/[-_]/);   // SK 통합 채용의 주소 이름이 sk-on 입니다
  const keep = parts.filter((x) => !['hr', 'career', 'careers', 'recruit', 'recruiter', 'korea', 'group', 'holdings'].includes(x));
  const out = new Set([keep.join(''), ...keep.filter((x) => x.length >= 3 && !NOT_NAME.has(x))]);
  if (SLUG_EXTRA[slug]) out.add(SLUG_EXTRA[slug]);
  return (slugMemo[slug] = [...out].filter((x) => /^[a-z0-9]{2,}$/.test(x)).join(' '));
};
