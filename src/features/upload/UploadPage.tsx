// M1b (Maaz): admin upload screen. Pick the OMS accounts export -> preview (dry run) -> confirm.
// All saving happens in the merge_upload database function (manual 5.6), in one transaction.

import { useEffect, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { supabase } from '../../shared/lib/supabase'
import { parseOmsFile } from './omsFile'
import type { MergeRow } from './omsFile'

type NamedAccount = { account_no: string; customer_name: string | null }

type MergeResult = {
  dry_run: boolean
  upload_id: number | null
  total_rows: number
  new_count: number
  changed_count: number
  unchanged_count: number
  removed_count: number
  new: NamedAccount[]
  changed: (NamedAccount & { fields: string[] })[]
  removed: NamedAccount[]
  bad_phones: { account_no: string; phone: string | null; phone2: string | null }[]
}

type LastUpload = {
  id: number
  file_name: string | null
  created_at: string
  total_rows: number
  new_count: number
  changed_count: number
  removed_count: number
}

type Stage =
  | { name: 'idle' }
  | { name: 'reading' }
  | { name: 'previewing' }
  | { name: 'preview'; fileName: string; rows: MergeRow[]; result: MergeResult }
  | { name: 'saving'; fileName: string; rows: MergeRow[]; result: MergeResult }
  | { name: 'saved'; result: MergeResult }

// Ask for an extra tick when an upload would deactivate many accounts (wrong or partial file?).
const REMOVED_WARNING_SHARE = 0.1

const FIELD_LABELS: Record<string, string> = {
  customer_name: 'name',
  phone: 'phone',
  phone2: 'phone 2',
  branch: 'branch',
  dealer_name: 'dealer',
  oms_status: 'status',
  installment_amount: 'installment',
  remaining_balance: 'balance',
  arrears: 'arrears',
  next_due_date: 'due date',
  oms_comment: 'comment',
  is_active: 'back in export',
}

async function callMerge(fileName: string, rows: MergeRow[], dryRun: boolean): Promise<MergeResult> {
  const { data, error } = await supabase.rpc('merge_upload', {
    p_file_name: fileName,
    p_rows: rows,
    p_dry_run: dryRun,
  })
  if (error) throw new Error(error.message)
  return data as MergeResult
}

export function UploadPage() {
  const [stage, setStage] = useState<Stage>({ name: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [removalConfirmed, setRemovalConfirmed] = useState(false)
  const [lastUpload, setLastUpload] = useState<LastUpload | null>(null)
  const [inputKey, setInputKey] = useState(0) // changing it clears the file picker

  async function loadLastUpload() {
    const { data } = await supabase
      .from('uploads')
      .select('id, file_name, created_at, total_rows, new_count, changed_count, removed_count')
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle()
    setLastUpload((data as LastUpload | null) ?? null)
  }

  useEffect(() => {
    loadLastUpload()
  }, [])

  async function onFileChosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    setError(null)
    setRemovalConfirmed(false)
    if (!file) {
      setStage({ name: 'idle' })
      return
    }

    setStage({ name: 'reading' })
    const parsed = await parseOmsFile(file)
    if (!parsed.ok) {
      setError(parsed.error)
      setStage({ name: 'idle' })
      return
    }

    setStage({ name: 'previewing' })
    try {
      const result = await callMerge(file.name, parsed.rows, true)
      setStage({ name: 'preview', fileName: file.name, rows: parsed.rows, result })
    } catch (err) {
      setError((err as Error).message)
      setStage({ name: 'idle' })
    }
  }

  async function onConfirm() {
    if (stage.name !== 'preview') return
    const { fileName, rows } = stage
    setError(null)
    setStage({ ...stage, name: 'saving' })
    try {
      const result = await callMerge(fileName, rows, false)
      setStage({ name: 'saved', result })
      loadLastUpload()
    } catch (err) {
      setError((err as Error).message)
      setStage({ ...stage, name: 'preview' })
    }
  }

  function startOver() {
    setStage({ name: 'idle' })
    setError(null)
    setRemovalConfirmed(false)
    setInputKey((k) => k + 1)
  }

  const preview = stage.name === 'preview' || stage.name === 'saving' ? stage.result : null
  const manyRemoved =
    preview !== null && preview.removed_count > preview.total_rows * REMOVED_WARNING_SHARE
  const busy = stage.name === 'reading' || stage.name === 'previewing' || stage.name === 'saving'

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Upload OMS export</h1>
        <p className="text-sm text-slate-500">
          Use the accounts file (<span className="font-mono">shopkeeper-recovery_all_all-branches…xlsx</span>).
          Nothing is saved until you press Confirm.
        </p>
      </div>

      {lastUpload && (
        <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">
          Last upload: {new Date(lastUpload.created_at).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}
          {' · '}
          {lastUpload.file_name ?? 'unnamed file'} · {lastUpload.total_rows} rows ({lastUpload.new_count} new,{' '}
          {lastUpload.changed_count} changed, {lastUpload.removed_count} removed)
        </p>
      )}

      {stage.name !== 'saved' && (
        <label className="block rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-center">
          <span className="block font-medium text-slate-700">Choose the Excel file</span>
          <input
            key={inputKey}
            type="file"
            accept=".xlsx,.xls"
            onChange={onFileChosen}
            disabled={busy}
            className="mt-3 block w-full text-sm text-slate-600"
          />
        </label>
      )}

      {stage.name === 'reading' && <Status>Reading the file…</Status>}
      {stage.name === 'previewing' && <Status>Comparing with the app's data…</Status>}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      {preview && (
        <div className="space-y-3 rounded-xl bg-white p-4 shadow">
          <h2 className="font-semibold text-slate-800">Preview</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Count label="Rows in file" value={preview.total_rows} />
            <Count label="New" value={preview.new_count} tone="green" />
            <Count label="Changed" value={preview.changed_count} tone="blue" />
            <Count label="Unchanged" value={preview.unchanged_count} />
            <Count label="Removed" value={preview.removed_count} tone={manyRemoved ? 'red' : 'amber'} />
          </div>

          <p className="text-xs text-slate-500">
            "Removed" accounts are not in this file. They are hidden from callers, not deleted; their call history
            stays, and they come back if a later file has them again.
          </p>

          {preview.bad_phones.length > 0 && (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {preview.bad_phones.length} account(s) have a phone number that could not be fixed. They will be saved
              without that number.
            </div>
          )}

          <ListBlock title={`New (${preview.new_count})`} items={preview.new.map((a) => label(a))} />
          <ListBlock
            title={`Changed (${preview.changed_count})`}
            items={preview.changed.map(
              (a) => `${label(a)} — ${a.fields.map((f) => FIELD_LABELS[f] ?? f).join(', ')}`,
            )}
          />
          <ListBlock title={`Removed (${preview.removed_count})`} items={preview.removed.map((a) => label(a))} />
          <ListBlock
            title={`Bad phone numbers (${preview.bad_phones.length})`}
            items={preview.bad_phones.map(
              (b) => `${b.account_no}: ${[b.phone, b.phone2].filter(Boolean).join(' / ')}`,
            )}
          />

          {manyRemoved && (
            <label className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <input
                type="checkbox"
                checked={removalConfirmed}
                onChange={(e) => setRemovalConfirmed(e.target.checked)}
                className="mt-1"
              />
              <span>
                This file would remove {preview.removed_count} accounts. Is it the full export for all branches? Tick to
                confirm.
              </span>
            </label>
          )}

          <div className="flex gap-2">
            <button
              onClick={onConfirm}
              disabled={stage.name === 'saving' || (manyRemoved && !removalConfirmed)}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white disabled:opacity-50"
            >
              {stage.name === 'saving' ? 'Saving…' : 'Confirm upload'}
            </button>
            <button
              onClick={startOver}
              disabled={stage.name === 'saving'}
              className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {stage.name === 'saved' && (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="font-semibold text-emerald-800">Upload saved (#{stage.result.upload_id}).</p>
          <p className="text-sm text-emerald-700">
            {stage.result.total_rows} rows: {stage.result.new_count} new, {stage.result.changed_count} changed,{' '}
            {stage.result.unchanged_count} unchanged, {stage.result.removed_count} removed.
          </p>
          <button onClick={startOver} className="rounded-lg border border-emerald-300 px-4 py-2 text-emerald-800">
            Upload another file
          </button>
        </div>
      )}
    </div>
  )
}

function label(a: NamedAccount) {
  return a.customer_name ? `${a.account_no} · ${a.customer_name}` : a.account_no
}

function Status({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>
}

const TONES = {
  slate: 'bg-slate-50 text-slate-800',
  green: 'bg-emerald-50 text-emerald-800',
  blue: 'bg-sky-50 text-sky-800',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-800',
}

function Count({ label, value, tone = 'slate' }: { label: string; value: number; tone?: keyof typeof TONES }) {
  return (
    <div className={`rounded-lg p-2 text-center ${TONES[tone]}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs">{label}</div>
    </div>
  )
}

const LIST_LIMIT = 200

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <details className="rounded-lg border border-slate-200 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium text-slate-700">{title}</summary>
      <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto text-slate-600">
        {items.slice(0, LIST_LIMIT).map((item) => (
          <li key={item}>{item}</li>
        ))}
        {items.length > LIST_LIMIT && <li className="italic">…and {items.length - LIST_LIMIT} more</li>}
      </ul>
    </details>
  )
}