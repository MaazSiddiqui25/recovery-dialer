import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import {
  FALLBACK_GUARANTOR,
  FALLBACK_REMINDER,
  WHATSAPP_GUARANTOR,
  WHATSAPP_REMINDER,
  fetchTemplate,
  fillTemplate,
  saveTemplate,
  type Template,
} from './whatsapp'

// Y3c: admin page /admin/templates (menu "Templates"). Edits the WhatsApp texts.
// Placeholders are filled in on the caller's phone (manual 6 "Template text").
// M9 (Maaz): a second text for guarantors (key 'whatsapp_guarantor'). Until the admin saves it,
// callers get the built-in text; the first Save creates the row (admin may insert, no migration).

const EXAMPLE = { name: 'Muhammad Ali', amount: 'Rs 4,500', due_date: '15 Dec', guarantor: 'Ahmed Khan', model: 'Infinix Smart 20 4-128' }

export function TemplatesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Message templates</h1>
      <TemplateCard
        templateKey={WHATSAPP_REMINDER}
        fallback={FALLBACK_REMINDER}
        title="WhatsApp reminder (customer)"
        placeholders={['{name}', '{model}', '{amount}', '{due_date}']}
        help={
          <>
            Sent by callers from the customer's numbers. <code>{'{name}'}</code> = customer name, <code>{'{amount}'}</code> =
            amount behind (or the monthly installment if not behind), <code>{'{due_date}'}</code> = this month's due date,{' '}
            <code>{'{model}'}</code> = phone model from OMS (without "Mall-"; "mobile" if unknown).
          </>
        }
      />
      <TemplateCard
        templateKey={WHATSAPP_GUARANTOR}
        fallback={FALLBACK_GUARANTOR}
        title="WhatsApp to a guarantor"
        placeholders={['{guarantor}', '{name}', '{model}', '{amount}', '{due_date}']}
        help={
          <>
            Sent by callers from a guarantor's WhatsApp link. <code>{'{guarantor}'}</code> = guarantor's name,{' '}
            <code>{'{name}'}</code> = customer name, <code>{'{model}'}</code>, <code>{'{amount}'}</code> and{' '}
            <code>{'{due_date}'}</code> as above.
          </>
        }
      />
    </div>
  )
}

function TemplateCard({
  templateKey,
  fallback,
  title,
  placeholders,
  help,
}: {
  templateKey: string
  fallback: string
  title: string
  placeholders: string[]
  help: ReactNode
}) {
  const [template, setTemplate] = useState<Template | null>(null)
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetchTemplate(templateKey)
      .then((t) => {
        setTemplate(t)
        setBody(t?.body ?? fallback)
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [templateKey, fallback])

  async function save() {
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await saveTemplate(templateKey, body.trim())
      setTemplate(await fetchTemplate(templateKey))
      setSaved(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the message.')
    } finally {
      setSaving(false)
    }
  }

  const missing = placeholders.filter((p) => !body.includes(p))

  if (loading) {
    return (
      <Card className="flex justify-center py-8 text-emerald-600">
        <Spinner className="h-8 w-8" />
      </Card>
    )
  }

  return (
    <Card className="space-y-3">
      <div>
        <p className="font-semibold text-slate-800">{title}</p>
        <p className="text-sm text-slate-500">{help}</p>
        {template ? (
          <p className="mt-1 text-xs text-slate-400">Last changed {formatDateTime(template.updated_at)}</p>
        ) : (
          <p className="mt-1 text-xs text-slate-400">Not saved yet: callers get this built-in text until you save.</p>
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
  )
}
