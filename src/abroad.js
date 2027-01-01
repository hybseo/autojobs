/*
 * 해외 근무지의 나라와 도시 (2027-01-01 전체 검수, 대표님 「모두 고쳐서 반영」)
 * ------------------------------------------------------------
 * 해외 공고는 근무지가 「해외」 한 낱말이라 「대만」으로 찾으면 제목에 대만을 적은 4건만 나왔습니다
 * (실제 약 150건). 요약의 근무지 칸에 적힌 나라·도시를 읽어 카드에 보여 주고 검색에 씁니다.
 * 근무지 칸에 나라가 없을 때만 제목을 봅니다. 적힌 것만 쓰고, 알 수 없으면 「해외」로만 둡니다.
 *
 * 수집한 공고에 실제로 나온 도시만 적었습니다. 새 도시가 보이면 여기에 더하세요.
 */
const C = [
  ['US', '미국', 'usa america', /미국|United States|\bUSA\b|\bU\.?S\.?(?![A-Za-z])|,\s*(CA|TX|AZ|MI|NY|CT|WA|CO|ID|OR)\b|\bCalifornia\b|Arizona|Washington|Hybe America/i, [
    ['시애틀', 'seattle', /Seattle|시애틀/i], ['마운틴뷰', 'mountain view', /Mountain View/i], ['서니베일', 'sunnyvale', /Sunnyvale|서니베일/i], ['멘로파크', 'menlo park', /Menlo Park/i],
    ['샌프란시스코', 'san francisco', /San Francisco|샌프란시스코/i], ['뉴욕', 'new york', /New York|뉴욕/i], ['로스앤젤레스', 'los angeles la', /Los Angeles|로스앤젤레스|\bLA\b|\bLAX\b/], ['산호세', 'san jose', /San Jose|산호세/i],
    ['팔로알토', 'palo alto', /Palo Alto/i], ['레드우드시티', 'redwood city', /Redwood City/i], ['리버사이드', 'riverside', /Riverside/i], ['워싱턴DC', 'washington dc', /Washington,?\s*D\.?C/i], ['디트로이트', 'detroit', /Detroit/i], ['트로이', 'troy', /\bTroy\b/i],
    ['피닉스', 'phoenix', /Phoenix|피닉스/i], ['어바인', 'irvine 얼바인', /Irvine|[어얼]바인/i], ['풀러턴', 'fullerton', /Fullerton/i], ['길로이', 'gilroy', /Gilroy/i], ['에이어', 'ayer', /\bAyer\b|에이어/i], ['앨라배마', 'alabama 알라바마', /알라바마|앨라배마|Alabama/i],
    ['루이지애나', 'louisiana', /루이지애나|Louisiana/i], ['서배너', 'savannah', /서배너|Savannah/i], ['보스턴', 'boston', /Boston|보스턴/i], ['오스틴', 'austin', /Austin|오스틴/i], ['글로스터', 'gloucester', /Gloucester|글로스터/i], ['산타클라라', 'santa clara', /Santa Clara|산타클라라/i], ['챈들러', 'chandler', /Chandler|챈들러/i], ['조지아', 'georgia', /미국 조지아/],
  ]],
  ['TW', '대만', '타이완 taiwan', /대만|타이완|Taiwan/i, [['타이베이', 'taipei 타이페이', /Taipei|타이[베페]이/i], ['타오위안', 'taoyuan', /Taoyuan|타오위안/i], ['타이중', 'taichung', /Taichung|타이중/i], ['타이난', 'tainan', /Tainan|타이난/i], ['신주', 'hsinchu', /Hsinchu|대만 신주/i]]],
  ['JP', '일본', 'japan 재팬', /일본|\bJapan\b|日本|재팬/i, [['도쿄', 'tokyo 동경', /Tokyo|도쿄|동경|東京/i], ['오사카', 'osaka', /Osaka|오사카|大阪|관서국제공항/i], ['후쿠오카', 'fukuoka', /Fukuoka|후쿠오카|福岡/i], ['아이치', 'aichi 나고야', /Aichi|아이치|나고야|Nagoya/i], ['홋카이도', 'hokkaido', /Hokkaido|홋카이도/i]]],
  ['IN', '인도', 'india', /인도(?!네시아)|\bIndia\b/i, [['벵갈루루', 'bengaluru bangalore 방갈로르', /Bengaluru|Bangalore|벵갈루루|방갈로르/i], ['하이데라바드', 'hyderabad', /Hyderabad|하이데라바드/i], ['뭄바이', 'mumbai', /Mumbai|뭄바이/i], ['첸나이', 'chennai', /Chennai|첸나이/i], ['푸네', 'pune', /\bPune\b|푸네/i]]],
  ['VN', '베트남', 'vietnam', /베트남|Viet\s?nam/i, [['하노이', 'hanoi', /Ha\s?noi|하노이/i], ['호치민', 'ho chi minh 호찌민', /Ho Chi Minh|호[치찌]민/i], ['박닌', 'bac ninh', /Bac Ninh|Bắc Ninh|박닌/i], ['박장', 'bac giang', /Bac Giang|Bắc Giang|박장/i], ['하이퐁', 'hai phong', /Hai Phong|하이퐁/i], ['동나이', 'dong nai', /Dong Nai|동나이/i]]],
  ['CN', '중국', 'china 차이나', /중국|\bChina\b|차이나(?!타운)|北京市/i, [['상하이', 'shanghai 상해', /Shanghai|상하이|상해/i], ['베이징', 'beijing 북경', /Beijing|베이징|북경|北京/i], ['항저우', 'hangzhou', /Hangzhou|항저우|杭州/i], ['광저우', 'guangzhou', /Guangzhou|광저우/i], ['선전', 'shenzhen 심천', /Shenzhen|심천|중국 선전/i], ['샤먼', 'xiamen', /Xiamen|샤먼/i], ['장저우', 'zhangzhou', /Zhangzhou|장저우|漳州/i], ['옌지', 'yanji 연길', /Yanji|연길/i]]],
  ['SG', '싱가포르', 'singapore 싱가폴', /싱가[포폴]르?|Singapore/i, []],
  ['HK', '홍콩', 'hong kong hongkong', /홍콩|Hong\s?Kong/i, []],
  ['HU', '헝가리', 'hungary', /헝가리|Hungary/i, []],
  ['CA', '캐나다', 'canada', /캐나다|Canada|\(QC\)|Québec|Quebec/i, [['몬트리올', 'montreal', /Montr[eé]al|몬트리올/i], ['그랜비', 'granby', /Granby/i], ['토론토', 'toronto', /Toronto|토론토/i], ['밴쿠버', 'vancouver', /Vancouver|밴쿠버/i]]],
  ['ID', '인도네시아', 'indonesia', /인도네시아|Indonesia/i, [['자카르타', 'jakarta', /Jakarta|자카르타/i]]],
  ['PL', '폴란드', 'poland', /폴란드|Poland/i, [['바르샤바', 'warsaw', /Warsaw|바르샤바/i]]],
  ['GB', '영국', 'uk', /영국|United Kingdom|\bUK\b/, [['런던', 'london', /London|런던/i]]],
  ['TH', '태국', 'thailand', /태국|Thailand/i, [['방콕', 'bangkok', /Bangkok|방콕/i]]],
  ['IE', '아일랜드', 'ireland', /아일랜드|Ireland/i, [['더블린', 'dublin', /Dublin|더블린/i]]],
  ['AU', '호주', 'australia', /호주|Australia/i, [['시드니', 'sydney', /Sydney|시드니/i]]],
  ['BR', '브라질', 'brazil', /브라질|Brazil/i, [['상파울루', 'sao paulo', /S[aã]o Paulo|상파울루/i]]],
  ['SA', '사우디아라비아', '사우디 saudi', /사우디|Saudi/i, [['리야드', 'riyadh', /Riyadh|리야드/i]]],
  ['RS', '세르비아', 'serbia', /세르비아|Serbia/i, []],
  ['GT', '과테말라', 'guatemala', /과테말라|Guatemala/i, []],
  ['RU', '러시아', 'russia', /러시아|Russia/i, []],
  ['MX', '멕시코', 'mexico', /멕시코|Mexico/i, []],
  ['MY', '말레이시아', 'malaysia', /말레이시아|Malaysia/i, [['페탈링자야', 'petaling jaya', /Petaling Jaya|페탈링자야/i]]],
  ['IL', '이스라엘', 'israel', /이스라엘|Israel/i, [['레호보트', 'rehovot', /Rehovot|레호보트/i]]],
  ['ES', '스페인', 'spain', /스페인(?!어)|\bSpain\b/i, []], ['CO', '콜롬비아', 'colombia', /콜롬비아|Colombia/i, []], ['AR', '아르헨티나', 'argentina', /아르헨티나|Argentina/i, []],
  ['PG', '파푸아뉴기니', 'papua new guinea', /파푸아|Papua/i, []],
  ['PA', '파나마', 'panama', /파나마|Panama/i, []],
  ['DE', '독일', 'germany', /독일|Germany/i, []], ['FR', '프랑스', 'france', /프랑스|France/i, []],
  ['CZ', '체코', 'czech', /체코|Czech/i, []], ['SK', '슬로바키아', 'slovakia', /슬로바키아|Slovakia/i, []],
  ['PH', '필리핀', 'philippines', /필리핀|Philippines/i, []], ['TR', '튀르키예', '터키 turkey', /튀르키예|터키|Turkey/i, []],
  ['AE', '아랍에미리트', '두바이 uae', /아랍에미리트|두바이|\bUAE\b/, []], ['IQ', '이라크', 'iraq', /이라크/, []], ['CL', '칠레', 'chile', /칠레/, []], ['RO', '루마니아', 'romania', /루마니아/, []],
];

/* 나라마다 적힌 도시. [{ code, name, en, cities: [[이름, 다른 표기]] }] */
const read = (text) => {
  const out = [];
  for (const [code, name, en, re, cities] of C) {
    const got = cities.filter(([, , r]) => r.test(text)).map(([n, e]) => [n, e]);
    if (got.length || re.test(text)) out.push({ code, name, en, cities: got });
  }
  return out;
};

/*
 * 근무지가 해외인 공고의 나라들. place 가 해외가 아니면 빈 배열입니다.
 *   place  화면의 근무지(placeOf)   loc  요약의 근무지 칸   title  제목
 */
export const abroadOf = (place, loc, title) => {
  if (!/해외/.test(place || '')) return [];
  const a = read(String(loc || ''));
  return a.length ? a : read(String(title || ''));
};
/* 카드에 적는 말. 「대만 타이베이」·「미국 시애틀·마운틴뷰」·「일본·싱가포르」 */
export const abroadLabel = (list) => {
  if (!list.length) return '';
  if (list.length === 1) {
    const [x] = list; const c = x.cities.map(([n]) => n);
    return [x.name, c.length > 2 ? `${c.slice(0, 2).join('·')} 외 ${c.length - 2}곳` : c.join('·')].filter(Boolean).join(' ');
  }
  return list.length > 3 ? `${list.slice(0, 3).map((x) => x.name).join('·')} 외 ${list.length - 3}곳` : list.map((x) => x.name).join('·');
};
/* 검색용 낱말. 「대만」·「타이완」·「taiwan」·「타이베이」 모두 맞습니다. */
export const abroadWords = (list) => [...new Set(list.flatMap((x) => [x.name, ...x.en.split(' '), ...x.cities.flatMap(([n, e]) => [n, ...e.split(' ')])]).filter(Boolean))].join(' ');
