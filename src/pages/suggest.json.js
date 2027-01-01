/*
 * 검색창 추천어 목록 (2027-01-01)
 * 만드는 법은 src/suggest.js, 화면에 띄우는 일은 public/suggest.js 가 합니다.
 * 검색창을 누를 때 한 번만 받는 작은 파일이라 다른 화면을 느리게 하지 않습니다.
 */
import { getData } from '../v2/data.js';
import { buildSuggest } from '../suggest.js';

export async function GET() {
  return new Response(JSON.stringify(buildSuggest(getData())), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
