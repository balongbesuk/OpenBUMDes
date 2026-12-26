import { planDepreciationJournal, depreciationProofNumber } from "./depreciation"

// Posting jurnal penyusutan tahun tertentu di dalam transaksi pemanggil.
// Idempoten: jurnal JPENY tahun itu yang lama dihapus dulu, lalu selisih
// jadwal vs GL dihitung ulang, jadi tutup buku ulang tidak menggandakan.
export async function postDepreciationJournal(tx: any, year: number, postedBy: string) {
  const proofNumber = depreciationProofNumber(year)
  await tx.journalEntry.deleteMany({ where: { proofNumber } })

  const assets = await tx.fixedAsset.findMany({
    where: { acquisitionDate: { lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) } },
    select: {
      acquisitionDate: true,
      acquisitionCost: true,
      salvageValue: true,
      usefulLifeYears: true,
      deprAccountCode: true,
      expAccountCode: true,
    },
  })
  if (!assets.length) return { proofNumber, total: 0, entryId: null as string | null }

  const deprCodes = [...new Set(assets.map((a: any) => (a.deprAccountCode || "1.3.07.02").trim()))]
  const postedLines = await tx.journalLine.findMany({
    where: {
      accountCode: { in: deprCodes },
      journalEntry: { date: { lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) } },
    },
    select: { accountCode: true, type: true, amount: true },
  })
  const postedByAccount: Record<string, number> = {}
  for (const l of postedLines) {
    postedByAccount[l.accountCode] = (postedByAccount[l.accountCode] || 0) + (l.type === "CREDIT" ? l.amount : -l.amount)
  }

  const plan = planDepreciationJournal(assets, year, postedByAccount)
  if (plan.total <= 0 || !plan.lines.length) return { proofNumber, total: 0, entryId: null as string | null }

  for (const code of [...new Set(plan.lines.map((l) => l.accountCode))]) {
    const isAccum = code.startsWith("1.3.07") || code.startsWith("1.3.08")
    await tx.ledgerAccount.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name: isAccum ? "Akumulasi Penyusutan Aset Tetap" : "Beban Penyusutan Aset Tetap",
        type: isAccum ? "ASSET" : "EXPENSE",
        normal: isAccum ? "Kredit" : "Debit",
      },
    })
  }

  const entry = await tx.journalEntry.create({
    data: {
      proofNumber,
      proofType: "MEMORIAL",
      date: new Date(Date.UTC(year, 11, 31, 12, 0, 0)),
      description: `Jurnal penyesuaian penyusutan aset tetap tahun ${year}`,
      payeeOrPayer: "Sistem Akuntansi BUMDes",
      unitName: "Umum",
      note: `Penyusutan garis lurus register aset tetap diposting oleh ${postedBy}.`,
      verificationStatus: "VERIFIED",
      lines: { create: plan.lines },
    },
  })
  return { proofNumber, total: plan.total, entryId: entry.id as string | null }
}
