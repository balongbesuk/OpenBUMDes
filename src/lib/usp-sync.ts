// Sinkronisasi jurnal <-> kartu anggota Simpan Pinjam.
// Satu sumber kebenaran: baris jurnal. Posting menambah saldo anggota,
// hapus jurnal membalik persis baris yang sama, jadi GL dan kartu anggota
// tidak bisa selisih permanen.

export const USP_SAVINGS_ACCOUNTS: Record<string, "simpananPokok" | "simpananWajib" | "simpananSukarela"> = {
  "2.1.01.01": "simpananPokok",
  "2.1.01.02": "simpananWajib",
  "2.1.01.03": "simpananSukarela",
}

export const USP_RECEIVABLE_ACCOUNTS = ["1.1.02.01", "1.1.02.02"]

export function isUspBalanceAccount(code: string): boolean {
  const c = String(code || "").trim()
  return c in USP_SAVINGS_ACCOUNTS || USP_RECEIVABLE_ACCOUNTS.includes(c)
}

// Akun yang tidak boleh diposting lewat jalur tanpa sinkronisasi kartu
// anggota/register aset (impor Excel/CSV, persetujuan coretan).
export function restrictedImportAccount(code: string): string | null {
  const c = String(code || "").trim()
  if (isUspBalanceAccount(c)) return "akun Simpan Pinjam"
  if (c.startsWith("1.3.")) return "akun aset tetap/akumulasi penyusutan"
  return null
}

export interface MemberDeltas {
  simpananPokok: number
  simpananWajib: number
  simpananSukarela: number
  sisaPinjaman: number
  totalPinjaman: number
}

// Perubahan saldo anggota akibat satu jurnal (tanda posting).
// Simpanan: kredit = setor (+), debit = tarik (-).
// Piutang: debit = pencairan (sisa & total +), kredit = angsuran pokok (sisa -).
export function memberDeltasFromLines(lines: { accountCode: string; type: string; amount: number }[]): MemberDeltas {
  const d: MemberDeltas = { simpananPokok: 0, simpananWajib: 0, simpananSukarela: 0, sisaPinjaman: 0, totalPinjaman: 0 }
  for (const l of lines || []) {
    const code = String(l.accountCode || "").trim()
    const amt = Number(l.amount) || 0
    const field = USP_SAVINGS_ACCOUNTS[code]
    if (field) {
      d[field] += l.type === "CREDIT" ? amt : -amt
    } else if (USP_RECEIVABLE_ACCOUNTS.includes(code)) {
      if (l.type === "DEBIT") {
        d.sisaPinjaman += amt
        d.totalPinjaman += amt
      } else {
        d.sisaPinjaman -= amt
      }
    }
  }
  return d
}

export function negateDeltas(d: MemberDeltas): MemberDeltas {
  return {
    simpananPokok: -d.simpananPokok,
    simpananWajib: -d.simpananWajib,
    simpananSukarela: -d.simpananSukarela,
    sisaPinjaman: -d.sisaPinjaman,
    totalPinjaman: -d.totalPinjaman,
  }
}

export function hasMemberDeltas(d: MemberDeltas): boolean {
  return Object.values(d).some((v) => Math.abs(v) > 0.001)
}
