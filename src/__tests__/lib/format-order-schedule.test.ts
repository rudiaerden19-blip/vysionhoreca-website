import {
  formatOrderPlacedDateTime,
  formatOrderRequestedDateTimeForReceipt,
  formatOrderScheduleDetailWithTime,
  isValidScheduledTimeHm,
} from '@/lib/format-order-schedule'

describe('format-order-schedule', () => {
  it('isValidScheduledTimeHm', () => {
    expect(isValidScheduledTimeHm('18:30')).toBe(true)
    expect(isValidScheduledTimeHm('9:30')).toBe(false)
    expect(isValidScheduledTimeHm('')).toBe(false)
  })

  it('schedule zonder scheduled_time krijgt uur uit created_at', () => {
    const label = formatOrderScheduleDetailWithTime(
      {
        scheduled_date: '2026-12-10',
        scheduled_time: null,
        created_at: '2026-12-10T17:49:00.000Z',
      },
      'nl',
    )
    expect(label).toMatch(/om \d{2}:\d{2}/)
    expect(label).toMatch(/december 2026/)
  })

  it('bon-requested bevat altijd een uur', () => {
    const line = formatOrderRequestedDateTimeForReceipt(
      {
        scheduled_date: '2026-12-10',
        scheduled_time: null,
        created_at: '2026-12-10T17:49:00.000Z',
      },
      'nl',
    )
    expect(line).toMatch(/om \d{2}:\d{2}/)
  })

  it('formatOrderPlacedDateTime toont datum en uur', () => {
    const line = formatOrderPlacedDateTime('2026-12-10T17:49:00.000Z', 'nl')
    expect(line).toMatch(/10\/12\/2026 om \d{2}:\d{2}/)
  })
})