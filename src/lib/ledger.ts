import { normalizeUnitName, parseBusinessUnits } from "./operasional"
export const USP_STANDARD_ACCOUNTS = [
  { code: "1.1.01.01", name: "Kas Tunai", type: "ASSET", normal: "Debit" },
  { code: "1.1.02.01", name: "Piutang Pinjaman Masyarakat", type: "ASSET", normal: "Debit" },
  { code: "1.1.02.02", name: "Piutang Pinjaman Poktan/Kelompok", type: "ASSET", normal: "Debit" },
  { code: "2.1.01.01", name: "Simpanan Pokok Anggota", type: "LIABILITY", normal: "Kredit" },
  { code: "2.1.01.02", name: "Simpanan Wajib Anggota", type: "LIABILITY", normal: "Kredit" },
  { code: "2.1.01.03", name: "Simpanan Sukarela Anggota", type: "LIABILITY", normal: "Kredit" },
  { code: "3.1.01.01", name: "Penyertaan Modal Desa", type: "EQUITY", normal: "Kredit" },
  { code: "4.1.08.01", name: "Pendapatan Bunga Simpan Pinjam Masyarakat", type: "REVENUE", normal: "Kredit" },
  { code: "4.1.08.02", name: "Pendapatan Administrasi Simpan Pinjam", type: "REVENUE", normal: "Kredit" },
  { code: "4.1.08.03", name: "Pendapatan Bunga Simpan Pinjam Poktan/Kelompok", type: "REVENUE", normal: "Kredit" }
]

// Nama kanonis akun yang dipakai aplikasi. Master COA instalasi lama bisa
// menyimpan nama lain untuk kode yang sama (mis. 1.1.02.01 "Deposito",
// 2.1.01.01 "Utang Usaha") padahal jurnalnya piutang/simpanan anggota;
// laporan wajib menampilkan nama sesuai pemakaian agar tidak terbaca bank.
export const CANONICAL_ACCOUNT_NAMES: Record<string, string> = {
  ...Object.fromEntries(USP_STANDARD_ACCOUNTS.map((a) => [a.code, a.name])),
  // Akun standar lain yang namanya di master lama sering tertukar:
  // 1.1.03.01 pernah berlabel "Cadangan Piutang" padahal isinya piutang
  // usaha debit, 1.1.04.01 adalah penyisihan (kontra, kredit) bukan
  // persediaan, dan 2.1.05.01 utang pihak ketiga jangka pendek, bukan
  // simpanan anggota maupun utang jangka panjang.
  "1.1.03.01": "Piutang Usaha",
  "1.1.03.02": "Piutang kepada Pegawai",
  "1.1.03.99": "Piutang Lainnya",
  "1.1.04.01": "Penyisihan Piutang Usaha Tak Tertagih",
  "1.1.04.02": "Penyisihan Piutang kepada Pegawai Tak Tertagih",
  "1.1.04.99": "Penyisihan Piutang Lainnya Tak Tertagih",
  "2.1.05.01": "Utang kepada Pihak Ketiga Jk. Pendek",
  "2.1.05.99": "Utang kepada Pihak Ketiga Jk. Pendek Lainnya",
  "2.1.09.99": "Utang Jangka Pendek Lainnya",
  "2.2.01.01": "Utang ke Bank"
}
export function canonicalAccountName(code: string, fallback?: string | null): string {
  return CANONICAL_ACCOUNT_NAMES[code] || fallback || `Akun ${code}`
}

export function getFiscalYearMonth(date: Date): { year: number; month: string } {
  return {
    year: date.getUTCFullYear(),
    month: String(date.getUTCMonth() + 1).padStart(2, "0")
  }
}

export function nextAssetCode(year: number, existingCodes: string[]): string {
  const prefix = `AST-${year}-`
  let maxSeq = 0
  for (const code of existingCodes) {
    if (code.startsWith(prefix)) {
      const seq = parseInt(code.slice(prefix.length), 10)
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`
}

export function calculateInventoryValuation(item: {
  initialQty: number
  initialCost: number
  movements: {
    date: Date | string
    createdAt?: Date | string
    type: string
    qty: number
    costPerUnit?: number | null
    totalCost?: number | null
    referenceProof?: string | null
  }[]
}) {
  let qty = item.initialQty
  let totalCost = item.initialQty * item.initialCost

  const sortedMovements = [...item.movements].sort((a, b) => {
    const dDiff = new Date(a.date).getTime() - new Date(b.date).getTime()
    if (dDiff !== 0) return dDiff
    return (a.createdAt ? new Date(a.createdAt).getTime() : 0) - (b.createdAt ? new Date(b.createdAt).getTime() : 0)
  })

  for (const m of sortedMovements) {
    // Lewati mutasi pencatatan saldo awal agar initialQty tidak terhitung ganda (2x)
    if (m.referenceProof === "SALDO-AWAL") continue
    const mType = String(m.type || "").toUpperCase()
    if (mType === "IN") {
      qty += m.qty
      totalCost += m.totalCost || m.qty * (m.costPerUnit || item.initialCost)
    } else if (mType === "OUT") {
      const avgCost = qty > 0 ? totalCost / qty : item.initialCost
      qty -= m.qty
      totalCost -= m.qty * avgCost
    } else if (mType === "ADJUST") {
      qty = m.qty
      totalCost = m.qty * (m.costPerUnit || item.initialCost)
    }
  }

  const finalQty = Math.max(0, qty)
  const avgCostPerUnit = finalQty > 0 ? Math.max(0, totalCost / finalQty) : item.initialCost
  return {
    currentQty: finalQty,
    avgCostPerUnit,
    totalValue: finalQty * avgCostPerUnit
  }
}

export function validateSavingsWithdrawal(
  balances: { simpananPokok: number; simpananWajib: number; simpananSukarela: number },
  amount: number,
  tarikPokok: number = 0,
  tarikWajib: number = 0,
  tarikSukarela: number = 0
) {
  const parts = [amount, tarikPokok, tarikWajib, tarikSukarela].map((v) => Number(v) || 0)
  if (parts.some((v) => !Number.isFinite(v) || v < 0)) {
    throw new Error("Komponen penarikan simpanan tidak boleh negatif.")
  }
  let [total, pokok, wajib, sukarela] = parts
  // Cara lama (chat/form lama): nominal saja = tarik sukarela.
  if (pokok + wajib + sukarela <= 0) sukarela = total
  const sum = pokok + wajib + sukarela
  if (sum <= 0) throw new Error("Nominal penarikan simpanan harus lebih dari 0.")
  if (total > 0 && Math.abs(total - sum) >= 0.01) {
    throw new Error("Total penarikan tidak sama dengan jumlah simpanan pokok + wajib + sukarela yang ditarik.")
  }
  total = sum
  const checks: [string, number, number][] = [
    ["pokok", pokok, balances.simpananPokok || 0],
    ["wajib", wajib, balances.simpananWajib || 0],
    ["sukarela", sukarela, balances.simpananSukarela || 0]
  ]
  for (const [label, tarik, saldo] of checks) {
    if (tarik > saldo + 0.01) {
      throw new Error(`Saldo simpanan ${label} tidak mencukupi (Tersedia: Rp ${saldo.toLocaleString("id-ID")})`)
    }
  }
  return { total, pokok, wajib, sukarela }
}

export function validateLoanInstallment(
  sisaPinjaman: number,
  amount: number,
  principalAmount: number,
  interestAmount: number,
  adminAmount: number = 0,
  savingsAmount: number = 0
) {
  const parts = [amount, principalAmount, interestAmount, adminAmount, savingsAmount].map((v) => Number(v) || 0)
  if (parts.some((v) => !Number.isFinite(v) || v < 0)) {
    throw new Error("Komponen angsuran tidak boleh negatif.")
  }
  const [numAmount, numPrincipal, numInterest, numAdmin, numSavings] = parts
  const hasSplit = numPrincipal > 0 || numInterest > 0 || numAdmin > 0 || numSavings > 0
  const actualPrincipal = hasSplit ? numPrincipal : numAmount
  const totalCash = hasSplit ? numPrincipal + numInterest + numAdmin + numSavings : numAmount
  if (hasSplit && numAmount > 0 && Math.abs(numAmount - totalCash) >= 0.01) {
    throw new Error("Total angsuran tidak sama dengan jumlah pokok + bunga + administrasi + tabungan wajib.")
  }

  if (totalCash <= 0) {
    throw new Error("Nominal angsuran harus lebih dari 0.")
  }
  if (actualPrincipal > sisaPinjaman + 0.01) {
    throw new Error(
      `Pokok angsuran (Rp ${actualPrincipal.toLocaleString("id-ID")}) melebihi sisa pinjaman anggota (Rp ${sisaPinjaman.toLocaleString("id-ID")}).`
    )
  }

  const newSisa = Math.max(0, sisaPinjaman - actualPrincipal)
  return {
    actualPrincipal,
    numInterest,
    numAdmin,
    numSavings,
    totalCash,
    newSisa,
    newStatus: newSisa <= 0.01 ? "LUNAS" : "BERJALAN"
  }
}

export async function postJournalEntry(
  date: Date,
  proofType: "BKM" | "BKK" | "MEMORIAL",
  description: string,
  payeeOrPayer: string,
  lines: { accountCode: string; type: "DEBIT" | "CREDIT"; amount: number; cashFlowGroup?: string | null }[],
  unitName?: string | null,
  note?: string | null,
  attachmentUrl?: string | null,
  customProofNumber?: string | null
) {
  let debitTotal = 0
  let creditTotal = 0

  for (const line of lines) {
    if (line.type === "DEBIT") debitTotal += line.amount
    else creditTotal += line.amount
  }

  if (Math.abs(debitTotal - creditTotal) > 0.01) {
    throw new Error(`Jurnal tidak balance (Debit: ${debitTotal}, Kredit: ${creditTotal})`)
  }

  const { db } = await import("./db")

  let attempt = 0
  while (attempt < 3) {
    try {
      return await db.$transaction(async (tx) => {
        let proofNumber = customProofNumber
        if (!proofNumber) {
          const { year, month } = getFiscalYearMonth(date)
          const prefix = `${proofType}/${year}/${month}/`

          const [matching, matchingLoans] = await Promise.all([
            tx.journalEntry.findMany({
              where: { proofNumber: { startsWith: prefix } },
              select: { proofNumber: true }
            }),
            tx.loanTransaction.findMany({
              where: { proofNumber: { startsWith: prefix } },
              select: { proofNumber: true }
            })
          ])

          let maxSeq = 0
          for (const m of [...matching, ...matchingLoans]) {
            if (!m.proofNumber) continue
            const parts = m.proofNumber.split("/")
            const seq = parseInt(parts[parts.length - 1], 10)
            if (!isNaN(seq) && seq > maxSeq) {
              maxSeq = seq
            }
          }
          proofNumber = `${prefix}${String(maxSeq + 1).padStart(4, "0")}`
        }

        const unitSetting = await tx.setting.findUnique({ where: { key: "business_units" } })
        const entry = await tx.journalEntry.create({
          data: {
            proofNumber: proofNumber!,
            proofType,
            date,
            description,
            payeeOrPayer,
            unitName: normalizeUnitName(unitName, parseBusinessUnits(unitSetting?.value)),
            note: note || null,
            attachmentUrl: attachmentUrl || null,
            verificationStatus: attachmentUrl ? "SIGNED_UPLOADED" : "DRAFT"
          }
        })

        await tx.journalLine.createMany({
          data: lines.map((line) => ({
            journalEntryId: entry.id,
            accountCode: line.accountCode,
            type: line.type,
            amount: line.amount,
            cashFlowGroup: line.cashFlowGroup || null
          }))
        })

        const createdLines = await tx.journalLine.findMany({
          where: { journalEntryId: entry.id }
        })

        return { entry, lines: createdLines }
      })
    } catch (err: any) {
      if (!customProofNumber && err?.code === "P2002" && attempt < 2) {
        attempt++
        await new Promise((r) => setTimeout(r, 50 * attempt))
        continue
      }
      throw err
    }
  }
  throw new Error("Gagal menyimpan transaksi jurnal.")
}
