# -*- coding: utf-8 -*-
"""
수집 공통 코드의 시험 (2026-12-22). 바깥 사이트에 접속하지 않습니다.

  python scripts/test_collect.py

fetch_jobs.py · net.py · relay_client.py · watch_collect.py 를 고치면 돌려 보세요.
코드 점검에서 실제로 재현했던 문제들이 다시 생기지 않는지 봅니다.
"""
import contextlib
import io
import json
import os
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock
import urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import body_deadline  # noqa: E402
import fetch_jobs as F  # noqa: E402
import net  # noqa: E402
import relay_client  # noqa: E402
import stale_summaries  # noqa: E402
import watch_collect as W  # noqa: E402

BODY = "<p>" + "담당 업무를 설명하는 본문입니다. " * 10 + "</p>"


def job(co, n, body=BODY, **kw):
    return {"id": f"{co}-{n}", "unit": "공고", "company": co, "companySlug": co,
            "title": f"{co} 공고 {n}", "location": "서울", "career": "경력",
            "postedAt": "", "closesAt": "", "dday": None, "multiRole": False,
            "sourceTitle": "", "sourceUrl": "https://example.com/", "description": body, **kw}


class FakeAdapters:
    """ats 이름 → fetch 함수."""
    def __init__(self, table):
        self.table = table

    def load(self, ats):
        return type("A", (), {"fetch": staticmethod(self.table[ats])})


class Collect(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        root = Path(self.dir.name)
        (root / "src/data").mkdir(parents=True)
        d = root / "src/data"
        self.saved = {k: getattr(F, k) for k in
                      ("ROOT", "OUT", "SCANS", "REDIRECTS", "REGISTRY", "SEED", "HISTORY", "REFUSE_REST", "adapters")}
        F.ROOT, F.OUT, F.SCANS = root, d / "jobs.json", d / "scans.json"
        F.REDIRECTS, F.REGISTRY, F.SEED = d / "job-redirects.json", d / "companies.json", d / "first-seen.json"
        F.HISTORY = root / "history"
        F.REFUSE_REST = (0, 0)   # 시험에서는 쉬지 않습니다
        self.d = d
        self.waits, net.WAITS = net.WAITS, (0, 0)

    def tearDown(self):
        for k, v in self.saved.items():
            setattr(F, k, v)
        net.WAITS = self.waits
        self.dir.cleanup()

    def run_main(self, companies, previous, table, *args, summaries=None):
        w = lambda n, o: (self.d / n).write_text(json.dumps(o, ensure_ascii=False), encoding="utf-8")
        w("companies.json", {"companies": companies})
        w("jobs.json", {"collectedAt": "2026-01-01", "jobs": previous})
        w("summaries.json", {"summaries": summaries or {}})
        F.adapters = FakeAdapters(table)
        old, sys.argv = sys.argv, ["fetch_jobs.py", *args]
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                F.main()
        finally:
            sys.argv = old
        return json.loads(F.OUT.read_text(encoding="utf-8")), out.getvalue()

    def cos(self, *names):
        return [{"name": n, "slug": n, "ats": a, "code": n} for n, a in names]

    def test_history_keeps_ended_jobs_once(self):
        """60일이 지나 지워지는 공고와 페이지 없이 사라지는 공고를 이력에 한 번만 남깁니다."""
        body = "가" * 80
        live = {"id": "d", "companySlug": "x", "company": "X", "title": "살아 있음", "description": body}
        old = [{"id": "a", "companySlug": "x", "company": "X", "title": "옛 공고", "goneAt": "2026-01-01", "description": body},
               {"id": "b", "companySlug": "x", "company": "X", "title": "그림", "description": ""},
               {"id": "c", "companySlug": "x", "company": "X", "title": "방금 내려감", "description": body}, live]
        with contextlib.redirect_stdout(io.StringIO()):
            for _ in range(2):
                kept = F.keep_recently_closed([live], old, {})
        self.assertEqual([j["id"] for j in kept], ["d", "c"])
        rows = [json.loads(x) for p in F.HISTORY.glob("*.jsonl") for x in p.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(sorted(r["id"] for r in rows), ["a", "b"])

    def test_lanes_run_together_and_keep_order(self):
        def slow(c):
            time.sleep(0.3)
            print(f"      · {c['name']} 안내")
            return [job(c["slug"], 1)]
        cos = self.cos(("a", "x"), ("b", "y"), ("c", "z"), ("d", "x"), ("e", "y"), ("f", "z"))
        t = time.monotonic()
        doc, log = self.run_main(cos, [], {k: slow for k in "xyz"})
        self.assertLess(time.monotonic() - t, 1.5)            # 한 줄이면 1.8초
        self.assertEqual([j["companySlug"] for j in doc["jobs"]], list("abcdef"))
        self.assertIn("총 6건", log)
        for n in "abcdef":                                    # 안내 줄 바로 다음이 그 회사 줄
            self.assertIn(f"      · {n} 안내\n  {n}: 1건\n", log)

    def test_same_as_one_lane(self):
        def f(c):
            return [job(c["slug"], i) for i in range(3)]
        cos = self.cos(("a", "x"), ("b", "y"), ("c", "x"))
        one, _ = self.run_main(cos, [], {"x": f, "y": f}, "--workers", "1")
        many, _ = self.run_main(cos, [], {"x": f, "y": f})
        self.assertEqual(one, many)

    def test_stops_lane_after_refusals(self):
        """연달아 세 번 거절되면 그 줄만 멈추고 지난 공고를 둡니다 (2026-12-27)."""
        import tempfile, urllib.error
        opened = Path(tempfile.mkdtemp()) / "opened"

        def refuse(c):
            with opened.open("a") as f:
                f.write(c["slug"])
            if c["slug"] == "a":
                return [job("a", 1)]
            raise urllib.error.HTTPError("u", 429 if c["slug"] == "c" else 403, "Forbidden", {}, None)
        cos = self.cos(*[(s, "x") for s in "abcdef"], ("z", "y"))
        prev = [job(s, 1) for s in "abcdef"]
        for extra in ((), ("--workers", "1")):
            opened.write_text("")
            doc, log = self.run_main(cos, prev, {"x": refuse, "y": lambda c: [job("z", 1)]}, *extra)
            self.assertEqual(opened.read_text(), "abcd")          # e·f 는 열지 않음
            live = [j["companySlug"] for j in doc["jobs"] if not j.get("goneAt")]
            self.assertEqual(sorted(live), list("abcdefz"))        # 공고는 모두 남음
            self.assertIn("e: [차단] 접속 거절이 이어져", log)
        # 다음 회차는 못 받은 회사부터
        opened.write_text("")
        self.run_main(cos, doc["jobs"], {"x": refuse, "y": lambda c: [job("z", 1)]})
        self.assertEqual(opened.read_text(), "bcd")

    def test_unread_page_is_not_zero(self):
        """화면을 못 읽어 0건이면 지난 공고를 마감시키지 않습니다 (2026-12-31)."""
        def unread(c):
            print("  ! a: 공고 블록을 찾지 못했습니다. (https://x)")
            return []

        def quiet(c):
            return []

        def one(c):
            return [job("z", 1)]
        prev = [job("a", 1), job("a", 2)] + [job("b", i) for i in range(6)] + [job("c", 1)]
        cos = self.cos(("a", "x"), ("b", "y"), ("c", "y"))
        doc, log = self.run_main(cos, prev, {"x": unread, "y": quiet})
        live = lambda d: sorted(j["id"] for j in d["jobs"] if not j.get("goneAt"))
        # a 는 못 읽음, b 는 6건이 한꺼번에 0건 → 유지.  c 는 한 건이 내려간 것뿐이라 그대로 믿습니다
        self.assertEqual(live(doc), ["a-1", "a-2"] + [f"b-{i}" for i in range(6)])
        self.assertIn("  ! a: 공고 화면을 읽지 못했습니다", log)
        # 이틀 뒤에도 0건이면 b 는 정말 내린 것이고, a 는 7일까지 둡니다
        import datetime as dt
        ago = lambda n: (dt.datetime.now(F.KST).date() - dt.timedelta(days=n)).isoformat()
        for n, want in ((1, ["a", "b"]), (2, ["a"]), (8, [])):
            old = [dict(j, staleSince=ago(n)) for j in prev if j["companySlug"] != "c"]
            doc, _ = self.run_main(cos + self.cos(("z", "w")), old, {"x": unread, "y": quiet, "w": one})
            self.assertEqual(sorted({j["companySlug"] for j in doc["jobs"] if not j.get("goneAt")}), want + ["z"], n)
        # 마감일이 지나 0건이 된 것은 정상입니다
        doc, _ = self.run_main(self.cos(("b", "y"), ("z", "w")), [job("b", i, closesAt=ago(1)) for i in range(6)], {"y": quiet, "w": one})
        self.assertEqual(live(doc), ["z-1"])

    def test_single_refusals_do_not_stop(self):
        """띄엄띄엄 거절되거나 다른 오류면 멈추지 않습니다."""
        import urllib.error

        def f(c):
            if c["slug"] in "bdf":
                raise urllib.error.HTTPError("u", 403, "Forbidden", {}, None)
            if c["slug"] in "hij":
                raise RuntimeError("HTTP Error 404: Not Found")
            return [job(c["slug"], 1)]
        _, log = self.run_main(self.cos(*[(s, "x") for s in "abcdefghijk"]), [], {"x": f})
        self.assertIn("  k: 1건", log)
        self.assertNotIn("이어져", log)

    def test_same_host_shares_a_lane(self):
        self.assertEqual(F.SAME_HOST["recruiter_v1"], "recruiter")
        running = F.multiprocessing.get_context("fork").Value("i", 0)

        def f(c):
            with running.get_lock():
                running.value += 1
                if running.value > 1:
                    raise RuntimeError("동시에 두 번 접속")
            time.sleep(0.2)
            with running.get_lock():
                running.value -= 1
            return [job(c["slug"], 1)]
        cos = self.cos(("a", "recruiter"), ("b", "recruiter_v1"), ("c", "other"))
        doc, log = self.run_main(cos, [], {"recruiter": f, "recruiter_v1": f, "other": lambda c: []})
        self.assertNotIn("동시에", log)

    def test_recruiter_v1_body(self):
        """구버전 리크루터 상세의 본문은 숨은 textarea 안에 있습니다 (2027-01-02)."""
        from adapters import recruiter_v1 as v1
        page = '<td><iframe id="ifrmJobnoticeContents"></iframe>\n<textarea id="jobnoticeContents" name="contents" style="display:none;"><p>담당업무</p></textarea></td>'
        self.assertEqual(v1.body_of(page), "<p>담당업무</p>")
        self.assertEqual(v1.body_of('<textarea id="jobnoticeContents">&lt;p&gt;가&lt;/p&gt;</textarea>'), "<p>가</p>")
        self.assertEqual(v1.body_of("<p>없음</p>"), "")

    def test_dead_process_keeps_previous_jobs(self):
        cos = self.cos(("a", "x"), ("b", "y"))
        doc, log = self.run_main(cos, [job("a", 1), job("b", 1)],
                                 {"x": lambda c: os._exit(1), "y": lambda c: [job("b", 1)]})
        self.assertIn("  ! a: 수집 프로세스가", log)
        self.assertEqual({j["id"]: bool(j.get("staleSince")) for j in doc["jobs"]}, {"a-1": True, "b-1": False})

    def test_time_limit_still_works(self):
        def hang(c):
            while True:
                try:
                    time.sleep(30)
                except Exception:
                    pass
        F.ATS_TIME_LIMIT["x"] = 1
        try:
            doc, log = self.run_main(self.cos(("a", "x"), ("b", "y")), [job("a", 1)],
                                     {"x": hang, "y": lambda c: [job("b", 1)]})
        finally:
            del F.ATS_TIME_LIMIT["x"]
        self.assertIn("  ! a: 시간 상한 1초", log)
        self.assertEqual(len(doc["jobs"]), 2)

    def test_body_is_not_erased(self):
        cos = self.cos(("a", "x"), ("b", "y"))
        prev = [job("a", 1), job("a", 2), job("a", 3, body="")]
        now = lambda c: [job("a", 1, body="", location=""), job("a", 2, body="", multiRole=True), job("a", 3, body="")]
        doc, log = self.run_main(cos, prev, {"x": now, "y": lambda c: []})
        got = {j["id"]: j for j in doc["jobs"]}
        self.assertEqual(got["a-1"]["description"], BODY.strip().replace(" </p>", " </p>"))
        self.assertTrue(got["a-1"]["bodyStale"])
        self.assertEqual(got["a-1"]["location"], "서울")
        self.assertEqual(got["a-2"]["description"], "")       # 회사가 그림으로 바꾼 것
        self.assertNotIn("bodyStale", got["a-3"])
        self.assertEqual(W.metrics(doc["jobs"])["a"]["empty"], 3)   # 점검은 못 받은 것으로 셉니다
        doc, _ = self.run_main(cos, doc["jobs"], {"x": lambda c: [job("a", 1)], "y": lambda c: []})
        self.assertNotIn("bodyStale", doc["jobs"][0])

    def test_closed_jobs(self):
        cos = self.cos(("a", "x"), ("b", "y"))
        prev = [job("a", 1), job("a", 2, body=""), job("a", 3, body=""),
                job("a", 4), job("a", 5, body="", goneAt="2026-01-01")]
        sums = {f"a-{n}": {"duties": ["일"], "gist": "글"} for n in (1, 2, 5)}
        doc, _ = self.run_main(cos, prev, {"x": lambda c: [], "y": lambda c: [job("b", 1)]}, summaries=sums)
        got = {j["id"]: j for j in doc["jobs"]}
        self.assertTrue(got["a-1"]["goneAt"])
        self.assertNotIn("<p>", got["a-1"]["description"])    # 요약이 있으면 글자 앞부분만
        self.assertIn("a-2", got)                             # 본문은 없지만 페이지가 있던 공고
        self.assertNotIn("a-3", got)                          # 페이지가 없던 공고
        self.assertIn("<p>", got["a-4"]["description"])       # 요약이 없으면 그대로
        red = json.loads(F.REDIRECTS.read_text(encoding="utf-8"))["redirects"]
        self.assertEqual(red, {"a-5": "a"})

    def test_one_ats_leaves_others_alone(self):
        cos = self.cos(("a", "x"), ("b", "y"))
        prev = [job("a", 1), job("b", 1), job("b", 2, body=""), job("b", 3, goneAt="2026-01-01")]
        doc, _ = self.run_main(cos, prev, {"x": lambda c: [job("a", 9)]}, "--ats", "x")
        self.assertEqual([j for j in doc["jobs"] if j["companySlug"] == "b"], prev[1:])
        self.assertEqual(doc["collectedAt"], "2026-01-01")
        self.assertFalse(F.SCANS.exists())


class Place(unittest.TestCase):
    def test_label_then_address(self):
        """근무지 이름표가 지명이 아니면 같은 칸의 주소를 씁니다 (2026-12-26)."""
        from loc_normalize import normalize_location, place_region
        final = lambda *a: normalize_location(place_region(*a))
        for args, want in (
            (("키다리/레진", "대한민국 서울특별시 성동구 연무장11길 8", "키다리스튜디오"), "서울"),
            (("Rebellions | Korea", "경기도 성남시 분당구 정자일로156번길 6", "리벨리온"), "경기 성남"),
            (("무신사 성수 오피스", None, "무신사"), "서울"),
            (("일동제약 전국 영업지점", "대한민국 서울특별시", "일동제약"), "전국"),
            (("일동제약 안성공장", "대한민국 경기도 안성시 신건지동 60-1", "일동제약"), "경기 안성"),
            (("경남제약 본사", "", "경남제약"), ""),
            (("본사", "경기도 광주시 오포읍 1", "가나"), "경기 광주"),
            (("현장", "대한민국 서울특별시 중구 1", "가나"), ""),
            (("APR USA", "7545 Irvine Center Dr, Irvine, CA 92618 USA", "에이피알"), "해외"),
            (("천안사업장", None, "가나"), ""),
            # 제목이 다른 지역을 말하면 주소(대개 본사)를 쓰지 않습니다.
            (("직방", "서울 강남구 테헤란로", "직방", "광고 영업매니저 (계약직) - 부산·울산·대구"), ""),
            (("직방", "서울 강남구 테헤란로", "직방", "영업매니저_지역무관"), ""),
            (("직방", "서울 강남구 테헤란로", "직방", "서울 영업 담당자"), "서울"),
            (("직방", "서울 강남구 테헤란로", "직방", "QA Engineer"), "서울"),
        ):
            self.assertEqual(final(*args), want, args)
        self.assertEqual(normalize_location("경기 광주"), "경기 광주")
        for v in ("강원 춘천", "전북 군산", "경기 고양", "경북 칠곡", "충남 예산"):   # 정리한 값을 다시 넣어도 그대로
            self.assertEqual(normalize_location(v), v)
        self.assertEqual(normalize_location("경기 본사"), "경기")

    def test_ninehire_many_places(self):
        """나인하이어: 근무지를 여러 곳 걸어 둔 공고는 모두 적습니다 (2027-01-01)."""
        from adapters.ninehire import _location
        from loc_normalize import normalize_location
        at = lambda *a: _location([{"placeName": n, "addressName": d} for n, d in a], "메가존클라우드", "영업")
        seoul, gwa = ("메가존빌딩", "서울특별시 강남구 논현로85길 46"), ("과천 본사", "경기도 과천시 과천대로12길 12")
        self.assertEqual(at(seoul, gwa), "서울·경기 과천 복수 지역")
        self.assertEqual(normalize_location(at(seoul, gwa)), "서울·경기 과천 복수 지역")
        self.assertEqual(at(seoul, ("서울 오피스", "")), "서울")
        self.assertEqual(at(("예산캠퍼스", "충남 예산군 응봉면 충서로 254")), "충남 예산")
        self.assertEqual(at(("청호나이스 제조본부", "충청북도 진천군 이월면 진광로 486")), "충북 진천")
        self.assertEqual(at(gwa), normalize_location("경기도 과천시"))
        self.assertEqual(at(seoul, ("전국 현장", "")), "전국")
        self.assertEqual(at(("항저우 오피스", "중국 저장 성 항저우 시"), seoul), "해외·서울 복수 지역")
        self.assertEqual(at(("판교", "경기도 성남시 분당구 1"), seoul, ("평촌", "경기도 안양시 동안구 2")),
                         "경기 성남·경기 안양·서울 복수 지역")

    def test_hd_nation_is_not_place(self):
        """HD현대: 분야 칸에 모집 국가가 적힌 공고는 회사 이름에 붙은 근무지를 씁니다 (2027-01-01)."""
        from adapters.hd import _areas
        row = lambda *a: {"recruitSectorList": [{"companyName": c, "area": v} for c, v in a]}
        self.assertEqual(_areas(row(("HD현대중공업(울산)", "베트남"), ("HD현대중공업(울산)", "스리랑카"),
                                    ("HD현대중공업", "인도네시아"))), "울산")
        self.assertEqual(_areas(row(("HD현대중공업", "울산"))), "울산")
        self.assertEqual(_areas(row(("HD현대중공업", "베트남"))), "베트남")

    def test_abroad(self):
        """해외 근무 공고의 근무지 (2027-01-01)."""
        import abroad
        from loc_normalize import normalize_location as norm
        for raw in ("Taipei, Taiwan", "Taichung", "Seattle, Washington, United States", "Warsaw, Poland",
                    "Xiamen, 중국", "United States", "Singapore; Singapore, Singapore", "싱가포르"):
            self.assertEqual(norm(raw), "해외", raw)
            self.assertEqual(norm(abroad.place(raw)), "해외", raw)
        self.assertEqual(norm(abroad.place("처음 보는 도시")), "해외")
        for raw in ("", "Remote", "원격"):                      # 나라를 모르면 단정하지 않습니다
            self.assertEqual(norm(abroad.place(raw)), "", raw)
        for raw, want in (("분당·대만 신주", "경기 성남"), ("서울 본사", "서울"), ("Seoul, South Korea", "서울"),
                          ("Busan", "부산"),                     # 「usa」가 들어 있어 해외로 읽히던 것
                          ("미표기 (본문에 담당 시장이 대만이라고만 적혀 있습니다)", "")):
            self.assertEqual(norm(raw), want, raw)
        self.assertEqual(abroad.body("Tokyo, Japan", "<p>a</p>"), "<p>근무지: Tokyo, Japan</p>\n<p>a</p>")
        self.assertEqual(abroad.body("Tokyo, Japan", ""), "")

    def test_home_and_abroad(self):
        """한국과 외국을 함께 적은 공고는 한국 근무지로 (2027-01-01 전체 검수)"""
        from loc_normalize import normalize_location as norm
        for raw, want in [
            ("Poland - Warsaw / Japan - Tokyo / Korea, Republic of - Seoul", "서울"),
            ("Phoenix,AZ / Hwaseong-Castle,KOR / Jinan,CHN / Austin,TX", "경기 화성"),
            ("Wemding / Suwon / Seoul / Daegu / Tokyo / Shanghai", "경기·서울·대구 복수 지역"),
            ("경기·서울·대구 복수 지역", "경기·서울·대구 복수 지역"),
            ("울산(인도네시아)", "울산"), ("울산, 해외", "울산"), ("서울 본사(미국 출장)", "서울"),
            ("Anyang, China / Tokyo", "해외"), ("안양(중국)", "해외"), ("광주(중국)", "해외"),
            ("국내/해외", "해외"), ("해외 (서울 본사)", "해외"), ("베트남 하노이 (본사 서울)", "해외"),
            ("해외 Taipei, Taiwan", "해외"), ("Singapore", "해외"),
        ]:
            self.assertEqual(norm(raw), want, raw)

    def test_abroad_greenhouse(self):
        """켠 회사만 해외 공고가 들어오고, 쿠팡의 시험용 공고는 늘 빠집니다."""
        from adapters import greenhouse as g
        row = lambda i, loc: {"id": i, "title": "t", "location": {"name": loc}, "content": "<p>" + "본문" * 40 + "</p>"}
        rows = [row(1, "Seoul, South Korea"), row(2, "Taipei, Taiwan"), row(3, "z-Test & Templates Only"), row(4, "")]
        co = {"name": "가", "slug": "a", "code": "a"}
        with mock.patch.object(g, "_get", lambda url: {"jobs": [dict(r) for r in rows]}):
            self.assertEqual([j["id"] for j in g.fetch(co)], ["greenhouse-a-1"])
            got = g.fetch({**co, "overseas": True})
        self.assertEqual([(j["id"][-1], j["location"]) for j in got],
                         [("1", "Seoul, South Korea"), ("2", "해외 Taipei, Taiwan"), ("4", "")])
        self.assertNotIn("근무지:", got[0]["description"])
        self.assertTrue(got[1]["description"].startswith("<p>근무지: Taipei, Taiwan</p>"))


class Net(unittest.TestCase):
    def setUp(self):
        self.waits, net.WAITS = net.WAITS, (0, 0)
        net.reset()

    def tearDown(self):
        net.WAITS = self.waits

    def tries(self, errors, **kw):
        n = [0]

        def fn():
            n[0] += 1
            if errors:
                raise errors.pop(0)
            return "ok"
        try:
            return net.call(fn, **kw), n[0]
        except Exception as e:
            return type(e).__name__, n[0]

    def http(self, code):
        return urllib.error.HTTPError("u", code, "", None, None)

    def test_retry(self):
        self.assertEqual(self.tries([self.http(502)]), ("ok", 2))
        self.assertEqual(self.tries([self.http(503)] * 5), ("HTTPError", 3))
        self.assertEqual(self.tries([self.http(404)]), ("HTTPError", 1))
        self.assertEqual(self.tries([urllib.error.URLError("x")]), ("URLError", 1))
        self.assertEqual(self.tries([TimeoutError()], conn=True), ("ok", 2))

    def test_budget(self):
        for _ in range(net.BUDGET):
            self.tries([self.http(502)])
        self.assertEqual(self.tries([self.http(502)]), ("HTTPError", 1))

    def test_relay_own_errors(self):
        class H(BaseHTTPRequestHandler):
            def do_POST(self):
                q = json.loads(self.rfile.read(int(self.headers["content-length"])))
                code, out = {"slow": (504, {"ok": False, "error": "timeout"}),
                             "key": (403, {"ok": False, "error": "key"}),
                             "site": (200, {"ok": True, "status": 404, "bodyBase64": ""}),
                             "good": (200, {"ok": True, "status": 200, "bodyBase64": "b2s="})}[q["url"]]
                b = json.dumps(out).encode()
                self.send_response(code)
                self.send_header("content-length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def log_message(self, *a):
                pass
        srv = HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        os.environ["no_proxy"] = "127.0.0.1"
        old, relay_client.RELAY_URL = relay_client.RELAY_URL, f"http://127.0.0.1:{srv.server_port}/"
        try:
            self.assertEqual(relay_client.relay_get("good"), (200, b"ok"))
            with self.assertRaises(urllib.error.HTTPError) as e:
                relay_client.relay_get("site")
            self.assertEqual(e.exception.code, 404)
            with self.assertRaises(RuntimeError):
                relay_client.relay_get("key")
            with self.assertRaises(urllib.error.URLError) as e:
                relay_client.relay_get("slow")
            self.assertNotIsInstance(e.exception, urllib.error.HTTPError)
        finally:
            relay_client.RELAY_URL = old
            srv.shutdown()


class Watch(unittest.TestCase):
    def test_notes_are_not_blocks(self):
        with tempfile.NamedTemporaryFile("w", suffix=".log", encoding="utf-8") as f:
            f.write("  · 쿠쿠: 접수중 3건 (마감 17건 제외)\n  쿠쿠: 3건\n"
                    "  · 나인: [차단] Vercel 에 막혔습니다\n  ! 풍산: HTTP Error 403: Forbidden\n")
            f.flush()
            got = W.failures_from_log(f.name, {"쿠쿠": "cuckoo", "나인": "nine", "풍산": "poongsan"})
        self.assertEqual(got, {"nine": "차단: Vercel 에 막혔습니다", "poongsan": "오류: HTTP Error 403: Forbidden"})


class Audit(unittest.TestCase):
    """2027-01-01 두 번째 전체 검수에서 고친 것."""

    def test_deadline_from_body(self):
        read = body_deadline.from_body
        for body, first, want in [
            ("<p>서류 마감일은 </p><p>1월 10일 일요일 오후 23시 59분까지</p>", "2026-12-30", "2027-01-10"),
            ("서류는<br>1월 7일 목요일 오후 23시 59분<br>마감 예정이며, 조기 마감될 수 있어요", "2026-12-25", "2027-01-07"),
            ("서류 접수 기한: 12/28(월) ~ 1/3(일) 23:59까지", "2026-12-29", "2027-01-03"),
            ("2026년 11월 22일에 서류접수를 마감해요.", "2026-11-09", "2026-11-22"),
            ("접수기간 : 2026.05.08(금) ~ 2026.05.17(일) 23:59", "2026-11-13", ""),   # 예전 글을 그대로 둔 것
            ("접수기간 : 2026.12.21(월) ~ 채용 시 마감", "2026-12-21", ""),
            ("모집 완료 시 조기 마감될 수 있어요. 2월 1일 입사 예정", "2026-12-30", ""),
        ]:
            self.assertEqual(read(body, first), want, body)
        jobs = [{"id": "a", "closesAt": "2027-02-01", "firstSeenAt": "2026-12-25", "description": "서류 마감일은 1월 10일까지"}]
        self.assertEqual(body_deadline.fill(jobs), [])      # 칸에 값이 있으면 그 값이 맞습니다
        self.assertEqual(jobs[0]["closesAt"], "2027-02-01")

    def test_stale_summaries(self):
        intro = "<p>우리 회사는 사람의 이동을 편하게 만드는 서비스를 만들고 운영하며 함께 성장합니다 복지 제도와 근무 환경도 좋습니다</p>"
        job = lambda text: {"id": "x", "companySlug": "c", "description": intro + text}  # noqa: E731
        old = "<p>결제 서버를 개발하고 운영합니다</p><p>경력 7년 이상이신 분</p><p>우대 사항 자바 경험 보유자</p><p>서울 사무실에서 근무하며 전형은 서류와 면접 순서로 진행합니다</p>"
        summary = {"gist": "결제 서버 개발자", "duties": ["결제 서버 개발·운영"], "quals": ["경력 7년 이상"]}
        base = stale_summaries.sign(job(old))
        why = lambda text: stale_summaries.verdict(base, job(text), summary, {})  # noqa: E731
        self.assertEqual(why(old), "")
        self.assertEqual(why(old.replace("7년", "4년")), "연차")
        self.assertEqual(why(old.replace("결제 서버", "정산 시스템")), "지워진 말")
        self.assertEqual(why(old + "<p>쿠버네티스 환경 배포 자동화 담당</p>"), "새로 들어온 말")
        self.assertEqual(why(old.replace("서버를", "서버 를")), "")     # 띄어쓰기만 고친 것
        self.assertEqual(stale_summaries.verdict(base, {"id": "x", "companySlug": "c", "description": ""}, summary, {}), "")  # 본문을 못 받은 날

    def test_unglue(self):
        """다음 줄 머리글 「지원자격」의 「지원」이 업무 끝에 붙은 것만 뗍니다."""
        job = {"description": "<p>담당업무</p><p>- 대화씬 제작 툴 관련 시스템 기획</p><p>지원자격</p><p>- 경력 3년 이상</p><p>- 행사 운영 지원</p>"}
        s = {"duties": ["대화씬 제작 툴 관련 시스템 기획 지원", "행사 운영 지원"]}
        self.assertEqual(stale_summaries.unglue(s, job), 1)
        self.assertEqual(s["duties"], ["대화씬 제작 툴 관련 시스템 기획", "행사 운영 지원"])

    def test_plain_gist(self):
        """한 줄 요약은 「…할 누구」로 끝납니다. 「찾는 자리」·「채용한다」·「업무입니다」는 뗍니다."""
        g = stale_summaries.plain_gist
        self.assertEqual(g("앱을 개발할 iOS 개발자를 찾는 자리."), "앱을 개발할 iOS 개발자")
        self.assertEqual(g("소셜 마케팅을 총괄할 마케터를 찾는 자리 (경력 8년 이상)."), "소셜 마케팅을 총괄할 마케터 (경력 8년 이상)")
        self.assertEqual(g("현장 운영을 총괄할 Area Manager(경력 3년 이상)를 천안3센터에서 찾는 공고."), "현장 운영을 총괄할 Area Manager(경력 3년 이상) (천안3센터)")
        self.assertEqual(g("쿠팡이 데이터를 분석할 분석가(경력 3년 이상)를 채용한다.", "쿠팡"), "쿠팡에서 데이터를 분석할 분석가(경력 3년 이상)")
        self.assertEqual(g("쿠팡페이 결제 서버를 개발할 개발자를 찾는 자리.", "쿠팡"), "쿠팡페이 결제 서버를 개발할 개발자")
        self.assertEqual(g("KLA 코리아가 장비를 맡을 엔지니어를 채용한다.", "KLA 코리아"), "KLA 코리아에서 장비를 맡을 엔지니어")
        self.assertEqual(g("고객 경험을 디자인하는 디자이너 업무입니다."), "고객 경험을 디자인하는 디자이너")
        self.assertEqual(g("운영 절차를 개선하는 업무입니다."), "운영 절차를 개선하는 업무")
        for same in ("서버를 개발할 백엔드 개발자", "설비관리와 설비보전 두 부문을 동시에 뽑습니다", "재무 전문가로 육성하는 프로그램"):
            self.assertEqual(g(same), same)

    def test_reviewed_dropped(self):
        """읽고 적은 값은 그때의 본문·제목에만 맞습니다. 바뀌면 지우고, 회사 이름만 남깁니다."""
        mark = stale_summaries.title_mark
        jobs = [{"id": "a", "title": "서버 개발자"}, {"id": "b", "title": "회계 담당자"}, {"id": "c", "title": "새 제목"}]
        make = lambda: {"a": {"r": ["backend"], "h": mark("서버  개발자")}, "b": {"co": "바텍", "k": "경력", "h": mark("회계 담당자")},  # noqa: E731
                        "c": {"xt": ["ERP"], "h": mark("옛 제목")}, "gone": {"k": "신입"}}
        r = make()
        self.assertEqual(stale_summaries.drop_reviewed(r, jobs, {"b"}, {"a", "b", "c"}), 3)
        self.assertEqual(r, {"a": {"r": ["backend"], "h": mark("서버 개발자")}, "b": {"co": "바텍"}})
        r = {"a": make()["a"]}
        self.assertEqual(stale_summaries.drop_reviewed(r, jobs, set(), {"a"}), 0)

    def test_victek_date(self):
        """빅텍은 접수기한을 「20240620」 으로도 적습니다. 못 읽으면 2024년 공고가 진행중으로 남습니다."""
        from adapters import victek
        row = ("<tr><td>{0}</td><td><a href='?page=b_view&amp;aq_id={0}'>사원 모집</a></td>"
               "<td>신입/경력</td><td>{1}</td><td>1</td></tr>")
        page = row.format(29, "20240620") + row.format(28, "2024-01-23") + row.format(40, "2999-01-01")
        with mock.patch.object(victek, "_get", return_value=page):
            got = victek.fetch({"name": "빅텍", "slug": "victek"})
        self.assertEqual([j["id"] for j in got], ["victek-40"])
        self.assertTrue(got[0]["sourceUrl"].endswith("/07_rec/job.html?page=b_view&aq_id=40"))

    def test_refused_lane_rests(self):
        """접속을 거절당하면 쉬었다 다음 회사를 열고, 세 번 이어지면 그 줄은 멈춥니다."""
        import fetch_jobs
        lane = [(i, {"slug": str(i)}) for i in range(6)]
        answers = iter(["HTTP Error 403: Forbidden", None, "HTTP Error 403: Forbidden",
                        "HTTP Error 403: Forbidden", "HTTP Error 403: Forbidden"])
        rests = []
        with mock.patch.object(fetch_jobs, "collect_one", side_effect=lambda c: ([], next(answers), "", 0.0)), \
                mock.patch.object(fetch_jobs.time, "sleep", side_effect=rests.append):
            got = list(fetch_jobs.collect_lane(lane))
        self.assertEqual(rests, [60, 60, 240])
        self.assertIn("이번 회차는 열지 않았습니다", got[5][1][1])

    def _later(self, ats, answers):
        """답을 차례로 주는 가짜 회사 둘을 모읍니다. (결과, 연 횟수)"""
        import fetch_jobs
        import queue as q
        lanes, results, asked = q.Queue(), q.Queue(), []
        lanes.put([(0, {"slug": "a", "ats": ats}), (1, {"slug": "b", "ats": ats})])

        def one(c):
            asked.append(c["slug"])
            return ([], answers[c["slug"]].pop(0), "", 0.0)
        with mock.patch.object(fetch_jobs, "collect_one", side_effect=one), \
                mock.patch.object(fetch_jobs, "LATER_WAIT", 0), \
                mock.patch.object(lanes, "get", side_effect=lambda timeout: q.Queue.get(lanes, block=False)):
            fetch_jobs._lane_worker(lanes, results)
        return sorted((results.get() for _ in range(results.qsize())), key=lambda x: x[0]), asked

    def test_alio_opens_once_more(self):
        """잡알리오는 못 받으면 끝에 한 번만 더 열고, 회사마다 결과는 하나만 내놓습니다."""
        got, asked = self._later("alio", {"a": ["시간 상한 6분을 넘겨", None], "b": [None]})
        self.assertEqual(asked, ["a", "b", "a"])
        self.assertEqual([(i, r[1]) for i, r in got], [(0, None), (1, None)])
        got, asked = self._later("alio", {"a": ["시간 상한", "또 실패"], "b": [None]})
        self.assertEqual(asked, ["a", "b", "a"])
        self.assertEqual([(i, r[1]) for i, r in got], [(0, "또 실패"), (1, None)])

    def test_refused_not_opened_again(self):
        """거절당한 곳과 다른 채용 시스템은 다시 열지 않습니다."""
        got, asked = self._later("alio", {"a": ["HTTP Error 403: Forbidden"], "b": [None]})
        self.assertEqual((len(got), asked), (2, ["a", "b"]))
        got, asked = self._later("greeting", {"a": ["시간 상한"], "b": [None]})
        self.assertEqual((len(got), asked), (2, ["a", "b"]))

    def test_alio_half_list_is_failure(self):
        """기관 몇 곳의 목록을 끝내 못 받으면 실패로 돌려 지난 공고를 지킵니다."""
        from adapters import alio
        row = {"idx": "1", "title": "t", "org": "o", "location": "", "type": "정규직", "posted": "", "closes": "", "state": ""}
        page = ({"고용형태": "정규직"}, "")
        for fails, ok in ((1, True), (2, False)):
            n = {"B": 0}

            def lst(org, today):
                if org == "B":
                    n["B"] += 1
                    if n["B"] <= fails:
                        raise OSError("timeout")
                return [dict(row, idx=org)]
            with mock.patch.object(alio, "_list_org", side_effect=lst), \
                    mock.patch.object(alio, "_detail", return_value=page), \
                    mock.patch.object(alio.time, "sleep"):
                if ok:
                    self.assertEqual({j["id"] for j in alio.fetch({"slug": "x", "code": "A,B"})}, {"alio-A", "alio-B"})
                else:
                    with self.assertRaises(RuntimeError):
                        alio.fetch({"slug": "x", "code": "A,B"})


if __name__ == "__main__":
    unittest.main(verbosity=1)
