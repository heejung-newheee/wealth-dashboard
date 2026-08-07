"""한국은행 ECOS 오픈API에서 거시지표를 수집한다.

인증키 발급: https://ecos.bok.or.kr/api/  (무료)
환경변수 ECOS_API_KEY 에 넣고 실행:  python3 collector/collect_macro.py

주의: 아래 SERIES 의 통계표/항목 코드는 ECOS 통계검색 화면에서 반드시 직접 확인하고
채우세요. 코드가 틀리면 API가 빈 결과를 돌려주며, 이 스크립트는 그 경우
기존 파일을 덮어쓰지 않고 실패로 종료합니다.
"""
import json
import os
import sys
import urllib.request
from datetime import date, timedelta
from pathlib import Path

BASE = "https://ecos.bok.or.kr/api/StatisticSearch"
DATA = Path(__file__).resolve().parent.parent / "public" / "data"

# label, 통계표코드, 주기(D/M/Q/A), 항목코드, 표시 접미사
SERIES = [
    ("기준금리", "722Y001", "M", "0101000", "%"),
    ("원/달러", "731Y001", "D", "0000001", ""),
    ("소비자물가(전년비)", "901Y009", "M", "0", "%"),
]


def fetch_latest(key: str, table: str, cycle: str, item: str):
    if cycle == "D":
        end = date.today().strftime("%Y%m%d")
        start = (date.today() - timedelta(days=30)).strftime("%Y%m%d")
    else:
        end = date.today().strftime("%Y%m")
        start = (date.today() - timedelta(days=400)).strftime("%Y%m")

    url = f"{BASE}/{key}/json/kr/1/200/{table}/{cycle}/{start}/{end}/{item}"
    with urllib.request.urlopen(url, timeout=20) as res:
        payload = json.loads(res.read().decode("utf-8"))

    rows = payload.get("StatisticSearch", {}).get("row", [])
    if not rows:
        return None
    last = rows[-1]
    return last.get("DATA_VALUE"), last.get("TIME")


def main() -> int:
    key = os.environ.get("ECOS_API_KEY")
    if not key:
        print("ECOS_API_KEY 환경변수가 없습니다. https://ecos.bok.or.kr/api/ 에서 발급하세요.", file=sys.stderr)
        return 1

    items, missing = [], []
    for label, table, cycle, item, suffix in SERIES:
        try:
            got = fetch_latest(key, table, cycle, item)
        except Exception as exc:  # 네트워크/파싱 실패도 결측으로 취급
            print(f"{label}: {exc}", file=sys.stderr)
            got = None
        if not got:
            missing.append(label)
            continue
        value, when = got
        items.append({"label": label, "value": f"{value}{suffix}", "asOf": when})

    if not items:
        print("수집된 지표가 없습니다. SERIES 의 코드를 확인하세요. 기존 파일은 그대로 둡니다.", file=sys.stderr)
        return 1
    if missing:
        print(f"결측 지표: {', '.join(missing)}", file=sys.stderr)

    (DATA / "macro.json").write_text(
        json.dumps({"items": items}, ensure_ascii=False, indent=1), encoding="utf-8")

    meta_path = DATA / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta.setdefault("macro", {})["updated"] = date.today().isoformat()
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"거시지표 {len(items)}건 수집 완료")
    return 0


if __name__ == "__main__":
    sys.exit(main())
