"""금융감독원 금융상품통합비교공시 오픈API에서 정기예금 상품을 수집한다.

인증키 발급: https://finlife.fss.or.kr  (무료, 즉시 발급)
환경변수 FSS_API_KEY 에 넣고 실행:  python3 collector/collect_deposits.py

출력: data/deposits.json, data/meta.json 의 deposits.updated 갱신
"""
import json
import os
import sys
import time
import urllib.request
from datetime import date
from pathlib import Path

API = "https://finlife.fss.or.kr/finlifeapi/depositProductsSearch.json"
# 020000 은행 / 030300 저축은행. 필요하면 030200(여신전문), 050000(보험), 060000(금융투자) 추가
GROUPS = ["020000", "030300"]
DATA = Path(__file__).resolve().parent.parent / "public" / "data"


def fetch(key: str, group: str, page: int) -> dict:
    url = f"{API}?auth={key}&topFinGrpNo={group}&pageNo={page}"
    with urllib.request.urlopen(url, timeout=20) as res:
        return json.loads(res.read().decode("utf-8"))


def collect(key: str) -> list[dict]:
    rows = []
    for group in GROUPS:
        page = 1
        while True:
            result = fetch(key, group, page).get("result", {})
            if result.get("err_cd") not in (None, "000"):
                raise RuntimeError(f"API 오류 {result.get('err_cd')}: {result.get('err_msg')}")

            names = {b["fin_prdt_cd"]: (b.get("kor_co_nm", ""), b.get("fin_prdt_nm", ""))
                     for b in result.get("baseList", [])}
            for opt in result.get("optionList", []):
                bank, product = names.get(opt["fin_prdt_cd"], ("", ""))
                if not bank:
                    continue
                try:
                    rows.append({
                        "bank": bank,
                        "product": product,
                        "term": int(opt["save_trm"]),
                        "base": float(opt["intr_rate"]),
                        "top": float(opt.get("intr_rate2") or opt["intr_rate"]),
                        "type": opt.get("intr_rate_type_nm", ""),
                    })
                except (TypeError, ValueError):
                    continue  # 금리가 비어 있는 옵션은 건너뜀

            if page >= int(result.get("max_page_no", 1)):
                break
            page += 1
            time.sleep(0.3)  # 예의상 간격
    return rows


def main() -> int:
    key = os.environ.get("FSS_API_KEY")
    if not key:
        print("FSS_API_KEY 환경변수가 없습니다. https://finlife.fss.or.kr 에서 발급하세요.", file=sys.stderr)
        return 1

    rows = collect(key)
    if not rows:
        print("수집 결과가 0건입니다. 기존 파일을 덮어쓰지 않고 종료합니다.", file=sys.stderr)
        return 1

    (DATA / "deposits.json").write_text(
        json.dumps({"products": rows}, ensure_ascii=False, indent=1), encoding="utf-8")

    meta_path = DATA / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta.setdefault("deposits", {})["updated"] = date.today().isoformat()
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"정기예금 {len(rows)}건 수집 완료")
    return 0


if __name__ == "__main__":
    sys.exit(main())
