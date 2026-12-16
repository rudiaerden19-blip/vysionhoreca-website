'use client'

import { useMemo, useState } from 'react'
import { addDaysToBelgiumYMD, getBelgiumDateString } from '@/lib/belgium-date-bounds'
import type {
  ZaakAnalyticsCompareMode,
  ZaakAnalyticsDatePreset,
  ZaakAnalyticsInterval,
  ZaakAnalyticsYmdRange,
} from '@/lib/zaak-analytics/period'
import { zaakAnalyticsResolvePreset } from '@/lib/zaak-analytics/period'
import { useLanguage } from '@/i18n'

const WEEKDAYS = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'] as const

export function ZaakAnalyticsFilterPill({
  active,
  onClick,
  children,
}: {
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? 'border-[#6366f1] bg-[#eef2ff] text-[#4338ca]'
          : 'border-[#e5e7eb] bg-white text-[#111827] hover:bg-[#f9fafb]'
      }`}
    >
      {children}
      <span className="text-[#6b7280]" aria-hidden>
        ▾
      </span>
    </button>
  )
}

function PopoverShell({
  open,
  onClose,
  children,
  className = '',
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  className?: string
}) {
  if (!open) return null
  return (
    <>
      <div className="fixed inset-0 z-[200]" aria-hidden onClick={onClose} />
      <div
        className={`absolute left-0 top-full z-[210] mt-2 rounded-xl border border-[#e5e7eb] bg-white shadow-xl ${className}`}
        role="dialog"
      >
        {children}
      </div>
    </>
  )
}

function ymdToUtcNoon(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
}

function monthMatrix(year: number, month1: number): (string | null)[][] {
  const first = new Date(Date.UTC(year, month1 - 1, 1))
  const startWd = first.getUTCDay() === 0 ? 6 : first.getUTCDay() - 1
  const daysInMonth = new Date(Date.UTC(year, month1, 0)).getUTCDate()
  const cells: (string | null)[] = []
  for (let i = 0; i < startWd; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const rows: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
  return rows
}

function CalendarMonth({
  year,
  month1,
  draft,
  onPick,
}: {
  year: number
  month1: number
  draft: { start: string | null; end: string | null }
  onPick: (ymd: string) => void
}) {
  const { t } = useLanguage()
  const rows = useMemo(() => monthMatrix(year, month1), [year, month1])
  const inRange = (ymd: string) => {
    if (!draft.start) return false
    const end = draft.end || draft.start
    return ymd >= draft.start && ymd <= end
  }
  const isEdge = (ymd: string) => ymd === draft.start || ymd === (draft.end || draft.start)

  return (
    <div className="w-[280px]">
      <p className="mb-2 text-center text-sm font-semibold text-[#111827]">
        {t(`zaakAnalytics.months.${month1}`)} {year}
      </p>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-[#6b7280]">
        {['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'].map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>
      {rows.map((row, ri) => (
        <div key={ri} className="grid grid-cols-7 gap-0.5">
          {row.map((ymd, ci) => {
            if (!ymd) return <span key={ci} />
            const day = Number(ymd.slice(8, 10))
            const selected = isEdge(ymd)
            const range = inRange(ymd)
            return (
              <button
                key={ymd}
                type="button"
                onClick={() => onPick(ymd)}
                className={`h-9 rounded-full text-sm ${
                  selected
                    ? 'bg-[#6366f1] font-semibold text-white'
                    : range
                      ? 'bg-[#e0e7ff] text-[#3730a3]'
                      : 'text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                {day}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

export function ZaakAnalyticsDateRangePopover({
  open,
  onClose,
  preset,
  range,
  onApply,
}: {
  open: boolean
  onClose: () => void
  preset: ZaakAnalyticsDatePreset
  range: ZaakAnalyticsYmdRange
  onApply: (preset: ZaakAnalyticsDatePreset, range: ZaakAnalyticsYmdRange) => void
}) {
  const { t } = useLanguage()
  const today = getBelgiumDateString()
  const [draftPreset, setDraftPreset] = useState(preset)
  const [draft, setDraft] = useState<{ start: string | null; end: string | null }>({
    start: range.startYmd,
    end: range.endYmd,
  })
  const anchor = ymdToUtcNoon(draft.end || draft.start || today)
  const y = anchor.getUTCFullYear()
  const m = anchor.getUTCMonth() + 1
  const nextY = m === 12 ? y + 1 : y
  const nextM = m === 12 ? 1 : m + 1

  const presets: ZaakAnalyticsDatePreset[] = [
    'last_7_days',
    'today',
    'yesterday',
    'this_week',
    'last_week',
    'this_month',
    'last_month',
    'ytd',
  ]

  const pickDay = (ymd: string) => {
    if (!draft.start || (draft.start && draft.end)) {
      setDraft({ start: ymd, end: null })
      setDraftPreset('custom')
      return
    }
    if (ymd < draft.start) setDraft({ start: ymd, end: draft.start })
    else setDraft({ start: draft.start, end: ymd })
    setDraftPreset('custom')
  }

  const apply = () => {
    if (!draft.start) return
    const endYmd = draft.end || draft.start
    const nextPreset = draftPreset
    const nextRange = { startYmd: draft.start, endYmd }
    onClose()
    queueMicrotask(() => onApply(nextPreset, nextRange))
  }

  return (
    <PopoverShell open={open} onClose={onClose} className="max-w-[95vw] overflow-hidden">
      <div className="flex">
        <div className="border-r border-[#e5e7eb] p-3">
          <ul className="space-y-0.5 text-sm">
            {presets.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => {
                    setDraftPreset(p)
                    const r = zaakAnalyticsResolvePreset(p)
                    setDraft({ start: r.startYmd, end: r.endYmd })
                  }}
                  className={`w-full rounded-md px-3 py-2 text-left ${
                    draftPreset === p ? 'bg-[#eef2ff] font-medium text-[#4338ca]' : 'hover:bg-[#f9fafb]'
                  }`}
                >
                  {t(`zaakAnalytics.presets.${p}`)}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-4 p-4">
          <CalendarMonth year={y} month1={m} draft={draft} onPick={pickDay} />
          <CalendarMonth year={nextY} month1={nextM} draft={draft} onPick={pickDay} />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-[#e5e7eb] px-4 py-3">
        <button
          type="button"
          className="px-3 py-2 text-sm text-[#6b7280]"
          onClick={() => setDraft({ start: null, end: null })}
        >
          {t('zaakAnalytics.actions.reset')}
        </button>
        <button
          type="button"
          className="rounded-full border border-[#111827] px-4 py-2 text-sm font-medium"
          onClick={onClose}
        >
          {t('zaakAnalytics.actions.cancel')}
        </button>
        <button
          type="button"
          className="rounded-full bg-[#6366f1] px-4 py-2 text-sm font-medium text-white"
          onClick={apply}
        >
          {t('zaakAnalytics.actions.apply')}
        </button>
      </div>
    </PopoverShell>
  )
}

export function ZaakAnalyticsComparePopover({
  open,
  onClose,
  mode,
  onApply,
}: {
  open: boolean
  onClose: () => void
  mode: ZaakAnalyticsCompareMode | null
  onApply: (mode: ZaakAnalyticsCompareMode | null) => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState<ZaakAnalyticsCompareMode | null>(mode)
  const modes: ZaakAnalyticsCompareMode[] = [
    'same_days_prev_week',
    'same_days_prev_month',
    'same_dates_prev_month',
    'same_days_prev_year',
    'same_dates_prev_year',
  ]

  return (
    <PopoverShell open={open} onClose={onClose} className="w-[320px] p-2">
      <ul className="text-sm">
        {modes.map((m) => (
          <li key={m}>
            <button
              type="button"
              onClick={() => setDraft(m)}
              className={`w-full rounded-md px-3 py-2.5 text-left ${
                draft === m ? 'bg-[#eef2ff] font-medium text-[#4338ca]' : 'hover:bg-[#f9fafb]'
              }`}
            >
              {t(`zaakAnalytics.compare.${m}`)}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between border-t border-[#e5e7eb] px-2 pt-3">
        <button
          type="button"
          className="text-sm font-medium text-[#6366f1]"
          onClick={() => setDraft(null)}
        >
          {t('zaakAnalytics.compare.clear')}
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-full border border-[#111827] px-4 py-2 text-sm"
            onClick={onClose}
          >
            {t('zaakAnalytics.actions.cancel')}
          </button>
          <button
            type="button"
            className="rounded-full bg-[#6366f1] px-4 py-2 text-sm font-medium text-white"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
          >
            {t('zaakAnalytics.actions.apply')}
          </button>
        </div>
      </div>
    </PopoverShell>
  )
}

export function ZaakAnalyticsIntervalPopover({
  open,
  onClose,
  interval,
  onApply,
}: {
  open: boolean
  onClose: () => void
  interval: ZaakAnalyticsInterval
  onApply: (v: ZaakAnalyticsInterval) => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState(interval)
  const opts: ZaakAnalyticsInterval[] = ['hour', 'day', 'week', 'month']

  return (
    <PopoverShell open={open} onClose={onClose} className="w-[280px] p-4">
      <p className="text-sm font-semibold text-[#111827]">{t('zaakAnalytics.interval.title')}</p>
      <p className="mt-1 text-xs text-[#6b7280]">{t('zaakAnalytics.interval.hint')}</p>
      <ul className="mt-3 space-y-2">
        {opts.map((o) => (
          <li key={o}>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="interval"
                checked={draft === o}
                onChange={() => setDraft(o)}
                className="h-4 w-4 accent-[#6366f1]"
              />
              {t(`zaakAnalytics.interval.${o}`)}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          className="rounded-full border border-[#111827] px-4 py-2 text-sm"
          onClick={onClose}
        >
          {t('zaakAnalytics.actions.cancel')}
        </button>
        <button
          type="button"
          className="rounded-full bg-[#6366f1] px-4 py-2 text-sm font-medium text-white"
          onClick={() => {
            onApply(draft)
            onClose()
          }}
        >
          {t('zaakAnalytics.actions.apply')}
        </button>
      </div>
    </PopoverShell>
  )
}

export function ZaakAnalyticsWeekdayPopover({
  open,
  onClose,
  selected,
  onApply,
}: {
  open: boolean
  onClose: () => void
  selected: number[]
  onApply: (days: number[]) => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState<number[]>(selected)

  const toggle = (i: number) => {
    setDraft((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].sort()))
  }

  return (
    <PopoverShell open={open} onClose={onClose} className="w-[260px] p-4">
      <ul className="space-y-2 text-sm">
        {WEEKDAYS.map((_, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-center gap-2 capitalize">
              <input
                type="checkbox"
                checked={draft.includes(i)}
                onChange={() => toggle(i)}
                className="h-4 w-4 rounded border-[#d1d5db] accent-[#6366f1]"
              />
              {t(`zaakAnalytics.weekdays.${i}`)}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between">
        <button
          type="button"
          className="text-sm font-medium text-[#6366f1]"
          onClick={() => setDraft([])}
        >
          {t('zaakAnalytics.weekday.clear')}
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-full border border-[#111827] px-3 py-1.5 text-sm"
            onClick={onClose}
          >
            {t('zaakAnalytics.actions.cancel')}
          </button>
          <button
            type="button"
            className="rounded-full bg-[#6366f1] px-3 py-1.5 text-sm font-medium text-white"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
          >
            {t('zaakAnalytics.actions.apply')}
          </button>
        </div>
      </div>
    </PopoverShell>
  )
}

export function ZaakAnalyticsCompareTag({
  label,
  onClear,
}: {
  label: string
  onClear: () => void
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#c7d2fe] bg-[#eef2ff] px-3 py-1.5 text-sm text-[#4338ca]">
      {label}
      <button type="button" onClick={onClear} className="ml-1 text-[#6366f1]" aria-label="clear">
        ×
      </button>
    </span>
  )
}