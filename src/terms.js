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
  계약직표시: '계약직으로뽑는공고',   // 제목·요약에 계약직·기간제·촉탁이라고 적은 공고 (src/years.js isContract)
};
/*
 * 본문의 하는 일·자격요건에 그 말이 적힌 공고를 찾는 용어 (2027-01-02 대표님 「모두 고치기」)
 * 공고 요약(한 줄·하는 일·자격요건)에 자주 나오는데 검색하면 거의 안 나오던 말입니다.
 * 본문에서 찾을 모양은 아래 말에서 바로 만듭니다(term-find.js). 영문은 낱말 전체가 같을 때만 찾습니다.
 * 한글이 다른 낱말 속에 들어가는 말은 term-find.js 의 NOT_IN 에 적습니다.
 */
export const SIMPLE = {
  항공안전: '항공안전|항공 안전|항공보안|항공 보안|안전보안', 용해: '용해|합금|용탕|주조 공정', ctf: 'ctf|해킹대회|해킹 대회|워게임', 위조품: '위조상품|위조품|모조품|짝퉁|가품|counterfeit', 랩어카운트: '랩어카운트|wrap 운영|일임 상품', 몽고db용어: 'mongodb|몽고db|몽고디비', 촉탁: '촉탁|촉탁직', 파견직: '파견직|파견 계약직', 데이터마트: '데이터마트|데이터 마트|data mart|datamart|마트 설계', 데이터웨어하우스: '데이터웨어하우스|데이터 웨어하우스|data warehouse|dw|dwh', etl: 'etl|elt|데이터 파이프라인|data pipeline', 동역학: '동역학|기구학|dynamics|kinematics',
  시운전: '시운전|commissioning|커미셔닝', 강화학습: '강화학습|강화 학습|reinforcement learning|rlhf|post-training|포스트 트레이닝', 렌더링: '렌더링|rendering|렌더러|renderer', 셰이더: '셰이더|쉐이더|shader|hlsl|glsl', 영문계약서: '영문계약서|영문 계약서|영문계약|영문 계약|국제계약|국제 계약', 계약서검토: '계약서 검토|계약 검토|계약서 작성', 이상사례: '이상사례|이상반응|약물감시|약물 감시|pharmacovigilance|pv 담당', 홈쇼핑: '홈쇼핑|home shopping', 틱톡샵: '틱톡샵|틱톡 샵|tiktok shop', 판금: '판금|sheet metal', 제약용수: '제약용수|제약 용수|정제수|주사용수',
  고압가스: '고압가스|고압 가스', 자동차보험: '자동차보험|자동차 보험', 렌탈: '렌탈|렌털|rental', 일차전지: '일차전지|1차전지|일차 전지|열전지|리튬일차', 알루미늄: '알루미늄|aluminum|aluminium', 과금: '과금|billing|빌링', pop디자인: 'pop 디자인|pop 제작|pop물|pop', 세포치료제: '세포치료제|세포 치료제|cell therapy|car-t', 영상분석: '영상분석|영상 분석|지능형 영상|video analytics', 모터드라이버: '모터드라이버|모터 드라이버|모터드라이브|모터 드라이브|motor drive|motor driver', 수출서류: '수출서류|수출 서류|수출입 서류|수출입서류|선적서류|선적 서류|무역서류|무역 서류', saas: 'saas|b2b saas',
  숏드라마: '숏드라마|숏 드라마|숏폼드라마|숏폼 드라마|short drama', 숏폼: '숏폼|short-form|shortform|쇼츠|릴스|reels', 명품: '명품|럭셔리|luxury', 침해사고: '침해사고|침해 사고|침해대응|침해 대응|incident response|침해사고 대응|침해사고 분석|침해 사고 분석', 제안서: '제안서|제안서 작성|rfp|proposal', 상품등록: '상품등록|상품 등록', 신용평가: '신용평가|신용 평가|credit scoring|신용평가 모형|신용평가 모델|신용평가모형', 윈도우: '윈도우|windows|윈도즈', siem: 'siem|soar', waf: 'waf|웹방화벽|웹 방화벽', ids: 'ids|ips|침입탐지|침입방지|ids/ips', dlp: 'dlp|정보유출방지',
  vpn: 'vpn', 방화벽: '방화벽|firewall', iam: 'iam|계정관리|접근제어|접근 제어', dns: 'dns', cdn: 'cdn', 네트워크보안장비: '보안장비|보안 장비|보안솔루션|보안 솔루션', 망분리: '망분리|망 분리', 쿼리튜닝: '쿼리 튜닝|sql 튜닝|쿼리튜닝', 마이크로서비스: '마이크로서비스|msa|microservice|microservices', 분산시스템: '분산시스템|분산 시스템|distributed system|distributed systems', 대용량: '대용량 트래픽|대규모 트래픽|고가용성|대용량', 레거시: '레거시|legacy', 리팩토링: '리팩토링|리팩터링|refactoring', 웹소켓: '웹소켓|websocket',
  리눅스커널: '리눅스 커널|linux kernel|커널 개발|bsp', 부트로더: '부트로더|bootloader|u-boot', i2c: 'i2c|spi|uart|i2c/spi', 오실로스코프: '오실로스코프|oscilloscope|계측기', 브링업: '브링업|bring-up|bring up', 캘리브레이션: '캘리브레이션|calibration', 시계열: '시계열|time series|시계열 분석', 추론최적화: '추론 최적화|모델 서빙|model serving|inference|서빙', 임베딩: '임베딩|벡터db|벡터 db|vector db|embedding', 프롬프트: '프롬프트|프롬프트 엔지니어링|prompt|prompt engineering', ai에이전트: 'ai 에이전트|ai agent|에이전트|agentic|agent',
  데이터셋: '데이터셋|dataset|데이터 라벨링|라벨링|labeling|annotation', ab테스트: 'a/b 테스트|ab테스트|ab 테스트|a/b test|ab test', 퍼널: '퍼널|funnel|퍼널 분석|전환율|전환율 최적화|cro', 리텐션: '리텐션|retention', 코호트: '코호트|cohort', roas: 'roas|광고 효율', 미디어믹스: '미디어믹스|미디어 믹스|media mix', 시딩: '시딩|seeding|바이럴', 팝업스토어: '팝업스토어|팝업 스토어|팝업', 상세페이지: '상세페이지|상세 페이지', 카피라이팅: '카피라이팅|카피라이터|copywriting|카피', 뉴스레터: '뉴스레터|newsletter', 보도자료: '보도자료|보도 자료|언론 홍보|press release',
  체험단: '체험단|서포터즈', 콘티: '콘티|스토리보드|storyboard', 컷씬: '컷씬|컷신|cutscene', 세계관: '세계관|스토리텔링|시나리오 작성', 와이어프레임: '와이어프레임|wireframe|화면설계|화면 설계|스토리보드 작성', 사용성테스트: '사용성 테스트|usability|유저 리서치|user research|ux 리서치', 디자인시스템: '디자인 시스템|design system', 타이포그래피: '타이포그래피|typography', 인테리어: '인테리어|interior', 조명: '조명|lighting', 가구: '가구|furniture', 키오스크: '키오스크|kiosk', pos시스템: 'pos 시스템|pos', 오픈마켓: '오픈마켓|오픈 마켓|스마트스토어|스마트 스토어',
  입점: '입점|입점 영업|브랜드 입점', 라이브커머스: '라이브커머스|라이브 커머스|live commerce|라이브방송', 크로스보더: '크로스보더 이커머스', 총판: '총판|리셀러|reseller|distributor|대리점', 입찰: '입찰|조달 입찰|나라장터|공공입찰|공공 입찰', gtm: 'gtm|go-to-market', 리드발굴: '리드 발굴|콜드콜|콜드 콜|cold call|lead generation|아웃바운드 영업|인바운드 영업', 견적: '견적|견적서|quotation|견적 작성', 수주: '수주|수주 영업|수주영업', 채권회수: '채권회수|채권 회수|미수금|수금|추심', 거래처관리: '거래처 관리|거래처관리', voc: 'voc|고객의 소리|고객 불만|고객불만|클레임|컴플레인|소비자 불만',
  faq: 'faq|상담 매뉴얼', 환불: '환불|반품|반품 관리', 법인세: '법인세|법인세 신고|세무조정|세무 조정', 부가세: '부가세|부가세 신고|부가가치세|vat', 세금계산서: '세금계산서', 외부감사: '외부감사|외부 감사|회계감사|회계 감사', 재무제표: '재무제표|연결재무제표|연결 재무제표|financial statement', 이전가격: '이전가격|이전 가격|transfer pricing', 자금조달: '자금조달|자금 조달|차입', 외환: '외환|환리스크|환헤지', ipo: 'ipo|상장 준비|기업공개|상장', 공시: '공시|dart|전자공시', 이사회: '이사회|주주총회|주총|이사회 운영', 실사: '실사|듀 딜리전스|due diligence', 사업계획: '사업계획|사업계획 수립',
  손익관리: '손익관리|손익 관리|손익|손익분석|손익 분석|p&l', 법인카드: '법인카드|법인 카드|경비 처리|비용 처리|경비처리', 근태: '근태|근태관리|근태 관리', 취업규칙: '취업규칙|취업 규칙|노무 이슈', 성과관리: '성과관리|성과 관리|성과평가|성과 평가|performance management', 온보딩: '온보딩|onboarding', 복리후생: '복리후생 운영|복리후생|복지 운영', 비품: '비품|비품관리|비품 관리', 소송: '소송|분쟁|소송 대응|소송대응|litigation', 라이선스계약: '라이선스 계약|라이선싱|licensing|라이선스인|기술이전|기술 이전', 전자금융: '전자금융|전자금융거래법|전자금융업', 금융감독원: '금융감독원|금감원|금융당국|감독기관',
  자금세탁: '자금세탁|자금세탁방지|aml|kyc', 약관: '약관|약관 검토', 보험심사: '보험심사|언더라이팅|underwriting|보험금', 생산계획: '생산계획|생산 계획|production planning|mrp', 설비투자: '설비투자|설비 투자|설비 도입|설비도입|증설', 예방보전: '예방보전|예방 보전|예방정비|tpm|설비 점검|설비점검', 지그: '지그|치구|jig|fixture', 사출: '사출|사출 성형|injection molding', 조립: '조립|조립 공정|assembly', 납땜: '납땜|솔더링|soldering', 포장: '포장|포장 공정|packaging line', 측정: '치수 측정|3차원 측정기|삼차원측정기|cmm|정밀측정|정밀 측정',
  계측: '계측|계측장비|계측 장비|metrology|검사장비|검사 장비', 도면: '도면|도면 작성|도면 해독|도면해독', 부적합: '부적합|부적합 관리|시정조치|시정 조치|capa', qms: 'qms|품질경영시스템|품질 경영 시스템|품질시스템', bom: 'bom|bom 관리', doe: 'doe|실험계획법|실험 계획법', dfm: 'dfm|양산성', npi: 'npi|신제품 도입|양산 이관|양산이관', 시제품: '시제품|시작품|프로토타입|prototype|프로토타이핑', 신뢰성시험: '신뢰성 시험|신뢰성 평가|신뢰성시험|신뢰성평가|reliability test', 플라즈마: '플라즈마|plasma', 진공: '진공|vacuum', 박막: '박막|thin film', 구조해석용어: '구조 해석|구조해석|유한요소|fem|fea',
  유동해석: '유동해석|유동 해석|cfd|전산유체', pcie: 'pcie|고속 인터페이스', fpga용어: 'fpga', 저전력: '저전력|low power|upf', 안테나: '안테나|antenna|rf 회로', 위험성평가: '위험성평가|위험성 평가', 중대재해: '중대재해|중대재해처벌법|작업허가', 폐수: '폐수|수처리|수질|대기 환경|환경 인허가', 전기공사: '전기공사|전기 공사', 냉동기: '냉동기|공조냉동', 소방: '소방|소방시설|소방설비', 견적산출: '적산|물량 산출|공사비 산출|공사비', 인허가대관: '인허가 대관|건축 인허가|개발 인허가', 감리: '감리|cm 단장|건설사업관리', 태양광: '태양광|태양광 발전|solar', 풍력: '풍력|해상풍력|wind power',
  수소용어: '수소|수소 에너지|수전해|hydrogen', ess: 'ess|에너지저장장치|에너지 저장장치', 충전기: '충전기|전기차 충전|충전소|충전 인프라|ev charger', 세포배양용어: '세포주|세포 배양|세포배양', 정제공정: '정제 공정|purification', 동물실험: '동물실험|동물 실험|in vivo|마우스', 단백질: '단백질|protein|항체|antibody', pcr: 'pcr|qpcr|분자진단|유전자 분석', ngs: 'ngs|유전체|genomics|시퀀싱|생물정보', 임상데이터: '임상 데이터|임상데이터|clinical data|edc', 의료진: '의료진 대상|학회|심포지엄|kol 관리|학술 마케팅|학술마케팅',
  피부미용: '피부미용|피부 미용|에스테틱|미용의료기기|미용 의료기기|미용 의료|aesthetic|ebd', 스킨케어: '스킨케어|skincare|더마', 원료: '원료|원료 개발', 처방: '처방 개발|화장품 처방|레시피 개발', 위생: '위생|위생관리|위생 관리|식품위생|식품안전|식품 안전', 재고관리용어: '재고|재고관리|재고 관리|재고조사|재고 조사', 발주: '발주|발주 관리|발주관리', 납기: '납기|납기 관리|납기관리|리드타임', 라스트마일: '라스트마일|라스트 마일|last mile|배송 경로|배차 최적화', 수요예측용어: '수요예측|수요 예측|forecasting|demand planning', wms: 'wms|창고관리시스템', 통관: '통관|관세|관세사|customs',
  콜드체인: '콜드체인|콜드 체인|냉장|냉동 물류', 피킹: '피킹|패킹|분류 작업', 경비: '보안요원|경비원|경비업', 행사운영: '행사 기획|행사기획|행사 운영|행사운영|행사 진행|이벤트 운영|컨퍼런스 운영|세미나 운영', 여행상품: '여행상품|여행 상품', 의전용어: '의전', 팬덤: '팬덤|팬클럽|팬미팅|팬 커뮤니티', 음원: '음원|음반|앨범', 방송: '방송|방송 편성|편성', 자막: '자막|더빙|subtitle', 웹소설용어: '웹소설', 저작권: '저작권|copyright', 교재: '교재|교안|커리큘럼|curriculum', 튜터: '튜터|튜터링|학습 코칭', 국가과제: '국책과제|국책 과제|정부과제 관리|정부지원사업|정부 지원사업|정부 과제|국가과제|과제 제안',
  특허출원: '특허출원|특허 출원|특허 분석|선행기술|선행기술조사', 논문: '논문|학회 발표|논문 작성', 자율주행레벨: '레벨4|level 4|로보택시|robotaxi', 경로계획: '경로 계획|경로계획|path planning|motion planning|모션 플래닝', 위치추정: '위치추정|위치 추정|localization 알고리즘', 객체인식: '객체인식|객체 인식|object detection|객체 검출|세그멘테이션|segmentation', 음성인식용어: '음성인식|음성 인식|stt|tts|음성합성|음성 합성|speech', 디지털트윈: '디지털트윈|디지털 트윈|digital twin', 드론: '드론|uav|무인기|무인항공기|drone', plc: 'plc|plc 제어|시퀀스 제어',
  모션제어: '모션제어|모션 제어|motion control|ethercat', 웨어러블: '웨어러블|wearable|외골격|보행 보조', 수술로봇: '수술로봇|수술 로봇|의료로봇|의료 로봇|surgical robot', 블렌딩모션: '모션캡처|모션 캡처|motion capture', 레벨디자인: '레벨디자인|레벨 디자인|level design|레벨 기획', 밸런스: '게임 밸런스|밸런싱|밸런스', 라이브운영: '라이브 서비스|라이브서비스|라이브 운영', 서브컬처: '서브컬처|서브컬쳐', 인앱결제: '인앱결제|인앱 결제', qa자동화: 'qa 자동화|테스트케이스|테스트 케이스|test case|tc 작성', 버그리포트: '버그 리포트|버그리포트|jira 이슈|결함 관리', 통계모델링: '통계 모델링|통계모델링|회귀분석|통계 분석',
  대시보드: '대시보드|dashboard|데이터 시각화|bi 도구|bi 툴', 스프레드시트: '스프레드시트|구글 시트|피벗|vlookup|엑셀 함수', 자료조사: '자료조사|자료 조사', 개인정보용어: '개인정보 영향평가|개인정보 처리방침|개인정보보호법', ai거버넌스: 'ai 거버넌스|ai governance|ai 윤리|ai 정책|책임감 있는 ai|responsible ai', 통신장비: '통신장비|통신 장비|기지국', 무선통신: '무선통신|무선 통신|무선 네트워크|무선랜|와이파이|wi-fi|wifi|zigbee', 스토리지: '스토리지|storage|nas|san', 가상화: '가상화|vmware|hypervisor|openstack|오픈스택', 데이터센터용어: '데이터센터 운영|idc 운영',
  gpu클러스터: 'gpu 클러스터|gpu 인프라|gpu서버|gpu 서버|hpc|슬럼|slurm', 모니터링도구: 'observability|옵저버빌리티|관측가능성', 헬프데스크: 'pc 세팅|pc 설치|pc 셋업|헬프데스크|헬프 데스크|helpdesk|help desk|pc 지원|pc 유지보수|oa 지원', 큐텐: '큐텐|qoo10', 라자다: '라자다|lazada', 쇼피: '쇼피|shopee', 아마존셀러: '아마존|amazon|amazon fba|amazon seller|amazon us|amazon 재고|amazon 채널', 시장조사: '시장조사|시장 조사', 경쟁사분석: '경쟁사 분석|경쟁사분석', 전시회: '전시회|박람회|전시회 참가', 출입통제: '출입통제|출입 통제', 백업: '백업|백업 시스템|재해복구|disaster recovery', 자사몰: '자사몰|자사몰 운영', 전표: '전표|전표 처리',
  밸류에이션: 'valuation|밸류에이션|기업가치평가', 예산: '예산 관리|예산관리|예산|budget', 노사: '단체교섭|노사|노조', 사무실관리: '사무실 관리|오피스 관리', fds: 'fds|이상거래|이상거래탐지', 일탈: '일탈|일탈 관리', ddr: 'ddr|lpddr', serdes: 'serdes', 산업안전보건: '산업안전보건법|산업안전보건', 폐기물: '폐기물', 수변전: '수변전|수배전|변전', 보일러: '보일러|보일러 운전', hplc: 'hplc|이화학 시험|이화학시험|크로마토그래피|chromatography', 필러: '필러|톡신|보톡스', 색조: '색조|메이크업', 기초화장품: '기초화장품|기초 화장품', 부자재: '원부자재|부자재', tms: 'tms', 항공권: '항공권|항공권 발권',
  뮤직비디오: '뮤직비디오|mv', 시뮬레이터: 'isaac sim|gazebo|mujoco|시뮬레이터', hmi: 'hmi', scada: 'scada', 인과추론: '인과추론|causal inference', '5g': '5g|lte', 프로메테우스: '프로메테우스|prometheus', 그라파나: '그라파나|grafana', datadog: 'datadog|데이터독', 결제시스템: '결제 시스템|pg 연동|결제 연동', 리깅: '리깅|rigging', 소방안전관리자: '소방안전관리자|소방 안전관리자',
  /* 새 검색어 150개를 다시 재면서 더한 말 (2027-01-02). 공고의 하는 일에 자주 나오는데 검색에 안 걸리던 말에서 골랐습니다 */
  수익성: '수익성', 투자유치: '투자유치|투자 유치|펀딩', 관리회계: '관리회계|관리 회계', it거버넌스: 'it거버넌스|it 거버넌스|it governance', 업무자동화: '업무자동화|업무 자동화|프로세스 자동화|rpa', 고주파: '고주파', 정비사업: '정비사업|도시정비|재건축|재개발', 자산관리용어: '자산관리|자산 관리|asset management', 전선: '전선|전력케이블|전력 케이블', 사전학습: '사전학습|사전 학습|pre-training|pretraining|pre training',
  파운데이션모델: '파운데이션 모델|파운데이션모델|foundation model|foundation models', 파인튜닝: '파인튜닝|파인 튜닝|미세조정|fine-tuning|finetuning', 내부통제: '내부통제|내부 통제|내부회계|내부회계관리제도|sox', 법률자문: '법률자문|법률 자문|법무 자문', 멀티클라우드: '멀티 클라우드|멀티클라우드|퍼블릭 클라우드|퍼블릭클라우드|public cloud', 온프레미스: '온프레미스|on-premise|on-prem', 마이그레이션: '마이그레이션|migration', 개인화: '개인화|personalization', 랭킹: '랭킹|ranking', 스트리밍: '스트리밍|streaming', 오픈소스: '오픈소스|오픈 소스|open source', 백오피스: '백오피스|백 오피스|back office',
  sdk: 'sdk', api연동: 'api 연동|api연동', 인증인가: '인증 인가|인증/인가|sso', 장애대응: '장애대응|장애 대응|트러블슈팅|트러블 슈팅|troubleshooting', 이미지처리: '이미지처리|이미지 처리|영상처리|영상 처리|image processing', 인플루언서용어: '인플루언서 마케팅|인플루언서 섭외|인플루언서 관리', 기획전: '기획전', 가맹점: '가맹점|프랜차이즈|franchise', 해외법인: '해외법인|해외 법인|해외지사|해외 지사', 현지화: '현지화|로컬라이제이션|로컬라이징|localization', 원자재: '원자재|원부재료', 직매입: '직매입', 멤버십: '멤버십|리워드', 쿠폰: '쿠폰', 방산용어: '방산|방위산업|군수', 위성: '위성|인공위성|발사체|우주발사체|satellite',
  배선: '배선', 전원회로: '전원회로|전원 회로|파워 서플라이|power supply', npu: 'npu', 챗봇: '챗봇|chatbot|콜봇|보이스봇', 컨택센터: '컨택센터|콘택트센터|contact center|aicc', 식음: '식음|f&b', 조리: '조리|주방|요리', 골프: '골프장|골프|컨트리클럽|골프클럽', 숙박: '숙박|숙소|객실|펜션', 수출입용어: '수출입', 신뢰안전: '신뢰안전|신뢰와안전|트러스트앤세이프티|trust & safety|trust and safety|신뢰·안전', 비전검사: '비전 검사|비전검사|머신비전|머신 비전|machine vision', 회귀테스트: '회귀 테스트|회귀테스트|regression test', 데이터품질: '데이터 품질|데이터품질|데이터 정합성|data quality',
  이벤트기획: '이벤트 기획|이벤트기획', 전자서명: '전자계약|전자서명', 기술문서: '기술문서|기술 문서|매뉴얼 작성|technical document|테크니컬 라이팅|technical writing', 시공관리: '시공관리|시공 관리|현장 시공', 상업화: '상업화|commercialization', 라이프사이클: '라이프사이클 관리', 수리: '수리|repair',
  보행: '보행|이족보행|이족 보행|사족보행', vdi: 'vdi|가상데스크톱|가상 데스크톱|데스크톱 가상화', 블로그: '블로그|blog', 시니어케어: '시니어케어|시니어 케어|돌봄|요양|실버케어', 크롤링: '크롤링|크롤러|crawling|crawler|스크래핑', 무균: '무균|주사제|무균 주사제|무균주사제|aseptic|충전 공정', 리걸테크: '리걸테크|리걸 테크|legal tech|법률 ai', iaas: 'iaas|paas', usgaap: 'us gaap|us-gaap|usgaap|gaap',
  홈페이지: '홈페이지|웹사이트|website', 본인확인: '본인확인|본인인증|휴대폰결제|휴대폰 결제', 온톨로지: '온톨로지|ontology|지식그래프|지식 그래프|knowledge graph', 제로트러스트: '제로트러스트|제로 트러스트|zero trust', 서비스메시: '서비스메시|서비스 메시|서비스 메쉬|service mesh|istio|envoy', edr: 'edr|엔드포인트 보안|endpoint security|xdr', 지상직: '지상직|지상조업|passenger service|승객 서비스', 국제중재: '국제중재|국제 중재|중재', 분석장비: '분석장비|분석 장비|분석기기', 퍼스널케어: '퍼스널케어|퍼스널 케어|헤어케어|바디케어|헤어 바디|헤어/바디', 신규영업: '신규영업|신규 영업|신규 고객 발굴|신규고객 발굴|신규 거래처 발굴|신규 고객사 발굴', rpg용어: 'rpg|mmorpg|수집형 rpg', 아이콘: '아이콘', 의료영상용어: '의료영상|의료 영상|dicom|pacs', 위협탐지: '위협탐지|위협 탐지|threat detection',
  모집대행: 'bpo', 콜인프라: 'ipcc', 데이터취득: '데이터 수집 알바|데이터취득|데이터 취득',
};
Object.assign(TERMS, SIMPLE);
/*
 * 두 낱말 이상으로 찾을 때만 하는 일까지 보는 흔한 말 (2027-01-02)
 * 「치과 장비 설치」의 설치처럼, 혼자 치면 너무 많이 걸리지만 다른 말과 함께 치면 찾는 일을 가려 주는 말입니다.
 * 혼자 칠 때는 전처럼 제목·태그만 봅니다. 이름 앞의 @ 는 TERMS 의 이름과 겹치지 않게 하려는 것입니다.
 */
export const BODY = {
  '@설치': '설치|세팅|셋팅|셋업|setup|set-up|installation|install', '@유지보수': '유지보수|유지관리|메인터넌스|maintenance|a/s|as|수리', '@컴플라이언스': '컴플라이언스|준법|compliance', '@소싱': '소싱|sourcing', '@센서': '센서|sensor', '@카메라': '카메라|camera', '@병원': '병원|의료기관|병의원|종합병원|hospital', '@약국': '약국|pharmacy', '@입출고': '입출고|입고|출고|출하', '@공급망': '공급망|scm|서플라이체인', '@불량': '불량|불량분석', '@투자자': '투자자|기관투자자|주주', '@대행사': '대행사|에이전시', '@광고주': '광고주', '@셀러': '셀러|판매자|입점사|seller',
  '@매입': '매입', '@예약': '예약', '@촬영': '촬영', '@커뮤니티': '커뮤니티|community', '@공공': '공공기관|지자체|정부기관|공공', '@금융권': '금융권|금융기관|금융사', '@디스플레이': '디스플레이|display|oled', '@웨이퍼': '웨이퍼|wafer', '@gpu': 'gpu', '@상담': '상담', '@교육': '교육|트레이닝|training', '@강의': '강의', '@콘텐츠': '콘텐츠|컨텐츠|content|contents', '@영상': '영상|비디오|video', '@캐릭터': '캐릭터|character', '@오프라인': '오프라인|offline', '@매장': '매장|점포|스토어', '@물류': '물류|풀필먼트|fulfillment|logistics',
  '@운송': '운송|수송|배송', '@정산': '정산|settlement', '@결제': '결제|페이먼트|payment', '@수출': '수출', '@규제': '규제|법규|인허가', '@안전': '안전관리|안전점검', '@여행': '여행|투어', '@음악': '음악|뮤직|music', '@웹툰': '웹툰|webtoon', '@자동차': '자동차|차량|모빌리티|automotive', '@앱': '앱|app', '@배터리': '배터리|이차전지|2차전지|battery', '@로봇': '로봇|robot|robots', '@b2b': 'b2b|기업고객', '@pos': 'pos|포스기|포스', '@전사': '전사', '@상주': '상주', '@하드웨어': '하드웨어|hw', '@중국': '중국', '@일본': '일본', '@미국': '미국', '@동남아': '동남아', '@제휴': '제휴', '@데이터센터': '데이터센터', '@보행': '이족', '@그룹사': '그룹사|계열사|관계사|자회사', '@진단': '진단|점검', '@정책': '정책', '@조사': '조사|investigation|부정조사', '@자동화': '자동화|automation',
  '@개인정보': '개인정보|신용정보', '@반도체': '반도체|semiconductor', '@의료기기': '의료기기|의료장비', '@화장품': '화장품|코스메틱|cosmetic|cosmetics', '@의류': '의류|패션', '@건설': '건설|건축', '@플랜트': '플랜트|plant', '@파트너': '파트너|파트너사|협력사|partner', '@세미나': '세미나|웨비나|컨퍼런스', '@브랜딩': '브랜딩|branding', '@sns': 'sns|소셜미디어|인스타그램|유튜브|틱톡', '@광고': '광고|advertising', '@게임': '게임|game',
  '@번역': '번역|통역', '@임상': '임상|clinical', '@측정': '측정|계측', '@설비': '설비|장비|equipment', '@금형': '금형', '@용접': '용접', '@부품': '부품', '@원가': '원가', '@세무': '세무', '@결산': '결산', '@채용': '리크루팅', '@급여': '급여', '@인테리어': '인테리어', '@전시': '전시', '@리서치': '리서치|research',
};
/* 용어 → 글자 하나. 공고 자료와 이 파일은 늘 함께 올라가므로 차례가 바뀌어도 됩니다 */
export const CODE = Object.fromEntries(Object.keys(TERMS).concat(Object.keys(BODY)).map((n, i) => [n, String.fromCharCode(0xE000 + i)]));
export const CODES = /[\uE000-\uF8FF]/g;
/* 묶음 태그(「회로설계·PCB」·「수율·불량분석」)나 넓은 직무로는 찾지 않고 본문에 그 말이 있는 공고만 보여 줄 용어 */
export const STRICT = new Set(['비자지원', 'csv', '경량화', '현미경', '전기안전', '수율', 'pcb설계', '인버터', '전력변환', '디바이스드라이버', 'ota', '변속기', '차량이더넷', '이차전지', '전고체', '전장', '전장설계', 'pmic', '열관리', '포워딩', '전산회계', '로봇팔', '고객품질', '데이터입력', '배차', '외국인', '광학']);
const words = Object.entries(TERMS).map(([n, ws]) => [n, ws.split('|')]);
const key = (w) => String(w).toLowerCase().replace(/[\s\-/]/g, '');
/* 검색어 → 용어 이름. 「dc-dc 컨버터」처럼 여러 낱말로 된 말은 한 낱말로 붙입니다 */
export const TERM_OF = Object.fromEntries(words.flatMap(([n, ws]) => ws.map((w) => [key(w), n])));
/* 검색어 → 두 낱말 이상일 때만 보는 흔한 말 */
export const BODY_OF = Object.fromEntries(Object.entries(BODY).flatMap(([n, ws]) => ws.split('|').map((w) => [key(w), n])));
const PHRASES = words.flatMap(([, ws]) => ws).filter((w) => /[\s\-/]/.test(w)).sort((a, b) => b.length - a.length)
  .map((w) => [new RegExp(`(^|\\s)${w.split(/[\s\-/]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-/]*')}(?=\\s|$)`, 'g'), key(w)]);
export const joinTerms = (q) => PHRASES.reduce((t, [re, k]) => t.replace(re, `$1${k}`), q);
