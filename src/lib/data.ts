/**
 * 정적 JSON 로딩. 데이터는 GitHub Actions 가 하루 1번 커밋하고
 * public/data/ 에서 그대로 서빙된다. 캐시 계층이 필요한 구조가 아니라
 * 앱 시작 시 1회 fetch 한다.
 */
import type { ParkingProduct } from './finance'
import { daysSince } from './format'

export interface DepositProduct {
  bank: string
  product: string
  term: number
  base: number
  top: number
}

/** 수집한 파일이 어디서 온 값인지. 화면에 출처를 걸어 사용자가 대조할 수 있게 한다. */
export interface DataSource {
  name: string
  url: string
  scope?: string
}

/** 계산에 쓰는 값(ParkingProduct) + 확인에만 쓰는 공시 원문. */
export interface ParkingRow extends ParkingProduct {
  /** 이자지급방식 (수시지급·월지급 등) */
  payout?: string | null
  /** 은행이 공시에 값을 마지막으로 올린 날 */
  bankAsOf?: string | null
  /** 우대조건 원문. 최고금리를 믿을지 판단하는 근거라 그대로 넘긴다. */
  preferential?: string | null
  /** 기타 유의사항 원문. 한도 정보가 여기 서술로만 적힌 경우가 있다. */
  notes?: string | null
  /** 은행 상품 페이지. 값을 대조할 곳. */
  productUrl?: string | null
}

export interface MacroItem {
  label: string
  value: string
  asOf?: string
}

export interface SignalRule {
  label: string
  threshold: string
  actual: string
  met: boolean
}

export interface SignalCard {
  name: string
  from?: string
  to?: string
  rules: SignalRule[]
}

export interface Meta {
  parking?: { updated: string | null; sample?: boolean; source?: string; count?: number }
  deposits?: { updated: string | null }
  macro?: { updated: string | null }
}

export interface AppData {
  parking: ParkingRow[]
  /** parking.json 의 출처. 손으로 만든 파일이면 없을 수 있다. */
  parkingSource: DataSource | null
  deposits: DepositProduct[]
  macro: MacroItem[]
  signals: SignalCard[]
  meta: Meta
  /** 불러오지 못한 파일 이름. 조용한 실패를 막기 위해 화면에 노출한다. */
  missing: string[]
  /** 형식이 맞지 않아 버린 항목 수. parking.json 은 손으로 고치므로 오타가 나기 쉽다. */
  invalid: { file: string; count: number }[]
  /** 가장 오래된 갱신일로부터 지난 일수 */
  staleDays: number | null
}

async function loadJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: 'no-store' })
  if (!res.ok) throw new Error(`${path} ${res.status}`)
  return (await res.json()) as T
}

/**
 * 손으로 고치는 parking.json 의 오타로 화면이 하얗게 죽지 않도록 걸러낸다.
 * TypeScript 는 런타임 JSON 을 검사해주지 않으므로 이 관문이 필요하다.
 */
function isValidParking(p: unknown): p is ParkingRow {
  const o = p as Partial<ParkingRow>
  // capManwon·overRatePct 는 null 을 허용한다. 은행연합회 공시가 한도와 초과분
  // 금리를 일부 상품만 싣기 때문이며, null 은 '미공시'라는 유효한 상태다.
  const numberOrNull = (v: unknown) => v === null || typeof v === 'number'
  return (
    typeof o?.name === 'string' &&
    typeof o.bank === 'string' &&
    typeof o.baseRatePct === 'number' &&
    numberOrNull(o.capManwon) &&
    numberOrNull(o.overRatePct)
  )
}

export async function loadAppData(): Promise<AppData> {
  const missing: string[] = []
  const invalid: { file: string; count: number }[] = []

  async function tryLoad<T>(file: string, fallback: T, optional = false): Promise<T> {
    try {
      return await loadJson<T>(`/data/${file}`)
    } catch {
      if (!optional) missing.push(file)
      return fallback
    }
  }

  const meta = await tryLoad<Meta>('meta.json', {})
  const parking = await tryLoad<{ products: ParkingRow[]; source?: DataSource }>('parking.json', {
    products: [],
  })
  const deposits = await tryLoad<{ products: DepositProduct[] }>('deposits.json', { products: [] })
  const macro = await tryLoad<{ items: MacroItem[] }>('macro.json', { items: [] })
  // signals 는 시세 수집(3주차)을 붙인 뒤 생기므로 없어도 정상
  const signals = await tryLoad<{ signals: SignalCard[] }>('signals.json', { signals: [] }, true)

  const ages = [
    daysSince(meta.parking?.updated),
    daysSince(meta.deposits?.updated),
    daysSince(meta.macro?.updated),
  ].filter((d): d is number => d !== null)

  const rawParking = parking.products ?? []
  const validParking = rawParking.filter(isValidParking)
  if (validParking.length < rawParking.length) {
    invalid.push({ file: 'parking.json', count: rawParking.length - validParking.length })
  }

  return {
    parking: validParking,
    parkingSource: parking.source ?? null,
    invalid,
    deposits: deposits.products ?? [],
    macro: macro.items ?? [],
    signals: signals.signals ?? [],
    meta,
    missing,
    staleDays: ages.length ? Math.max(...ages) : null,
  }
}
