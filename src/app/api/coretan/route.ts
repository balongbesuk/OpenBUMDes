import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { postJournalEntry } from "@/lib/ledger"
import { restrictedImportAccount } from "@/lib/usp-sync"

export async function GET(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const status = new URL(request.url).searchParams.get("status")
    const data = await db.coretanInbox.findMany({ where: status && status !== "all" ? { status } : {}, orderBy: { createdAt: "desc" } })
    return NextResponse.json({ success: true, data })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
export async function POST(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const b = await request.json()
    if (!String(b.description || "").trim()) return NextResponse.json({ success: false, error: "Uraian coretan wajib diisi." }, { status: 400 })
    const data = await db.coretanInbox.create({ data: {
      date: b.date ? new Date(b.date) : null,
      proofType: ["BKM", "BKK"].includes(b.proofType) ? b.proofType : null,
      description: String(b.description).trim(),
      payeeOrPayer: b.payeeOrPayer?.trim() || null,
      unitName: b.unitName?.trim() || null,
      amount: b.amount ? Number(b.amount) : null,
      cashAccount: b.cashAccount?.trim() || "1.1.01.01",
      contraAccount: b.contraAccount?.trim() || null,
      attachmentUrl: b.attachmentUrl || null,
      note: b.note?.trim() || null,
      createdBy: session.name || session.username || null,
    } })
    return NextResponse.json({ success: true, data })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
// PATCH {id, action: approve|reject|kurang|update, ...fields}
export async function PATCH(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const b = await request.json()
    const item = await db.coretanInbox.findUnique({ where: { id: String(b.id) } })
    if (!item) return NextResponse.json({ success: false, error: "Coretan tidak ditemukan." }, { status: 404 })
    if (item.status === "DISETUJUI") return NextResponse.json({ success: false, error: "Coretan sudah disetujui menjadi jurnal." }, { status: 400 })
    const merged = {
      date: b.date ? new Date(b.date) : item.date,
      proofType: b.proofType || item.proofType,
      description: b.description?.trim() || item.description,
      payeeOrPayer: b.payeeOrPayer?.trim() || item.payeeOrPayer,
      unitName: b.unitName?.trim() || item.unitName,
      amount: b.amount !== undefined && b.amount !== "" ? Number(b.amount) : item.amount,
      cashAccount: b.cashAccount?.trim() || item.cashAccount || "1.1.01.01",
      contraAccount: b.contraAccount?.trim() || item.contraAccount,
      attachmentUrl: b.attachmentUrl || item.attachmentUrl,
      note: b.note?.trim() || item.note,
    }
    if (["approve", "reject"].includes(b.action) && session.role !== "ADMIN") {
      return NextResponse.json({ success: false, error: "Persetujuan/penolakan coretan hanya untuk Administrator; operator cukup mengisi kotak masuk." }, { status: 403 })
    }
    if (b.action === "reject" || b.action === "kurang") {
      const data = await db.coretanInbox.update({ where: { id: item.id }, data: { ...merged, status: b.action === "reject" ? "DITOLAK" : "KURANG_DATA", reviewedBy: session.name, reviewedAt: new Date() } })
      return NextResponse.json({ success: true, data })
    }
    if (b.action === "update") {
      const data = await db.coretanInbox.update({ where: { id: item.id }, data: { ...merged, status: "MENUNGGU" } })
      return NextResponse.json({ success: true, data })
    }
    if (b.action !== "approve") return NextResponse.json({ success: false, error: "Action tidak dikenal." }, { status: 400 })
    const missing = [!merged.date && "tanggal", !merged.proofType && "jenis BKM/BKK", !merged.payeeOrPayer && "dari/kepada", !(Number(merged.amount) > 0) && "nominal", !merged.contraAccount && "akun lawan"].filter(Boolean)
    if (missing.length) {
      await db.coretanInbox.update({ where: { id: item.id }, data: { ...merged, status: "KURANG_DATA" } })
      return NextResponse.json({ success: false, error: `Data kurang: ${missing.join(", ")}. Coretan ditandai KURANG_DATA.` }, { status: 400 })
    }
    for (const code of [merged.cashAccount, merged.contraAccount!]) {
      const restricted = restrictedImportAccount(code)
      if (restricted) {
        return NextResponse.json({ success: false, error: `Akun ${code} adalah ${restricted}; persetujuan coretan tidak menyinkronkan kartu anggota/register aset. Catat lewat menu Simpan Pinjam/Buku Kas, lalu tolak coretan ini.` }, { status: 400 })
      }
    }
    const accounts = await db.ledgerAccount.findMany({ where: { code: { in: [merged.cashAccount, merged.contraAccount!] } }, select: { code: true } })
    if (accounts.length !== 2) return NextResponse.json({ success: false, error: "Akun kas/akun lawan tidak terdaftar di COA." }, { status: 400 })
    const date = merged.date as Date
    const closed = await db.annualClosing.findUnique({ where: { year: date.getUTCFullYear() } })
    if (closed?.isLocked) return NextResponse.json({ success: false, error: `Tahun ${date.getUTCFullYear()} sudah ditutup buku dan terkunci.` }, { status: 403 })
    const amt = Number(merged.amount)
    const lines = merged.proofType === "BKM"
      ? [{ accountCode: merged.cashAccount, type: "DEBIT" as const, amount: amt, cashFlowGroup: "OPERASI" }, { accountCode: merged.contraAccount!, type: "CREDIT" as const, amount: amt }]
      : [{ accountCode: merged.contraAccount!, type: "DEBIT" as const, amount: amt }, { accountCode: merged.cashAccount, type: "CREDIT" as const, amount: amt, cashFlowGroup: "OPERASI" }]
    const result = await postJournalEntry(date, merged.proofType as "BKM" | "BKK", merged.description, merged.payeeOrPayer!, lines, merged.unitName || "Umum", merged.note || "Dari kotak masuk coretan staf lapangan", merged.attachmentUrl)
    const data = await db.coretanInbox.update({ where: { id: item.id }, data: { ...merged, status: "DISETUJUI", journalEntryId: result.entry.id, reviewedBy: session.name, reviewedAt: new Date() } })
    return NextResponse.json({ success: true, message: `Coretan disetujui menjadi jurnal ${result.entry.proofNumber}.`, data })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
