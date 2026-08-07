/** 표시용 서식. 계산은 finance.ts, 서식은 여기. */

export const num = (n: number): string => Math.round(n).toLocaleString('ko-KR')

export const pct = (n: number, digits = 2): string => `${n.toFixed(digits)}%`

/** 만원 단위 숫자를 "1억 3,487만원" 형태로 */
export function manwon(value: number): string {
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  const eok = Math.floor(abs / 10000)
  const rest = Math.round(abs % 10000)
  if (!eok) return `${sign}${num(rest)}만원`
  return rest ? `${sign}${eok}억 ${num(rest)}만원` : `${sign}${eok}억`
}

/** 차트 축처럼 좁은 자리에 쓰는 짧은 표기 */
export function manwonShort(value: number): string {
  return value >= 10000 ? `${(value / 10000).toFixed(1)}억` : `${num(value)}만`
}

/** 원 단위를 만원 표기로 (주식 평가금액 등) */
export const wonToManwon = (won: number): string => manwon(won / 10000)

export const ymLabel = (d: Date): string => `${d.getFullYear()}.${d.getMonth() + 1}`

export const ymValue = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/** 시뮬레이션 기준월(이번 달 1일) */
export const baseMonth = (): Date => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), 1)
}

export const addMonths = (base: Date, i: number): Date =>
  new Date(base.getFullYear(), base.getMonth() + i, 1)

/** "2027-12" → 기준월로부터 몇 개월 뒤인지 */
export function monthsUntil(base: Date, ym: string): number {
  const [y, m] = (ym || '').split('-').map(Number)
  if (!y || !m) return 12
  return Math.max(1, (y - base.getFullYear()) * 12 + (m - 1 - base.getMonth()))
}

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}
