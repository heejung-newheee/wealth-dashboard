import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { manwon, manwonShort } from '../lib/format'

export interface AssetPoint {
  label: string
  assetsManwon: number
}

/**
 * 색은 CSS 변수를 그대로 넘긴다. 다크 전환이 캐스케이드로 처리되므로
 * 테마가 바뀔 때 차트를 다시 렌더링할 필요가 없다.
 */
export function AssetChart({
  data,
  targetManwon,
}: {
  data: AssetPoint[]
  targetManwon: number
}) {
  const tickInterval = Math.max(0, Math.floor(data.length / 5))

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 12, right: 116, bottom: 4, left: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--line-grid)" />
        <XAxis
          dataKey="label"
          interval={tickInterval}
          tick={{ fill: 'var(--ink-muted)', fontSize: 10.5 }}
          stroke="var(--line-axis)"
        />
        <YAxis
          tickFormatter={manwonShort}
          tick={{ fill: 'var(--ink-muted)', fontSize: 10.5 }}
          stroke="var(--line-axis)"
          width={52}
          domain={[0, (max: number) => Math.max(max, targetManwon) * 1.08]}
        />
        <Tooltip
          content={({ active, payload, label }) => {
            if (!active || !payload?.length) return null
            const value = payload[0].value as number
            const gap = value - targetManwon
            return (
              <div className="tnum rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs shadow-lg">
                <b>{label}</b>
                <div>예상 자산 {manwon(value)}</div>
                <div className="text-ink-soft">
                  목표 대비 {gap >= 0 ? '+' : '−'}
                  {manwon(Math.abs(gap))}
                </div>
              </div>
            )
          }}
        />
        {/* 목표는 시리즈가 아니라 기준선이므로 시리즈 색을 쓰지 않고 직접 라벨을 붙인다 */}
        <ReferenceLine
          y={targetManwon}
          stroke="var(--ink-secondary)"
          strokeDasharray="5 4"
          strokeWidth={1.5}
          label={{
            value: `목표 ${manwon(targetManwon)}`,
            position: 'right',
            fill: 'var(--ink-secondary)',
            fontSize: 11,
          }}
        />
        <Line
          type="linear"
          dataKey="assetsManwon"
          stroke="var(--series-1)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, stroke: 'var(--surface-1)', strokeWidth: 2 }}
          isAnimationActive={false}
          label={({ index, x, y, value }) =>
            index === data.length - 1 ? (
              <text
                x={Number(x) + 10}
                y={Number(y) + 4}
                fill="var(--ink-primary)"
                fontSize={11}
                fontWeight={600}
              >
                {manwon(Number(value))}
              </text>
            ) : (
              <g />
            )
          }
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
