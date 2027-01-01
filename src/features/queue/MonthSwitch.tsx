import { Card } from '../../shared/components'
import { formatPKR } from '../../shared/lib/format'
import { monthName } from '../../shared/lib/dueDates'

// M17: "January" (the normal queue) | "December left" (unpaid carried over from earlier months).

export function MonthSwitch({
  carried,
  leftCount,
  onChange,
}: {
  carried: boolean
  leftCount: number | null // null while there is nothing to show yet
  onChange: (carried: boolean) => void
}) {
  const options = [
    { value: false, label: monthName(0) },
    { value: true, label: `${monthName(-1)} left (${leftCount ?? '–'})` },
  ]
  return (
    <div role="tablist" className="grid grid-cols-2 gap-1 rounded-full bg-slate-200 p-1 md:max-w-xl">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          role="tab"
          aria-selected={carried === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-full px-3 text-sm font-semibold ${
            carried === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function CarriedProgress({ recovered, left, amount }: { recovered: number; left: number; amount: number }) {
  const total = recovered + left
  const share = total ? Math.round((recovered / total) * 100) : 0
  return (
    <Card className="space-y-2 md:max-w-xl">
      <div className="flex items-baseline justify-between text-sm">
        <p className="font-semibold text-slate-900">{monthName(-1)} recovered</p>
        <p className="font-semibold tabular-nums">
          {recovered} of {total} · {share}%
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-amber-500" style={{ width: `${share}%` }} />
      </div>
      <p className="text-sm text-slate-600">
        Still behind: <span className="font-semibold text-red-600 tabular-nums">{formatPKR(amount)}</span>
      </p>
    </Card>
  )
}
