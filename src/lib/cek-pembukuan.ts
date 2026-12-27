// Cek pembukuan otomatis sebelum tutup buku, peringatan piutang/simpanan,
// dan ringkasan laporan unit satu halaman. Semua fungsi murni (tanpa DB)
// agar bisa dites dan dipakai ulang API/UI; keputusan perbaikan tetap
// di tangan pengurus — cek ini hanya menandai yang harus dibetulkan.
import { calcPenyisihan, effectiveKolektibilitas } from "./operasional"
import { planDepreciationJournal } from "./depreciation"

export type CheckStatus = "ok" | "warn" | "error"
export interface BookCheck {
  id: string
  label: string
  status: CheckStatus
  detail: string
  amount?: number
}

const rp = (n: number) => `Rp${Math.round(Math.abs(n)).toLocaleString("id-ID")}`
const near = (a: number, b: number) => Math.abs(a - b) < 1

// entries: seluruh jurnal s.d. akhir tahun target (dengan lines), agar
// saldo kas/piutang/simpanan kumulatif benar. members/assets: kondisi kini.
export function buildBookCheck(input: {
  year: number
  entries: any[]
  members: any[]
  assets: any[]
  accountNames?: Record<string, string>
  now?: Date
}): { year: number; checks: BookCheck[]; summary: { ok: number; warn: number; error: number; siapTutupBuku: boolean } } {
  const { year, entries, members, assets } = input
  const now = input.now || new Date()
  const yearEntries = entries.filter((e) => new Date(e.date).getUTCFullYear() === year)
  const checks: BookCheck[] = []

  // 1. Jurnal seimbang per transaksi + total tahun.
  const unbalanced = yearEntries.filter((e) => {
    const d = (e.lines || []).filter((l: any) => l.type === "DEBIT").reduce((s: number, l: any) => s + l.amount, 0)
    const c = (e.lines || []).filter((l: any) => l.type === "CREDIT").reduce((s: number, l: any) => s + l.amount, 0)
    return !near(d, c)
  })
  checks.push({
    id: "jurnal-seimbang",
    label: "Jurnal seimbang",
    status: unbalanced.length ? "error" : "ok",
    detail: unbalanced.length
      ? `${unbalanced.length} transaksi debit ≠ kredit: ${unbalanced.slice(0, 5).map((e) => e.proofNumber).join(", ")}${unbalanced.length > 5 ? ", …" : ""}. Betulkan di Buku Kas & Jurnal.`
      : `${yearEntries.length} transaksi tahun ${year} debit = kredit.`,
  })

  // Saldo kumulatif per akun s.d. akhir tahun (debit positif).
  const balance = new Map<string, number>()
  for (const e of entries) for (const l of e.lines || []) {
    const code = String(l.accountCode)
    balance.set(code, (balance.get(code) || 0) + (l.type === "DEBIT" ? l.amount : -l.amount))
  }
  const sumPrefix = (prefix: string) => [...balance.entries()].filter(([c]) => c.startsWith(prefix)).reduce((s, [, v]) => s + v, 0)

  // 2. Kas & bank tidak negatif.
  const kasAccounts = [...balance.entries()].filter(([c]) => c.startsWith("1.1.01")).sort()
  const kasNegatif = kasAccounts.filter(([, v]) => v < -0.5)
  checks.push({
    id: "kas-bank",
    label: "Saldo kas & bank",
    status: kasNegatif.length ? "error" : "ok",
    amount: Math.round(sumPrefix("1.1.01")),
    detail: kasNegatif.length
      ? `Saldo negatif: ${kasNegatif.map(([c, v]) => `${input.accountNames?.[c] || c} minus ${rp(v)}`).join("; ")}. Kemungkinan ada kas keluar belum ada kas masuknya atau salah sumber kas.`
      : `Total kas & bank ${rp(sumPrefix("1.1.01"))} dari ${kasAccounts.length} rekening, tidak ada yang negatif. Cocokkan dengan uang tunai dan rekening koran sebelum tutup buku.`,
  })

  // 3. Piutang anggota: GL 1.1.02 vs kartu anggota.
  const glPiutang = sumPrefix("1.1.02")
  const kartuPiutang = members.reduce((s, m) => s + (Number(m.sisaPinjaman) || 0), 0)
  checks.push({
    id: "piutang-anggota",
    label: "Piutang anggota cocok kartu",
    status: near(glPiutang, kartuPiutang) ? "ok" : "error",
    amount: Math.round(glPiutang - kartuPiutang),
    detail: near(glPiutang, kartuPiutang)
      ? `Buku besar ${rp(glPiutang)} sama dengan total sisa pinjaman kartu anggota.`
      : `Buku besar piutang pinjaman ${rp(glPiutang)} ≠ kartu anggota ${rp(kartuPiutang)}, selisih ${rp(glPiutang - kartuPiutang)}. Periksa jurnal pinjaman yang tidak lewat menu Simpan Pinjam atau saldo awal yang masih di akun piutang lain.`,
  })

  // 4. Simpanan anggota per jenis: GL 2.1.01.01/02/03 (kredit) vs kartu.
  const simpananRows: [string, string, string][] = [
    ["2.1.01.01", "pokok", "simpananPokok"],
    ["2.1.01.02", "wajib", "simpananWajib"],
    ["2.1.01.03", "sukarela", "simpananSukarela"],
  ]
  const simpananSelisih = simpananRows
    .map(([code, label, field]) => ({ label, gl: -(balance.get(code) || 0), kartu: members.reduce((s, m) => s + (Number(m[field]) || 0), 0) }))
    .filter((r) => !near(r.gl, r.kartu))
  const totalSimpananKartu = simpananRows.reduce((s, [, , f]) => s + members.reduce((t, m) => t + (Number(m[f]) || 0), 0), 0)
  checks.push({
    id: "simpanan-anggota",
    label: "Simpanan anggota cocok kartu",
    status: simpananSelisih.length ? "error" : "ok",
    amount: Math.round(totalSimpananKartu),
    detail: simpananSelisih.length
      ? simpananSelisih.map((r) => `Simpanan ${r.label}: buku besar ${rp(r.gl)} ≠ kartu ${rp(r.kartu)} (selisih ${rp(r.gl - r.kartu)})`).join("; ") + ". Periksa jurnal simpanan di luar menu Simpan Pinjam atau saldo awal di akun utang lain."
      : `Pokok, wajib, dan sukarela sama dengan kartu anggota, total ${rp(totalSimpananKartu)}.`,
  })

  // 5. Penyusutan belum terposting (otomatis saat tutup buku, tetap ditandai).
  const postedDepr: Record<string, number> = {}
  for (const [code, v] of balance) if (code.startsWith("1.3.07")) postedDepr[code] = -v
  const deprPlan = planDepreciationJournal(assets, year, postedDepr)
  checks.push({
    id: "penyusutan",
    label: "Penyusutan aset tetap",
    status: deprPlan.total > 0 ? "warn" : "ok",
    amount: deprPlan.total,
    detail: deprPlan.total > 0
      ? `Penyusutan s.d. ${year} sebesar ${rp(deprPlan.total)} belum terposting. Akan terposting otomatis saat Tutup Buku (SHU turun sebesar itu); bisa juga diposting dulu dari menu Aset Tetap.`
      : "Penyusutan menurut jadwal sudah terposting penuh.",
  })

  // 6. Penyisihan piutang vs target kolektibilitas (keputusan pengurus).
  const penyisihan = calcPenyisihan(members)
  const saldoPenyisihan = -(balance.get("1.1.04.01") || 0)
  const selisihPenyisihan = Math.round(penyisihan.totalPenyisihan - saldoPenyisihan)
  checks.push({
    id: "penyisihan",
    label: "Penyisihan piutang",
    status: selisihPenyisihan !== 0 ? "warn" : "ok",
    amount: selisihPenyisihan,
    detail: selisihPenyisihan !== 0
      ? `Target penyisihan ${rp(penyisihan.totalPenyisihan)} dari piutang ${rp(penyisihan.totalPiutang)}, yang sudah terjurnal ${rp(saldoPenyisihan)}, kurang/lebih ${rp(selisihPenyisihan)}. Menjurnalnya keputusan pengurus/direktur lewat sub-tab Penyisihan Piutang; tidak otomatis saat tutup buku.`
      : `Penyisihan sudah sesuai target ${rp(penyisihan.totalPenyisihan)}.`,
  })

  // 7. Bukti belum bertanda tangan (di luar saldo awal/jurnal penutup).
  const belumTtd = yearEntries.filter((e) => !/^(SA|JP)\//.test(e.proofNumber || "") && e.verificationStatus !== "SIGNED_UPLOADED")
  checks.push({
    id: "tanda-tangan",
    label: "Bukti bertanda tangan",
    status: belumTtd.length ? "warn" : "ok",
    detail: belumTtd.length
      ? `${belumTtd.length} dari ${yearEntries.length} transaksi tahun ${year} belum ada unggahan bukti bertanda tangan. Lengkapi sebelum LPJ dicetak.`
      : "Semua transaksi tahun ini sudah ada bukti bertanda tangannya.",
  })

  // 8. Saldo anggota negatif.
  const negatif = members.filter((m) => [m.sisaPinjaman, m.simpananPokok, m.simpananWajib, m.simpananSukarela].some((v) => Number(v) < -0.5))
  checks.push({
    id: "saldo-negatif",
    label: "Saldo anggota tidak negatif",
    status: negatif.length ? "error" : "ok",
    detail: negatif.length
      ? `${negatif.length} anggota bersaldo negatif: ${negatif.slice(0, 5).map((m) => m.name).join(", ")}${negatif.length > 5 ? ", …" : ""}. Periksa mutasi terakhirnya di kartu anggota.`
      : "Tidak ada sisa pinjaman/simpanan anggota yang negatif.",
  })

  // 9. Transaksi bertanggal masa depan.
  const masaDepan = yearEntries.filter((e) => new Date(e.date).getTime() > now.getTime() + 86400000)
  if (masaDepan.length) checks.push({
    id: "tanggal-masa-depan",
    label: "Tanggal transaksi",
    status: "warn",
    detail: `${masaDepan.length} transaksi bertanggal sesudah hari ini: ${masaDepan.slice(0, 5).map((e) => e.proofNumber).join(", ")}. Pastikan memang bukan salah tahun.`,
  })

  const summary = {
    ok: checks.filter((c) => c.status === "ok").length,
    warn: checks.filter((c) => c.status === "warn").length,
    error: checks.filter((c) => c.status === "error").length,
    siapTutupBuku: checks.every((c) => c.status !== "error"),
  }
  return { year, checks, summary }
}

export interface MemberWarning {
  id: string
  memberNo: string
  name: string
  sisaPinjaman: number
  simpanan: number
  hariSejakBayar: number | null
  alasan: string[]
  tingkat: "tinggi" | "sedang"
}

// members: dengan transactions (type, date). Ambang dapat diatur pemanggil.
export function buildMemberWarnings(
  members: any[],
  opts: { now?: Date; lamaHari?: number; macetHari?: number; pinjamanBesar?: number } = {}
): { warnings: MemberWarning[]; ringkasan: { lamaTidakBayar: number; mendekatiMacet: number; pinjamanBesar: number; simpananBisaDitarik: number; totalPiutangBermasalah: number } } {
  const now = opts.now || new Date()
  const lamaHari = opts.lamaHari ?? 90
  const macetHari = opts.macetHari ?? 180
  const pinjamanBesar = opts.pinjamanBesar ?? 10000000
  const warnings: MemberWarning[] = []
  const ringkasan = { lamaTidakBayar: 0, mendekatiMacet: 0, pinjamanBesar: 0, simpananBisaDitarik: 0, totalPiutangBermasalah: 0 }

  for (const m of members) {
    const sisa = Number(m.sisaPinjaman) || 0
    const simpanan = (Number(m.simpananPokok) || 0) + (Number(m.simpananWajib) || 0) + (Number(m.simpananSukarela) || 0)
    const alasan: string[] = []
    let hariSejakBayar: number | null = null
    if (sisa > 0) {
      const bayar = (m.transactions || [])
        .filter((t: any) => /ANGSURAN/.test(String(t.type || "")))
        .map((t: any) => new Date(t.date).getTime())
      const cair = (m.transactions || [])
        .filter((t: any) => t.type === "PENCAIRAN_PINJAMAN")
        .map((t: any) => new Date(t.date).getTime())
      const terakhir = bayar.length ? Math.max(...bayar) : cair.length ? Math.max(...cair) : null
      if (terakhir) hariSejakBayar = Math.floor((now.getTime() - terakhir) / 86400000)
      const kolektibilitas = effectiveKolektibilitas(m)
      if (kolektibilitas !== "LANCAR" || m.statusPinjaman === "MACET" || (hariSejakBayar !== null && hariSejakBayar > macetHari)) {
        alasan.push(`mendekati macet (kolektibilitas ${kolektibilitas.replace(/_/g, " ").toLowerCase()}${hariSejakBayar !== null ? `, ${hariSejakBayar} hari sejak pembayaran terakhir` : ""})`)
        ringkasan.mendekatiMacet++
      } else if (hariSejakBayar !== null && hariSejakBayar > lamaHari) {
        alasan.push(`lama tidak membayar (${hariSejakBayar} hari sejak pembayaran terakhir)`)
        ringkasan.lamaTidakBayar++
      } else if (hariSejakBayar === null) {
        alasan.push("belum ada catatan angsuran/pencairan untuk pinjaman berjalan")
        ringkasan.lamaTidakBayar++
      }
      if (sisa >= pinjamanBesar) {
        alasan.push(`pinjaman besar (sisa ${rp(sisa)})`)
        ringkasan.pinjamanBesar++
      }
    } else if (simpanan > 0 && String(m.status || "ACTIVE") === "ACTIVE") {
      alasan.push(`pinjaman lunas, simpanan ${rp(simpanan)} bisa ditarik anggota`)
      ringkasan.simpananBisaDitarik++
    }
    if (!alasan.length) continue
    if (sisa > 0 && alasan.some((a) => a.includes("macet") || a.includes("tidak membayar") || a.includes("belum ada catatan"))) {
      ringkasan.totalPiutangBermasalah += sisa
    }
    warnings.push({
      id: m.id, memberNo: m.memberNo, name: m.name,
      sisaPinjaman: Math.round(sisa), simpanan: Math.round(simpanan),
      hariSejakBayar, alasan,
      tingkat: alasan.some((a) => a.includes("macet")) ? "tinggi" : "sedang",
    })
  }
  warnings.sort((a, b) => (a.tingkat === b.tingkat ? b.sisaPinjaman - a.sisaPinjaman : a.tingkat === "tinggi" ? -1 : 1))
  ringkasan.totalPiutangBermasalah = Math.round(ringkasan.totalPiutangBermasalah)
  return { warnings, ringkasan }
}

// Ringkasan satu halaman per unit: tahun berjalan + bulan ini vs bulan lalu.
// rows dari aggregateUnitReport; kas = arus kas bersih unit (masuk-keluar),
// piutang hanya terisi untuk unit Simpan Pinjam (uspBalance).
export function buildUnitSummary(rows: any[], rowsBulanIni: any[] = [], rowsBulanLalu: any[] = []) {
  const byUnit = (list: any[]) => new Map((list || []).map((r) => [r.unit, r]))
  const ini = byUnit(rowsBulanIni); const lalu = byUnit(rowsBulanLalu)
  const pick = (r: any) => r
    ? { pendapatan: r.pendapatan || 0, beban: r.beban || 0, laba: r.laba || 0 }
    : { pendapatan: 0, beban: 0, laba: 0 }
  const units = (rows || []).map((r) => {
    const bulanIni = pick(ini.get(r.unit)); const bulanLalu = pick(lalu.get(r.unit))
    return {
      unit: r.unit,
      pendapatan: r.pendapatan || 0,
      beban: r.beban || 0,
      laba: r.laba || 0,
      kasBersih: (r.kasMasuk || 0) - (r.kasKeluar || 0),
      kasMasuk: r.kasMasuk || 0,
      kasKeluar: r.kasKeluar || 0,
      piutang: r.uspBalance ? r.uspBalance.piutang : null,
      tabunganAnggota: r.uspBalance ? r.uspBalance.tabungan : null,
      jumlahTransaksi: r.jumlahTransaksi || 0,
      bulanIni,
      bulanLalu,
      selisihLabaBulan: bulanIni.laba - bulanLalu.laba,
    }
  })
  const total = units.reduce((t, u) => ({
    pendapatan: t.pendapatan + u.pendapatan, beban: t.beban + u.beban, laba: t.laba + u.laba,
    kasBersih: t.kasBersih + u.kasBersih, jumlahTransaksi: t.jumlahTransaksi + u.jumlahTransaksi,
    bulanIniLaba: t.bulanIniLaba + u.bulanIni.laba, bulanLaluLaba: t.bulanLaluLaba + u.bulanLalu.laba,
  }), { pendapatan: 0, beban: 0, laba: 0, kasBersih: 0, jumlahTransaksi: 0, bulanIniLaba: 0, bulanLaluLaba: 0 })
  return { units, total: { ...total, selisihLabaBulan: total.bulanIniLaba - total.bulanLaluLaba } }
}
