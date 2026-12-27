import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { buildMemberWarnings } from "@/lib/cek-pembukuan"

// Peringatan piutang & simpanan anggota (baca saja).
export async function GET() {
  try {
    const session = await getUserSession()
    if (!session) return NextResponse.json({ success: false, error: "Akses ditolak. Silakan login terlebih dahulu." }, { status: 401 })
    const members = await db.loanMember.findMany({
      include: { transactions: { select: { type: true, date: true }, orderBy: { date: "desc" } } },
      orderBy: { name: "asc" },
    })
    return NextResponse.json({ success: true, data: buildMemberWarnings(members) })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
