/**
 * 돈 계산 순수 함수 모음.
 *
 * 단위 규약 — 이 프로젝트에서 가장 흔한 버그 원천이므로 이름에 단위를 박는다.
 *   - Manwon: 만원 단위 (목표 자금, 파킹통장·예금 금액)
 *   - Won:    원 단위   (주식 단가·평가금액)
 * 두 단위를 섞는 함수는 만들지 않는다. 변환이 필요하면 호출부에서 명시적으로 한다.
 */

/** 이자·배당 소득세: 소득세 14% + 지방소득세 1.4% */
export const TAX_RATE = 0.154

/** 예금자보호 한도(금융기관당 원금+이자 합산) */
export const PROTECTION_LIMIT_MANWON = 5000

export function monthlyRate(annualRatePct: number): number {
  return Math.pow(1 + annualRatePct / 100, 1 / 12) - 1
}

export function netAfterTaxManwon(grossManwon: number): number {
  return grossManwon * (1 - TAX_RATE)
}

/* ── 내집마련 자금 계획 ───────────────────────────────── */

export interface SimulateArgs {
  initialManwon: number
  monthlySaveManwon: number
  annualRatePct: number
  months: number
}

/** 월말 적립 기준. 길이 months+1 배열(0번째 = 현재 자산)을 돌려준다. */
export function simulateAssetsManwon({
  initialManwon,
  monthlySaveManwon,
  annualRatePct,
  months,
}: SimulateArgs): number[] {
  const r = monthlyRate(annualRatePct)
  const path = [initialManwon]
  let value = initialManwon
  for (let i = 0; i < months; i++) {
    value = value * (1 + r) + monthlySaveManwon
    path.push(value)
  }
  return path
}

/** 목표를 맞추기 위해 필요한 월 저축액. 이미 초과하면 음수가 나올 수 있다. */
export function requiredMonthlySaveManwon(args: {
  targetManwon: number
  initialManwon: number
  annualRatePct: number
  months: number
}): number {
  const r = monthlyRate(args.annualRatePct)
  const grown = args.initialManwon * Math.pow(1 + r, args.months)
  const annuityFactor = r === 0 ? args.months : (Math.pow(1 + r, args.months) - 1) / r
  return (args.targetManwon - grown) / annuityFactor
}

/**
 * 사용 시점이 가까운 자금의 주식 변동성 노출.
 * 앱이 낙관적 시나리오만 보여주지 않게 하려고 존재하는 계산이다.
 */
export function volatilityExposure(args: {
  endAssetsManwon: number
  stockSharePct: number
  drawdownPct: number
}): { stockAmountManwon: number; lossManwon: number } {
  const stockAmountManwon = (args.endAssetsManwon * args.stockSharePct) / 100
  return {
    stockAmountManwon,
    lossManwon: (stockAmountManwon * args.drawdownPct) / 100,
  }
}

/* ── 파킹통장 ───────────────────────────────── */

export interface ParkingProduct {
  name: string
  bank: string
  /** 조건 없이 적용되는 금리 (%). 이자 계산은 이 값으로만 한다. */
  baseRatePct: number
  /**
   * 우대 한도 (만원). `null` 은 **공시되지 않았다**는 뜻이며 '한도가 없다'가 아니다.
   * 은행연합회 공시가 일부 상품만 한도를 싣는다.
   */
  capManwon: number | null
  /** 한도 초과분에 적용되는 금리 (%). 공시되지 않으면 `null`. */
  overRatePct: number | null
  /** 우대조건을 모두 충족했을 때의 금리 (%). 조건부라 계산에 쓰지 않는다. */
  topRatePct?: number | null
}

/**
 * 한도가 실제로 걸리는데 초과분 금리가 공시되지 않아 이자를 계산할 수 없는 상태.
 * 시드가 한도 이내면 초과분 금리를 몰라도 계산은 정확하므로 금액에 따라 달라진다.
 */
export function parkingRateUnknown(amountManwon: number, product: ParkingProduct): boolean {
  return (
    product.capManwon !== null &&
    amountManwon > product.capManwon &&
    product.overRatePct === null
  )
}

/**
 * 세전 이자(만원). 계산할 수 없으면 `null` 을 돌려준다.
 *
 * `null` 을 돌려주는 이유: 모르는 값을 0 이나 기본금리로 메우면 화면에는 그럴듯한
 * 숫자가 뜬다. 이 앱에서 가장 위험한 실패라서 타입으로 막는다. 호출부가 반드시
 * '확인 필요'로 표시하게 된다.
 */
export function parkingGrossInterestManwon(
  amountManwon: number,
  product: ParkingProduct,
  months: number,
): number | null {
  if (parkingRateUnknown(amountManwon, product)) return null

  // 한도 미공시 → 기본금리가 잔액 전체에 붙는 것으로 읽는다.
  const cap = product.capManwon ?? amountManwon
  const withinCap = Math.min(amountManwon, cap)
  const overCap = Math.max(0, amountManwon - cap)
  const perYear =
    (withinCap * product.baseRatePct) / 100 + (overCap * (product.overRatePct ?? 0)) / 100
  return (perYear * months) / 12
}

/**
 * 유효 금리(연율). 한도를 넘긴 금액에 낮은 금리가 붙으면 표면 금리보다 크게 낮아진다.
 * 표면 금리만 보고 고르는 실수를 막는 것이 이 함수의 목적이다.
 */
export function parkingEffectiveRatePct(
  amountManwon: number,
  product: ParkingProduct,
  months: number,
): number | null {
  if (amountManwon <= 0 || months <= 0) return 0
  const gross = parkingGrossInterestManwon(amountManwon, product, months)
  if (gross === null) return null
  return (gross / amountManwon) * 100 * (12 / months)
}

export interface Allocation {
  product: ParkingProduct
  putManwon: number
  netInterestManwon: number
  /** 예금자보호 한도를 넘겼는지 */
  overProtectionLimit: boolean
}

/** 금리 높은 상품의 우대 한도부터 채우는 단순 배분. */
export function allocateBySeed(
  seedManwon: number,
  products: ParkingProduct[],
  months: number,
): { allocations: Allocation[]; leftoverManwon: number; totalNetManwon: number } {
  let left = seedManwon
  const allocations: Allocation[] = []
  const sorted = [...products].sort((a, b) => b.baseRatePct - a.baseRatePct)

  for (const product of sorted) {
    if (left <= 0) break
    // 한도 미공시면 남은 금액 전부를 넣는 것으로 본다. 배분은 항상 한도 이내로만
    // 채우므로 초과분 금리(overRatePct)를 몰라도 계산에 영향이 없다.
    const putManwon = Math.min(left, product.capManwon ?? left)
    left -= putManwon
    allocations.push({
      product,
      putManwon,
      netInterestManwon: netAfterTaxManwon(
        (putManwon * product.baseRatePct * months) / 100 / 12,
      ),
      overProtectionLimit: putManwon > PROTECTION_LIMIT_MANWON,
    })
  }

  return {
    allocations,
    leftoverManwon: left,
    totalNetManwon: allocations.reduce((sum, a) => sum + a.netInterestManwon, 0),
  }
}

/* ── 주식 보유 현황 (원 단위) ───────────────────────────────── */

export interface Holding {
  name: string
  quantity: number
  avgPriceWon: number
  currentPriceWon: number
}

export interface HoldingsSummary {
  totalValueWon: number
  totalCostWon: number
  profitWon: number
  returnPct: number
  maxWeightPct: number
}

export function holdingsSummary(holdings: Holding[]): HoldingsSummary {
  const totalValueWon = holdings.reduce((s, h) => s + h.quantity * h.currentPriceWon, 0)
  const totalCostWon = holdings.reduce((s, h) => s + h.quantity * h.avgPriceWon, 0)
  const values = holdings.map((h) => h.quantity * h.currentPriceWon)
  return {
    totalValueWon,
    totalCostWon,
    profitWon: totalValueWon - totalCostWon,
    returnPct: totalCostWon ? ((totalValueWon - totalCostWon) / totalCostWon) * 100 : 0,
    maxWeightPct: totalValueWon ? (Math.max(...values, 0) / totalValueWon) * 100 : 0,
  }
}
