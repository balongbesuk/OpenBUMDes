import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { buildBookCheck } from "@/lib/cek-pembukuan"
import { canonicalAccountName } from "@/lib/ledger"

// Cek pembukuan otomatis sebelum tutup buku (baca saja, tidak mengubah data).
export async function GET(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const year = parseInt(new URL(request.url).searchParams.get("year") || String(new Date().getUTCFullYear()), 10)
    const [entries, members, assets, accounts] = await Promise.all([
      db.journalEntry.findMany({
        where: { date: { lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)) } },
        include: { lines: true },
        orderBy: { date: "asc" },
      }),
      db.loanMember.findMany(),
      db.fixedAsset.findMany(),
      db.ledgerAccount.findMany(),
    ])
    const accountNames = Object.fromEntries(accounts.map((a) => [a.code, canonicalAccountName(a.code, a.name)]))
    return NextResponse.json({ success: true, data: buildBookCheck({ year, entries, members, assets, accountNames }) })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
