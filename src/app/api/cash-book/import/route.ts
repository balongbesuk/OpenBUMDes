import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { normalizeImportRow, duplicateKey, parseBusinessUnits } from "@/lib/operasional"
import { postJournalEntry } from "@/lib/ledger"
import { restrictedImportAccount } from "@/lib/usp-sync"

// POST {rows: [...], dryRun?: boolean} — dryRun = preview+validasi+duplikat, tanpa simpan
export async function POST(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    if (session.role !== "ADMIN") return NextResponse.json({ success: false, error: "Impor Excel/CSV hanya untuk Administrator; operator mencatat transaksi satu per satu di Buku Kas." }, { status: 403 })
    const body = await request.json()
    const rawRows = Array.isArray(body.rows) ? body.rows : []
    if (!rawRows.length) return NextResponse.json({ success: false, error: "Tidak ada baris untuk diimpor." }, { status: 400 })
    if (rawRows.length > 1000) return NextResponse.json({ success: false, error: "Maksimal 1000 baris per impor." }, { status: 400 })
    const unitSetting = await db.setting.findUnique({ where: { key: "business_units" } })
    const units = parseBusinessUnits(unitSetting?.value)
    const rows = rawRows.map((r: any, i: number) => normalizeImportRow(r, i, units))
    const codes = [...new Set<string>(rows.flatMap((r: any) => [r.cashAccount, r.contraAccount]).filter((c: any): c is string => typeof c === "string" && c.length > 0))]
    const accounts = await db.ledgerAccount.findMany({ where: { code: { in: codes } }, select: { code: true } })
    const known = new Set(accounts.map((a) => a.code))
    const entries = await db.journalEntry.findMany({ include: { lines: true } })
    const existingKeys = new Set(entries.map((e) => duplicateKey({ date: e.date.toISOString(), amount: Math.max(...e.lines.map((l) => l.amount), 0), payeeOrPayer: e.payeeOrPayer })))
    const seen = new Set<string>()
    for (const r of rows) {
      if (r.cashAccount && !known.has(r.cashAccount)) r.errors.push(`akun kas ${r.cashAccount} tidak ada di COA`)
      if (r.contraAccount && !known.has(r.contraAccount)) r.errors.push(`akun lawan ${r.contraAccount} tidak ada di COA`)
      for (const code of [r.cashAccount, r.contraAccount]) {
        const restricted = code ? restrictedImportAccount(code) : null
        if (restricted) r.errors.push(`akun ${code} adalah ${restricted}; impor tidak menyinkronkan kartu anggota/register aset, catat lewat menu Simpan Pinjam/Buku Kas`)
      }
      const key = duplicateKey(r)
      ;(r as any).duplicate = existingKeys.has(key) || seen.has(key)
      seen.add(key)
    }
    const valid = rows.filter((r: any) => !r.errors.length && !r.duplicate)
    if (body.dryRun) return NextResponse.json({ success: true, data: { rows, validCount: valid.length, errorCount: rows.filter((r: any) => r.errors.length).length, duplicateCount: rows.filter((r: any) => r.duplicate).length } })
    const created: string[] = []; const skipped: any[] = []
    for (const r of rows) {
      if (r.errors.length || r.duplicate) { skipped.push({ row: r.row, reason: r.errors.join("; ") || "duplikat (tanggal+nominal+rekanan sama)" }); continue }
      const date = new Date(`${r.date}T12:00:00.000Z`)
      const closed = await db.annualClosing.findUnique({ where: { year: date.getUTCFullYear() } })
      if (closed?.isLocked) { skipped.push({ row: r.row, reason: `tahun ${date.getUTCFullYear()} terkunci` }); continue }
      const lines = r.proofType === "BKM"
        ? [{ accountCode: r.cashAccount, type: "DEBIT" as const, amount: r.amount, cashFlowGroup: "OPERASI" }, { accountCode: r.contraAccount, type: "CREDIT" as const, amount: r.amount }]
        : [{ accountCode: r.contraAccount, type: "DEBIT" as const, amount: r.amount }, { accountCode: r.cashAccount, type: "CREDIT" as const, amount: r.amount, cashFlowGroup: "OPERASI" }]
      const result = await postJournalEntry(date, r.proofType as "BKM" | "BKK", r.description, r.payeeOrPayer, lines, r.unitName, "Impor Excel/CSV (preview disetujui)")
      created.push(result.entry.proofNumber)
    }
    return NextResponse.json({ success: true, message: `${created.length} transaksi terimpor, ${skipped.length} dilewati.`, data: { created, skipped } })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
