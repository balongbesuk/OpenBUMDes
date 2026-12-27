import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { aggregateUnitReport, parseBusinessUnits } from "@/lib/operasional"
import { buildUnitSummary } from "@/lib/cek-pembukuan"

export async function GET(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const year = parseInt(new URL(request.url).searchParams.get("year") || String(new Date().getUTCFullYear()), 10)
    const entries = await db.journalEntry.findMany({
      where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) } },
      include: { lines: true }, orderBy: { date: "asc" },
    })
    const unitSetting = await db.setting.findUnique({ where: { key: "business_units" } })
    const units = parseBusinessUnits(unitSetting?.value)
    const report = aggregateUnitReport(entries, units)
    // Saldo berjalan Simpan Pinjam dari buku bantu anggota: hanya ditampilkan
    // di kartu unitnya, tidak ditambahkan ke pendapatan/total laporan unit.
    const [uspSums, uspBorrowers, uspMembers] = await Promise.all([
      db.loanMember.aggregate({ _sum: { sisaPinjaman: true, simpananPokok: true, simpananWajib: true, simpananSukarela: true } }),
      db.loanMember.count({ where: { sisaPinjaman: { gt: 0 } } }),
      db.loanMember.count()
    ])
    const uspBalance = {
      piutang: uspSums._sum.sisaPinjaman || 0,
      tabungan: (uspSums._sum.simpananPokok || 0) + (uspSums._sum.simpananWajib || 0) + (uspSums._sum.simpananSukarela || 0),
      jumlahPeminjam: uspBorrowers,
      jumlahAnggota: uspMembers
    }
    for (const row of report.rows) {
      if (/SIMPAN PINJAM|\bUSP\b/i.test(row.unit)) row.uspBalance = uspBalance
    }
    // Ringkasan satu halaman untuk direktur: bulan berjalan (atau Desember
    // untuk tahun lampau) dibandingkan bulan sebelumnya.
    const now = new Date()
    const month = year === now.getUTCFullYear() ? now.getUTCMonth() : 11
    const inMonth = (list: any[], y: number, m: number) =>
      list.filter((e) => { const d = new Date(e.date); return d.getUTCFullYear() === y && d.getUTCMonth() === m })
    let prevEntries: any[] = []
    if (month === 0) {
      prevEntries = await db.journalEntry.findMany({
        where: { date: { gte: new Date(Date.UTC(year - 1, 11, 1)), lte: new Date(Date.UTC(year - 1, 11, 31, 23, 59, 59, 999)) } },
        include: { lines: true },
      })
    }
    const ringkas = buildUnitSummary(
      report.rows,
      aggregateUnitReport(inMonth(entries, year, month), units).rows,
      aggregateUnitReport(month === 0 ? prevEntries : inMonth(entries, year, month - 1), units).rows
    )
    return NextResponse.json({ success: true, data: { year, units, ...report, ringkas: { month: month + 1, ...ringkas } } })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
