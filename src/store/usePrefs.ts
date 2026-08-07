/**
 * 사용자가 입력한 값 전부. persist 미들웨어로 localStorage 에만 저장하고
 * 서버로 보내지 않는다. 보유 종목·목표 금액은 개인정보다.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Holding } from '../lib/finance'
import { addMonths, baseMonth, ymValue } from '../lib/format'

export interface GoalInputs {
  targetMonth: string
  targetManwon: number
  currentAssetsManwon: number
  monthlySaveManwon: number
  annualRatePct: number
  stockSharePct: number
}

export type Theme = 'light' | 'dark'

interface PrefsState {
  goal: GoalInputs
  seedManwon: number
  parkingMonths: number
  depositTerm: number
  holdings: Holding[]
  theme: Theme
  setGoal: (patch: Partial<GoalInputs>) => void
  setSeedManwon: (v: number) => void
  setParkingMonths: (v: number) => void
  setDepositTerm: (v: number) => void
  addHolding: (h: Holding) => void
  removeHolding: (index: number) => void
  toggleTheme: () => void
}

const defaultGoal = (): GoalInputs => ({
  targetMonth: ymValue(addMonths(baseMonth(), 18)),
  targetManwon: 15000,
  currentAssetsManwon: 8000,
  monthlySaveManwon: 300,
  annualRatePct: 5,
  stockSharePct: 45,
})

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      goal: defaultGoal(),
      seedManwon: 8000,
      parkingMonths: 12,
      depositTerm: 12,
      holdings: [],
      theme: 'light',
      setGoal: (patch) => set((s) => ({ goal: { ...s.goal, ...patch } })),
      setSeedManwon: (seedManwon) => set({ seedManwon }),
      setParkingMonths: (parkingMonths) => set({ parkingMonths }),
      setDepositTerm: (depositTerm) => set({ depositTerm }),
      addHolding: (h) => set((s) => ({ holdings: [...s.holdings, h] })),
      removeHolding: (index) =>
        set((s) => ({ holdings: s.holdings.filter((_, i) => i !== index) })),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
    }),
    { name: 'wealth-dashboard' },
  ),
)
