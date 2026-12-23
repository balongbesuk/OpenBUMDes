// Peringkat model Gemini kelas cepat untuk nota/transaksi.
// Daftar model selalu diambil dari API Google; nama di sini hanya
// untuk mengurutkan, bukan mengunci pilihan (model baru tetap tampil).
export function skorModelGemini(id: string): number {
  const m = id.toLowerCase().replace(/^models\//, "")
  if (!m.startsWith("gemini")) return -1
  if (/tts|embedding|image|audio|live|veo|lyria|decision|computer-use|robotics/.test(m)) return -1
  if (m.includes("preview") || m.includes("-exp")) return -1
  const v = m.match(/gemini-(\d+)(?:\.(\d+))?/)
  const versi = v ? Number(v[1]) * 10 + Number(v[2] ?? 0) : 0
  if (m === "gemini-helium") return 1000
  if (m.includes("hydrogen")) return 990
  if (m.includes("flash-lite")) return 700 + versi
  if (m.includes("flash")) return 800 + versi
  if (m.includes("neon")) return 600
  if (m.includes("carbon")) return 500
  if (m.includes("pro")) return 400 + versi
  return versi
}

export function urutkanModelGemini(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.replace(/^models\//, "")))]
    .filter((id) => skorModelGemini(id) >= 0)
    .sort((a, b) => skorModelGemini(b) - skorModelGemini(a) || a.localeCompare(b))
}
