import { createFileRoute } from '@tanstack/react-router'
import {
  Badge,
  Card,
  EmptyRow,
  Field,
  NumberInput,
  Select,
  StatusBox,
  Table,
  Td,
  Tile,
} from '../components/ui'
import {
  allocateBySeed,
  netAfterTaxManwon,
  parkingEffectiveRatePct,
  parkingGrossInterestManwon,
} from '../lib/finance'
import { manwon, num, pct } from '../lib/format'
import { usePrefs } from '../store/usePrefs'
import { useAppData } from './__root'

export const Route = createFileRoute('/rates')({ component: Rates })

const TERMS = [6, 12, 24, 36].map((v) => ({ value: v, label: `${v}개월` }))

/** 공시 목록에는 급여통장처럼 파킹 용도가 아닌 상품도 섞여 있다. 상위 몇 건만 보여주고
 *  잘라낸 건수는 표 아래에 밝힌다. 조용히 자르면 '전부 본 것'으로 오해한다. */
const PARKING_ROWS = 12

function Rates() {
  const { parking, parkingSource, deposits, meta } = useAppData()
  const seedManwon = usePrefs((s) => s.seedManwon)
  const setSeedManwon = usePrefs((s) => s.setSeedManwon)
  const parkingMonths = usePrefs((s) => s.parkingMonths)
  const setParkingMonths = usePrefs((s) => s.setParkingMonths)
  const depositTerm = usePrefs((s) => s.depositTerm)
  const setDepositTerm = usePrefs((s) => s.setDepositTerm)

  const ranked = parking
    .map((product) => {
      const gross = parkingGrossInterestManwon(seedManwon, product, parkingMonths)
      return {
        product,
        netManwon: gross === null ? null : netAfterTaxManwon(gross),
        effectivePct: parkingEffectiveRatePct(seedManwon, product, parkingMonths),
      }
    })
    // 계산할 수 없는 상품(한도를 넘겼는데 초과분 금리가 미공시)은 순위를 매길 수 없어 뒤로 보낸다.
    .sort((a, b) => (b.netManwon ?? -1) - (a.netManwon ?? -1))

  const split = allocateBySeed(seedManwon, parking, parkingMonths)
  const bestSingleManwon = ranked.find((r) => r.netManwon !== null)?.netManwon ?? 0
  const unknownCount = ranked.filter((r) => r.netManwon === null).length
  const noCapCount = parking.filter((p) => p.capManwon === null).length
  const shown = ranked.slice(0, PARKING_ROWS)

  const depositRows = deposits
    .filter((d) => d.term === depositTerm)
    .sort((a, b) => b.base - a.base)
    .slice(0, 10)

  return (
    <>
      <Card
        title="시드 금액"
        sub="이자소득세 15.4%(소득세 14% + 지방소득세 1.4%) 차감 후 실수령 이자로 정렬합니다."
      >
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <Field label="예치 금액 (만원)">
            <NumberInput value={seedManwon} step={500} onChange={setSeedManwon} />
          </Field>
          <Field label="예치 기간 (개월)">
            <NumberInput value={parkingMonths} onChange={setParkingMonths} />
          </Field>
        </div>
      </Card>

      <Card
        title="파킹통장 비교"
        badge={
          <Badge>
            {meta.parking?.updated ? `갱신 ${meta.parking.updated}` : '갱신일 없음'}
            {meta.parking?.sample ? ' · 예시 데이터' : ''}
          </Badge>
        }
        sub={
          <>
            한도 구간을 반영한 <b>유효 금리</b>가 핵심입니다. 표면 금리만 보면 실수합니다. 계산은
            조건 없이 적용되는 <b>기본금리</b>로만 합니다 — 최고금리는 급여이체·카드실적 같은
            우대조건을 모두 충족했을 때의 값이라 참고용입니다.
          </>
        }
      >
        <Table head={['상품', '기본금리', '최고금리', '우대 한도', '유효 금리', '세후 이자']}>
          {shown.length ? (
            shown.map((r) => (
              <tr key={`${r.product.bank}-${r.product.name}`} className="hover:bg-wash">
                <Td align="left">
                  <span className="text-ink-soft">{r.product.bank}</span>{' '}
                  {r.product.productUrl ? (
                    <a
                      href={r.product.productUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-hairline hover:decoration-current"
                    >
                      {r.product.name}
                    </a>
                  ) : (
                    r.product.name
                  )}
                </Td>
                <Td>{pct(r.product.baseRatePct)}</Td>
                <Td className="text-ink-muted">
                  {r.product.topRatePct == null ? '—' : pct(r.product.topRatePct)}
                </Td>
                <Td>{r.product.capManwon === null ? '미공시' : manwon(r.product.capManwon)}</Td>
                <Td className="font-semibold">
                  {r.effectivePct === null ? '확인 필요' : pct(r.effectivePct)}
                </Td>
                <Td className="font-semibold">
                  {r.netManwon === null ? '확인 필요' : `${num(r.netManwon)}만원`}
                </Td>
              </tr>
            ))
          ) : (
            <EmptyRow colSpan={6}>
              public/data/parking.json 이 비어 있습니다. collector/collect_parking.py 를
              실행하세요.
            </EmptyRow>
          )}
        </Table>
        <p className="mt-2 text-[11.5px] text-ink-muted">
          유효 금리 = 실제 받는 이자 ÷ 예치 금액(연율).
          {ranked.length > PARKING_ROWS && (
            <> 공시 {ranked.length}건 중 세후 이자 상위 {PARKING_ROWS}건만 표시합니다.</>
          )}
          {parkingSource && (
            <>
              {' '}
              출처{' '}
              <a
                href={parkingSource.url}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-hairline hover:decoration-current"
              >
                {parkingSource.name}
              </a>
              . {parkingSource.scope}
            </>
          )}
        </p>

        {noCapCount > 0 && (
          <StatusBox tone="warning" label="우대 한도 미공시">
            {noCapCount}건은 은행연합회 공시에 한도가 없어 <b>기본금리가 잔액 전체에 붙는 것으로</b>{' '}
            계산했습니다. 한도가 없다는 뜻이 아니라 공시되지 않았다는 뜻이므로, 큰 금액을 넣기 전에
            상품 페이지에서 잔액 구간별 금리를 확인하세요.
          </StatusBox>
        )}
        {unknownCount > 0 && (
          <StatusBox tone="warning" label="계산 불가">
            {unknownCount}건은 예치 금액이 공시된 한도를 넘는데 초과분 금리가 공시되지 않아 이자를
            계산하지 않았습니다. 모르는 값을 채워 넣지 않습니다.
          </StatusBox>
        )}
      </Card>

      <Card
        title="정기예금 비교"
        badge={<Badge>{meta.deposits?.updated ? `갱신 ${meta.deposits.updated}` : '수집 전'}</Badge>}
        sub={
          <>
            금융감독원 오픈API 자동 수집. 최고금리는 우대조건을 모두 충족했을 때의 값이므로{' '}
            <b>기본금리</b>를 먼저 보세요.
          </>
        }
      >
        <div className="mb-3 max-w-[220px]">
          <Field label="예치 기간">
            <Select value={depositTerm} onChange={setDepositTerm} options={TERMS} />
          </Field>
        </div>
        <Table head={['은행', '상품', '기본금리', '최고금리', '세후 이자(기본금리)']}>
          {depositRows.length ? (
            depositRows.map((d) => (
              <tr key={`${d.bank}-${d.product}`} className="hover:bg-wash">
                <Td align="left">{d.bank}</Td>
                <Td align="left">{d.product}</Td>
                <Td className="font-semibold">{pct(d.base)}</Td>
                <Td>{pct(d.top)}</Td>
                <Td>
                  {num(netAfterTaxManwon((seedManwon * d.base * depositTerm) / 100 / 12))}만원
                </Td>
              </tr>
            ))
          ) : (
            <EmptyRow colSpan={5}>
              public/data/deposits.json 이 없습니다. collector/collect_deposits.py 를 실행하세요.
            </EmptyRow>
          )}
        </Table>
      </Card>

      <Card title="분산 배치 제안" sub="금리 높은 상품의 우대 한도부터 채우는 단순 배분입니다.">
        <Table head={['상품', '배치 금액', '적용 금리', '세후 이자']}>
          {split.allocations.map((a) => (
            <tr key={a.product.name} className="hover:bg-wash">
              <Td align="left">{a.product.name}</Td>
              <Td>{num(a.putManwon)}만원</Td>
              <Td>{pct(a.product.baseRatePct)}</Td>
              <Td>{num(a.netInterestManwon)}만원</Td>
            </tr>
          ))}
          {split.leftoverManwon > 0 && (
            <tr>
              <Td align="left" className="text-ink-muted">
                남는 금액 (배치 필요)
              </Td>
              <Td className="text-ink-muted">{num(split.leftoverManwon)}만원</Td>
              <Td className="text-ink-muted">—</Td>
              <Td className="text-ink-muted">—</Td>
            </tr>
          )}
          {!split.allocations.length && <EmptyRow colSpan={4}>비교할 상품이 없습니다.</EmptyRow>}
        </Table>

        {split.allocations.length > 0 && (
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
            <Tile
              label="분산 배치 세후 이자"
              value={`${num(split.totalNetManwon)}만원`}
              note={`${parkingMonths}개월 기준`}
            />
            <Tile
              label="한 상품에만 넣었을 때 최선"
              value={`${num(bestSingleManwon)}만원`}
              tone={split.totalNetManwon > bestSingleManwon ? 'up' : undefined}
              note={
                split.totalNetManwon > bestSingleManwon
                  ? `▲ 분산이 ${num(split.totalNetManwon - bestSingleManwon)}만원 유리`
                  : '차이 없음'
              }
            />
          </div>
        )}

        {split.allocations
          .filter((a) => a.overProtectionLimit)
          .map((a) => (
            <StatusBox key={a.product.name} tone="warning" label="예금자보호 한도 초과">
              {a.product.name}에 {num(a.putManwon)}만원. 한 금융기관당 원금+이자 5,000만원까지만
              보호됩니다.
            </StatusBox>
          ))}
      </Card>
    </>
  )
}
