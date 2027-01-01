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
  ['php', /\bphp\b/i], ['node.js', /\bnode\.?\s?js\b/i], ['django', /\bdjango\b|장고/i], ['fastapi', /fastapi/i],
  ['r언어', /R\s*언어|(?<![A-Za-z&/-])R\s*(?:,|\/|·|및|또는|or|and)\s*(?:Python|SQL|SAS|SPSS|파이썬)|(?:Python|SQL|SAS|SPSS|MATLAB|파이썬)\s*(?:,|\/|·|및|또는|or|and)\s*R(?![A-Za-z&/-])/],
  ['c언어', /C\s*언어|\bC\/C\+\+|\bC,\s*C\+\+/i],
  ['kafka', /kafka|카프카/i], ['redis', /\bredis\b|레디스/i], ['mysql', /mysql/i], ['oracle', /\boracle\b|오라클/i], ['terraform', /terraform|테라폼/i],
  ['tableau', /tableau|태블로/i], ['jira', /\bjira\b|지라(?=[\s,·/])/i], ['notion', /\bnotion\b|(?<!이)노션/i],
  /* 2027-01-01 검색어 2,148개 점검: 자격요건에는 있는데 검색으로는 안 나오던 말 */
  ['rust', /\brust\b|(?<!일|트)러스트/i], ['golang', /\bgolang\b|\bgo\s*(?:lang|언어)|(?<![A-Za-z-])Go\s*[,·/]\s*(?:Java|Python|Rust|Kotlin|Node|C\+\+)|(?:Java|Python|Rust|Kotlin|C\+\+)\s*[,·/]\s*Go(?![A-Za-z-])/],
  ['postgresql', /postgre/i], ['mongodb', /mongo\s*db|몽고\s*DB/i], ['elasticsearch', /elastic\s*search|엘라스틱\s*서치|opensearch/i], ['spark', /\b(?:apache\s*|py)?spark\b(?!\s*ar)|스파크(?=[\s,·/])/i], ['airflow', /air\s?flow|에어플로우/i],
  ['powerbi', /power\s*bi\b|파워\s*BI/i], ['ga4', /\bGA4?\b(?!\s*(?:직무|팀|부문))|google\s*analytics|구글\s*애널리틱스/], ['looker', /looker|루커/i], ['snowflake', /snowflake|스노우플레이크/i], ['bigquery', /big\s*query|빅쿼리/i],
  ['더존', /더존|douzone/i], ['maya', /\bmaya\b|(?<![가-힣])마야(?![가-힣])/i], ['3dsmax', /3ds?\s*max/i], ['unreal', /unreal|언리얼/i], ['unity', /\bunity\b|유니티/i], ['uvm', /\bUVM\b/],
  ['운전면허', /운전\s*면허|운전\s*가능|driver'?s?\s*licen[sc]e/i], ['전기기사', /전기\s*(?:산업)?기사|전기공사\s*(?:산업)?기사/], ['산업안전기사', /산업안전\s*(?:산업)?기사|건설안전\s*(?:산업)?기사/], ['정보처리기사', /정보처리\s*(?:산업)?기사/], ['지게차', /지게차|forklift/i],
  ['cissp', /\bCISSP\b/i], ['cisa', /\bCISA\b/], ['pmp', /\bPMP\b/], ['jlpt', /\bJLPT\b/i], ['hsk', /\bHSK\b/i], ['cpa', /\bK?A?I?CPA\b|공인\s*회계사/], ['변호사자격', /변호사\s*자격/],
  ['교대근무', /교대\s*근무|[2-4]\s*교대|\d조\s*\d교대/], ['재택근무', /재택|원격\s*근무|\bremote(?:ly)?\s*work|work(?:ing)?\s*(?:remotely|from home)|리모트\s*근무/i], ['유튜브', /유튜브|youtube/i], ['레이저', /레이저(?!\s*프린)|\blaser\b/i],
  ['전문연구요원', /전문연구요원/], ['산업기능요원', /산업기능요원/], ['병역특례', /병역\s*특례|병특|전문연구요원|산업기능요원/], ['무역영어', /무역영어|국제무역사|관세사/],
  ['iot', /\bIoT\b|사물\s*인터넷/i], ['adc', /\bADCs?\b(?=[^\n]{0,40}(?:항체|약물|antibody|신약|바이오))|항체[-\s·]*약물/i], ['cad', /\bCAD\b|캐드/i], ['fda', /\bFDA\b/], ['gmp', /\bc?GMP\b/],
  ['nlp', /\bNLP\b|자연어\s*처리|자연어\s*이해/i], ['gpt', /gpt/i], ['toeic', /toeic|토익/i], ['opic', /\bopic\b|오픽/i],
];
export const toolWords = (title, s) => {
  const x = s || {};
  const text = [title, x.gist, ...(x.duties || []), ...(x.quals || []), ...(x.prefs || [])].filter(Boolean).join('\n');
  return TOOLS.filter(([, re]) => re.test(text)).map(([n]) => n).join(' ');
};
