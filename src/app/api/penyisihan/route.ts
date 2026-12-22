import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { calcPenyisihan, KOLEKTIBILITAS_RATES } from "@/lib/operasional"
import { postJournalEntry } from "@/lib/ledger"

async function summary() {
  const members = await db.loanMember.findMany({ where: { sisaPinjaman: { gt: 0 } }, orderBy: { name: "asc" } })
  const calc = calcPenyisihan(members)
  const lines = await db.journalLine.findMany({ where: { accountCode: "1.1.04.01" } })
  const saldoPenyisihan = Math.round(lines.reduce((s, l) => s + (l.type === "CREDIT" ? l.amount : -l.amount), 0))
  return { ...calc, saldoPenyisihan, selisih: calc.totalPenyisihan - saldoPenyisihan, rates: KOLEKTIBILITAS_RATES }
}
export async function GET() {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    return NextResponse.json({ success: true, data: await summary() })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
// POST {action:"set-kolektibilitas", memberId, kolektibilitas} | {action:"jurnal", date}
export async function POST(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const body = await request.json()
    if (body.action === "set-kolektibilitas") {
      const k = String(body.kolektibilitas || "").toUpperCase()
      if (!(k in KOLEKTIBILITAS_RATES)) return NextResponse.json({ success: false, error: "Kolektibilitas tidak valid." }, { status: 400 })
      const member = await db.loanMember.update({ where: { id: String(body.memberId) }, data: { kolektibilitas: k } })
      return NextResponse.json({ success: true, data: member, summary: await summary() })
    }
    if (body.action === "jurnal") {
      if (session.role !== "ADMIN") return NextResponse.json({ success: false, error: "Hanya Admin yang dapat menjurnal penyisihan piutang." }, { status: 403 })
      const date = body.date ? new Date(body.date) : new Date()
      const closed = await db.annualClosing.findUnique({ where: { year: date.getUTCFullYear() } })
      if (closed?.isLocked) return NextResponse.json({ success: false, error: `Tahun ${date.getUTCFullYear()} sudah ditutup buku dan terkunci.` }, { status: 403 })
      const s = await summary()
      if (s.selisih === 0) return NextResponse.json({ success: true, message: "Penyisihan sudah sesuai target, tidak ada jurnal penyesuaian.", data: s })
      for (const acc of [
        { code: "1.1.04.01", name: "Penyisihan Piutang Usaha Tak Tertagih", type: "ASSET", normal: "Kredit" },
        { code: "6.1.07.01", name: "Beban Penyisihan Piutang Tak Tertagih", type: "EXPENSE", normal: "Debit" },
      ]) await db.ledgerAccount.upsert({ where: { code: acc.code }, update: {}, create: acc })
      const amt = Math.abs(s.selisih)
      const lines = s.selisih > 0
        ? [{ accountCode: "6.1.07.01", type: "DEBIT" as const, amount: amt }, { accountCode: "1.1.04.01", type: "CREDIT" as const, amount: amt }]
        : [{ accountCode: "1.1.04.01", type: "DEBIT" as const, amount: amt }, { accountCode: "6.1.07.01", type: "CREDIT" as const, amount: amt }]
      const result = await postJournalEntry(date, "MEMORIAL", "Jurnal penyesuaian penyisihan piutang (0,5%/10%/50%/100%)", "Sistem Akuntansi BUMDes", lines, "Unit Simpan Pinjam (USP)", `Target penyisihan Rp ${s.totalPenyisihan.toLocaleString("id-ID")} dari piutang Rp ${s.totalPiutang.toLocaleString("id-ID")}`)
      return NextResponse.json({ success: true, message: `Jurnal penyisihan ${result.entry.proofNumber} tercatat.`, data: await summary() })
    }
    return NextResponse.json({ success: false, error: "Action tidak dikenal." }, { status: 400 })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
