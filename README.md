# 재테크 대시보드

파킹통장·예금 금리 비교, 주식 포트폴리오, 내집마련 자금 계획을 한 화면에서 관리하는 개인용 웹앱.
서버·DB 없이 **GitHub Actions 로 데이터를 수집해 JSON 으로 커밋하고, 정적 사이트로 배포**합니다. 운영비 0원.

설계 배경과 기술 선택 근거는 [docs/설계서.md](docs/설계서.md) 에 있습니다.

## 스택

Vite · React · TypeScript · TanStack Router · Zustand(persist) · Tailwind v4 · Recharts · Vitest

## 지금 동작하는 것

| 기능 | 상태 |
|---|---|
| 내집마련 자금 계획 트래커 (시뮬레이션·시나리오·변동성 경고) | ✅ 외부 데이터 없이 바로 동작 |
| 파킹통장 비교 (유효 금리·세후 이자·분산 배치·예금자보호) | ✅ 은행연합회 공시 자동 수집 (은행 19곳) |
| 정기예금 비교 | ⚙️ 금감원 API 키만 넣으면 자동 수집 |
| 거시지표 스트립 | ⚙️ ECOS API 키 + 통계 코드 확인 필요 |
| 보유 종목 수익률 | ✅ 직접 입력 (localStorage) / 시세 자동 수집은 미구현 |
| 규칙 신호 감시 | ⏳ 예정 — 가짜 신호를 띄우지 않기 위해 빈 상태로 둠 |

## 1. 실행

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm test           # 계산 함수 단위 테스트
npm run typecheck
npm run build      # dist/ 생성
```

## 2. 데이터 채우기

수집 결과는 `public/data/` 에 들어가고 빌드 시 그대로 정적 파일로 서빙됩니다.

### 정기예금 (자동)

```bash
# https://finlife.fss.or.kr 에서 무료 인증키 발급
export FSS_API_KEY=발급받은키
python3 collector/collect_deposits.py
```

### 거시지표 (자동, 코드 확인 필요)

```bash
# https://ecos.bok.or.kr/api/ 에서 무료 인증키 발급
export ECOS_API_KEY=발급받은키
python3 collector/collect_macro.py
```

`collector/collect_macro.py` 상단 `SERIES` 의 통계표·항목 코드는 ECOS 통계검색 화면에서
직접 확인해 채우세요. 코드가 틀리면 빈 결과가 오고, 스크립트는 기존 파일을 덮어쓰지 않고 실패합니다.

### 파킹통장 (자동, 인증키 없음)

```bash
python3 collector/collect_parking.py
```

금감원 오픈API는 정기예금·적금·연금저축·대출만 제공하고 **입출금자유예금(파킹통장)은 없습니다.**
그래서 [전국은행연합회 소비자포털의 입출금자유예금 비교공시](https://portal.kfb.or.kr/compare/free_deposit.php)를
스크래핑합니다. 인증키가 필요 없어 바로 실행됩니다.

공시 자체의 한계가 있어 수집한 값을 그대로 믿으면 안 됩니다. 화면도 그렇게 표시합니다.

| 값 | 신뢰도 |
|---|---|
| 기본금리 | 조건 없이 적용됩니다. **이자 계산은 이 값으로만** 합니다 |
| 최고금리 | 급여이체·카드실적 등 우대조건을 모두 충족했을 때의 값. 참고용으로만 표시하고 계산에 쓰지 않습니다 |
| 우대 한도 | 일부 상품만 공시됩니다. 없으면 `null` → 화면에 **"미공시"**. '한도 없음'이 아닙니다 |
| 한도 초과분 금리 | 공시되지 않습니다(항상 `null`). 예치 금액이 한도를 넘으면 이자를 계산하지 않고 **"확인 필요"** 로 표시합니다 |

한도가 미공시인 상품은 기본금리가 잔액 전체에 붙는 것으로 계산하며, 화면에 경고를 띄웁니다.
큰 금액을 넣기 전에 상품 페이지(표의 상품명 링크)에서 잔액 구간별 금리를 확인하세요.

이 공시는 **은행 19곳만** 다룹니다. 저축은행·증권사 CMA 는 들어있지 않습니다.

`parking.json` 을 손으로 고칠 경우 필드명을 정확히 맞춰야 합니다 — `baseRatePct`,
`capManwon`, `overRatePct`. 형식이 틀린 항목은 몇 건이 걸러졌는지 화면 상단에 표시됩니다.

앱은 `updated` 로부터 3일이 지나면 경고를 띄웁니다. 낡은 데이터를 조용히 보여주는 게
이 앱에서 가장 위험한 실패 모드라서 의도적으로 넣은 장치입니다.

## 3. 배포

1. 저장소를 push 하세요. 보유 종목은 브라우저에만 저장되지만, 목표 금액·시드 규모는
   저장소를 보면 유추할 수 있습니다. 이 값이 노출되면 곤란하다면 **private 저장소**를 쓰세요.
2. 저장소 Settings → Secrets and variables → Actions 에 `FSS_API_KEY`, `ECOS_API_KEY` 등록
3. Vercel 또는 Cloudflare Pages 에서 저장소 연결
   - 빌드 명령: `npm run build`
   - 출력 디렉터리: `dist`
   - SPA fallback 파일이 배포처마다 다릅니다. Vercel 은 `vercel.json` 의 `rewrites`,
     Cloudflare Pages 는 `public/_redirects` 를 봅니다. 둘 다 들어 있으니 지우지 마세요 —
     해당하는 파일이 없으면 `/rates` 주소를 직접 열었을 때 404 가 납니다.
4. Actions 탭에서 `collect` 워크플로를 한 번 수동 실행해 커밋이 되는지 확인

### 알아둘 것

- 스케줄 워크플로는 **저장소 활동이 60일간 없으면 자동 비활성화**됩니다. `keepalive.yml` 이 매월
  빈 커밋으로 타이머를 초기화합니다.
- GitHub Actions cron 은 혼잡 시 수십 분 지연됩니다. 장중 실시간 알림 용도로는 쓰지 마세요.
- Actions 는 public 저장소면 무료입니다. private 이면 월 2,000분 한도이고, 이 프로젝트는
  월 60분 내외라 어느 쪽이든 여유가 있습니다.

## 4. 다음 단계

- 시세 수집 (KRX Data Marketplace OPEN API — 인증키 승인에 시간이 걸리므로 미리 신청)
- 규칙 편집기 + `public/data/signals.json` 생성 → 규칙 신호 카드 활성화
- 백테스트 (승률·최대 낙폭). **이걸 붙이기 전에는 규칙 신호를 매매 근거로 쓰지 마세요.**
- 파킹통장 커버리지 확대 — 저축은행중앙회·증권사 CMA. 은행연합회 공시에 없어서 파킹 금리가
  가장 높은 구간이 빠져 있습니다

## 구조

```
src/lib/finance.ts       돈 계산 순수 함수. 이름에 단위(Manwon/Won)를 박는다
src/lib/finance.test.ts  손검증값으로 고정한 회귀 테스트
src/lib/data.ts          정적 JSON 로딩 + 형식 검증 관문
src/store/usePrefs.ts    Zustand persist — 사용자 입력은 이 브라우저에만 남는다
src/routes/              TanStack Router 파일 기반 라우트 (/ , /rates , /stocks)
src/components/          UI 프리미티브 + Recharts 차트
public/data/*.json       수집 결과 = 사실상의 DB. git 히스토리가 과거 데이터가 된다
collector/*.py           수집 스크립트 (파이썬 표준 라이브러리만 사용)
.github/workflows/       collect(매일), keepalive(매월)
```

## 면책

이 앱은 계산·기록·감시 도구이며 투자 자문이 아닙니다. 규칙 신호가 충족되었다는 사실은 수익을
뜻하지 않습니다. 금리·세율·대출 규제는 자주 바뀌므로 실제 가입·거래 전에 반드시 원문 공시를
확인하세요.
