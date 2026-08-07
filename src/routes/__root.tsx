import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import { useEffect } from 'react'
import { loadAppData } from '../lib/data'
import { usePrefs } from '../store/usePrefs'
import { Badge } from '../components/ui'

export const Route = createRootRoute({
  loader: () => loadAppData(),
  component: RootLayout,
})

/** 자식 라우트에서 정적 데이터를 읽는 훅 */
export const useAppData = () => Route.useLoaderData()

const TABS = [
  { to: '/', label: '내집마련 트래커' },
  { to: '/rates', label: '금리 비교' },
  { to: '/stocks', label: '주식 대시보드' },
] as const

function RootLayout() {
  const data = Route.useLoaderData()
  const theme = usePrefs((s) => s.theme)
  const toggleTheme = usePrefs((s) => s.toggleTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const updated =
    data.meta.macro?.updated ?? data.meta.deposits?.updated ?? data.meta.parking?.updated

  return (
    <div className="mx-auto max-w-[1000px] px-5 pt-6 pb-16">
      <header className="mb-1 flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-semibold">재테크 대시보드</h1>
        <Badge>{updated ? `데이터 갱신 ${updated}` : '수집 전'}</Badge>
        <button
          onClick={toggleTheme}
          className="ml-auto rounded-lg border border-hairline bg-surface px-2.5 py-1 text-xs text-ink-soft"
        >
          {theme === 'dark' ? '라이트 모드' : '다크 모드'}
        </button>
      </header>

      <DataNotice />

      <nav className="mb-5 flex gap-1 border-b border-grid">
        {TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            activeOptions={{ exact: t.to === '/' }}
            className="-mb-px border-b-2 border-transparent px-3.5 py-2.5 text-sm text-ink-soft"
            activeProps={{ className: '!border-series-1 font-semibold !text-ink' }}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <Outlet />
    </div>
  )
}

/**
 * 수집 실패를 조용히 넘기지 않는다. 낡은 데이터를 아무 표시 없이 보여주는 것이
 * 이 앱에서 가장 위험한 실패 모드다.
 */
function DataNotice() {
  const { missing, invalid, staleDays, meta } = Route.useLoaderData()

  let body: React.ReactNode
  if (invalid.length) {
    body = (
      <>
        <b>
          형식이 맞지 않아 건너뛴 항목이 있습니다:{' '}
          {invalid.map((v) => `${v.file} ${v.count}건`).join(', ')}
        </b>{' '}
        필드명과 숫자 형식을 확인하세요 (baseRatePct, capManwon, overRatePct).
      </>
    )
  } else if (missing.length) {
    body = (
      <>
        <b>불러오지 못한 파일: {missing.join(', ')}</b> collector 스크립트를 아직 실행하지
        않았다면 정상입니다. README 의 2단계를 참고하세요.
      </>
    )
  } else if (staleDays !== null && staleDays >= 3) {
    body = (
      <>
        <b>데이터가 {staleDays}일 낡았습니다.</b> 수집 워크플로가 실패했을 수 있으니 GitHub
        Actions 로그를 확인하세요.
      </>
    )
  } else if (meta.parking?.sample) {
    body = (
      <>
        <b>파킹통장 금리가 아직 예시값입니다.</b> public/data/parking.json 을 실제 값으로
        교체하고 meta.json 의 parking.sample 을 false 로 바꾸세요.
      </>
    )
  } else {
    body = <>파킹통장 금리는 수동 큐레이션 값입니다. 가입 전 은행 공시를 확인하세요.</>
  }

  return (
    <div className="my-3.5 rounded-[10px] border border-hairline bg-surface px-3 py-2.5 text-[12.5px] text-ink-soft">
      {body}
    </div>
  )
}
