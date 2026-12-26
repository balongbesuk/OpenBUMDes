// Jadwal penyusutan garis lurus register aset tetap + rencana jurnal
// penyesuaian. Dipakai menu Aset Tetap dan Tutup Buku agar penyusutan
// benar-benar terposting ke jurnal (beban + akumulasi), bukan hanya
// tampil sebagai jadwal "pending" yang membuat SHU terlalu tinggi.

export interface DepreciableAsset {
  acquisitionDate: Date | string
  acquisitionCost: number
  salvageValue?: number | null
  usefulLifeYears: number
  deprAccountCode?: string | null
  expAccountCode?: string | null
}

// Akumulasi penyusutan menurut jadwal sampai akhir tahun target.
// Sama dengan hitungan register: bulan perolehan ikut dihitung,
// dibatasi nilai yang dapat disusutkan (harga - nilai sisa).
export function accumulatedDepreciation(asset: DepreciableAsset, targetYear: number): number {
  const acq = new Date(asset.acquisitionDate)
  const acqYear = acq.getUTCFullYear()
  if (targetYear < acqYear) return 0
  const acqMonth = acq.getUTCMonth() + 1
  const depreciable = Math.max(0, (Number(asset.acquisitionCost) || 0) - Math.max(0, Number(asset.salvageValue) || 0))
  const usefulYears = Math.max(1, Number(asset.usefulLifeYears) || 1)
  const monthly = depreciable / usefulYears / 12
  const monthsElapsed = (targetYear - acqYear) * 12 + (12 - acqMonth + 1)
  const activeMonths = Math.min(monthsElapsed, usefulYears * 12)
  return Math.min(depreciable, activeMonths * monthly)
}

export interface DepreciationLine {
  accountCode: string
  type: "DEBIT" | "CREDIT"
  amount: number
}

// Rencana jurnal penyusutan tahun target: jadwal akumulasi per akun
// akumulasi dikurangi yang sudah terposting di GL (saldo kredit bersih
// akun akumulasi, termasuk saldo awal). Hasilnya hanya selisih yang
// belum terposting, jadi menjalankan dua kali tidak menggandakan.
export function planDepreciationJournal(
  assets: DepreciableAsset[],
  targetYear: number,
  postedByDeprAccount: Record<string, number>
): { lines: DepreciationLine[]; total: number } {
  const scheduleByPair = new Map<string, { exp: string; depr: string; amount: number }>()
  for (const a of assets) {
    const amount = accumulatedDepreciation(a, targetYear)
    if (amount <= 0) continue
    const depr = (a.deprAccountCode || "1.3.07.02").trim()
    const exp = (a.expAccountCode || "6.1.05.01").trim()
    const key = `${exp}|${depr}`
    const cur = scheduleByPair.get(key) || { exp, depr, amount: 0 }
    cur.amount += amount
    scheduleByPair.set(key, cur)
  }
  // Alokasikan saldo GL yang sudah terposting per akun akumulasi ke
  // pasangan beban yang memakainya (proporsional sederhana: kurangi
  // pasangan pertama dulu; total per akun akumulasi tetap tepat).
  const remainingPosted = { ...postedByDeprAccount }
  const lines: DepreciationLine[] = []
  let total = 0
  for (const pair of scheduleByPair.values()) {
    const posted = Math.max(0, remainingPosted[pair.depr] || 0)
    const offset = Math.min(posted, pair.amount)
    remainingPosted[pair.depr] = posted - offset
    const due = Math.round(pair.amount - offset)
    if (due <= 0) continue
    lines.push({ accountCode: pair.exp, type: "DEBIT", amount: due })
    lines.push({ accountCode: pair.depr, type: "CREDIT", amount: due })
    total += due
  }
  return { lines, total }
}

export function depreciationProofNumber(year: number): string {
  return `JPENY/${year}/12/0001`
}
