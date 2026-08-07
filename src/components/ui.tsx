import type { ReactNode } from 'react'

export function Card({
  title,
  badge,
  sub,
  children,
}: {
  title?: string
  badge?: ReactNode
  sub?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mb-4 rounded-xl border border-hairline bg-surface px-4.5 py-4">
      {title && (
        <h2 className="mb-1 flex flex-wrap items-baseline gap-2 text-sm font-semibold">
          {title}
          {badge}
        </h2>
      )}
      {sub && <p className="mb-3.5 text-[12.5px] text-ink-soft">{sub}</p>}
      {children}
    </section>
  )
}

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-hairline px-2 py-0.5 text-[11px] font-normal text-ink-soft">
      {children}
    </span>
  )
}

export function Tile({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  tone?: 'up' | 'down'
}) {
  const noteTone = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-critical' : 'text-ink-muted'
  return (
    <div className="rounded-[10px] border border-hairline px-3.5 py-3">
      <div className="text-[11.5px] text-ink-soft">{label}</div>
      <div className="mt-0.5 text-xl font-semibold">{value}</div>
      {note && <div className={`mt-0.5 text-[11.5px] ${noteTone}`}>{note}</div>}
    </div>
  )
}

export function Field({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-ink-soft">{label}</span>
      {children}
    </label>
  )
}

const inputClass =
  'w-full rounded-lg border border-axis bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:border-series-1'

export function NumberInput({
  value,
  onChange,
  step = 1,
  placeholder,
}: {
  value: number | ''
  onChange: (v: number) => void
  step?: number
  placeholder?: string
}) {
  return (
    <input
      type="number"
      className={`${inputClass} tnum`}
      value={value}
      step={step}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
    />
  )
}

export function TextInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <input
      type="text"
      className={inputClass}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function MonthInput({
  value,
  onChange,
}: {
  value: string
  onChange: (v: string) => void
}) {
  return (
    <input
      type="month"
      className={inputClass}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function Select({
  value,
  onChange,
  options,
}: {
  value: number
  onChange: (v: number) => void
  options: { value: number; label: string }[]
}) {
  return (
    <select
      className={inputClass}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/**
 * 상태 박스. 색만으로 의미를 전달하지 않기 위해 항상 점 + 레이블을 함께 쓴다.
 */
export function StatusBox({
  tone,
  label,
  children,
}: {
  tone: 'good' | 'warning' | 'critical'
  label: string
  children: ReactNode
}) {
  const border = {
    good: 'border-l-good',
    warning: 'border-l-warning',
    critical: 'border-l-critical',
  }[tone]
  const dot = { good: 'bg-good', warning: 'bg-warning', critical: 'bg-critical' }[tone]
  return (
    <div
      className={`mt-3 rounded-r-lg border-l-[3px] bg-wash px-3 py-2 text-[12.5px] ${border}`}
    >
      <span className="inline-flex items-center gap-1.5">
        <span className={`size-2 shrink-0 rounded-full ${dot}`} />
        <b>{label}</b>
      </span>{' '}
      — {children}
    </div>
  )
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-2 text-left text-ink-muted">
        {children}
      </td>
    </tr>
  )
}

export function Table({
  head,
  children,
}: {
  head: ReactNode[]
  children: ReactNode
}) {
  return (
    <table className="tnum w-full border-collapse text-[13px]">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th
              key={i}
              className={`border-b border-grid px-2 py-2 text-[11.5px] font-normal whitespace-nowrap text-ink-soft ${
                i === 0 ? 'text-left' : 'text-right'
              }`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

export function Td({
  children,
  align = 'right',
  className = '',
}: {
  children: ReactNode
  align?: 'left' | 'right'
  className?: string
}) {
  return (
    <td
      className={`border-b border-grid px-2 py-2 ${align === 'left' ? 'text-left' : 'text-right'} ${className}`}
    >
      {children}
    </td>
  )
}
