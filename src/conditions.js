/*
 * 병역·해외여행 조건 (2027-01-01 전체 검수)
 * ------------------------------------------------------------
 * 「남성은 병역필 또는 면제자, 해외여행에 결격 사유가 없는 분」은 지원할 수 있는지를 가르는 조건인데,
 * 요약에는 어떤 공고에는 있고 어떤 공고에는 없었습니다(본문에 있는데 요약에 없는 공고 483건·676건).
 * 회사마다 거의 같은 말이라 요약을 다시 만들지 않고, 본문에 적혀 있으면 자격 요건 끝에 한 줄 붙입니다.
 * 요약이 이미 말하고 있으면 붙이지 않습니다.
 */
const MIL = /병역[^.]{0,24}(?:필(?!수)|면제|마친|마쳤|마치|완료)|군필/;
const MIL_NOT = /필수\s*(?:기재|제출)|기재|증명서|우대|병역\s*특례\s*(?:희망|가능)|확인서/;
const SPECIAL = /(?:전문\s*연구\s*요원|산업\s*기능\s*요원|병역\s*특례|보충역)[^.\n]{0,24}(?:가능|채용|모집|대상|희망)(?!\s*하지)/;
/* 「정규직 전환을 위한 평가기간 3개월 계약직」. 정규직 공고인데 처음 몇 달은 계약직입니다 */
const TRIAL = /(?:정규직\s*전환[^.\n]{0,20}평가\s*기간|평가\s*기간)[^.\n]{0,14}?(\d+)\s*개월[^.\n]{0,14}계약|(?:입사\s*후|최초)\s*(\d+)\s*개월[^.\n]{0,10}계약직[^.\n]{0,30}(?:정규직|전환)/;
const TRAVEL = /^(?!.*비자).*해외\s*(?:여행|출장)[^.]{0,40}결격/;   // 외국 국적자의 비자 조건은 뺍니다

const linesOf = (html) => String(html || '').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/<\/(?:p|li|div|h\d|ul|tr|td)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);

/* 자격 요건에 붙일 한 줄. 없으면 '' */
export const conditionLine = (html, s) => {
  if (!/병역|군필|결격|계약|포트폴리오|재직|제출/.test(html || '')) return '';
  return [who(html, s), trial(html, s), folio(html, s), inGroup(html, s)].filter(Boolean).join(', ');
};
const trial = (html, s) => {
  /* 「거래처 계약 관리 경험」의 「계약」은 고용 계약이 아닙니다 (2027-01-01) */
  if (/계약직|(?:수습|근로|고용|정규직|전환|개월|\d+\s*년)[^.]{0,12}계약|평가\s*기간/.test([(s || {}).gist, ...((s || {}).quals || [])].join(' '))) return '';
  for (const x of linesOf(html)) { const m = TRIAL.exec(x) || /정규직\s*전환[^.\n]{0,10}?(\d+)\s*개월\s*평가\s*기간[^.\n]{0,6}계약/.exec(x); if (m) return `정규직 전환 평가기간 ${m[1] || m[2]}개월은 계약직`; }
  /* 「채용 확정 후 3개월의 수습 계약직」·「최대 3개월 계약직으로 근무할 수 있어요」 (2027-01-01) */
  for (const x of linesOf(html)) {
    let m = /(\d+)\s*개월(?:간)?의?\s*수습\s*계약|수습\s*계약\s*(\d+)\s*개월|최초\s*(\d+)\s*개월간?\s*계약직\s*형태로\s*수습/.exec(x);
    if (m) return `처음 ${m[1] || m[2] || m[3]}개월은 수습 계약`;
    m = /최대\s*(\d+)\s*개월\s*계약직으로\s*근무할\s*수/.exec(x);
    if (m) return `경력 기간에 따라 처음 최대 ${m[1]}개월은 계약직일 수 있음`;
  }
  return '';
};
/* 「포트폴리오 필수 제출」. 이력서만 필수인 줄(「이력서(필수), 포트폴리오」)과 「일부 포지션」은 아닙니다 */
const FOLIO = /필수\s*제출\s*\]?\s*[:：]?\s*이력서[^()]{0,20}포트폴리오|포트폴리오\s*제출\s*이\s*필수|포트폴리오(?:는|를|\s*파일)?\s*[([]?\s*(?:제출\s*)?(?:필수|반드시|必)(?!\s*(?:는|가)?\s*아)|(?:필수\s*(?:제출|첨부)|반드시)\s*[:：]?\s*포트폴리오/;
const folio = (html, s) => {
  if (/포트폴리오/.test([(s || {}).gist, ...((s || {}).quals || []), ...((s || {}).prefs || [])].join(' '))) return '';
  /* 「포트폴리오 혹은 경력기술서 제출 필수」·「필수제출: 포트폴리오 또는 상세 프로젝트 기술서」 */
  if (linesOf(html).some((x) => /필수/.test(x) && /포트폴리오\s*(?:혹은|또는)\s*(?:경력\s*기술서|상세\s*프로젝트\s*기술서)/.test(x) && !/일부|선택/.test(x))) return linesOf(html).some((x) => /포트폴리오\s*(?:혹은|또는)\s*경력/.test(x)) ? '포트폴리오 또는 경력기술서 제출 필수' : '포트폴리오 또는 상세 프로젝트 기술서 제출 필수';
  /* 「필수 제출서류」 머리글 바로 아래에 포트폴리오를 따로 적은 공고 */
  const rows = linesOf(html); const h = rows.findIndex((x) => /^[\s\[【▶■•·-]*필수\s*제출\s*(?:서류|자료|문서|물)/.test(x) && x.length < 30);
  if (h >= 0) { const end = rows.findIndex((x, i) => i > h && (/선택|해당|전형|절차|우대|유의/.test(x) || i > h + 6)); const doc = rows.slice(h + 1, end < 0 ? h + 7 : end);
    if (doc.some((x) => /^[\s•·-]*(?:\d[.)]\s*)?포트폴리오/.test(x) && !/또는|혹은|선택/.test(x.replace(/\([^)]*\)/g, '')))) return '포트폴리오 제출 필수';
    if (doc.some((x) => /직접\s*작성한\s*문서\s*\d+\s*건/.test(x))) return '직접 작성한 문서 1건 이상 제출 필수'; }
  /* 「제출서류 : 이력서, 포트폴리오」·「지원 시 제출해야 하는 내용이에요 / 이력서 / 포트폴리오」. 필수라는 말이 없어 적힌 그대로 알립니다 */
  const SOFT = /선택|또는|혹은|있는|있으|해당|권장|등|추가|\(\s*필수|일부|경우|직군|직무/;
  if (rows.some((x) => /(?:제출\s*서류|지원서|지원\s*서류)\s*[:：]/.test(x) && /포트폴리오/.test(x) && !SOFT.test(x))
    || rows.some((x, i) => /제출\s*서류|제출해야|지원\s*서류/.test(x) && x.length < 30 && rows.slice(i + 1, i + 5).some((y) => /^[\s•·-]*(?:이력서[^()]{0,24})?포트폴리오\s*$/.test(y)) && !rows.slice(i + 1, i + 5).some((y) => /필수/.test(y)))) return '제출 서류에 포트폴리오 포함';
  return linesOf(html).some((x) => FOLIO.test(x) && !/일부\s*포지션|일부\s*직무|선택|또는|혹은|해당\s*(?:직무|시|자)|디자인\s*직|디자이너의?\s*경우|직군|[가-힣]+\s*직무/.test(x)) ? '포트폴리오 제출 필수' : '';
};
/* 「CJ계열사(자회사 포함)에 재직 중인 경우 지원이 제한됩니다」 (2027-01-01, 190건) */
const inGroup = (html, s) => {
  if (/재직[^.]{0,12}(?:제한|불가)/.test(((s || {}).quals || []).join(' '))) return '';
  for (const x of linesOf(html)) {
    const m = /^[-•·*※\s]*(\S[^.]{1,30}?)에\s*재직\s*중인\s*경우\s*지원이\s*제한/.exec(x);
    if (m) return `${m[1]} 재직자는 지원 제한`;
  }
  return '';
};
const who = (html, s) => {
  const has = [(s || {}).gist, ...((s || {}).quals || []), ...((s || {}).prefs || [])].join(' ');
  const rows = linesOf(html);
  const mil = !/병역|군필|군\s*복무|전문\s*연구\s*요원|산업\s*기능\s*요원|보충역/.test(has) && !rows.some((x) => SPECIAL.test(x) && !/불가/.test(x))
    && rows.some((x) => MIL.test(x) && !MIL_NOT.test(x));
  const trip = !/결격|해외\s*여행/.test(has) && rows.find((x) => TRAVEL.test(x));
  /* 「해외 출장 및 근무에 결격 사유가 없는 자」를 「해외여행」으로 바꿔 적지 않습니다 (2027-01-01) */
  const goes = trip ? (/해외\s*여행/.test(trip) ? '해외여행' : /출장[^.]{0,8}근무|근무[^.]{0,8}출장/.test(trip) ? '해외 출장·근무' : '해외 출장') : '';
  const travel = goes ? `${goes}에 결격 사유가 없는 분` : '';
  /* 「남성은 병역필, 면제자 또는 병역특례 희망자」 */
  const wish = !/병역|군필/.test(has) && rows.some((x) => /(?:병역|군)\s*(?:을\s*)?필[^.]{0,12}면제[^.]{0,10}병역\s*특례\s*희망/.test(x));
  const army = wish ? '남성은 병역필·면제자 또는 병역특례 희망자' : mil ? '남성은 병역필 또는 면제자' : '';
  return [army, travel].filter(Boolean).join(', ');
};
/* 요약의 자격 요건 + 위 한 줄 */
export const qualsOf = (job, s) => {
  const line = conditionLine(job.description, s);
  return line ? [...((s || {}).quals || []), line] : (s || {}).quals || [];
};

/* 「이 포지션은 산업기능요원으로 채용이 가능한 포지션이에요」·「전문연구요원(병특) 지원 가능」 (2027-01-01).
   요약에는 잘 실리지 않는 안내라 본문에서 찾아 병역특례 태그를 붙입니다. */
const SERVE = /(?:산업\s*기능\s*요원|전문\s*연구\s*요원)(?:\s*\([^)]*\))?[^.\n]{0,34}?(?:채용이?\s*가능|지원\s*(?:이\s*)?가능|희망자\s*지원|(?:편입|전직)[^.\n]{0,24}가능)|(?:산업\s*기능\s*요원|전문\s*연구\s*요원)\s*가능/;
export const servesMilitary = (html) => linesOf(html).some((x) => { const m = SERVE.exec(x); return !!m && !/불가|않|어렵/.test(x.slice(0, m.index + m[0].length + 8)); });
