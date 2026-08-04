# 재테크 대시보드

파킹통장·예금 금리 비교, 주식 포트폴리오, 내집마련 자금 계획을 한 화면에서 관리하는 개인용 웹앱.
서버·DB 없이 **GitHub Actions 로 데이터를 수집해 JSON 으로 커밋하고, 정적 사이트로 배포**합니다. 운영비 0원.

설계 배경과 판단 근거는 [docs/설계서.md](docs/설계서.md) 에 있습니다.

## 지금 동작하는 것

| 기능 | 상태 |
|---|---|
| 내집마련 자금 계획 트래커 (시뮬레이션·시나리오·변동성 경고) | ✅ 외부 데이터 없이 바로 동작 |
| 파킹통장 비교 (유효 금리·세후 이자·분산 배치·예금자보호) | ✅ 계산 동작 / 금리 값은 수동 큐레이션 필요 |
| 정기예금 비교 | ⚙️ 금감원 API 키만 넣으면 자동 수집 |
| 거시지표 스트립 | ⚙️ ECOS API 키 + 통계 코드 확인 필요 |
| 보유 종목 수익률 | ✅ 직접 입력 (localStorage) / 시세 자동 수집은 미구현 |
| 규칙 신호 감시 | ⏳ 3주차 예정 — 가짜 신호를 띄우지 않기 위해 빈 상태로 둠 |

## 1. 실행

`fetch` 로 `data/*.json` 을 읽기 때문에 **파일을 직접 열면(`file://`) 데이터가 로드되지 않습니다.**
프로젝트 루트에서 로컬 서버를 띄우세요.

```bash
python3 -m http.server 8000
# http://localhost:8000/web/ 접속
```

## 2. 데이터 채우기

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

### 파킹통장 (수동)

금감원 오픈API는 정기예금·적금·연금저축·대출만 제공하고 **입출금자유예금(파킹통장)은 없습니다.**
`data/parking.json` 의 `products` 를 실제 값으로 교체하고, `data/meta.json` 의
`parking.sample` 을 `false`, `parking.updated` 를 갱신일로 바꾸세요. 월 1회 정도면 충분합니다.

앱은 `updated` 로부터 3일이 지나면 화면 상단에 경고를 띄웁니다. 낡은 데이터를 조용히 보여주는 게
이 앱에서 가장 위험한 실패 모드라서 의도적으로 넣은 장치입니다.

## 3. 배포

1. **private 저장소**로 push 하세요. 보유 종목은 브라우저에만 저장되지만, 목표 금액·시드 규모는
   저장소를 보면 유추할 수 있습니다.
2. 저장소 Settings → Secrets and variables → Actions 에 `FSS_API_KEY`, `ECOS_API_KEY` 등록
3. Cloudflare Pages 에서 저장소 연결 → 빌드 명령 없음, 출력 디렉터리 `web`
4. Actions 탭에서 `collect` 워크플로를 한 번 수동 실행해 커밋이 되는지 확인

### 알아둘 것

- 스케줄 워크플로는 **저장소 활동이 60일간 없으면 자동 비활성화**됩니다. `keepalive.yml` 이 매월
  빈 커밋으로 타이머를 초기화합니다.
- GitHub Actions cron 은 혼잡 시 수십 분 지연됩니다. 장중 실시간 알림 용도로는 쓰지 마세요.
- Actions 무료 한도는 private 저장소 월 2,000분. 이 프로젝트는 월 60분 내외입니다.

## 4. 다음 단계

- 시세 수집 (KRX Data Marketplace OPEN API — 인증키 승인에 시간이 걸리므로 미리 신청)
- 규칙 엔진 + `data/signals.json` 생성 → 규칙 신호 카드 활성화
- 백테스트 (승률·최대 낙폭). **이걸 붙이기 전에는 규칙 신호를 매매 근거로 쓰지 마세요.**
- 파킹통장 금리 변경 감지 (은행 페이지 diff → 확인 요청 알림)

## 구조

```
web/index.html        단일 파일 프런트엔드 (빌드 없음)
data/*.json           수집 결과 = 사실상의 DB. git 히스토리가 과거 데이터가 됩니다
collector/*.py        수집 스크립트 (표준 라이브러리만 사용)
.github/workflows/    collect(매일), keepalive(매월)
docs/설계서.md         왜 이렇게 만들었는지
```

## 면책

이 앱은 계산·기록·감시 도구이며 투자 자문이 아닙니다. 규칙 신호가 충족되었다는 사실은 수익을
뜻하지 않습니다. 금리·세율·대출 규제는 자주 바뀌므로 실제 가입·거래 전에 반드시 원문 공시를
확인하세요.
