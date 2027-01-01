/*
 * 검색용 프로그램 이름 (2027-01-01 전체 검수)
 * ------------------------------------------------------------
 * 검색은 제목·회사·태그·근무지만 봅니다. 그래서 공고 143건의 자격요건에 Photoshop 이 적혀 있어도
 * 「포토샵」 검색은 0건이었습니다. 요약에 적힌 프로그램 이름만 골라 검색 칸에 함께 넣습니다.
 * 화면에는 보이지 않습니다. 한글로 친 말은 src/search.js 의 SAME 이 이 이름으로 바꿉니다.
 *
 * 엑셀·파워포인트는 넣지 않았습니다. 491건·174건에 우대사항으로 적혀 있어 걸러지지 않습니다.
 * 다른 파일을 불러오지 않습니다(알림 스크립트도 씁니다).
 */
const TOOLS = [
  ['photoshop', /photoshop|포토샵/i], ['illustrator', /\billustrator\b|일러스트레이터\s*(활용|사용|능숙|툴|등|가능|,|·|\/)/i], ['indesign', /indesign|인디자인/i],
  ['premiere', /premiere\s*pro|\bpremiere\b|프리미어\s*(프로|활용|,|·|\/)/i], ['aftereffects', /after\s*effects?|애프터\s*이펙/i],
  ['figma', /figma|피그마/i], ['blender', /\bblender\b|블렌더/i], ['sketchup', /sketch\s*up|스케치업/i],
  ['pytorch', /pytorch|파이토치/i], ['tensorflow', /tensorflow|텐서플로/i],
  ['solidworks', /solid\s*works|솔리드\s*웍스/i], ['autocad', /auto\s*cad|오토\s*캐드/i], ['catia', /catia|카티아/i], ['creo', /\bcreo\b|크레오\b/i], ['nx', /\bNX\b/],
  ['matlab', /matlab|매트랩/i], ['ansys', /\bansys\b|앤시스/i],
  ['php', /\bphp\b/i], ['node.js', /\bnode\.?\s?js\b|\bNode(?=\s*[,/·)]|\s*기반|\s*백엔드)|nest\.?js/i], ['django', /\bdjango\b|장고/i], ['fastapi', /fastapi/i],
  ['r언어', /R\s*언어|(?<![A-Za-z&/-])R\s*(?:,|\/|·|및|또는|or|and)\s*(?:Python|SQL|SAS|SPSS|파이썬)|(?:Python|SQL|SAS|SPSS|MATLAB|파이썬)\s*(?:,|\/|·|및|또는|or|and)\s*R(?![A-Za-z&/-])/],
  ['c언어', /C\s*언어|\bC\/C\+\+|\bC,\s*C\+\+/i],
  ['kafka', /kafka|카프카/i], ['redis', /\bredis\b|레디스/i], ['mysql', /mysql/i], ['oracle', /\boracle\b|오라클/i], ['terraform', /terraform|테라폼/i],
  ['tableau', /tableau|태블로/i], ['jira', /\bjira\b|지라(?=[\s,·/])/i], ['notion', /\bnotion\b|(?<!이)노션/i],
  /* 2027-01-01 검색어 2,148개 점검: 자격요건에는 있는데 검색으로는 안 나오던 말 */
  ['rust', /\brust\b|(?<!일|트)러스트/i], ['golang', /\bgolang\b|\bgo\s*(?:lang|언어)|(?<![A-Za-z-])Go\s*[,·/]\s*(?:Java|Python|Rust|Kotlin|Node|C\+\+)|(?:Java|Python|Rust|Kotlin|C\+\+)\s*[,·/]\s*Go(?![A-Za-z-])/],
  ['postgresql', /postgre/i], ['mongodb', /mongo\s*db|몽고\s*DB/i], ['elasticsearch', /elastic\s*search|엘라스틱\s*서치|opensearch/i], ['spark', /\b(?:apache\s*|py)?spark\b(?!\s*ar)|스파크(?=[\s,·/])/i], ['airflow', /air\s?flow|에어플로우/i],
  ['powerbi', /power\s*bi\b|파워\s*BI/i], ['ga4', /\bGA4\b|google\s*analytics|구글\s*애널리틱스|(?<!총무[^\n]*|General Affairs[^\n]*)\bGA\b(?=[^\n]{0,80}(?:GTM|Adobe|Amplitude|앰플|AppsFlyer|앱스|브레이즈|Braze|Looker|로그\s*분석|웹\s*로그|분석\s*(?:툴|도구)|SQL|Firebase|Tableau|Mixpanel))/i], ['looker', /looker|루커/i], ['snowflake', /snowflake|스노우플레이크/i], ['bigquery', /big\s*query|빅쿼리/i],
  ['더존', /더존|douzone/i], ['maya', /\bmaya\b|(?<![가-힣])마야(?![가-힣])/i], ['3dsmax', /3ds?\s*max/i], ['unreal', /unreal|언리얼/i], ['unity', /\bunity\b(?!\s*catalog)|(?<!커뮤)유니티/i], ['uvm', /\bUVM\b/],
  ['운전면허', /운전\s*면허|운전\s*가능|driver'?s?\s*licen[sc]e/i], ['전기기사', /전기\s*(?:산업)?기사|전기공사\s*(?:산업)?기사/], ['산업안전기사', /산업안전\s*(?:산업)?기사|건설안전\s*(?:산업)?기사/], ['정보처리기사', /정보처리\s*(?:산업)?기사/], ['지게차', /지게차|forklift/i],
  ['cissp', /\bCISSP\b/i], ['cisa', /\bCISA\b/], ['pmp', /\bPMP\b/], ['jlpt', /\bJLPT\b/i], ['hsk', /\bHSK\b/i], ['cpa', /(?<!(?:CPC|CPM|ROAS|CVR|CTR|CAC|CPI|CPS|LTV|광고|캠페인)[^\n]*)\bK?A?I?CPA\b(?![^\n]*(?:CPC|CPM|ROAS|CVR|CTR|CAC|CPI|LTV))|공인\s*회계사/], ['변호사자격', /변호사\s*자격/],
  ['교대근무', /교대\s*근무|[2-4]\s*교대|\d조\s*\d교대/], ['재택근무', /재택|원격\s*근무|\bremote(?:ly)?\s*work|work(?:ing)?\s*(?:remotely|from home)|리모트\s*근무/i], ['유튜브', /유튜브|youtube/i], ['레이저', /레이저(?!\s*프린)|\blaser\b/i],
  ['전문연구요원', /전문연구요원/], ['산업기능요원', /산업기능요원/], ['병역특례', /병역\s*특례|병특|전문연구요원|산업기능요원/], ['무역영어', /무역영어|국제무역사|관세사/],
  ['iot', /\bIoT\b|사물\s*인터넷/i], ['adc', /\bADCs?\b(?=[^\n]{0,40}(?:항체|약물|antibody|신약|바이오))|항체[-\s·]*약물/i], ['cad', /\bCAD\b|캐드/i], ['fda', /\bFDA\b/], ['gmp', /\bc?GMP\b/],
  /* 두 이름을 함께 적은 태그(src/search.js PAIR_TAG)를 대신하는 이름 (셋째 점검) */
  ['sap', /\bSAP\b|S\/4\s*HANA|\bABAP\b/i], ['erp', /\bERP\b|\bSAP\b|S\/4\s*HANA|더존|이카운트|Dynamics\s*365/i], ['kubernetes', /kubernetes|\bk8s\b|쿠버네티스|\bEKS\b/i], ['docker', /docker|도커/i],
  ['java', /\bjava\b(?!\s*script)|자바(?!\s*스크립트)|\bJPA\b/i], ['spring', /\bspring(?:\s*boot|\s*framework)?\b|springboot|스프링/i], ['kotlin', /kotlin|코틀린/i], ['typescript', /typescript|타입스크립트/i],
  ['azure', /\bazure\b|애저/i], ['gcp', /\bGCP\b|google\s*cloud|구글\s*클라우드/i], ['react', /\breact(?:\.?js)?\b|리액트/i], ['next.js', /next\.?js|넥스트\s*js/i], ['vue', /\bvue(?:\.?js)?\b|nuxt/i],
  ['android', /android|안드로이드/i], ['ios', /\bios\b/i], ['swift', /\bswift(?:ui)?\b/i], ['c#', /\bC#|C\s*샵/i], ['.net', /\.net\b|닷넷/i], ['c++', /\bC\+\+|C\/C\+\+/i], ['graphql', /graphql/i], ['grpc', /\bgrpc\b/i], ['html', /\bhtml5?\b/i], ['css', /\bcss3?\b/i],
  ['inventor', /\binventor\b|인벤터/i], ['simulink', /simulink|시뮬링크/i], ['rtl', /\bRTL\b/], ['verilog', /verilog|베릴로그/i], ['salesforce', /salesforce|세일즈포스/i], ['crm', /\bCRM\b/], ['ros', /\bROS\s*[12]?\b/],
  /* 외국어·자격증·도구 (넷째 점검): 공고에는 있는데 검색으로는 안 나오던 말 */
  ['베트남어', /베트남어|vietnamese/i], ['독일어', /독일어|\bgerman\b/i], ['스페인어', /스페인어|spanish/i], ['프랑스어', /프랑스어|불어(?![가-힣])|\bfrench\b/i], ['태국어', /태국어|\bthai\b/i], ['러시아어', /러시아어|\brussian\b/i], ['인도네시아어', /인도네시아어|indonesian/i], ['아랍어', /아랍어|arabic/i],
  ['이탈리아어', /이탈리아어|\bitalian\b/i], ['포르투갈어', /포르투갈어|portuguese/i], ['헝가리어', /헝가리어|hungarian/i], ['폴란드어', /폴란드어|\bpolish\b(?=[^\n]{0,20}(?:language|speak|fluen))/i], ['튀르키예어', /튀르키예어|터키어|turkish/i],
  ['정보보안기사', /정보보안\s*(?:산업)?기사/], ['환경기사', /(?:수질|대기|폐기물|토양)\s*(?:환경|처리)?\s*(?:산업)?기사|환경\s*(?:산업)?기사/], ['소방설비기사', /소방(?:설비)?\s*(?:산업)?기사|소방설비사/], ['컴활', /컴활|컴퓨터\s*활용\s*(?:능력\s*(?:\(?\s*[1-3]\s*급|자격|시험|검정|[·,\/]\s*(?:ITQ|MOS))|자격)|(?:ITQ|MOS)[^\n]{0,8}컴퓨터\s*활용/], ['건축기사', /건축\s*(?:산업)?기사/], ['건축설비기사', /건축\s*설비\s*(?:산업)?기사/], ['토목기사', /토목\s*(?:산업)?기사/], ['가스기사', /가스\s*(?:산업)?기사/],
  ['위험물', /위험물\s*(?:산업기사|기능사|기능장|안전관리자|자격|취급)/], ['품질경영기사', /품질(?:경영|관리)\s*(?:산업)?기사/], ['화공기사', /화공\s*(?:산업)?기사/], ['일반기계기사', /기계(?:설계|설비)?\s*(?:산업)?기사/], ['전자기사', /전자\s*(?:산업)?기사/], ['공조냉동', /공조\s*냉동/], ['에너지관리기사', /에너지관리\s*(?:산업)?기사/],
  ['사회복지사', /사회복지사/], ['공인노무사', /노무사/], ['세무사', /세무사/], ['변리사', /변리사/], ['관세사', /관세사/], ['공인중개사', /공인중개사/], ['보험계리사', /계리사/], ['cfa', /\bCFA\b/], ['frm', /\bFRM\b/], ['ccna', /\bCCNA\b/i], ['ccnp', /\bCCNP\b/i], ['sqld', /\bSQLD\b/i], ['adsp', /\bADsP\b/i], ['텝스', /텝스|\bTEPS\b/i],
  ['초대졸', /초대졸|전문대|전문학사/], ['고졸', /고졸|고등학교\s*졸업|고교\s*졸업/], ['석사', /석사\s*(?:학위\s*)?(?:이상|급|학위|졸업)|석·박사|master[’']?s/i], ['박사', /박사\s*(?:학위\s*)?(?:이상|급|학위|졸업|과정)|석·박사|\bph\.?\s?d/i],
  ['altium', /altium|알티움/i], ['orcad', /\borcad\b/i], ['pads', /\bPADS\b/], ['allegro', /\ballegro\b/i], ['canoe', /\bCANoe\b/i], ['canape', /\bCANape\b/i], ['cadence', /\bcadence\b/i], ['virtuoso', /\bvirtuoso\b/i], ['hfss', /\bHFSS\b/i], ['abaqus', /abaqus/i], ['labview', /labview|랩뷰/i], ['eplan', /\beplan\b/i], ['revit', /\brevit\b|레빗/i], ['bim', /\bBIM\b/],
  ['minitab', /minitab|미니탭/i], ['spss', /\bSPSS\b/i], ['sas', /\bSAS\b/], ['고분자', /고분자|polymer/i], ['zbrush', /zbrush|지브러시/i], ['substance', /substance\s*(?:3d|painter|designer)|섭스턴스/i], ['houdini', /houdini|후디니/i], ['spine', /\bspine\b(?=[^\n]{0,30}(?:애니|2d|툴|live))|스파인/i], ['cinema4d', /cinema\s*4d|\bC4D\b|시네마\s*4D/i], ['midjourney', /midjourney|미드저니/i],
  ['github', /github|깃허브/i], ['gitlab', /gitlab/i], ['jenkins', /jenkins|젠킨스/i], ['grafana', /grafana|그라파나/i], ['prometheus', /prometheus|프로메테우스/i], ['datadog', /datadog|데이터독/i], ['splunk', /splunk|스플렁크/i], ['hadoop', /hadoop|하둡/i], ['hive', /\bhive\b/i], ['databricks', /databricks|데이터브릭스/i], ['dbt', /\bdbt\b/], ['mlflow', /mlflow/i], ['kubeflow', /kubeflow/i],
  ['langchain', /langchain|랭체인/i], ['langgraph', /langgraph/i], ['opencv', /opencv/i], ['tensorrt', /tensorrt/i], ['ros2', /\bROS\s*2\b/i], ['gazebo', /\bgazebo\b/i], ['yocto', /\byocto\b/i], ['rtos', /rtos/i], ['qt', /\bQt\b/], ['mfc', /\bMFC\b/], ['wpf', /\bWPF\b/i], ['jsp', /\bJSP\b/i], ['전자정부', /전자정부\s*(?:표준)?\s*프레임|e-?gov\s*frame/i], ['mybatis', /mybatis/i], ['nestjs', /nest\.?js/i],
  ['svelte', /svelte/i], ['angular', /angular/i], ['jquery', /jquery/i], ['three.js', /three\.?js/i], ['webgl', /webgl/i], ['compose', /jetpack\s*compose/i], ['hmi', /\bHMI\b/], ['scada', /\bSCADA\b/i], ['plc', /\bPLC\b/], ['siem', /\bSIEM\b/], ['edr', /\bEDR\b/], ['방화벽', /방화벽|firewall/i], ['hubspot', /hubspot|허브스팟/i], ['amplitude', /\bamplitude\b|앰플리튜드/i], ['braze', /\bbraze\b|브레이즈/i], ['appsflyer', /apps\s*flyer|앱스플라이어/i],
  /* 아홉째 점검 */
  ['reactnative', /react\s*native|리액트\s*네이티브|\bRN\b(?=\s*[,/)·]|\s*(?:앱|개발))/i], ['flutter', /flutter|플러터/i], ['scala', /\bscala\b|스칼라\s*(?:언어|,|·|\/)/i], ['bluetooth', /bluetooth|블루투스|\bBLE\b/i], ['wifi', /wi-?\s?fi|와이파이|무선랜/i], ['vllm', /vllm/i], ['nginx', /nginx/i], ['selenium', /selenium|셀레니움/i], ['zendesk', /zendesk|젠데스크/i], ['hplc', /\bU?HPLC\b/i], ['vmware', /vmware/i],
  ['산업위생관리기사', /산업위생\s*(?:관리)?\s*(?:산업)?기사/], ['istqb', /ISTQB/i], ['의공학', /의공학|의용공학|biomedical\s*engineering/i], ['법학', /법학|법률\s*전공/], ['비파괴', /비파괴|\bNDT\b/i],
  /* 여덟째 점검 */
  ['argocd', /argo\s*-?cd/i], ['helm', /\bhelm\b/i], ['istio', /\bistio\b/i], ['cisco', /\bcisco\b|시스코/i], ['oauth', /\boauth/i], ['ethercat', /ethercat/i], ['modbus', /modbus/i], ['stm32', /stm32/i], ['hspice', /\b(?:H|LT|P)-?spice\b/i],
  ['기능사', /(?<!생산\s?)기능사(?!원|양)/], ['건축사', /건축사(?!업|무소|사무소)/], ['학력제한없음', /학력\s*(?:[·,/]?\s*전공\s*)?무관|학력\s*제한\s*없/],
  /* 일곱째 점검 */
  ['대졸', /(?<!초|문)대졸|(?<!전문)학사|4년제|bachelor/i], ['iso9001', /ISO\s*-?9001/i], ['iso13485', /ISO\s*-?13485/i], ['iso14001', /ISO\s*-?14001/i], ['iso45001', /ISO\s*-?45001/i], ['6시그마', /6\s*시그마|식스\s*시그마|six\s*sigma|6\s*sigma/i], ['화학분석기사', /화학분석\s*기사/], ['abap', /\bABAP\b/i], ['컴파일러', /컴파일러|\bcompilers?\b/i], ['fastapi', /fast\s?api/i],
  /* 여섯째 점검 */
  ['jpa', /\bJPA\b/], ['ansible', /ansible|앤서블/i], ['shopee', /shopee|쇼피(?!파이)/i], ['qoo10', /qoo10|큐텐|큐10/i], ['lazada', /lazada|라자다/i], ['cppg', /\bCPPG\b/i], ['위험물산업기사', /위험물\s*산업기사|위험물\s*(?:기능사|기능장|자격)/], ['대기환경기사', /대기\s*(?:환경)?\s*(?:산업)?기사|대기\s*[·,\/]\s*수질/], ['수질환경기사', /수질\s*(?:환경)?\s*(?:산업)?기사|대기\s*[·,\/]\s*수질/], ['openstack', /openstack|오픈\s*스택/i], ['tiktok', /tik\s*tok|틱톡/i],
  /* 다섯째 점검 */
  ['googleads', /google\s*ads|구글\s*(?:애즈|광고)/i], ['powerpoint', /power\s*point|파워\s*포인트|\bPPT\b/i], ['챗봇', /챗봇|chat\s*bot/i], ['mssql', /ms-?\s?sql|sql\s*server/i], ['vr', /\bVR\b|가상\s*현실/], ['ar', /\bAR\/VR|\bXR\b|증강\s*현실/], ['태양광', /태양광|photovoltaic|solar/i], ['용접', /용접|welding/i], ['가공', /(?:정밀|절삭|기계|CNC|MCT|부품)\s*가공|가공\s*(?:공정|기술|부품|경력)|\bMCT\b|machining/i], ['cnc', /\bCNC\b/], ['음성인식', /음성\s*인식|speech\s*recognition|\bASR\b/i],
  ['시각디자인', /시각\s*디자인/], ['산업디자인', /산업\s*디자인|industrial\s*design/i], ['화학공학', /화학\s*공학|화공|chemical\s*engineering/i], ['기계공학', /기계\s*공학|기계과|mechanical\s*engineering/i], ['전기공학', /전기\s*공학|electrical\s*engineering/i], ['전자공학', /전자\s*공학|electronic(?:s|al)?\s*engineering/i], ['컴퓨터공학', /컴퓨터\s*(?:공학|과학)|computer\s*(?:science|engineering)/i], ['산업공학', /산업\s*공학|industrial\s*engineering/i],
  ['통계학', /통계학|statistics/i], ['심리학', /심리학|psychology/i], ['경제학', /경제학|economics/i], ['수학과', /수학(?:과|\s*전공|,|·)|mathematics/i], ['신소재', /신소재|재료\s*공학|materials\s*science/i], ['생명과학', /생명\s*(?:과학|공학)|생물학|life\s*science|biology/i], ['간호학', /간호학|nursing/i], ['식품공학', /식품\s*(?:공학|영양)/], ['한국사능력', /한국사/],
  ['nlp', /\bNLP\b|자연어\s*처리|자연어\s*이해/i], ['gpt', /gpt/i], ['toeic', /toeic|토익/i], ['opic', /\bopic\b|오픽/i],
];
/* 하는 일에 적혀 있을 때만 넣는 말. 태그를 믿을지 정하는 데만 씁니다(src/search.js DUTY_TAG). 자격요건의 「건축 전공」·「재무제표 이해」까지 넣으면 엉뚱한 공고가 나옵니다. */
const DUTIES = [
  ['~구매', /구매\s*(?:관리|업무|담당|계약|전략|기획|원가|협상|조달|팀|부서|발주|프로세스|품의|정책|단가|·)|자재\s*(?:구매|조달|수급)|조달|소싱|procurement|purchas/i], ['~scm', /\bSCM\b|공급망|supply\s*chain|수급|S&OP|수요\s*예측/i],
  ['~대외협력', /대외\s*협력|대관|정책\s*(?:대응|협력)|public\s*affairs|government\s*(?:relations|affairs)|국회|정부\s*기관/i],
  ['~재무', /재무\s*(?:기획|관리|모델|분석|회계|전략|보고|담당|팀|제표\s*작성)|\bFP&A\b/i], ['~자금', /자금\s*(?:관리|운용|운영|계획|수지|집행|조달|팀|담당|업무|일보)|\btreasury\b/i], ['~건축', /건축\s*(?:설계|시공|공사|사업|현장|구조|마감|허가|인허가|담당|물|기획)|architectural/i], ['~토목', /토목|civil\s+engineer/i], ['~생산관리', /생산\s*(?:관리|계획)|production\s*(?:planning|control|management)/i], ['~공정관리', /공정\s*관리|process\s*control/i],
];
export const toolWords = (title, s) => {
  const x = s || {};
  const text = [title, x.gist, ...(x.duties || []), ...(x.quals || []), ...(x.prefs || [])].filter(Boolean).join('\n');
  const work = [title, x.gist, ...(x.duties || [])].filter(Boolean).join('\n');
  return TOOLS.filter(([, re]) => re.test(text)).concat(DUTIES.filter(([, re]) => re.test(work))).map(([n]) => n).join(' ');
};
