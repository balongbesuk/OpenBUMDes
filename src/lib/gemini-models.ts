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

// Keluarga + versi model dari pola namanya, mis. gemini-3.8-flash ->
// { keluarga: "flash", versi: 3.8 }, gemini-omni-1.2-flash ->
// { keluarga: "omni-flash", versi: 1.2 }. Alias "-latest" keluarga
// sendiri agar tetap tampil di samping versi bernomor terbaru.
function keluargaModel(id: string): { keluarga: string; versi: number } {
  const m = id.toLowerCase().replace(/-\d{3}$/, "")
  if (m.endsWith("-latest")) return { keluarga: m.replace(/^gemini-/, ""), versi: 0 }
  const depan = m.match(/^gemini-(\d+(?:\.\d+)?)-(.+)$/)
  if (depan) return { keluarga: depan[2], versi: Number(depan[1]) }
  const tengah = m.match(/^gemini-(.+?)-(\d+(?:\.\d+)?)(-.+)?$/)
  if (tengah) return { keluarga: tengah[1] + (tengah[3] ?? ""), versi: Number(tengah[2]) }
  const nama = m.replace(/^gemini-/, "")
  // gemini-helium adalah alias kelas cepat terbaru; gemini-4-helium
  // duplikatnya, jadi nama polos helium/hydrogen menang atas bernomor.
  return { keluarga: nama, versi: nama === "helium" || nama === "hydrogen" ? 999 : 0 }
}

// Kelas bukan-cepat/mahal yang tidak relevan untuk scan nota; hanya
// tampil bila sedang dipakai. Nama kelas cepat baru yang belum dikenal
// tidak masuk daftar ini, jadi tetap tampil.
const KELUARGA_NON_CEPAT = new Set(["pro", "pro-latest", "neon", "carbon", "argon", "ultra"])

// Saring daftar Google jadi pilihan dropdown yang ramping: per keluarga
// hanya versi terbaru, kelas non-cepat disembunyikan. Model yang sedang
// dipakai selalu tampil (walau lama/non-cepat/sudah tidak ada di daftar
// Google) agar pengguna sadar dan pindah sendiri — tidak auto-switch.
export function saringModelDropdown(ids: string[], modelDipakai?: string) {
  const semua = urutkanModelGemini(ids)
  const terbaik = new Map<string, string>()
  for (const id of semua) {
    const { keluarga, versi } = keluargaModel(id)
    if (KELUARGA_NON_CEPAT.has(keluarga)) continue
    const kini = terbaik.get(keluarga)
    if (!kini || versi > keluargaModel(kini).versi) terbaik.set(keluarga, id)
  }
  const tampil = new Set(terbaik.values())
  const dipakai = modelDipakai?.replace(/^models\//, "")
  const dipakaiDisembunyikan = Boolean(dipakai && !tampil.has(dipakai))
  if (dipakai) tampil.add(dipakai)
  const models = semua.filter((id) => tampil.has(id))
  if (dipakai && !semua.includes(dipakai)) models.push(dipakai)
  return {
    models,
    jumlahDisembunyikan: semua.filter((id) => !tampil.has(id)).length,
    dipakaiDisembunyikan,
  }
}
