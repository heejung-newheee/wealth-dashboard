import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Badge,
  Card,
  EmptyRow,
  Field,
  NumberInput,
  Table,
  Td,
  TextInput,
  Tile,
} from '../components/ui'
import { holdingsSummary } from '../lib/finance'
import { num, pct, wonToManwon } from '../lib/format'
import { usePrefs } from '../store/usePrefs'
import { useAppData } from './__root'

export const Route = createFileRoute('/stocks')({ component: Stocks })

function Stocks() {
  const { macro, signals, meta } = useAppData()
  const holdings = usePrefs((s) => s.holdings)
  const addHolding = usePrefs((s) => s.addHolding)
  const removeHolding = usePrefs((s) => s.removeHolding)
  const summary = holdingsSummary(holdings)

  return (
    <>
      <Card
        title="거시 지표"
        badge={<Badge>{meta.macro?.updated ? `갱신 ${meta.macro.updated}` : '수집 전'}</Badge>}
        sub="판단의 맥락으로만 봅니다. 여기서 매매 신호를 자동 도출하지 않습니다."
      >
        {macro.length ? (
          <div className="flex flex-wrap gap-2">
            {macro.map((m) => (
              <div
                key={m.label}
                className="min-w-[108px] rounded-[10px] border border-hairline px-3 py-2"
              >
                <div className="text-[11px] text-ink-soft">{m.label}</div>
                <div className="tnum text-base font-semibold">{m.value}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12.5px] text-ink-muted">
            public/data/macro.json 이 비어 있습니다. collector/collect_macro.py 를 실행하세요.
          </p>
        )}
      </Card>

      <Card
        title="보유 현황"
        sub="이 브라우저에만 저장됩니다(localStorage). 서버로 전송되지 않습니다. 현재가는 시세 수집을 붙이기 전까지 직접 입력합니다."
      >
        <Table head={['종목', '수량', '평균단가', '현재가', '평가금액', '손익', '비중', '']}>
          {holdings.length ? (
            holdings.map((h, i) => {
              const valueWon = h.quantity * h.currentPriceWon
              const costWon = h.quantity * h.avgPriceWon
              const profitWon = valueWon - costWon
              const returnPct = costWon ? (profitWon / costWon) * 100 : 0
              return (
                <tr key={`${h.name}-${i}`} className="hover:bg-wash">
                  <Td align="left">{h.name}</Td>
                  <Td>{num(h.quantity)}</Td>
                  <Td>{num(h.avgPriceWon)}</Td>
                  <Td>{num(h.currentPriceWon)}</Td>
                  <Td>{wonToManwon(valueWon)}</Td>
                  <Td className={profitWon >= 0 ? 'text-up' : 'text-critical'}>
                    {profitWon >= 0 ? '▲' : '▼'} {wonToManwon(Math.abs(profitWon))} (
                    {pct(Math.abs(returnPct), 1)})
                  </Td>
                  <Td>
                    {summary.totalValueWon
                      ? pct((valueWon / summary.totalValueWon) * 100, 1)
                      : '—'}
                  </Td>
                  <Td>
                    <button
                      onClick={() => removeHolding(i)}
                      aria-label={`${h.name} 삭제`}
                      className="px-1 text-ink-muted hover:text-critical"
                    >
                      ×
                    </button>
                  </Td>
                </tr>
              )
            })
          ) : (
            <EmptyRow colSpan={8}>아래에서 보유 종목을 추가하세요.</EmptyRow>
          )}
        </Table>

        <HoldingForm onAdd={addHolding} />

        {holdings.length > 0 && (
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            <Tile label="평가금액" value={wonToManwon(summary.totalValueWon)} />
            <Tile
              label="총 손익"
              value={`${summary.profitWon >= 0 ? '▲' : '▼'} ${wonToManwon(Math.abs(summary.profitWon))}`}
              tone={summary.profitWon >= 0 ? 'up' : 'down'}
              note={`수익률 ${pct(summary.returnPct, 1)}`}
            />
            <Tile
              label="종목 수"
              value={holdings.length}
              note={`최대 비중 ${pct(summary.maxWeightPct, 1)}`}
            />
          </div>
        )}
      </Card>

      <Card
        title="내가 정한 규칙 감시"
        sub={
          <>
            앱은 "추천"하지 않습니다. 조건 충족 여부와 <b>실제 수치</b>를 나란히 보여주고 판단은
            직접 합니다.
          </>
        }
      >
        {signals.length ? (
          signals.map((s) => {
            const hit = s.rules.filter((r) => r.met).length
            const dot =
              hit === s.rules.length ? 'bg-good' : hit > 0 ? 'bg-warning' : 'bg-ink-muted'
            return (
              <div
                key={s.name}
                className="mb-2.5 rounded-[10px] border border-hairline px-3.5 py-3"
              >
                <div className="flex items-baseline gap-2">
                  <span className={`size-2 shrink-0 rounded-full ${dot}`} />
                  <span className="font-semibold">{s.name}</span>
                  <span className="ml-auto text-xs text-ink-soft">
                    조건 {s.rules.length}개 중 <b>{hit}개</b> 충족
                  </span>
                </div>
                {s.rules.map((r) => (
                  <div
                    key={r.label}
                    className="tnum grid grid-cols-[18px_1fr_auto_auto] items-baseline gap-2 py-1 text-[12.5px]"
                  >
                    <span className={r.met ? 'text-good' : 'text-ink-muted'}>
                      {r.met ? '✓' : '✗'}
                    </span>
                    <span>{r.label}</span>
                    <span className="text-ink-muted">기준 {r.threshold}</span>
                    <span className="min-w-[86px] text-right font-semibold">{r.actual}</span>
                  </div>
                ))}
                <p className="mt-2 text-[11.5px] text-ink-muted">
                  근거 기간 {s.from ?? '—'} ~ {s.to ?? '—'} · 종가 기준
                </p>
              </div>
            )
          })
        ) : (
          <div className="rounded-[10px] border border-hairline px-3.5 py-3 text-[12.5px] text-ink-soft">
            규칙 감시는 시세 수집을 붙인 뒤 동작합니다. collector 가 public/data/signals.json 을
            만들면 여기에 <b>조건 충족 여부 + 실제 수치 + 기준</b>이 표시됩니다.
            <p className="mt-2 text-[11.5px] text-ink-muted">
              지금 이 자리에 임의의 예시 신호를 띄우지 않는 이유: 가짜 신호를 보다가 진짜라고
              착각하는 것이 이 앱에서 가장 위험한 실패입니다.
            </p>
          </div>
        )}
        <p className="mt-2 text-[11.5px] text-ink-muted">
          기준선을 통과했다는 사실이 수익을 뜻하지 않습니다. 규칙을 신뢰하기 전에 백테스트(승률·최대
          낙폭)를 먼저 붙이세요.
        </p>
      </Card>
    </>
  )
}

function HoldingForm({
  onAdd,
}: {
  onAdd: (h: { name: string; quantity: number; avgPriceWon: number; currentPriceWon: number }) => void
}) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState(0)
  const [avgPriceWon, setAvg] = useState(0)
  const [currentPriceWon, setCur] = useState(0)
  const [error, setError] = useState('')

  function submit() {
    if (!name.trim() || !quantity || !avgPriceWon || !currentPriceWon) {
      setError('종목명·수량·평균단가·현재가를 모두 입력하세요.')
      return
    }
    onAdd({ name: name.trim(), quantity, avgPriceWon, currentPriceWon })
    setName('')
    setQuantity(0)
    setAvg(0)
    setCur(0)
    setError('')
  }

  return (
    <>
      <div className="mt-3 grid grid-cols-[1.4fr_1fr_1fr_1fr_auto] items-end gap-2">
        <Field label="종목명">
          <TextInput value={name} onChange={setName} placeholder="예: 삼성전자" />
        </Field>
        <Field label="수량">
          <NumberInput value={quantity || ''} onChange={setQuantity} />
        </Field>
        <Field label="평균단가">
          <NumberInput value={avgPriceWon || ''} onChange={setAvg} />
        </Field>
        <Field label="현재가">
          <NumberInput value={currentPriceWon || ''} onChange={setCur} />
        </Field>
        <button
          onClick={submit}
          className="rounded-lg border border-axis bg-surface px-3.5 py-1.5 text-sm"
        >
          추가
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-critical">{error}</p>}
    </>
  )
}
