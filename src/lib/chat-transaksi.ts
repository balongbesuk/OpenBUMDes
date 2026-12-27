// Deteksi maksud transaksi dari chat satu form (Buku Kas & Jurnal).
// Gemini hanya membaca maksud; pencocokan anggota dan validasi di sini
// deterministik: nama ambigu / rincian kurang tidak pernah ditebak.

export type UspChatType =
  | "ANGSURAN"
  | "SIMPANAN_POKOK"
  | "SIMPANAN_WAJIB"
  | "SIMPANAN_SUKARELA"
  | "TARIK_SIMPANAN"
  | "PENCAIRAN_PINJAMAN"

export interface UspChatDraft {
  type: UspChatType | ""
  memberName: string
  memberId: string
  candidates: { id: string; memberNo: string; name: string }[]
  amount: number
  principalAmount: number
  interestAmount: number
  adminAmount: number
  savingsAmount: number
  missing: string[]
}

export function parseNominal(raw: string | number | undefined | null): number {
  if (raw === undefined || raw === null) return 0
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.round(raw) : 0
  const str = String(raw).trim().toLowerCase()
  const m = str.match(/^([\d.,]+)\s*(miliar|milyar|jt|juta|rb|ribu|k)?$/)
  if (!m) return 0
  const unit = m[2] || ""
  if (unit) {
    let num = parseFloat(m[1].replace(",", "."))
    if (unit.startsWith("m")) num *= 1e9
    else if (unit === "jt" || unit === "juta") num *= 1e6
    else num *= 1e3
    return Math.round(num)
  }
  return parseInt(m[1].replace(/\./g, "").replace(/,\d+$/, ""), 10) || 0
}

function extractAfter(lower: string, keywords: string[]): number {
  for (const kw of keywords) {
    const reg = new RegExp(
      kw + "\\s*(?:sebesar|sejumlah|rp\\.?)?\\s*([0-9]+(?:[.,][0-9]+)*(?:\\s*(?:miliar|milyar|jt|juta|rb|ribu|k))?)",
      "i"
    )
    const m = lower.match(reg)
    if (m) return parseNominal(m[1].trim())
  }
  return 0
}

function extractTotal(lower: string): number {
  const labelled = extractAfter(lower, ["total", "sebesar", "sejumlah"])
  if (labelled > 0) return labelled
  const m1 = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(miliar|milyar|jt|juta|rb|ribu|k)\b/)
  if (m1) return parseNominal(`${m1[1]} ${m1[2]}`)
  const m2 = lower.match(/\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b/)
  if (m2) return parseNominal(m2[0])
  const m3 = lower.match(/\b\d{4,12}\b/)
  return m3 ? parseInt(m3[0], 10) : 0
}

const norm = (s: string) =>
  (s || "")
    .toLowerCase()
    .replace(/^(pak|bpk|bapak|ibu|bu|sdr|sdri|mas|mbak)\.?\s+/i, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

export function matchMember(
  memberName: string,
  text: string,
  members: { id: string; memberNo: string; name: string }[]
): { memberId: string; candidates: { id: string; memberNo: string; name: string }[] } {
  const pick = (m: any) => ({ id: m.id, memberNo: m.memberNo, name: m.name })
  const name = norm(memberName)
  const lowerText = ` ${norm(text)} `

  // Nomor anggota persis di teks/nama = pasti.
  const byNo = members.filter(
    (m) => m.memberNo && (norm(memberName) === norm(m.memberNo) || lowerText.includes(` ${norm(m.memberNo)} `))
  )
  if (byNo.length === 1) return { memberId: byNo[0].id, candidates: [] }

  // Nama lengkap persis (dari Gemini atau tertulis utuh di teks) = pasti,
  // kecuali ada dua anggota bernama sama persis.
  const exact = members.filter(
    (m) => norm(m.name) && (norm(m.name) === name || lowerText.includes(` ${norm(m.name)} `))
  )
  if (exact.length === 1) return { memberId: exact[0].id, candidates: [] }
  if (exact.length > 1) return { memberId: "", candidates: exact.map(pick) }

  // Sebutan sebagian: kumpulkan calon, operator yang memilih.
  if (!name) return { memberId: "", candidates: [] }
  const parts = name.split(" ").filter((p) => p.length >= 3)
  const candidates = members.filter((m) => {
    const mn = norm(m.name)
    return mn.includes(name) || parts.some((p) => mn.split(" ").includes(p))
  })
  if (candidates.length === 1 && norm(candidates[0].name).startsWith(name) && name.includes(" ")) {
    return { memberId: candidates[0].id, candidates: [] }
  }
  return { memberId: "", candidates: candidates.slice(0, 8).map(pick) }
}

export function detectUspChat(
  text: string,
  parsed: any,
  members: { id: string; memberNo: string; name: string }[]
): UspChatDraft | null {
  const lower = (text || "").toLowerCase()
  const geminiType: string = parsed?.uspType && parsed.uspType !== "BUKAN_USP" ? parsed.uspType : ""
  const isUspText =
    /angsuran|cicilan|simpanan|tabungan|simpan pinjam|\busp\b|pinjaman|pinjam/.test(lower)
  const isUspGemini = parsed?.intent === "USP" || Boolean(geminiType)
  if (!isUspText && !isUspGemini) return null
  // "sewa gedung" dsb yang kebetulan menyebut tabungan unit lain tetap umum
  // bila tidak ada kata kunci mutasi anggota.
  if (!isUspGemini && !/angsuran|cicilan|simpanan|tabungan|pinjaman|pinjam|simpan pinjam|\busp\b/.test(lower)) return null

  let type: UspChatType | "" = ""
  if (/angsuran|cicilan|bayar pinjaman|pelunasan/.test(lower) || geminiType === "ANGSURAN") type = "ANGSURAN"
  else if (/(tarik|ambil|penarikan).*(simpanan|tabungan)|(simpanan|tabungan).*(tarik|ambil)/.test(lower) || geminiType === "TARIK_SIMPANAN")
    type = "TARIK_SIMPANAN"
  else if (/cair|penyaluran|pinjaman baru|pinjam baru|pinjamkan|beri pinjaman/.test(lower) || geminiType === "PENCAIRAN_PINJAMAN")
    type = "PENCAIRAN_PINJAMAN"
  else if (/simpanan pokok|tabungan pokok/.test(lower) || geminiType === "SIMPANAN_POKOK") type = "SIMPANAN_POKOK"
  else if (/simpanan sukarela|tabungan sukarela/.test(lower) || geminiType === "SIMPANAN_SUKARELA") type = "SIMPANAN_SUKARELA"
  else if (/simpanan wajib|tabungan wajib/.test(lower) || geminiType === "SIMPANAN_WAJIB") type = "SIMPANAN_WAJIB"
  else if (/setor|simpanan|tabungan/.test(lower)) type = "" // jenis simpanan belum disebut
  else if (/pinjam/.test(lower)) type = "" // pinjam: cair atau bayar belum jelas
  if (!type && !/simpanan|tabungan|pinjam/.test(lower) && !isUspGemini) return null

  const principalAmount = extractAfter(lower, ["angsuran pokok", "pokok pinjaman", "pokok"]) || Number(parsed?.principalAmount) || 0
  const interestAmount = extractAfter(lower, ["jasa bunga", "bunga pinjaman", "jasa pinjaman", "bunga", "jasa"]) || Number(parsed?.interestAmount) || 0
  const adminAmount = extractAfter(lower, ["biaya admin", "administrasi", "admin"]) || Number(parsed?.adminAmount) || 0
  const savingsAmount =
    extractAfter(lower, ["tabungan wajib", "simpanan wajib", "tabungan", "simpanan"]) || Number(parsed?.savingsAmount) || 0
  const componentSum = principalAmount + interestAmount + adminAmount + savingsAmount
  let amount = extractTotal(lower) || Number(parsed?.totalAmount) || 0
  if (type === "ANGSURAN" && componentSum > 0 && amount < componentSum) amount = componentSum

  const memberName = String(parsed?.memberName || parsed?.payeeOrPayer || "").trim()
  const { memberId, candidates } = matchMember(memberName, text, members)

  const draft: UspChatDraft = {
    type,
    memberName,
    memberId,
    candidates,
    amount,
    principalAmount,
    interestAmount,
    adminAmount,
    savingsAmount: type === "ANGSURAN" ? savingsAmount : 0,
    missing: []
  }
  draft.missing = uspMissing(draft)
  return draft
}

export function uspMissing(d: Omit<UspChatDraft, "missing">): string[] {
  const missing: string[] = []
  if (!d.type) missing.push("jenis mutasi (angsuran, setor/tarik simpanan, atau pinjaman baru)")
  if (!d.memberId) missing.push(d.candidates.length > 1 ? "anggota yang dimaksud (nama mirip beberapa orang)" : "anggota Simpan Pinjam")
  if (d.type === "ANGSURAN") {
    const sum = d.principalAmount + d.interestAmount + d.adminAmount + d.savingsAmount
    if (sum <= 0) missing.push("rincian angsuran (pokok/bunga/administrasi/tabungan wajib)")
    else if (d.amount > 0 && Math.abs(sum - d.amount) >= 0.01)
      missing.push(`rincian angsuran belum sama dengan total (rincian ${sum}, total ${d.amount})`)
  } else if (d.type && d.amount <= 0) {
    missing.push("nominal")
  }
  return missing
}

// Validasi pratinjau sebelum simpan: tanggal nyata & tidak di masa depan,
// nominal bulat positif, jurnal seimbang. Mengembalikan daftar galat.
export function validateChatPreview(p: any, today = new Date()): string[] {
  const errors: string[] = []
  const date = String(p?.date || "")
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) errors.push("tanggal transaksi belum valid (format YYYY-MM-DD)")
  else {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3])
      errors.push("tanggal transaksi tidak ada di kalender")
    else if (+m[1] < 2000) errors.push("tahun transaksi tidak wajar")
    else {
      const t = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
      if (d > t) errors.push("tanggal transaksi di masa depan, periksa lagi")
    }
  }
  if (!String(p?.description || "").trim()) errors.push("uraian transaksi kosong")
  const badAmount = (v: any) => !Number.isFinite(Number(v)) || Number(v) < 0 || !Number.isInteger(Number(v))
  if (p?.usp) {
    const u = p.usp
    for (const k of ["amount", "principalAmount", "interestAmount", "adminAmount", "savingsAmount", "tarikPokok", "tarikWajib", "tarikSukarela"])
      if (u[k] !== undefined && badAmount(u[k])) errors.push(`nominal ${k} harus bilangan bulat tidak negatif`)
    if (u.type === "TARIK_SIMPANAN") {
      const sum = (Number(u.tarikPokok) || 0) + (Number(u.tarikWajib) || 0) + (Number(u.tarikSukarela) || 0)
      if (sum > 0 && Number(u.amount) > 0 && sum !== Number(u.amount))
        errors.push("total tarik simpanan belum sama dengan jumlah rincian pokok/wajib/sukarela")
    }
  } else {
    const lines = Array.isArray(p?.lines) ? p.lines : []
    if (lines.length < 2) errors.push("baris jurnal kurang dari dua")
    if (lines.some((l: any) => badAmount(l.amount) || Number(l.amount) <= 0))
      errors.push("setiap nominal baris jurnal harus bilangan bulat lebih dari nol")
    const debit = lines.filter((l: any) => l.type === "DEBIT").reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0)
    const credit = lines.filter((l: any) => l.type === "CREDIT").reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0)
    if (debit <= 0 || debit !== credit) errors.push("jurnal belum seimbang")
  }
  return errors
}

// Peringatan duplikat: tanggal + nominal sama dan uraian/pihak mirip
// dengan transaksi yang sudah tercatat.
export function findDuplicateEntries(p: any, entries: any[]): any[] {
  const amount = p?.usp
    ? p.usp.type === "ANGSURAN"
      ? (Number(p.usp.principalAmount) || 0) + (Number(p.usp.interestAmount) || 0) + (Number(p.usp.adminAmount) || 0) + (Number(p.usp.savingsAmount) || 0)
      : Number(p.usp.amount) || 0
    : (p?.lines || []).filter((l: any) => l.type === "DEBIT").reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0)
  if (!p?.date || amount <= 0) return []
  const words = (s: string) => new Set(norm(s).split(" ").filter((w) => w.length >= 4))
  const mine = words(`${p.description || ""} ${p.payeeOrPayer || ""} ${p.usp?.memberName || ""}`)
  return (entries || []).filter((e: any) => {
    const eDate = String(e.date || "").slice(0, 10)
    const eAmount = (e.lines || []).filter((l: any) => l.type === "DEBIT").reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0)
    if (eDate !== p.date || eAmount !== amount) return false
    const theirs = words(`${e.description || ""} ${e.payeeOrPayer || ""}`)
    return [...mine].some((w) => theirs.has(w))
  }).slice(0, 3)
}
