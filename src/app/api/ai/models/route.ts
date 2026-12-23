import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { urutkanModelGemini } from "@/lib/gemini-models"

// Cek update model: hanya membaca daftar model Google (ListModels).
// Tidak mengubah pengaturan; mengganti model tetap keputusan admin.
export async function GET() {
  const session = await getUserSession()
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ success: false, error: "Hanya Administrator." }, { status: 403 })
  }
  const keySetting = await db.setting.findUnique({ where: { key: "gemini_api_key" } })
  const apiKey = keySetting?.value?.trim() || process.env.GEMINI_API_KEY
  const modelSetting = await db.setting.findUnique({ where: { key: "gemini_model" } })
  const currentModel = modelSetting?.value?.trim() || "gemini-3.5-flash"
  if (!apiKey) return NextResponse.json({ success: false, error: "API Key Gemini belum diisi." }, { status: 400 })
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw new Error(`Google menolak permintaan (HTTP ${res.status}).`)
    const json = await res.json()
    const models = urutkanModelGemini(
      (json.models ?? [])
        .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
        .map((m: any) => String(m.name ?? ""))
    )
    const latestModel = models[0] ?? null
    return NextResponse.json({
      success: true,
      currentModel,
      latestModel,
      updateAvailable: Boolean(latestModel && latestModel !== currentModel),
      currentAvailable: models.includes(currentModel),
      models: models.slice(0, 12),
      checkedAt: new Date().toISOString(),
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Gagal cek model." }, { status: 502 })
  }
}
