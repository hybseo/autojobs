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
  if (!/병역|군필|결격|계약|포트폴리오/.test(html || '')) return '';
  return [who(html, s), trial(html, s), folio(html, s)].filter(Boolean).join(', ');
};
const trial = (html, s) => {
  if (/계약|평가\s*기간/.test([(s || {}).gist, ...((s || {}).quals || [])].join(' '))) return '';
  for (const x of linesOf(html)) { const m = TRIAL.exec(x); if (m) return `정규직 전환 평가기간 ${m[1] || m[2]}개월은 계약직`; }
  return '';
};
/* 「포트폴리오 필수 제출」. 이력서만 필수인 줄(「이력서(필수), 포트폴리오」)과 「일부 포지션」은 아닙니다 */
const FOLIO = /포트폴리오(?:는|를|\s*파일)?\s*[([]?\s*(?:제출\s*)?(?:필수|반드시|必)(?!\s*(?:는|가)?\s*아)|(?:필수\s*(?:제출|첨부)|반드시)\s*[:：]?\s*포트폴리오/;
const folio = (html, s) => {
  if (/포트폴리오/.test([(s || {}).gist, ...((s || {}).quals || []), ...((s || {}).prefs || [])].join(' '))) return '';
  return linesOf(html).some((x) => FOLIO.test(x) && !/일부\s*포지션|일부\s*직무|선택|또는|혹은|해당\s*(?:직무|시|자)|디자인\s*직|디자이너의?\s*경우|직군|[가-힣]+\s*직무/.test(x)) ? '포트폴리오 제출 필수' : '';
};
const who = (html, s) => {
  const has = [(s || {}).gist, ...((s || {}).quals || []), ...((s || {}).prefs || [])].join(' ');
  const rows = linesOf(html);
  const mil = !/병역|군필|군\s*복무|전문\s*연구\s*요원|산업\s*기능\s*요원|보충역/.test(has) && !rows.some((x) => SPECIAL.test(x) && !/불가/.test(x))
    && rows.some((x) => MIL.test(x) && !MIL_NOT.test(x));
  const travel = !/결격|해외\s*여행/.test(has) && rows.some((x) => TRAVEL.test(x));
  if (mil && travel) return '남성은 병역필 또는 면제자, 해외여행에 결격 사유가 없는 분';
  if (mil) return '남성은 병역필 또는 면제자';
  return travel ? '해외여행에 결격 사유가 없는 분' : '';
};
/* 요약의 자격 요건 + 위 한 줄 */
export const qualsOf = (job, s) => {
  const line = conditionLine(job.description, s);
  return line ? [...((s || {}).quals || []), line] : (s || {}).quals || [];
};
