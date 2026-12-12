import { useEffect, useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { FALLBACK_REMINDER, WHATSAPP_REMINDER, fetchTemplate, fillTemplate, saveTemplate, type Template } from './whatsapp'

// Y3c: admin page /admin/templates (menu "Templates"). Edits the WhatsApp reminder text.
// Placeholders {name}, {amount}, {due_date} are filled in on the caller's phone (manual 6 "Template text").

const EXAMPLE = { name: 'Muhammad Ali', amount: 'Rs 4,500', due_date: '15 Dec' }

export function TemplatesPage() {
  const [template, setTemplate] = useState<Template | null>(null)
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetchTemplate(WHATSAPP_REMINDER)
      .then((t) => {
        setTemplate(t)
        setBody(t?.body ?? FALLBACK_REMINDER)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [])

  async function save() {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await saveTemplate(WHATSAPP_REMINDER, body.trim())
      setTemplate(await fetchTemplate(WHATSAPP_REMINDER))
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the message.')
    } finally {
      setSaving(false)
    }
  }

  const missing = ['{name}', '{amount}', '{due_date}'].filter((p) => !body.includes(p))

  if (loading) {
    return (
      <div className="flex justify-center py-12 text-emerald-600">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Message templates</h1>

      <Card className="space-y-3">
        <div>
          <p className="font-semibold text-slate-800">WhatsApp reminder</p>
          <p className="text-sm text-slate-500">
            Sent by callers from the customer card. <code>{'{name}'}</code> = customer name, <code>{'{amount}'}</code> = amount
            behind (or the monthly installment if not behind), <code>{'{due_date}'}</code> = this month's due date.
          </p>
          {template && (
            <p className="mt-1 text-xs text-slate-400">Last changed {formatDateTime(template.updated_at)}</p>
          )}
        </div>

        <textarea
          rows={6}
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            setSaved(false)
          }}
          className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
        />

        {missing.length > 0 && (
          <p className="text-sm text-amber-700">Not used in the text: {missing.join(', ')} (that's allowed).</p>
        )}

        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-slate-700">
          <p className="mb-1 text-xs font-semibold uppercase text-emerald-700">Example</p>
          {fillTemplate(body, EXAMPLE)}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {saved && <p className="text-sm text-emerald-700">Saved. Callers get the new text the next time they open a customer.</p>}

        <Button disabled={!body.trim() || saving || body.trim() === template?.body} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save message'}
        </Button>
      </Card>
    </div>
  )
}