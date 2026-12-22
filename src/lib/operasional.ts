// Unit usaha diatur per instalasi lewat Pengaturan (business_units, pisah koma).
// Default di bawah generik untuk instalasi baru; desa yang sudah punya unit
// sendiri (mis. enam unit Excel) cukup mengisi pengaturannya, tanpa ubah kode.
export const DEFAULT_BUSINESS_UNITS = [
  "Unit Umum",
  "Unit Simpan Pinjam (USP)",
  "Unit Perdagangan & Toko Desa",
  "Unit Persewaan & Properti",
  "Unit Jasa & Pariwisata Desa",
  "Unit Digital & PPOB",
] as const
export const BUSINESS_UNITS = DEFAULT_BUSINESS_UNITS

export function parseBusinessUnits(value?: string | string[] | null): string[] {
  const raw = Array.isArray(value) ? value : String(value || "").split(",")
  const seen = new Set<string>(); const units: string[] = []
  for (const item of raw) {
    const name = String(item || "").trim()
    if (name && !seen.has(name.toUpperCase())) { seen.add(name.toUpperCase()); units.push(name) }
  }
  return units.length ? units : [...DEFAULT_BUSINESS_UNITS]
}

// Nama lama/dobel dipetakan ke unit terkonfigurasi yang sepadan; urutan pola
// penting (Rest Area/Kios -> Rest Area, Sewa Gedung/PPOB -> PPOB).
const UNIT_ALIASES: [RegExp, RegExp][] = [
  [/SIMPAN PINJAM|\bUSP\b/, /SIMPAN PINJAM|\bUSP\b/],
  [/PPOB|AGEN POS|DIGITAL/, /PPOB|AGEN POS|DIGITAL/],
  [/REST AREA|PARIWISATA|WISATA/, /REST AREA|PARIWISATA|WISATA/],
  [/GEDUNG|GSG|PERSEWAAN|PROPERTI/, /GEDUNG|GSG|PERSEWAAN|PROPERTI/],
  [/LAPAK|WARUNG|TOKO|RUKO|KIOS|PERDAGANGAN|SEMBAKO/, /LAPAK|WARUNG|TOKO|RUKO|KIOS|PERDAGANGAN|SEMBAKO/],
  [/AIR BERSIH|PAMDES/, /AIR BERSIH|PAMDES/],
  [/PERTANIAN|PETERNAKAN/, /PERTANIAN|PETERNAKAN/],
]
export function normalizeUnitName(raw?: string | null, configured?: string | string[] | null): string {
  const units = parseBusinessUnits(configured)
  const u = String(raw || "").trim().toUpperCase()
  const exact = units.find((unit) => unit.toUpperCase() === u)
  if (exact) return exact
  for (const [pattern, target] of UNIT_ALIASES) {
    if (pattern.test(u)) {
      const hit = units.find((unit) => target.test(unit.toUpperCase()))
      if (hit) return hit
    }
  }
  return units[0] // Umum/kosong/tak dikenal masuk unit pertama (induk/umum)
}

export const DEFAULT_SHU_RATES = { pades: 25, cadangan: 25, pengurus: 30, sosial: 10, pendidikan: 10 }
export type ShuRates = typeof DEFAULT_SHU_RATES

export function parseShuSettings(map: Record<string, string | undefined>): ShuRates {
  const num = (key: string, fallback: number) => {
    const v = Number(map[key])
    return Number.isFinite(v) && map[key] !== undefined && map[key] !== "" ? v : fallback
  }
  return {
    pades: num("shu_pades_pct", DEFAULT_SHU_RATES.pades),
    cadangan: num("shu_cadangan_pct", DEFAULT_SHU_RATES.cadangan),
    pengurus: num("shu_pengurus_pct", DEFAULT_SHU_RATES.pengurus),
    sosial: num("shu_sosial_pct", DEFAULT_SHU_RATES.sosial),
    pendidikan: num("shu_pendidikan_pct", DEFAULT_SHU_RATES.pendidikan),
  }
}
export function shuSettingsPayload(r: ShuRates) {
  return {
    shu_pades_pct: String(r.pades), shu_cadangan_pct: String(r.cadangan),
    shu_pengurus_pct: String(r.pengurus), shu_sosial_pct: String(r.sosial),
    shu_pendidikan_pct: String(r.pendidikan),
  }
}

export const KOLEKTIBILITAS_RATES: Record<string, number> = {
  LANCAR: 0.5, KURANG_LANCAR: 10, DIRAGUKAN: 50, MACET: 100,
}
export function effectiveKolektibilitas(member: { kolektibilitas?: string | null; statusPinjaman?: string | null }) {
  if (member.statusPinjaman === "MACET") return "MACET"
  const k = String(member.kolektibilitas || "LANCAR").toUpperCase()
  return k in KOLEKTIBILITAS_RATES ? k : "LANCAR"
}
export function calcPenyisihan(members: any[]) {
  const rows = members.filter((m) => Number(m.sisaPinjaman) > 0).map((m) => {
    const kolektibilitas = effectiveKolektibilitas(m)
    const rate = KOLEKTIBILITAS_RATES[kolektibilitas]
    const sisaPinjaman = Math.round(Number(m.sisaPinjaman) || 0)
    return { id: m.id, memberNo: m.memberNo, name: m.name, sisaPinjaman, kolektibilitas, rate, penyisihan: Math.round(sisaPinjaman * rate / 100) }
  })
  return { rows, totalPiutang: rows.reduce((s, r) => s + r.sisaPinjaman, 0), totalPenyisihan: rows.reduce((s, r) => s + r.penyisihan, 0) }
}

export function aggregateUnitReport(entries: any[], configured?: string | string[] | null) {
  const units = parseBusinessUnits(configured)
  const map = new Map<string, any>(units.map((unit) => [unit, { unit, pendapatan: 0, beban: 0, laba: 0, kasMasuk: 0, kasKeluar: 0, jumlahTransaksi: 0, transactions: [] }]))
  for (const e of entries) {
    if (/^(SA|JP)\//.test(e.proofNumber || "")) continue
    const unit = normalizeUnitName(e.unitName, units)
    const row = map.get(unit); row.jumlahTransaksi++
    const tx = { date: e.date, proofNumber: e.proofNumber, proofType: e.proofType, description: e.description, payeeOrPayer: e.payeeOrPayer, pendapatan: 0, beban: 0, kasMasuk: 0, kasKeluar: 0 }
    for (const l of e.lines || []) {
      const code = String(l.accountCode); const amt = Number(l.amount) || 0
      if (code.startsWith("4.") || code.startsWith("7.1")) tx.pendapatan += l.type === "CREDIT" ? amt : -amt
      else if (code.startsWith("5.") || code.startsWith("6.") || code.startsWith("7.2") || code.startsWith("7.3")) tx.beban += l.type === "DEBIT" ? amt : -amt
      if (code.startsWith("1.1.01")) { if (l.type === "DEBIT") tx.kasMasuk += amt; else tx.kasKeluar += amt }
    }
    row.pendapatan += tx.pendapatan; row.beban += tx.beban; row.kasMasuk += tx.kasMasuk; row.kasKeluar += tx.kasKeluar
    row.transactions.push(tx)
  }
  const rows = [...map.values()].map((r) => ({ ...r, laba: r.pendapatan - r.beban })) // urutan sesuai Pengaturan
  return { rows, total: rows.reduce((t, r) => ({ pendapatan: t.pendapatan + r.pendapatan, beban: t.beban + r.beban, laba: t.laba + r.laba, kasMasuk: t.kasMasuk + r.kasMasuk, kasKeluar: t.kasKeluar + r.kasKeluar, jumlahTransaksi: t.jumlahTransaksi + r.jumlahTransaksi }), { pendapatan: 0, beban: 0, laba: 0, kasMasuk: 0, kasKeluar: 0, jumlahTransaksi: 0 }) }
}

export function parseNominal(v: any): number {
  if (typeof v === "number") return Math.round(v)
  const s = String(v ?? "").trim().replace(/rp\.?/gi, "").replace(/\s/g, "")
  if (!s) return NaN
  // 1.500.000 / 1.500.000,00 / 1500000
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : (/^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s)
  return Math.round(Number(normalized))
}
export function normalizeImportRow(raw: any, index: number, configured?: string | string[] | null) {
  const get = (...keys: string[]) => { for (const k of keys) { const found = Object.keys(raw || {}).find((x) => x.trim().toLowerCase() === k); if (found && raw[found] !== "") return raw[found] } return "" }
  const jenisRaw = String(get("jenis", "masuk/keluar", "tipe", "proofType")).trim().toUpperCase()
  const proofType = ["BKM", "MASUK", "IN"].includes(jenisRaw) ? "BKM" : ["BKK", "KELUAR", "OUT"].includes(jenisRaw) ? "BKK" : ""
  let date = get("tanggal", "date")
  if (typeof date === "number") date = new Date(Math.round((date - 25569) * 86400 * 1000)).toISOString().slice(0, 10)
  else if (date instanceof Date) date = date.toISOString().slice(0, 10)
  else {
    const s = String(date || "").trim()
    const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    date = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s.slice(0, 10)
  }
  const row = {
    row: index + 2, date: String(date || ""), proofType,
    description: String(get("uraian", "keterangan", "description")).trim(),
    payeeOrPayer: String(get("dari/kepada", "rekanan", "pihak", "payeeOrPayer")).trim(),
    amount: parseNominal(get("nominal", "jumlah", "amount")),
    cashAccount: String(get("kas/bank", "akun kas", "cashAccount") || "1.1.01.01").trim(),
    contraAccount: String(get("akun lawan", "akun", "contraAccount")).trim(),
    unitName: normalizeUnitName(String(get("unit", "unit usaha", "unitName") || ""), configured),
  }
  const errors: string[] = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || isNaN(Date.parse(row.date))) errors.push("tanggal tidak valid")
  if (!row.proofType) errors.push("jenis harus BKM/BKK atau Masuk/Keluar")
  if (!row.description) errors.push("uraian kosong")
  if (!row.payeeOrPayer) errors.push("dari/kepada kosong")
  if (!Number.isFinite(row.amount) || row.amount <= 0) errors.push("nominal harus > 0")
  if (!row.contraAccount) errors.push("akun lawan kosong")
  return { ...row, errors }
}
export function duplicateKey(r: { date: string; amount: number; payeeOrPayer: string }) {
  return `${String(r.date).slice(0, 10)}|${Math.round(Number(r.amount) || 0)}|${String(r.payeeOrPayer || "").trim().toLowerCase()}`
}
