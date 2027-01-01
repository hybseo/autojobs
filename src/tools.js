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
  ['gpt', /gpt/i], ['toeic', /toeic|토익/i], ['opic', /\bopic\b|오픽/i],
];
export const toolWords = (title, s) => {
  const x = s || {};
  const text = [title, x.gist, ...(x.duties || []), ...(x.quals || []), ...(x.prefs || [])].filter(Boolean).join('\n');
  return TOOLS.filter(([, re]) => re.test(text)).map(([n]) => n).join(' ');
};
