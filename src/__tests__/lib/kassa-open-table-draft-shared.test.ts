import {
  buildKassaOpenTableOrdersMapFromRows,
  isKassaOpenTableDraftRow,
} from '@/lib/kassa-open-table-draft-shared'

describe('kassa-open-table-draft-shared', () => {
  const dineInOpen = {
    order_type: 'DINE_IN',
    table_number: '3',
    status: 'open',
    payment_status: 'pending',
    floor_plan_zone: 'inside',
    items: [{ cartKey: 'a', quantity: 1 }],
  }

  it('isKassaOpenTableDraftRow filtert betaalde / geen tafel', () => {
    expect(isKassaOpenTableDraftRow(dineInOpen)).toBe(true)
    expect(
      isKassaOpenTableDraftRow({ ...dineInOpen, payment_status: 'paid' }),
    ).toBe(false)
    expect(isKassaOpenTableDraftRow({ ...dineInOpen, table_number: '' })).toBe(false)
  })

  it('ohGreenMirror slaat lege items over', () => {
    const map = buildKassaOpenTableOrdersMapFromRows(
      'oh-green',
      [dineInOpen, { ...dineInOpen, table_number: '4', items: [] }],
      { ohGreenMirror: true },
    )
    expect(Object.keys(map)).toContain('inside:3')
    expect(Object.keys(map)).not.toContain('inside:4')
  })
})