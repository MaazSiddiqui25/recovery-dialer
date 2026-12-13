import { useMemo, useState } from 'react'
import { Button } from '../../shared/components'
import { datesOfMonth, isDueOn, karachiToday } from '../../shared/lib/dueDates'
import type { QueueRow } from './queueApi'
import { addDays, readDueRange, type DueRange } from './dueRange'

// Y1f: "Due date" filter on the caller queue, like the "Due on a date" filter on Maaz's Assign page.
// A customer counts on a date when isDueOn() (shared dueDates.ts) says so: their due day falls on
// that date and they still owe for that month. Pick one day, or a range (first day, then last day).

function monthTitle(month: string) {
  return new Date(month + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

type Props = {
  rows: QueueRow[]
  range: DueRange | null
  onChange: (range: DueRange | null) => void
}

/** The calendar button next to the search box, and the panel it opens. */
export function DueDateButton({ active, open, onClick }: { active: boolean; open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label="Filter by due date"
      title="Filter by due date"
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-sm ring-1 transition ${
        active || open ? 'bg-emerald-700 text-white ring-emerald-700' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
      {active && <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-emerald-700" />}
    </button>
  )
}

export function DueDatePanel({ rows, range, onChange, onClose }: Props & { onClose: () => void }) {
  const today = karachiToday()
  const [mode, setMode] = useState<'day' | 'range'>(range && range.from !== range.to ? 'range' : 'day')
  const [month, setMonth] = useState((range?.from ?? today).slice(0, 7))
  // Range mode: after the first tap we wait for the last day.
  const [firstTap, setFirstTap] = useState<string | null>(null)

  // How many of this caller's customers are due on each date of the shown month.
  const days = useMemo(
    () =>
      datesOfMonth(month + '-01').map((date) => ({
        date,
        count: rows.filter((r) => isDueOn(r.next_due_date, Number(r.arrears ?? 0), date)).length,
      })),
    [rows, month],
  )
  const leadingBlanks = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7 // Monday first

  function pickDay(date: string) {
    if (mode === 'day') {
      onChange({ from: date, to: date })
      return
    }
    if (!firstTap) {
      setFirstTap(date)
      onChange({ from: date, to: date })
    } else {
      onChange(readDueRange(firstTap, date))
      setFirstTap(null)
    }
  }

  function quick(from: string, to: string, nextMode: 'day' | 'range') {
    setMode(nextMode)
    setFirstTap(null)
    setMonth(from.slice(0, 7))
    onChange({ from, to })
  }

  const monthEnd = datesOfMonth(today).at(-1)!
  const inRange = (d: string) => !!range && d >= range.from && d <= range.to
  const chip = 'min-h-9 rounded-full px-3 text-sm font-medium ring-1 transition'
  const chipOff = 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
  const chipOn = 'bg-emerald-700 text-white ring-emerald-700'

  return (
    <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:max-w-xl">
      {/* One day or a range */}
      <div className="grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-medium">
        {(
          [
            ['day', 'One day'],
            ['range', 'Date range'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMode(value)
              setFirstTap(null)
              if (value === 'day' && range) onChange({ from: range.from, to: range.from })
            }}
            className={`min-h-9 rounded-full transition ${mode === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Quick picks */}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${chip} ${range?.from === today && range.to === today ? chipOn : chipOff}`} onClick={() => quick(today, today, 'day')}>
          Today
        </button>
        <button
          type="button"
          className={`${chip} ${range?.from === addDays(today, 1) && range.to === addDays(today, 1) ? chipOn : chipOff}`}
          onClick={() => quick(addDays(today, 1), addDays(today, 1), 'day')}
        >
          Tomorrow
        </button>
        <button
          type="button"
          className={`${chip} ${range?.from === today && range.to === addDays(today, 6) ? chipOn : chipOff}`}
          onClick={() => quick(today, addDays(today, 6), 'range')}
        >
          Next 7 days
        </button>
        <button
          type="button"
          className={`${chip} ${range?.from === today && range.to === monthEnd ? chipOn : chipOff}`}
          onClick={() => quick(today, monthEnd, 'range')}
        >
          Rest of month
        </button>
      </div>

      {/* Typed dates */}
      {mode === 'day' ? (
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Date</span>
          <input
            type="date"
            value={range?.from ?? ''}
            onChange={(e) => {
              if (!e.target.value) return
              setMonth(e.target.value.slice(0, 7))
              onChange({ from: e.target.value, to: e.target.value })
            }}
            className="mt-1 block min-h-11 w-full rounded-xl bg-slate-100 px-3 text-base focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </label>
      ) : (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="font-medium text-slate-700">From</span>
            <input
              type="date"
              value={range?.from ?? ''}
              onChange={(e) => {
                if (!e.target.value) return
                setFirstTap(null)
                setMonth(e.target.value.slice(0, 7))
                onChange(readDueRange(e.target.value, range?.to ?? e.target.value))
              }}
              className="mt-1 block min-h-11 w-full rounded-xl bg-slate-100 px-3 text-base focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="font-medium text-slate-700">To</span>
            <input
              type="date"
              value={range?.to ?? ''}
              min={range?.from}
              onChange={(e) => {
                if (!e.target.value) return
                setFirstTap(null)
                onChange(readDueRange(range?.from ?? e.target.value, e.target.value))
              }}
              className="mt-1 block min-h-11 w-full rounded-xl bg-slate-100 px-3 text-base focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </label>
        </div>
      )}

      {/* Month calendar with how many customers are due each day */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, -1))}
            aria-label="Previous month"
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
          >
            ‹
          </button>
          <p className="text-sm font-semibold text-slate-800">{monthTitle(month)}</p>
          <button
            type="button"
            onClick={() => setMonth(shiftMonth(month, 1))}
            aria-label="Next month"
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
          >
            ›
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: leadingBlanks }, (_, i) => (
            <div key={`blank-${i}`} />
          ))}
          {days.map(({ date, count }) => {
            const edge = !!range && (date === range.from || date === range.to)
            const between = inRange(date) && !edge
            return (
              <button
                key={date}
                type="button"
                onClick={() => pickDay(date)}
                className={`rounded-lg py-1.5 text-center text-xs transition ${
                  edge
                    ? 'bg-emerald-700 text-white'
                    : between
                      ? 'bg-emerald-100 text-emerald-900'
                      : date === today
                        ? 'bg-amber-50 text-slate-800 ring-1 ring-amber-400'
                        : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-semibold">{Number(date.slice(8, 10))}</div>
                <div className={edge ? 'text-emerald-100' : count ? 'text-slate-500' : 'text-slate-300'}>{count}</div>
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {mode === 'range'
            ? firstTap
              ? 'Now tap the last day.'
              : 'Tap the first day, then the last day. Numbers show customers still owing that day.'
            : 'Tap a day. Numbers show customers still owing that day.'}
        </p>
      </div>

      <div className="flex justify-end gap-2">
        {range && (
          <Button
            variant="secondary"
            onClick={() => {
              setFirstTap(null)
              onChange(null)
            }}
          >
            Clear
          </Button>
        )}
        <Button onClick={onClose}>Done</Button>
      </div>
    </div>
  )
}