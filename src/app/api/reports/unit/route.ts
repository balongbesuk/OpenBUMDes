import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { aggregateUnitReport, parseBusinessUnits } from "@/lib/operasional"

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
    return NextResponse.json({ success: true, data: { year, units, ...aggregateUnitReport(entries, units) } })
  } catch (e: any) { return NextResponse.json({ success: false, error: e.message }, { status: 500 }) }
}
