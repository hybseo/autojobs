# 끝난 공고의 채용 이력

`ended-jobs-연도.jsonl` — 한 줄에 공고 하나. `scripts/fetch_jobs.py` 의 `record_history()` 가
공고가 `src/data/jobs.json` 에서 완전히 빠질 때(내려가고 60일 뒤) 한 줄씩 붙입니다. 지우지 마세요.

| 칸 | 뜻 |
|---|---|
| id · slug · company · title | 공고 번호 · 회사 코드 · 회사명 · 제목 |
| loc · career | 근무지 · 신입/경력 |
| first · posted · closes · gone | 처음 본 날 · 회사가 올린 날 · 마감일 · 내려간 날 |
| gist · tags | 요약 한 줄 · 기술 태그 |
| approx | 1 이면 `gone` 이 어림값(마지막으로 본 날, 실제는 최대 3일 뒤) |

2026-12-26 에 저장소 기록에서 8월 24일 이후 것을 채워 넣었습니다. 사흘 간격으로 읽었으므로
그 사이에 올라왔다 사라진 공고는 빠져 있을 수 있습니다. 값이 없는 칸은 적지 않습니다.
