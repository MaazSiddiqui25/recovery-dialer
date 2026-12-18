// M1b (Maaz): read an OMS accounts export and turn it into rows for merge_upload (manual 5.6).
// Only the columns below ever leave the browser. CNIC (CardCode), addresses, IMEI etc. are never sent.

// SheetJS is large (~600 kB), so it is loaded only when an admin actually picks a file.
// That keeps it out of the app that callers download on their phones.

/** merge_upload key -> OMS header (manual 5.6). */
export const COLUMN_MAP = {
  account_no: 'U_SOPNUMBE',
  customer_name: 'CardName',
  phone: 'Phone',
  phone2: 'Phone2',
  branch: 'U_BRANCH',
  dealer_name: 'U_DealerName',
  oms_status: 'AccountStatus',
  installment_amount: 'MonthlyInsValue',
  remaining_balance: 'RemainingBalance',
  short_or_excess: 'ShortOrExcess',
  next_due_date: 'NextDueDate',
  oms_comment: 'Comment',
  first_installment_due: 'FirstInstallmentDue', // optional (M2f)
  product_name: 'ProductName', // optional (M11): phone model, shown on the customer card
} as const

export type MergeKey = keyof typeof COLUMN_MAP
export type CellValue = string | number | null
export type MergeRow = Record<MergeKey, CellValue>

/** Headers that must be in the file. The others (Phone2, U_DealerName, Comment) may be missing. */
export const REQUIRED_HEADERS: string[] = [
  'U_SOPNUMBE',
  'CardName',
  'Phone',
  'U_BRANCH',
  'AccountStatus',
  'MonthlyInsValue',
  'RemainingBalance',
  'ShortOrExcess',
  'NextDueDate',
]

export type ParseResult =
  | { ok: true; sheetName: string; rows: MergeRow[] }
  | { ok: false; error: string }

/** Read the Excel file in the browser and build merge_upload rows. */
export async function parseOmsFile(file: File): Promise<ParseResult> {
  const { read, utils } = await import('xlsx')
  let workbook
  try {
    workbook = read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  } catch {
    return { ok: false, error: 'This file could not be opened as an Excel file.' }
  }

  // Use the first sheet that has the account number and customer name headers.
  let installmentsFile = false
  for (const sheetName of workbook.SheetNames) {
    const grid = utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    })
    if (grid.length === 0) continue
    const headers = (grid[0] ?? []).map((h) => String(h ?? '').trim())
    if (headers.includes('U_SOPNUMBE') && headers.includes('CardName')) {
      return mapGrid(sheetName, grid)
    }
    if (headers.includes('Account') && headers.includes('DueDate')) installmentsFile = true
  }

  return {
    ok: false,
    error: installmentsFile
      ? 'This looks like the installments file. Please upload the accounts file (shopkeeper-recovery_all_all-branches…).'
      : 'No sheet in this file has the OMS account columns (U_SOPNUMBE, CardName). Is it the right export?',
  }
}

/** Pure part (no file reading), so it can be tested on its own. grid[0] is the header row. */
export function mapGrid(sheetName: string, grid: unknown[][]): ParseResult {
  const headers = (grid[0] ?? []).map((h) => String(h ?? '').trim())

  const missing = REQUIRED_HEADERS.filter((h) => !headers.includes(h))
  if (missing.length > 0) {
    return { ok: false, error: `The file is missing these columns: ${missing.join(', ')}` }
  }

  const index = {} as Record<MergeKey, number>
  for (const key of Object.keys(COLUMN_MAP) as MergeKey[]) {
    index[key] = headers.indexOf(COLUMN_MAP[key]) // -1 when an optional column is missing
  }

  const rows: MergeRow[] = []
  for (const line of grid.slice(1)) {
    const row = {} as MergeRow
    let hasValue = false
    for (const key of Object.keys(COLUMN_MAP) as MergeKey[]) {
      const value = index[key] >= 0 ? toCell(line[index[key]]) : null
      row[key] = value
      if (value !== null) hasValue = true
    }
    if (!hasValue) continue // completely empty line

    // Account number and phones are always text (a number would drop leading zeros or show 1e+9).
    for (const key of ['account_no', 'phone', 'phone2'] as const) {
      if (typeof row[key] === 'number') row[key] = String(row[key])
    }
    rows.push(row)
  }

  if (rows.length === 0) return { ok: false, error: 'The accounts sheet has no rows.' }
  return { ok: true, sheetName, rows }
}

function toCell(value: unknown): CellValue {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return toYmd(value)
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const text = String(value).trim()
  return text === '' ? null : text
}

function toYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}