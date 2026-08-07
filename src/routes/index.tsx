import { createFileRoute } from '@tanstack/react-router'
import { AssetChart, type AssetPoint } from '../components/AssetChart'
import { Card, Field, MonthInput, NumberInput, StatusBox, Table, Td, Tile } from '../components/ui'
import {
  requiredMonthlySaveManwon,
  simulateAssetsManwon,
  volatilityExposure,
} from '../lib/finance'
import { addMonths, baseMonth, manwon, monthsUntil, num, pct, ymLabel } from '../lib/format'
import { usePrefs } from '../store/usePrefs'

export const Route = createFileRoute('/')({ component: GoalTracker })

const DRAWDOWN_PCT = 30
/** 사용 시점이 이 개월 수 이내면 주식 변동성 경고를 띄운다 */
const NEAR_TERM_MONTHS = 30
const STOCK_WARN_PCT = 30

function GoalTracker() {
  const goal = usePrefs((s) => s.goal)
  const setGoal = usePrefs((s) => s.setGoal)

  const base = baseMonth()
  const months = monthsUntil(base, goal.targetMonth)
  const simArgs = {
    initialManwon: goal.currentAssetsManwon,
    monthlySaveManwon: goal.monthlySaveManwon,
    annualRatePct: goal.annualRatePct,
    months,
  }
  const path = simulateAssetsManwon(simArgs)
  const endManwon = path[months]
  const gapManwon = endManwon - goal.targetManwon
  const needManwon = requiredMonthlySaveManwon({ ...simArgs, targetManwon: goal.targetManwon })

  const chartData: AssetPoint[] = path.map((assetsManwon, i) => ({
    label: ymLabel(addMonths(base, i)),
    assetsManwon,
  }))

  const exposure = volatilityExposure({
    endAssetsManwon: endManwon,
    stockSharePct: goal.stockSharePct,
    drawdownPct: DRAWDOWN_PCT,
  })
  const showVolatilityWarning =
    months <= NEAR_TERM_MONTHS && goal.stockSharePct >= STOCK_WARN_PCT

  const scenarios = [
    { label: '보수 (연 2.5%)', ratePct: 2.5 },
    { label: `기본 (연 ${goal.annualRatePct}%)`, ratePct: goal.annualRatePct },
    { label: '낙관 (연 8%)', ratePct: 8 },
  ]

  const tableRows: number[] = []
  for (let i = 0; i <= months; i += 6) tableRows.push(i)
  if (tableRows[tableRows.length - 1] !== months) tableRows.push(months)

  return (
    <>
      <Card title="목표 설정" sub="필요 현금 = 집값 − 대출액 + 취득세·중개보수 등 부대비용">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          <Field label="목표 시점">
            <MonthInput value={goal.targetMonth} onChange={(v) => setGoal({ targetMonth: v })} />
          </Field>
          <Field label="필요 현금 (만원)">
            <NumberInput
              value={goal.targetManwon}
              step={500}
              onChange={(v) => setGoal({ targetManwon: v })}
            />
          </Field>
          <Field label="현재 자산 (만원)">
            <NumberInput
              value={goal.currentAssetsManwon}
              step={100}
              onChange={(v) => setGoal({ currentAssetsManwon: v })}
            />
          </Field>
          <Field label="월 저축액 (만원)">
            <NumberInput
              value={goal.monthlySaveManwon}
              step={10}
              onChange={(v) => setGoal({ monthlySaveManwon: v })}
            />
          </Field>
          <Field label="예상 연 수익률 (%)">
            <NumberInput
              value={goal.annualRatePct}
              step={0.5}
              onChange={(v) => setGoal({ annualRatePct: v })}
            />
          </Field>
          <Field label="이 중 주식 비중 (%)">
            <NumberInput
              value={goal.stockSharePct}
              step={5}
              onChange={(v) => setGoal({ stockSharePct: v })}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="목표 시점 예상 자산"
        sub={`${months}개월 후 · 월 ${num(goal.monthlySaveManwon)}만원 저축 · 연 ${goal.annualRatePct}% 가정`}
      >
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="text-[34px] font-[650] tracking-tight">{manwon(endManwon)}</span>
          <span className="text-[15px] text-ink-soft">목표 {manwon(goal.targetManwon)}</span>
        </div>

        {gapManwon >= 0 ? (
          <StatusBox tone="good" label={`목표 초과 ${manwon(gapManwon)}`}>
            현재 계획대로면 도달합니다. 월 저축을 {num(Math.max(0, needManwon))}만원까지 줄여도
            목표에 맞습니다.
          </StatusBox>
        ) : (
          <StatusBox tone="critical" label={`부족 ${manwon(-gapManwon)}`}>
            목표를 맞추려면 월 저축을 <b>{num(needManwon)}만원</b> (현재 대비 +
            {num(needManwon - goal.monthlySaveManwon)}만원)으로 올리거나, 목표 시점을 늦추거나
            금액을 낮춰야 합니다.
          </StatusBox>
        )}

        {showVolatilityWarning && (
          <StatusBox tone="warning" label="변동성 경고">
            {months}개월 뒤 써야 할 돈의 {goal.stockSharePct}%(약{' '}
            {manwon(exposure.stockAmountManwon)})가 주식입니다. 주식이 {DRAWDOWN_PCT}% 하락하면
            목표 자산이 {manwon(exposure.lossManwon)} 줄어 계획이 무너집니다. 사용 시점이 가까운
            자금은 예금·파킹통장 비중을 늘리는 쪽이 계획을 지킵니다.
          </StatusBox>
        )}

        <figure className="mt-4">
          <figcaption className="mb-2 text-xs text-ink-soft">
            월별 예상 자산 추이 — 점선은 목표 금액
          </figcaption>
          <AssetChart data={chartData} targetManwon={goal.targetManwon} />
        </figure>

        <details className="mt-2.5">
          <summary className="cursor-pointer text-[12.5px] text-ink-soft">
            표로 보기 (6개월 단위)
          </summary>
          <Table head={['시점', '예상 자산', '목표 대비']}>
            {tableRows.map((i) => {
              const gap = path[i] - goal.targetManwon
              return (
                <tr key={i}>
                  <Td align="left">{ymLabel(addMonths(base, i))}</Td>
                  <Td>{manwon(path[i])}</Td>
                  <Td className={gap >= 0 ? 'text-up' : 'text-critical'}>
                    {gap >= 0 ? '+' : '−'}
                    {manwon(Math.abs(gap))}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </details>
      </Card>

      <Card title="시나리오 비교" sub="수익률 가정만 바꿨을 때의 목표 시점 자산">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          {scenarios.map((s) => {
            const end = simulateAssetsManwon({ ...simArgs, annualRatePct: s.ratePct })[months]
            const gap = end - goal.targetManwon
            return (
              <Tile
                key={s.label}
                label={s.label}
                value={manwon(end)}
                tone={gap >= 0 ? 'up' : 'down'}
                note={`${gap >= 0 ? '▲ 초과' : '▼ 부족'} ${manwon(Math.abs(gap))}`}
              />
            )
          })}
        </div>
        <p className="mt-2 text-[11.5px] text-ink-muted">
          이 비교는 매끄러운 평균 수익률만 가정합니다. 중간에 하락 구간을 지나는 경우는 위의
          변동성 경고가 다룹니다. {pct(DRAWDOWN_PCT, 0)} 하락 시 손실은{' '}
          {manwon(exposure.lossManwon)}입니다.
        </p>
      </Card>
    </>
  )
}
