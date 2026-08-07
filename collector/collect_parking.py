"""전국은행연합회 소비자포털의 '입출금자유예금' 비교공시에서 파킹통장을 수집한다.

금감원 오픈API 는 입출금자유예금을 제공하지 않아서 이 공시가 사실상 유일한 정본 소스다.
인증키가 필요 없다:  python3 collector/collect_parking.py

출력: public/data/parking.json, public/data/meta.json 의 parking 항목 갱신

수집한 값을 그대로 신뢰하면 안 되는 이유가 공시 자체에 있다. 반드시 읽을 것:

  1. 기본금리는 조건 없이 적용되는 값이라 믿을 수 있다. 계산은 이 값으로만 한다.
  2. 최고금리는 급여이체·카드실적 같은 우대조건을 모두 충족했을 때의 값이다.
     사용자가 조건을 만족하는지 이 스크립트는 알 수 없으므로 계산에 쓰지 않고
     'preferential' 원문과 함께 참고용으로만 넘긴다.
  3. 최고한도(우대금리가 적용되는 잔액 상한)는 일부 상품만 공시된다.
     공시가 없으면 capManwon 을 null 로 둔다. '한도가 없다'는 뜻이 아니라
     '공시되지 않았다'는 뜻이다. 없는 값을 추측해 채우지 않는다.
  4. 한도 초과분에 적용되는 금리는 공시되지 않는다. overRatePct 는 항상 null 이다.

이 공시는 은행 19곳만 다룬다. 저축은행·증권사 CMA 는 들어있지 않다.
"""
import json
import re
import ssl
import sys
import urllib.parse
import urllib.request
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

LIST_URL = "https://portal.kfb.or.kr/compare/free_deposit.php"
SEARCH_URL = "https://portal.kfb.or.kr/compare/free_deposit_search_result.php"
DATA = Path(__file__).resolve().parent.parent / "public" / "data"

SOURCE = {
    "name": "전국은행연합회 소비자포털 · 입출금자유예금 비교공시",
    "url": LIST_URL,
    "scope": "은행 19곳. 저축은행·증권사 CMA 는 이 공시에 포함되지 않습니다.",
}

# 상세 영역에서 뽑아 쓰는 라벨. 라벨을 만나면 다음 라벨까지의 항목을 값으로 본다.
DETAIL_LABELS = [
    "은행 최종제공일",
    "가입방법",
    "우대조건",
    "가입 제한조건",
    "가입대상",
    "기타 유의사항",
    "최고한도",
]


def _ssl_context() -> ssl.SSLContext:
    """portal.kfb.or.kr 은 암호군이 약해 파이썬 기본 SECLEVEL(2) 에서 핸드셰이크가 실패한다.
    SECLEVEL 1 로 낮춰야 붙는다. 서버 인증서 검증은 그대로 유지한다."""
    ctx = ssl.create_default_context()
    ctx.set_ciphers("DEFAULT@SECLEVEL=1")
    return ctx


def _post(url: str, fields: dict[str, str]) -> str:
    req = urllib.request.Request(
        url,
        data=urllib.parse.urlencode(fields).encode(),
        headers={
            "User-Agent": "Mozilla/5.0",
            "Referer": LIST_URL,
            "X-Requested-With": "XMLHttpRequest",
        },
    )
    with urllib.request.urlopen(req, timeout=30, context=_ssl_context()) as res:
        return res.read().decode("cp949", errors="replace")


def _get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30, context=_ssl_context()) as res:
        return res.read().decode("cp949", errors="replace")


def _squash(parts: list[str]) -> str:
    # \s 는 &nbsp;(U+00A0) 도 포함한다. 공시 표에 &nbsp; 가 많이 섞여 있다.
    return re.sub(r"\s+", " ", "".join(parts)).strip()


class TableParser(HTMLParser):
    """행마다 셀 텍스트(td/th), 셀 안의 첫 링크, <li> 텍스트를 따로 모은다.

    셀과 <li> 를 나눠 담는 이유: 상품 행은 td 6개지만 상세 정보는 td 하나 안에
    <ul><li>라벨</li><li>값</li></ul> 쌍으로 들어있다. td 단위로만 모으면
    라벨과 값이 한 덩어리로 붙어 구분할 수 없다.

    정규식으로 파싱하지 않는 이유: 속성 인용이 깨진 <a> 태그가 섞여 있어
    상품명을 잘못 집는다. (우리은행 한 건이 링크 title 을 상품명으로 가져왔다.)
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[list[str]] = []
        self.links: list[list[str]] = []
        self.items: list[list[str]] = []
        self._row: list[str] | None = None
        self._link_row: list[str] | None = None
        self._item_row: list[str] | None = None
        self._cell: list[str] | None = None
        self._item: list[str] | None = None
        self._href = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "tr":
            self._row, self._link_row, self._item_row = [], [], []
        elif tag in ("td", "th") and self._row is not None:
            self._cell, self._href = [], ""
        elif tag == "li" and self._row is not None:
            self._item = []
        elif tag == "a" and self._cell is not None and not self._href:
            href = dict(attrs).get("href") or ""
            if href.lower().startswith("http"):
                self._href = href

    def handle_endtag(self, tag: str) -> None:
        if tag == "li" and self._item is not None and self._item_row is not None:
            self._item_row.append(_squash(self._item))
            self._item = None
        elif tag in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append(_squash(self._cell))
            assert self._link_row is not None
            self._link_row.append(self._href)
            self._cell = None
        elif tag == "tr" and self._row is not None:
            self.rows.append(self._row)
            self.links.append(self._link_row or [])
            self.items.append(self._item_row or [])
            self._row = self._link_row = self._item_row = None

    def handle_data(self, data: str) -> None:
        if self._item is not None:
            self._item.append(data)
        if self._cell is not None:
            self._cell.append(data)


def _rate(text: str) -> float | None:
    """'1.50' → 1.5 / '-' 이나 빈 값 → None"""
    m = re.fullmatch(r"(\d+(?:\.\d+)?)", text.strip())
    return float(m.group(1)) if m else None


def _cap_manwon(text: str) -> float | None:
    """공시된 최고한도는 '2,000,000원' 처럼 원 단위 문자열이다. 만원으로 바꿔 돌려준다.
    단위 변환은 이 한 군데에서만 하고, 이후로는 만원(Manwon)으로만 다룬다."""
    m = re.search(r"([\d,]+)\s*원", text)
    if not m:
        return None
    return int(m.group(1).replace(",", "")) / 10_000


def _details(items: list[str]) -> dict[str, str]:
    """['은행 최종제공일', '2026-07-23', '우대조건', '...', ...] 를 라벨→값으로 접는다."""
    out: dict[str, str] = {}
    label: str | None = None
    buf: list[str] = []
    for item in items:
        if item in DETAIL_LABELS:
            if label:
                out[label] = "\n".join(buf).strip()
            label, buf = item, []
        elif label and item:
            buf.append(item)
    if label:
        out[label] = "\n".join(buf).strip()
    return out


def bank_codes(page: str) -> list[str]:
    codes = re.findall(r"name=[\"']BankSelect[\"'][^>]*value=[\"'](\d+)", page)
    return list(dict.fromkeys(codes))  # 순서 유지 + 중복 제거


def collect() -> list[dict]:
    codes = bank_codes(_get(LIST_URL))
    if not codes:
        raise RuntimeError(
            "은행 코드를 찾지 못했습니다. 공시 페이지 구조가 바뀐 것 같습니다: " + LIST_URL
        )

    html = _post(
        SEARCH_URL,
        {
            "InterestType": "",  # 이자지급방식 전체
            "BankValue": "|".join(codes),
            "OrderByType": "",
            "JOIN_METHOD": "",  # 가입방법 전체
            "SortType": "",
        },
    )

    parser = TableParser()
    parser.feed(html)

    products: list[dict] = []
    for i, cells in enumerate(parser.rows):
        # 상품 행: [은행, 상품명, 기본금리, 최고금리, 이자지급방식, '보기']
        if len(cells) != 6 or cells[5] != "보기":
            continue
        base = _rate(cells[2])
        if base is None:
            continue  # 금리가 없는 행은 비교 대상이 아니다

        # 상세 정보는 바로 다음 행의 <li> 목록에 들어있다.
        detail = _details(parser.items[i + 1]) if i + 1 < len(parser.items) else {}
        links = parser.links[i]
        products.append(
            {
                "name": cells[1],
                "bank": cells[0],
                "baseRatePct": base,
                # 우대조건을 모두 충족했을 때의 값. 계산에 쓰지 않는다.
                "topRatePct": _rate(cells[3]),
                # 공시가 없으면 null. '한도 없음'이 아니라 '미공시'다.
                "capManwon": _cap_manwon(detail.get("최고한도", "")),
                # 한도 초과분 금리는 공시되지 않는다.
                "overRatePct": None,
                "payout": cells[4],
                "bankAsOf": detail.get("은행 최종제공일") or None,
                "preferential": detail.get("우대조건") or None,
                "notes": detail.get("기타 유의사항") or None,
                "productUrl": links[1] if len(links) > 1 and links[1] else None,
            }
        )
    return products


def main() -> int:
    try:
        products = collect()
    except Exception as exc:  # 공시 페이지 구조 변경·네트워크 오류
        print(f"수집 실패: {exc}", file=sys.stderr)
        return 1

    if not products:
        print(
            "수집 결과가 0건입니다. 기존 파일을 덮어쓰지 않고 종료합니다.\n"
            "공시 페이지 구조가 바뀌었을 수 있습니다: " + LIST_URL,
            file=sys.stderr,
        )
        return 1

    (DATA / "parking.json").write_text(
        json.dumps({"source": SOURCE, "products": products}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )

    meta_path = DATA / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["parking"] = {
        "updated": date.today().isoformat(),
        "source": SOURCE["name"],
        "count": len(products),
    }
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    capped = sum(1 for p in products if p["capManwon"] is not None)
    print(f"파킹통장 {len(products)}건 수집 완료 (최고한도 공시 {capped}건)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
