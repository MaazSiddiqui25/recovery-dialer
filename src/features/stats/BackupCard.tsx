// M8 (Maaz): "Download backup" on the Reports page (manual 5.14).

import { useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { karachiToday } from '../../shared/lib/dueDates'
import { downloadBackup } from './backupApi'

export function BackupCard() {
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setResult(null)
    setError(null)
    try {
      const r = await downloadBackup(karachiToday(), setProgress)
      setResult(
        r.failed.length
          ? `Downloaded ${r.rows.toLocaleString('en-PK')} rows, but these tables couldn't be read: ${r.failed.join(', ')} (see the "About" sheet).`
          : `Downloaded ${r.rows.toLocaleString('en-PK')} rows from every table.`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <Card className="space-y-3">
      <div>
        <p className="font-semibold text-slate-800">Backup</p>
        <p className="text-sm text-slate-500">
          One Excel file with every table (calls, corrections, checks, repo, numbers, guarantors, assignments, uploads,
          snapshots, accounts). Download it <b>once a week</b> and keep it on the PC <b>and</b> in a second place (USB or
          Google Drive). It holds customer data: never send it on WhatsApp or put it in GitHub.
        </p>
      </div>
      <Button variant="secondary" onClick={() => void run()} loading={busy} disabled={busy}>
        Download backup
      </Button>
      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> {progress || 'Starting…'}
        </p>
      )}
      {result && <p className="text-sm text-slate-700">{result}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </Card>
  )
}
