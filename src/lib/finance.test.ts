import { describe, expect, it } from 'vitest'
import {
  allocateBySeed,
  holdingsSummary,
  netAfterTaxManwon,
  parkingEffectiveRatePct,
  parkingGrossInterestManwon,
  parkingRateUnknown,
  requiredMonthlySaveManwon,
  simulateAssetsManwon,
  volatilityExposure,
  type ParkingProduct,
} from './finance'

/** 파킹통장 비교의 기준 케이스. 한도 구간이 유효 금리를 어떻게 깎는지 보여주는 조합. */
const PRODUCTS: ParkingProduct[] = [
  { name: 'A', bank: 'A', baseRatePct: 3.2, capManwon: 3000, overRatePct: 0.5 },
  { name: 'B', bank: 'B', baseRatePct: 2.9, capManwon: 5000, overRatePct: 0.1 },
  { name: 'C', bank: 'C', baseRatePct: 2.6, capManwon: 10000, overRatePct: 2.0 },
  { name: 'D', bank: 'D', baseRatePct: 2.75, capManwon: 999999, overRatePct: 2.75 },
  { name: 'E', bank: 'E', baseRatePct: 3.5, capManwon: 1000, overRatePct: 0.1 },
]

describe('세후 이자', () => {
  it('이자소득세 15.4% 를 차감한다', () => {
    expect(netAfterTaxManwon(100)).toBeCloseTo(84.6, 6)
  })
})

describe('내집마련 시뮬레이션', () => {
  const args = {
    initialManwon: 8000,
    monthlySaveManwon: 300,
    annualRatePct: 5,
    months: 16,
  }

  it('월말 적립 복리로 16개월 뒤 자산을 계산한다', () => {
    const path = simulateAssetsManwon(args)
    expect(path).toHaveLength(17)
    expect(path[0]).toBe(8000)
    expect(path[16]).toBeCloseTo(13487.2, 1) // 스프레드시트 손검증값
  })

  it('수익률 0% 면 단순 합산이다', () => {
    const path = simulateAssetsManwon({ ...args, annualRatePct: 0 })
    expect(path[16]).toBeCloseTo(8000 + 300 * 16, 6)
  })

  it('목표에 필요한 월 저축액을 역산한다', () => {
    // 목표 1.5억이면 현재 계획(월 300)으로는 부족하다
    const need = requiredMonthlySaveManwon({ ...args, targetManwon: 15000 })
    expect(need).toBeGreaterThan(300)
    // 역산값을 그대로 넣으면 정확히 목표에 도달해야 한다 (왕복 검증)
    const path = simulateAssetsManwon({ ...args, monthlySaveManwon: need })
    expect(path[16]).toBeCloseTo(15000, 6)
  })

  it('이미 목표를 넘으면 필요 저축액이 음수로 나온다', () => {
    expect(requiredMonthlySaveManwon({ ...args, targetManwon: 8000 })).toBeLessThan(0)
  })
})

describe('변동성 노출', () => {
  it('주식 비중과 하락률로 손실 규모를 계산한다', () => {
    const { stockAmountManwon, lossManwon } = volatilityExposure({
      endAssetsManwon: 13487.2,
      stockSharePct: 45,
      drawdownPct: 30,
    })
    expect(stockAmountManwon).toBeCloseTo(6069.24, 2)
    expect(lossManwon).toBeCloseTo(1820.77, 2)
  })
})

describe('파킹통장', () => {
  it('한도 이내와 초과분에 다른 금리를 적용한다', () => {
    // 8000만원 → 3000만원은 3.2%, 나머지 5000만원은 0.5%
    expect(parkingGrossInterestManwon(8000, PRODUCTS[0], 12)).toBeCloseTo(121, 6)
  })

  it('예치 기간에 비례한다', () => {
    expect(parkingGrossInterestManwon(8000, PRODUCTS[0], 6)).toBeCloseTo(60.5, 6)
  })

  it('표면 금리가 가장 높은 상품이 유효 금리는 가장 낮을 수 있다', () => {
    // E: 표면 3.5% 지만 한도가 1000만원뿐 → 8000만원 기준 유효 0.525%
    expect(parkingEffectiveRatePct(8000, PRODUCTS[4], 12)).toBeCloseTo(0.525, 4)
    // D: 한도 없는 2.75% → 유효 금리도 2.75%
    expect(parkingEffectiveRatePct(8000, PRODUCTS[3], 12)).toBeCloseTo(2.75, 4)
    expect(parkingEffectiveRatePct(8000, PRODUCTS[4], 12)!).toBeLessThan(
      parkingEffectiveRatePct(8000, PRODUCTS[3], 12)!,
    )
  })

  it('예치 기간이 달라도 유효 금리는 연율로 비교 가능하다', () => {
    expect(parkingEffectiveRatePct(8000, PRODUCTS[0], 6)).toBeCloseTo(
      parkingEffectiveRatePct(8000, PRODUCTS[0], 12)!,
      6,
    )
  })

  it('금액이 0이면 0을 돌려준다 (0으로 나누지 않는다)', () => {
    expect(parkingEffectiveRatePct(0, PRODUCTS[0], 12)).toBe(0)
  })

  it('세후 이자 순위가 손검증값과 일치한다', () => {
    const ranked = PRODUCTS.map((p) => ({
      name: p.name,
      net: netAfterTaxManwon(parkingGrossInterestManwon(8000, p, 12)!),
    })).sort((a, b) => b.net - a.net)

    expect(ranked.map((r) => r.name)).toEqual(['D', 'C', 'B', 'A', 'E'])
    expect(ranked[0].net).toBeCloseTo(186.12, 2)
    expect(ranked[4].net).toBeCloseTo(35.53, 2)
  })
})

/**
 * 은행연합회 공시는 한도·초과분 금리를 일부만 싣는다. 모르는 값을 숫자로 메우지 않는지
 * 확인하는 테스트. 그럴듯한 가짜 숫자가 화면에 뜨는 것이 이 앱 최악의 실패 모드다.
 */
describe('파킹통장 — 공시되지 않은 값', () => {
  /** 케이뱅크 플러스박스처럼 한도가 공시되지 않은 상품 */
  const noCap: ParkingProduct = {
    name: '한도 미공시',
    bank: 'K',
    baseRatePct: 1.7,
    capManwon: null,
    overRatePct: null,
  }
  /** 카카오뱅크 세이프박스처럼 한도는 공시됐지만 초과분 금리는 없는 상품 */
  const capOnly: ParkingProduct = {
    name: '초과분 미공시',
    bank: 'K',
    baseRatePct: 1.6,
    capManwon: 10000,
    overRatePct: null,
  }

  it('한도가 미공시면 기본금리를 잔액 전체에 적용한다', () => {
    expect(parkingGrossInterestManwon(8000, noCap, 12)).toBeCloseTo(136, 6) // 8000 × 1.7%
    expect(parkingEffectiveRatePct(8000, noCap, 12)).toBeCloseTo(1.7, 6)
    expect(parkingRateUnknown(8000, noCap)).toBe(false)
  })

  it('시드가 공시된 한도 이내면 초과분 금리를 몰라도 정확히 계산한다', () => {
    expect(parkingRateUnknown(8000, capOnly)).toBe(false)
    expect(parkingGrossInterestManwon(8000, capOnly, 12)).toBeCloseTo(128, 6) // 8000 × 1.6%
  })

  it('시드가 한도를 넘고 초과분 금리가 미공시면 계산을 거부한다', () => {
    expect(parkingRateUnknown(12000, capOnly)).toBe(true)
    expect(parkingGrossInterestManwon(12000, capOnly, 12)).toBeNull()
    expect(parkingEffectiveRatePct(12000, capOnly, 12)).toBeNull()
  })

  it('한도가 미공시면 분산 배치가 남은 금액 전부를 채운다', () => {
    const { allocations, leftoverManwon } = allocateBySeed(8000, [noCap], 12)
    expect(allocations[0].putManwon).toBe(8000)
    expect(leftoverManwon).toBe(0)
  })
})

describe('분산 배치', () => {
  it('금리 높은 순으로 한도를 채우고 한 상품 몰아넣기보다 유리하다', () => {
    const { allocations, leftoverManwon, totalNetManwon } = allocateBySeed(8000, PRODUCTS, 12)

    expect(allocations.map((a) => [a.product.name, a.putManwon])).toEqual([
      ['E', 1000],
      ['A', 3000],
      ['B', 4000],
    ])
    expect(leftoverManwon).toBe(0)
    expect(totalNetManwon).toBeCloseTo(208.96, 2)

    const bestSingle = Math.max(
      ...PRODUCTS.map((p) => netAfterTaxManwon(parkingGrossInterestManwon(8000, p, 12)!)),
    )
    expect(totalNetManwon).toBeGreaterThan(bestSingle)
  })

  it('한도 합계보다 시드가 크면 남는 금액을 알려준다', () => {
    const small: ParkingProduct[] = [
      { name: 'X', bank: 'X', baseRatePct: 3, capManwon: 1000, overRatePct: 0 },
    ]
    const { leftoverManwon } = allocateBySeed(5000, small, 12)
    expect(leftoverManwon).toBe(4000)
  })

  it('예금자보호 한도를 넘긴 배치를 표시한다', () => {
    const big: ParkingProduct[] = [
      { name: 'Y', bank: 'Y', baseRatePct: 3, capManwon: 20000, overRatePct: 0 },
    ]
    const { allocations } = allocateBySeed(9000, big, 12)
    expect(allocations[0].overProtectionLimit).toBe(true)
  })
})

describe('보유 종목 집계', () => {
  it('평가금액·손익·수익률을 계산한다', () => {
    const summary = holdingsSummary([
      { name: 'A', quantity: 10, avgPriceWon: 50000, currentPriceWon: 55000 },
    ])
    expect(summary.totalValueWon).toBe(550000)
    expect(summary.totalCostWon).toBe(500000)
    expect(summary.profitWon).toBe(50000)
    expect(summary.returnPct).toBeCloseTo(10, 6)
    expect(summary.maxWeightPct).toBeCloseTo(100, 6)
  })

  it('보유 종목이 없으면 0으로 나누지 않는다', () => {
    const summary = holdingsSummary([])
    expect(summary.returnPct).toBe(0)
    expect(summary.maxWeightPct).toBe(0)
  })
})
