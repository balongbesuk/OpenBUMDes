import { GoogleGenAI, Type } from "@google/genai"
import { db } from "./db"
import { calculateFinancialReports } from "./reports"
import { detectUspChat } from "./chat-transaksi"

/**
 * Smart Rule-Based NLP Parser untuk Transaksi BUMDes (Kepmendes 136/2022)
 * Bekerja 100% Offline, hemat kuota token, 0ms latency, tanpa butuh API Key.
 */
// Pengadaan meubelair adalah kas keluar investasi (debit aset), bukan
// pendapatan — kata "pengadaan kursi/meja" saja cukup, tanpa kata "beli".
export function isFurnitureProcurement(lower: string) {
  return /(pengadaan|pembelian|beli)/.test(lower) &&
    /(kursi|meja|lemari|rak buku|meubelair|furniture|furnitur)/.test(lower)
}

// Perbaikan/pemeliharaan adalah kas keluar beban, kata tempat (lapak/kios/
// gedung/rest area) hanya menunjukkan unit — bukan pendapatan sewa.
export function isMaintenanceExpense(lower: string) {
  return /(perbaikan|pemeliharaan|maintenance|renovasi|servis)/.test(lower) &&
    !/(terima|penerimaan|setoran|dibayar penyewa)/.test(lower)
}

export function unitFromText(lower: string) {
  if (lower.includes("rest area")) return "Rest Area"
  if (lower.includes("lapak")) return "Lapak"
  if (lower.includes("gedung")) return "Gedung"
  return "Kantor Umum / Sekretariat"
}

export function parseTransactionOffline(userText: string, accounts: any[] = []) {
  const text = userText.trim()
  const lower = text.toLowerCase()

  // 1. Ekstraksi Nominal Uang secara aman (Linear O(N) regex tanpa backtracking)
  let totalAmount = 0
  const m1 = lower.match(/\b(\d+(?:[.,]\d+)?)\s*(miliar|milyar|jt|juta|rb|ribu|k)\b/)
  if (m1) {
    let val = parseFloat(m1[1].replace(",", "."))
    const unit = m1[2].toLowerCase()
    if (unit.startsWith("m")) val *= 1000000000
    else if (unit === "jt" || unit === "juta") val *= 1000000
    else if (unit === "rb" || unit === "ribu" || unit === "k") val *= 1000
    totalAmount = Math.round(val)
  } else {
    const m2 = lower.match(/\b\d{1,3}(?:\.\d{3})+(?:,\d+)?\b/)
    if (m2) {
      totalAmount = parseInt(m2[0].replace(/\./g, ""), 10)
    } else {
      const m3 = lower.match(/\b\d{4,12}\b/)
      if (m3) totalAmount = parseInt(m3[0], 10)
    }
  }

  // 2. Deteksi Jenis Bukti (BKM: Kas Masuk vs BKK: Kas Keluar)
  const isBKMKeywords = [
    "terima", "penerimaan", "pemasukan", "dapat", "masuk", "setoran",
    "modal", "penjualan", "hasil", "retribusi", "bagi hasil", "laba"
  ]
  const isBKKKeywords = [
    "beli", "pembelian", "pengadaan", "bayar", "pembayaran", "keluar", "pengeluaran",
    "ongkos", "biaya", "beban", "honor", "gaji", "servis", "perbaikan",
    "listrik", "wifi", "internet", "air", "pdam", "atk", "konsumsi",
    "snack", "pajak", "sewa perlengkapan"
  ]

  let bkmScore = isBKMKeywords.filter(k => lower.includes(k)).length
  let bkkScore = isBKKKeywords.filter(k => lower.includes(k)).length
  let proofType = bkmScore >= bkkScore ? "BKM" : "BKK"

  // Kasus Khusus: Setor PADes / Bagi Hasil SHU ke Desa adalah KAS KELUAR (BKK) bagi BUMDes
  const isPADesPayout = lower.includes("pad") || lower.includes("pades") || lower.includes("bagi shu") || lower.includes("pembagian shu")

  if (isPADesPayout || lower.includes("beli") || lower.includes("pengadaan") || lower.includes("bayar") || lower.includes("beban")) {
    proofType = "BKK"
  } else if (lower.includes("terima") || lower.includes("pemasukan") || lower.includes("setoran")) {
    proofType = "BKM"
  }

  // 3. Ekstraksi Pihak (Penyetor / Penerima / Toko / Warga) tanpa ReDoS (Linear token scan)
  let payeeOrPayer = proofType === "BKM" ? "Masyarakat / Pelanggan" : "Pihak Ketiga"
  if (isPADesPayout) {
    payeeOrPayer = "Pemerintah Desa"
  } else {
    const partyKeywords = ["dari ", "kepada ", "ke ", "oleh ", "pihak "]
    for (const kw of partyKeywords) {
      const idx = lower.indexOf(kw)
      if (idx !== -1) {
        const afterKeyword = text.slice(idx + kw.length).trim()
        const stopKeywords = [" sebesar", " sejumlah", " rp", " tunai", " melalui", " untuk", " per ", " bulan", " total", " dengan rincian", " rincian"]
        let cutIndex = afterKeyword.length
        for (const sk of stopKeywords) {
          const sIdx = afterKeyword.toLowerCase().indexOf(sk)
          if (sIdx !== -1 && sIdx < cutIndex) {
            cutIndex = sIdx
          }
        }
        const candidate = afterKeyword.slice(0, cutIndex).replace(/^[^\w]+|[^\w]+$/g, "").trim()
        if (candidate.length > 1 && candidate.length <= 50) {
          payeeOrPayer = candidate
          break
        }
      }
    }
  }

  // 4. Deteksi Akun Kas & Akun Lawan Standar Kepmendes 136
  let cashAccount = "1.1.01.01" // Kas Tunai BUMDes
  if (lower.includes("bank") && (lower.includes("transfer") || lower.includes("rekening"))) {
    // Cari akun bank di daftar akun jika ada
    const bankAcc = accounts.find(a => a.code.startsWith("1.1.01") && a.code !== "1.1.01.01")
    cashAccount = bankAcc ? bankAcc.code : "1.1.01.02"
  }

  // Deteksi Transaksi Unit Simpan Pinjam (USP)
  const isUSP = lower.includes("pinjam") || lower.includes("angsuran") || lower.includes("simpanan") || lower.includes("usp")
  const isCairPinjaman = isUSP && (lower.includes("cair") || (lower.includes("pinjam") && (lower.includes("ke ") || lower.includes("kepada ") || lower.includes("penyaluran"))))

  let targetAccount = proofType === "BKM" ? "4.1.05.99" : "6.1.02.99"
  let cashFlowGroup = "Aktivitas Operasi"
  let unitName = "Kantor Umum / Sekretariat"

  if (isUSP) {
    unitName = "Unit Simpan Pinjam (USP)"
    const isKelompok = lower.includes("kelompok") || lower.includes("poktan") || lower.includes("gapoktan")
    const piutangCode = isKelompok ? "1.1.02.02" : "1.1.02.01"

    if (isCairPinjaman) {
      proofType = "BKK"
      targetAccount = piutangCode
    } else {
      proofType = "BKM"
      const parseIndoNominal = (raw: string | number) => {
        if (!raw) return 0
        let str = String(raw).trim().toLowerCase()
        const mSuffix = str.match(/^([\d.,]+)\s*(miliar|milyar|jt|juta|rb|ribu|k)$/i)
        if (mSuffix) {
          let num = parseFloat(mSuffix[1].replace(",", "."))
          const u = mSuffix[2].toLowerCase()
          if (u.startsWith("m")) num *= 1e9
          else if (u === "jt" || u === "juta") num *= 1e6
          else if (u === "rb" || u === "ribu" || u === "k") num *= 1e3
          return Math.round(num)
        }
        if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(str)) {
          return parseInt(str.replace(/\./g, ""), 10)
        }
        if (/^\d+$/.test(str)) {
          return parseInt(str, 10)
        }
        return Math.round(parseFloat(str.replace(/\./g, "").replace(",", ".")) || 0)
      }

      const extractAmount = (text: string, keywords: string[]) => {
        for (const kw of keywords) {
          const reg = new RegExp(kw + "\\s*(?:sebesar|sejumlah|rp\\.?)?\\s*([0-9]+(?:[.,][0-9]+)*(?:\\s*(?:miliar|milyar|jt|juta|rb|ribu|k))?)", "i")
          const m = text.match(reg)
          if (m) return parseIndoNominal(m[1].trim())
        }
        return 0
      }

      const pokokAmt = extractAmount(lower, ["pokok pinjaman", "angsuran pokok", "pokok", "pinjaman"])
      const simpananAmt = extractAmount(lower, ["simpanan wajib", "simpanan sukarela", "simpanan"])
      const bungaAmt = extractAmount(lower, ["jasa bunga", "bunga pinjaman", "jasa pinjaman", "bunga", "jasa"])
      const adminAmt = extractAmount(lower, ["biaya admin", "administrasi", "admin"])

      const subSum = pokokAmt + simpananAmt + bungaAmt + adminAmt
      if (subSum > 0) {
        if (totalAmount < subSum || totalAmount === 0) {
          totalAmount = subSum
        }

        const lines = [
          { accountCode: cashAccount, type: "DEBIT", amount: totalAmount }
        ]
        if (pokokAmt > 0) {
          lines.push({ accountCode: piutangCode, type: "CREDIT", amount: pokokAmt })
        }
        if (simpananAmt > 0) {
          const simpCode = lower.includes("sukarela") ? "2.1.01.03" : "2.1.01.02"
          lines.push({ accountCode: simpCode, type: "CREDIT", amount: simpananAmt })
        }
        if (bungaAmt > 0) {
          lines.push({ accountCode: isKelompok ? "4.1.08.03" : "4.1.08.01", type: "CREDIT", amount: bungaAmt })
        }
        if (adminAmt > 0) {
          lines.push({ accountCode: "4.1.08.02", type: "CREDIT", amount: adminAmt })
        }

        let description = text
          .replace(/\b(?:sebesar|sejumlah|rp\.?)\b\s*[\d.,]+/gi, "")
          .replace(/\b\d+(?:[.,]\d+)?\s*(?:miliar|milyar|jt|juta|rb|ribu|k)\b/gi, "")
          .replace(/\b\d{4,12}\b/g, "")
          .replace(/\s{2,}/g, " ")
          .trim()
        if (description) {
          description = description.charAt(0).toUpperCase() + description.slice(1)
        } else {
          description = `Penerimaan angsuran simpan pinjam dari ${payeeOrPayer}`
        }

        return {
          proofType: "BKM",
          description,
          payeeOrPayer,
          unitName,
          totalAmount,
          cashAccount,
          targetAccount: piutangCode,
          cashFlowGroup: "Aktivitas Operasi",
          lines,
          engine: "OFFLINE_RULES"
        }
      }

      targetAccount = piutangCode
    }
  } else if (isPADesPayout) {
    // Penyerahan bagian laba / PADes ke Kas Desa (Akun Ekuitas / Saldo Laba Ditahan)
    const padesAcc = accounts.find(a => a.code === "3.3.01.01" || a.code.startsWith("3.3") || a.name.toLowerCase().includes("laba"))
    targetAccount = padesAcc ? padesAcc.code : "3.3.01.01"
    cashFlowGroup = "Aktivitas Pendanaan"
    unitName = "Pemerintah Desa"
  } else if (isFurnitureProcurement(lower)) {
    // Rekomendasi akun pengadaan kursi/meja: aset Meubelair, bukan pendapatan/beban
    proofType = "BKK"
    targetAccount = "1.3.04.01"
    cashFlowGroup = "Aktivitas Investasi"
    unitName = unitFromText(lower)
  } else if (isMaintenanceExpense(lower)) {
    proofType = "BKK"
    targetAccount = "6.1.03.01" // Beban Pemeliharaan dan Perbaikan
    unitName = unitFromText(lower)
  } else if (lower.includes("wisata") || lower.includes("pantai") || lower.includes("curug") || lower.includes("homestay") || lower.includes("tiket")) {
    targetAccount = "4.1.03.01"
    unitName = "Unit Wisata & Rekreasi"
  } else if (lower.includes("air") || lower.includes("pamdes") || lower.includes("hippam") || lower.includes("meteran air")) {
    targetAccount = "4.1.03.01"
    unitName = "Unit Air Bersih (PAMDes)"
  } else if (lower.includes("sampah") || lower.includes("kebersihan") || lower.includes("tps")) {
    targetAccount = "4.1.03.01"
    unitName = "Unit Pengelolaan Sampah"
  } else if (lower.includes("sewa") || lower.includes("gedung") || lower.includes("kios") || lower.includes("lapak") || lower.includes("tenda") || lower.includes("sound")) {
    targetAccount = lower.includes("gedung") ? "4.1.04.03" : lower.includes("outbound") ? "4.1.04.01" : "4.1.04.02"
    unitName = "Unit Persewaan & Properti"
  } else if (lower.includes("jual") || lower.includes("dagang") || lower.includes("toko") || lower.includes("sembako") || lower.includes("minimarket") || lower.includes("mart")) {
    targetAccount = proofType === "BKM" ? "4.1.01.01" : "5.1.01.01"
    unitName = "Unit Perdagangan & Toko Desa"
  } else if (lower.includes("gabah") || lower.includes("pupuk") || lower.includes("bibit") || lower.includes("poktan") || lower.includes("gapoktan") || lower.includes("pertanian")) {
    targetAccount = proofType === "BKM" ? "4.1.01.01" : "5.1.01.01"
    unitName = "Unit Pertanian & Kemitraan"
  } else if (lower.includes("ikan") || lower.includes("nelayan") || lower.includes("tambak") || lower.includes("pakan ikan")) {
    targetAccount = proofType === "BKM" ? "4.1.01.01" : "5.1.01.01"
    unitName = "Unit Perikanan & Kelautan"
  } else if (lower.includes("modal") || lower.includes("apbdes")) {
    targetAccount = "3.1.01.01" // Penyertaan Modal Desa
    cashFlowGroup = "Aktivitas Pendanaan"
    unitName = "Pemerintah Desa"
  } else if (lower.includes("konsumsi") || lower.includes("makan") || lower.includes("snack") || lower.includes("rapat") || lower.includes("bakso") || lower.includes("nasi") || lower.includes("kue")) {
    targetAccount = "6.1.02.03" // Beban Konsumsi Rapat (Standar Kepmendes 136)
    unitName = "Kantor Umum / Sekretariat"
  } else if (lower.includes("atk") || lower.includes("kertas") || lower.includes("alat tulis") || lower.includes("cetak") || lower.includes("fotocopy")) {
    targetAccount = "6.1.02.01" // Beban Alat Tulis Kantor
    unitName = "Kantor Umum / Sekretariat"
  } else if (lower.includes("listrik") || lower.includes("wifi") || lower.includes("internet") || lower.includes("pln")) {
    targetAccount = "6.1.04.01"
    unitName = "Kantor Umum / Sekretariat"
  } else if (lower.includes("gaji") || lower.includes("honor") || lower.includes("upah") || lower.includes("insentif")) {
    targetAccount = "6.1.01.01"
    unitName = "Kantor Umum / Sekretariat"
  } else if (lower.includes("servis") || lower.includes("perbaikan") || lower.includes("pemeliharaan")) {
    targetAccount = "6.1.03.01"
    unitName = "Kantor Umum / Sekretariat"
  } else if (lower.includes("laptop") || lower.includes("komputer") || lower.includes("mesin") || lower.includes("kendaraan") || lower.includes("peralatan")) {
    targetAccount = "1.3.01.03"
    cashFlowGroup = "Aktivitas Investasi"
    unitName = "Kantor Umum / Sekretariat"
  }

  // Verifikasi apakah targetAccount ada di database
  if (accounts.length > 0) {
    const exists = accounts.find(a => a.code === targetAccount)
    if (!exists) {
      // Cari fallback akun sejenis
      const prefix = targetAccount.slice(0, 4)
      const fallback = accounts.find(a => a.code.startsWith(prefix))
      if (fallback) targetAccount = fallback.code
    }
  }

  // Uraian transaksi ringkas (Safe linear replace)
  let description = text
    .replace(/\b(?:sebesar|sejumlah|rp\.?)\b\s*[\d.,]+/gi, "")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:miliar|milyar|jt|juta|rb|ribu|k)\b/gi, "")
    .replace(/\b\d{4,12}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
  if (description) {
    description = description.charAt(0).toUpperCase() + description.slice(1)
  } else {
    description = proofType === "BKM" ? "Penerimaan kas BUMDes" : "Pengeluaran operasional BUMDes"
  }

  // Baris Jurnal Berpasangan (Double Entry)
  let lines: any[] = []
  if (proofType === "BKM") {
    lines = [
      { accountCode: cashAccount, type: "DEBIT", amount: totalAmount },
      { accountCode: targetAccount, type: "CREDIT", amount: totalAmount }
    ]
  } else {
    lines = [
      { accountCode: targetAccount, type: "DEBIT", amount: totalAmount },
      { accountCode: cashAccount, type: "CREDIT", amount: totalAmount }
    ]
  }

  return {
    proofType,
    description,
    payeeOrPayer,
    unitName,
    totalAmount,
    cashAccount,
    targetAccount,
    cashFlowGroup,
    lines,
    engine: "OFFLINE_RULES"
  }
}

/**
 * Filter Otomatis Bagan Akun (COA):
 * 1. Menyingkirkan akun penyesuaian non-kas akhir tahun (akumulasi penyusutan, ikhtisar laba rugi, utang obligasi, dsb).
 * 2. Mengurutkan akun yang terbukti aktif/sering digunakan di database desa ke posisi paling atas dengan label [Akun Favorit Desa].
 */
export function getSmartFilteredCOA(accounts: any[], activeAccountCodes: Set<string> = new Set()) {
  return accounts
    .filter(a => {
      const name = a.name.toLowerCase()
      // Saring keluar akun penyesuaian non-kas & kontra aset
      if (
        name.includes("akumulasi penyusutan") ||
        name.includes("akumulasi amortisasi") ||
        name.includes("ikhtisar laba rugi") ||

        a.code.startsWith("1.4") ||
        a.code.startsWith("1.9") ||
        a.code.startsWith("2.2") ||
        a.code.startsWith("3.4") ||
        a.code.startsWith("3.8") ||
        a.code.startsWith("3.9") ||
        a.code.startsWith("6.2") ||
        a.code.startsWith("6.3")
      ) {
        return false
      }
      return true
    })
    .sort((a, b) => {
      const aActive = activeAccountCodes.has(a.code) ? 1 : 0
      const bActive = activeAccountCodes.has(b.code) ? 1 : 0
      if (bActive !== aActive) return bActive - aActive
      return a.code.localeCompare(b.code)
    })
}

/**
 * Parser Hybrid:
 * 1. Jika API Key ada -> Gunakan Gemini AI (Online).
 * 2. Jika API Key tidak ada atau error/kuota habis -> Otomatis beralih ke Rule-Based NLP (Offline).
 */

// Satu form chat untuk semua: hasil parse (Gemini/offline/scan) diperkaya
// deteksi mutasi Simpan Pinjam + pencocokan anggota deterministik.
// Koreksi deterministik hasil Gemini untuk pengadaan meubelair yang jelas:
// kas keluar, debit Meubelair, kredit kas — AI tidak boleh menjadikannya pendapatan.
export function applyFurnitureProcurement(result: any, userText: string, accounts: any[] = []) {
  const lower = (userText || "").toLowerCase()
  if (!isFurnitureProcurement(lower)) return result
  const offline = parseTransactionOffline(userText, accounts)
  const totalAmount = Number(result?.totalAmount) > 0 ? Number(result.totalAmount) : offline.totalAmount
  const cashAccount = /^1\.1\.01\./.test(result?.cashAccount || "") ? result.cashAccount : offline.cashAccount
  return {
    ...result,
    proofType: "BKK",
    unitName: offline.unitName,
    totalAmount,
    cashAccount,
    targetAccount: "1.3.04.01",
    cashFlowGroup: "Aktivitas Investasi",
    payeeOrPayer: !result?.payeeOrPayer || result.payeeOrPayer === "Masyarakat / Pelanggan" ? offline.payeeOrPayer : result.payeeOrPayer,
    lines: [
      { accountCode: "1.3.04.01", type: "DEBIT", amount: totalAmount },
      { accountCode: cashAccount, type: "CREDIT", amount: totalAmount }
    ]
  }
}

// Jaring pengaman hasil Gemini untuk perbaikan yang jelas: BKK, debit Beban
// Pemeliharaan, kredit kas, unit mengikuti teks. Uraian/pihak/nominal dari
// Gemini tetap dipakai; pendapatan sewa tidak ikut terkoreksi.
export function applyMaintenanceCorrection(result: any, userText: string, accounts: any[] = []) {
  const lower = (userText || "").toLowerCase()
  if (!isMaintenanceExpense(lower)) return result
  const offline = parseTransactionOffline(userText, accounts)
  const totalAmount = Number(result?.totalAmount) > 0 ? Number(result.totalAmount) : offline.totalAmount
  const cashAccount = /^1\.1\.01\./.test(result?.cashAccount || "") ? result.cashAccount : offline.cashAccount
  const unitName = offline.unitName !== "Kantor Umum / Sekretariat" ? offline.unitName : (result?.unitName || offline.unitName)
  return {
    ...result,
    proofType: "BKK",
    unitName,
    totalAmount,
    cashAccount,
    targetAccount: "6.1.03.01",
    cashFlowGroup: "Aktivitas Operasi",
    payeeOrPayer: !result?.payeeOrPayer || result.payeeOrPayer === "Masyarakat / Pelanggan" ? offline.payeeOrPayer : result.payeeOrPayer,
    lines: [
      { accountCode: "6.1.03.01", type: "DEBIT", amount: totalAmount },
      { accountCode: cashAccount, type: "CREDIT", amount: totalAmount }
    ]
  }
}

async function enrichUspChat(result: any, userText: string) {
  try {
    const members = await db.loanMember.findMany({
      select: { id: true, memberNo: true, name: true, memberType: true, sisaPinjaman: true, simpananPokok: true, simpananWajib: true, simpananSukarela: true }
    })
    const usp = detectUspChat(userText || "", result, members)
    if (usp) return { ...result, usp, uspMembers: members }
  } catch (err) {
    console.warn("Deteksi mutasi Simpan Pinjam dari chat gagal:", err)
  }
  return result
}

export async function parseTransactionWithGemini(userText: string, imageBase64?: string, mimeType?: string) {
  const accounts = await db.ledgerAccount.findMany({
    select: { code: true, name: true, type: true }
  })

  const keySetting = await db.setting.findUnique({ where: { key: "gemini_api_key" } })
  const apiKey = keySetting?.value?.trim() || process.env.GEMINI_API_KEY

  // Jika operator belum mengisi API Key:
  // - Bila ada gambar nota: beri tahu bahwa scan foto butuh API Key
  // - Bila hanya teks: gunakan parser offline aturan Kepmendes 136 langsung
  if (!apiKey) {
    if (imageBase64) {
      throw new Error("Pemindaian nota/struk foto membutuhkan Google Gemini AI aktif. Silakan masukkan API Key di menu Pengaturan.")
    }
    return enrichUspChat({ ...parseTransactionOffline(userText, accounts), fallbackReason: "API Key Gemini belum diisi" }, userText)
  }

  // 1. Ambil statistik akun yang pernah dipakai di database secara otomatis
  let activeAccountCodes = new Set<string>()
  try {
    const usage = await db.journalLine.groupBy({
      by: ["accountCode"],
      _count: { accountCode: true },
      orderBy: { _count: { accountCode: "desc" } },
      take: 30
    })
    activeAccountCodes = new Set(usage.map(u => u.accountCode))
  } catch (err) {
    console.warn("Gagal mengambil statistik pemakaian akun:", err)
  }

  // 2. Ambil hingga 5 riwayat transaksi yang pernah dibuat di database sebagai pembelajaran (Few-Shot Dinamis)
  let exampleContext = ""
  try {
    const recentEntries = await db.journalEntry.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: { lines: true }
    })

    if (recentEntries.length > 0) {
      const formattedRecent = recentEntries
        .filter(e => e.lines && e.lines.length > 0)
        .map((e, idx) => {
          const lineSummary = e.lines
            .map(l => `${l.type} ${l.accountCode} (${l.amount})`)
            .join(", ")
          return `Contoh Riil ${idx + 1}: "${e.description}" -> Jenis: ${e.proofType}, Pihak: ${e.payeeOrPayer}, Jurnal: [${lineSummary}]`
        })
        .join("\n")
      if (formattedRecent) {
        exampleContext = `\n\nCONTOH RIIL JURNAL YANG PERNAH DIBUAT DI BUM DESA INI (PELAJARI POLA AKUN DAN GAYA INI):\n${formattedRecent}`
      }
    }
  } catch (err) {
    console.warn("Gagal mengambil riwayat transaksi untuk few-shot:", err)
  }

  const standardUspExamples = `\n\nCONTOH STANDAR TRANSAKSI SIMPAN PINJAM (USP) KEPMENDES 136:
Contoh Pembayaran Angsuran Majemuk: "Terima pembayaran dari Pak Budi total Rp 1.140.000 tunai dengan rincian: angsuran pokok pinjaman 1.000.000, simpanan 30.000, jasa bunga 90.000, admin 20.000" -> Jenis: BKM, Pihak: Pak Budi, Unit: Unit Simpan Pinjam (USP), Total: 1140000, Jurnal: [DEBIT 1.1.01.01 (1140000), KREDIT 1.1.02.01 (1000000), KREDIT 2.1.01.02 (30000), KREDIT 4.1.08.01 (90000), KREDIT 4.1.08.02 (20000)]
Contoh Pencairan Pinjaman: "Pencairan pinjaman 1 juta tunai kepada Pak Budi" -> Jenis: BKK, Pihak: Pak Budi, Unit: Unit Simpan Pinjam (USP), Total: 1000000, Jurnal: [DEBIT 1.1.02.01 (1000000), KREDIT 1.1.01.01 (1000000)]`;

  // 2b. Ambil unit usaha aktif di BUMDes ini secara dinamis (dari Pengaturan atau riwayat transaksi)
  let activeBusinessUnits: string[] = []
  try {
    const unitSetting = await db.setting.findUnique({ where: { key: "business_units" } })
    const settingUnits = unitSetting?.value ? unitSetting.value.split(",").map(s => s.trim()).filter(Boolean) : []
    const txUnits = await db.journalEntry.findMany({
      select: { unitName: true },
      distinct: ["unitName"]
    })
    const existingTxUnits = txUnits.map((t: { unitName: string | null }) => t.unitName).filter((u): u is string => Boolean(u))
    activeBusinessUnits = Array.from(new Set([
      "Kantor Umum / Sekretariat",
      "Unit Simpan Pinjam (USP)",
      ...settingUnits,
      ...existingTxUnits
    ]))
  } catch (err) {
    activeBusinessUnits = [
      "Kantor Umum / Sekretariat",
      "Unit Simpan Pinjam (USP)",
      "Unit Persewaan & Properti",
      "Unit Perdagangan & Toko Desa",
      "Unit Jasa & Pariwisata Desa",
      "Unit Pengelolaan Air Bersih (PAMDes)"
    ]
  }
  const unitListStr = activeBusinessUnits.map(u => `- ${u}`).join("\n")

  if (!exampleContext) {
    exampleContext = `\n\nCONTOH STANDAR TRANSAKSI KEPMENDES 136:
Contoh 1: "Beli kertas HVS dan spidol kantor 65rb bayar tunai" -> Jenis: BKK, Pihak: Toko ATK, DEBIT 6.1.02.01 (Beban ATK), KREDIT 1.1.01.01 (Kas Tunai)
Contoh 2: "Terima sewa kios pasar dari Pak Budi 500rb tunai" -> Jenis: BKM, Pihak: Pak Budi, DEBIT 1.1.01.01 (Kas Tunai), KREDIT 4.1.04.02 (Pendapatan Sewa Kios)
Contoh 3: "Bayar wifi dan listrik kantor 250rb transfer bank" -> Jenis: BKK, Pihak: Telkom/PLN, DEBIT 6.1.04.01 (Beban Listrik & Air), KREDIT 1.1.01.02 (Kas Bank)
Contoh 4: "Setor PADes bagi hasil SHU ke kas desa 5jt" -> Jenis: BKK, Pihak: Pemerintah Desa, DEBIT 3.3.01.01 (Alokasi PADes), KREDIT 1.1.01.02 (Kas Bank)` + standardUspExamples;
  } else {
    exampleContext += standardUspExamples;
  }

  // 3. Filter otomatis COA: buang akun penyesuaian non-kas & prioritaskan akun aktif desa
  const filteredAccounts = getSmartFilteredCOA(accounts, activeAccountCodes)
  const coaContext = filteredAccounts
    .map(a => {
      const tag = activeAccountCodes.has(a.code) ? " [Akun Favorit Desa]" : ""
      return `[${a.code}] ${a.name} (${a.type})${tag}`
    })
    .join("\n")

  const systemInstruction = `Anda adalah akuntan ahli BUM Desa yang mengonversi catatan transaksi harian bahasa santai operator desa menjadi jurnal akuntansi standar Kepmendesa PDTT No. 136 Tahun 2022 (PPAK BUMDesa).

DAFTAR BAGAN AKUN (COA) BUM DESA:
${coaContext}
${exampleContext}

ATURAN WAJIB:
0. Tentukan intent: "USP" hanya untuk mutasi anggota Simpan Pinjam (angsuran, setor/tarik simpanan, pencairan pinjaman) beserta uspType, memberName persis seperti tertulis, dan komponen pokok/bunga/administrasi/tabungan wajib apa adanya (0 bila tidak disebut, jangan mengarang rincian). Selain itu "UMUM".
1. Tentukan jenis transaksi: Kas Masuk (BKM) atau Kas Keluar (BKK) dari KATA KERJA-nya (perbaikan/bayar/beli/pengadaan = keluar; terima/setoran dari penyewa/pelanggan = masuk). Kata tempat/unit (lapak, kios, gedung, rest area, toko) hanya menunjukkan unit penanggung jawab, BUKAN penentu pendapatan — "perbaikan listrik lapak" bukan pendapatan sewa.
2. Jika BKM: Akun kas (1.1.01.xx) di posisi DEBIT, akun lawan di posisi KREDIT.
3. Jika BKK: Akun beban/perlengkapan/aset/pengurang ekuitas di posisi DEBIT, akun kas (1.1.01.xx) di posisi KREDIT.
4. ATURAN KHUSUS SETOR PADES / BAGI HASIL SHU KE DESA:
   - Jika ada transaksi "Setor PAD", "Setor PADes", "Bagi hasil ke desa", atau "Pembagian SHU ke Pemdes", ini adalah KAS KELUAR (BKK) bagi BUMDes (karena uang kas BUMDes keluar disetor ke rekening kas desa).
   - Akun DEBIT: Saldo Laba Ditahan / Alokasi PADes (misal 3.3.01.01 atau akun ekuitas laba sejenis).
   - Akun KREDIT: Kas Tunai / Bank (1.1.01.xx).
   - Penerima (payeeOrPayer): "Pemerintah Desa". Kelompok LAK: "Aktivitas Pendanaan".
5. ATURAN KHUSUS DANA DARI DESA KE BUMDES:
   - Jika Pemerintah Desa memberikan/menyetor dana ke BUMDes, itu adalah KAS MASUK (BKM) untuk "Penyertaan Modal Desa" (3.1.01.01), BUKAN PAD.
6. Total nominal Debit dan Kredit harus selalu tepat dan seimbang.
7. Ekstrak nama Penyetor (untuk BKM) atau Penerima (untuk BKK).
8. Tentukan kelompok LAK (Laporan Arus Kas) yang sesuai (Aktivitas Operasi, Aktivitas Investasi, Aktivitas Pendanaan).
9. ATURAN KHUSUS UNIT SIMPAN PINJAM (USP) & PINJAMAN WARGA (STANDAR KEPMENDES 136/2022):
   - Jika transaksi berkaitan dengan pinjaman, angsuran, simpanan anggota, jasa bunga, atau administrasi pinjaman:
     * Unit Usaha Penanggung Jawab (unitName) WAJIB: "Unit Simpan Pinjam (USP)".
     * Pokok Pinjaman Pribadi / Perorangan / Warga: WAJIB gunakan [1.1.02.01] Piutang Pinjaman Masyarakat (KREDIT saat terima angsuran/pelunasan pokok, DEBIT saat pencairan pinjaman baru).
       JANGAN gunakan [1.1.02.02] kecuali jika teks secara eksplisit menyebut "kelompok tani", "poktan", atau "gapoktan". Jika menyebut nama warga individu (seperti Pak Budi, Bu Siti, dsb.), WAJIB gunakan [1.1.02.01].
     * Simpanan Anggota:
       - Simpanan Wajib: [2.1.01.02] Simpanan Wajib Anggota (KREDIT saat terima setoran).
       - Simpanan Sukarela: [2.1.01.03] Simpanan Sukarela Anggota (KREDIT saat terima setoran).
       - Simpanan Pokok: [2.1.01.01] Simpanan Pokok Anggota.
       - Bila hanya disebutkan "simpanan", gunakan [2.1.01.02] Simpanan Wajib Anggota.
     * Jasa / Bunga Pinjaman dari Warga:
       - Jasa pinjaman yang dibayar warga adalah PENDAPATAN OPERASIONAL USP: WAJIB gunakan [4.1.08.01] Pendapatan Simpan Pinjam (KREDIT).
       - DILARANG KERAS menggunakan akun [7.1.01.01] (Pendapatan Bunga Bank), karena 7.1.01.01 HANYA untuk bunga/jasa giro rekening bank milik BUMDes di bank komersial!
     * Biaya Administrasi dari Warga Peminjam:
       - Biaya administrasi pinjaman yang dipungut dari warga adalah PENDAPATAN OPERASIONAL: gunakan [4.1.08.01] Pendapatan Simpan Pinjam [4.1.08.02] Pendapatan Administrasi Simpan Pinjam (KREDIT).
       - DILARANG KERAS menggunakan [7.1.01.01] (Pendapatan Bunga Bank) atau [7.2.01.01] (Beban Administrasi Bank). Administrasi pinjaman dari warga BUKAN dari bank dan BUKAN beban bagi BUMDes!
     * Transaksi Majemuk Pembayaran Angsuran USP:
       Total penerimaan kas (DEBIT 1.1.01.01 Kas Tunai) harus sama persis dengan penjumlahan baris KREDIT (Pokok + Simpanan + Bunga + Administrasi).
     * Transaksi Pencairan Pinjaman ke Warga (BKK):
       DEBIT [1.1.02.01] Piutang Pinjaman Masyarakat, KREDIT [1.1.01.01] Kas Tunai (atau [1.1.01.xx] Kas Bank).10. ATURAN PENETAPAN UNIT USAHA (DINAMIS & FLEKSIBEL SESUAI BIDANG USAHA DESA):
    Daftar Unit Usaha yang tercatat aktif di BUM Desa ini:
${unitListStr}
    * Selaraskan nilai 'unitName' ke salah satu nama unit usaha aktif di atas yang paling tepat dengan narasi transaksi.
    * Jika transaksi merujuk pada bidang usaha desa yang jelas berbeda (misal: "Unit Wisata", "Unit PAMDes", "Unit Tambak", "Unit Peternakan"), tentukan nama unit baru yang relevan.
    * Transaksi beban umum induk (ATK, listrik PLN, WiFi, konsumsi rapat, honor pengelola induk) WAJIB gunakan: "Kantor Umum / Sekretariat".
11. ATURAN KHUSUS PERBAIKAN/PEMELIHARAAN:
    - "Perbaikan/pemeliharaan/maintenance/renovasi/servis ..." adalah KAS KELUAR (BKK) aktivitas operasi: DEBIT [6.1.03.01] Beban Pemeliharaan dan Perbaikan, KREDIT kas [1.1.01.xx] (default 1.1.01.01 Kas Tunai bila tidak disebut bank/transfer). DILARANG menjadikannya pendapatan sewa (4.1.04.xx) hanya karena menyebut lapak/kios/gedung.
    - unitName mengikuti tempat yang disebut, diselaraskan ke daftar unit aktif di atas (mis. "lapak" -> unit Lapak pada daftar, "rest area" -> Rest Area); bila tidak disebut tempat, "Kantor Umum / Sekretariat".
    - Contoh: "perbaikan listrik lapak 1jt" -> BKK, Unit: Lapak, Total: 1000000, DEBIT 6.1.03.01 (1000000), KREDIT 1.1.01.01 (1000000).
    - Sebaliknya "terima sewa lapak dari penyewa 500rb" adalah BKM pendapatan sewa, karena ada penerimaan dari penyewa.
12. ATURAN KHUSUS PENGADAAN ASET/MEUBELAIR:
    - "Pengadaan/beli kursi, meja, lemari, rak" adalah KAS KELUAR (BKK) aktivitas investasi, BUKAN pendapatan dan BUKAN beban: DEBIT [1.3.04.01] Meubelair, KREDIT kas [1.1.01.xx]. Contoh: "pengadaan kursi rest area 1jt" -> BKK, Unit: Rest Area, DEBIT 1.3.04.01 (1000000), KREDIT 1.1.01.01 (1000000).`

  const modelSetting = await db.setting.findUnique({ where: { key: "gemini_model" } })
  const chosenModel = modelSetting?.value?.trim() || "gemini-3.5-flash"

  const ai = new GoogleGenAI({ apiKey })
  const candidateModels = [
    chosenModel,
    "gemini-3.5-flash",
    "gemini-flash-latest",
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash"
  ].filter(
    (v, i, a) => a.indexOf(v) === i && !v.includes("2.5") && !v.includes("2.0") && !v.includes("1.5")
  )

  // Skema JSON terstruktur (Structured Output) untuk akurasi 100% tanpa halusinasi format
  const transactionResponseSchema = {
    type: Type.OBJECT,
    properties: {
      proofType: {
        type: Type.STRING,
        enum: ["BKM", "BKK"],
        description: "BKM untuk Kas Masuk, BKK untuk Kas Keluar"
      },
      description: {
        type: Type.STRING,
        description: "Keterangan transaksi ringkas dan formal"
      },
      payeeOrPayer: {
        type: Type.STRING,
        description: "Nama pihak ketiga, penyetor, penerima, atau toko"
      },
      unitName: {
        type: Type.STRING,
        description: "Unit usaha yang bersangkutan"
      },
      totalAmount: {
        type: Type.NUMBER,
        description: "Total nominal transaksi dalam Rupiah"
      },
      cashAccount: {
        type: Type.STRING,
        description: "Kode akun kas/bank, default 1.1.01.01 (Kas Tunai)"
      },
      targetAccount: {
        type: Type.STRING,
        description: "Kode akun lawan transaksi sesuai COA"
      },
      cashFlowGroup: {
        type: Type.STRING,
        enum: ["Aktivitas Operasi", "Aktivitas Investasi", "Aktivitas Pendanaan"],
        description: "Kelompok arus kas"
      },
      intent: {
        type: Type.STRING,
        enum: ["UMUM", "USP"],
        description: "USP bila mutasi anggota Simpan Pinjam (angsuran, setor/tarik simpanan, pinjaman baru), selain itu UMUM"
      },
      uspType: {
        type: Type.STRING,
        enum: ["BUKAN_USP", "ANGSURAN", "SIMPANAN_POKOK", "SIMPANAN_WAJIB", "SIMPANAN_SUKARELA", "TARIK_SIMPANAN", "PENCAIRAN_PINJAMAN"],
        description: "Jenis mutasi Simpan Pinjam bila intent USP, BUKAN_USP bila UMUM/belum jelas"
      },
      memberName: {
        type: Type.STRING,
        description: "Nama anggota Simpan Pinjam persis seperti tertulis, kosong bila bukan USP"
      },
      principalAmount: { type: Type.NUMBER, description: "Komponen pokok angsuran, 0 bila tidak disebut" },
      interestAmount: { type: Type.NUMBER, description: "Komponen bunga/jasa angsuran, 0 bila tidak disebut" },
      adminAmount: { type: Type.NUMBER, description: "Komponen administrasi angsuran, 0 bila tidak disebut" },
      savingsAmount: { type: Type.NUMBER, description: "Komponen tabungan wajib dalam angsuran, 0 bila tidak disebut" },
      lines: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            accountCode: { type: Type.STRING },
            type: { type: Type.STRING, enum: ["DEBIT", "CREDIT"] },
            amount: { type: Type.NUMBER }
          },
          required: ["accountCode", "type", "amount"]
        }
      }
    },
    required: [
      "proofType",
      "description",
      "payeeOrPayer",
      "unitName",
      "totalAmount",
      "cashAccount",
      "targetAccount",
      "cashFlowGroup",
      "lines"
    ]
  }

  // Siapkan isi konten (teks dan/atau foto nota multimodal)
  const contentParts: any[] = []
  if (imageBase64) {
    contentParts.push({
      inlineData: {
        data: imageBase64.replace(/^data:[^;]+;base64,/, ""),
        mimeType: mimeType || "image/jpeg"
      }
    })
  }
  const promptText = userText?.trim() || "Analisis foto bukti transaksi/nota/kuitansi ini. Ekstrak tanggal transaksi, nama toko/penerima/penyetor, rincian barang, total nominal, dan susun jurnal akuntansinya sesuai standar Kepmendesa 136/2022."
  contentParts.push({ text: promptText })

  // Gemini adalah jalur utama: parser offline HANYA dipakai bila semua
  // model Gemini gagal/tidak valid, dan alasannya ditampilkan ke operator.
  let lastGeminiError = ""
  for (const model of candidateModels) {
    try {
      const config: any = {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: transactionResponseSchema
      }

      // Model Gemini 3.8 memiliki fitur 'Thinking/Reasoning'. Batasi ke level 'low' agar tidak berpikir berlarut-larut (1-2 detik)
      if (model.includes("3.8")) {
        config.thinkingConfig = {
          thinkingLevel: "low"
        }
      }

      const response = await ai.models.generateContent({
        model,
        contents: contentParts,
        config
      })

      const text = response.text
      if (!text) throw new Error("respons kosong")
      const parsed = JSON.parse(text)
      const debit = (parsed.lines || []).filter((l: any) => l.type === "DEBIT").reduce((sum: number, l: any) => sum + (Number(l.amount) || 0), 0)
      const credit = (parsed.lines || []).filter((l: any) => l.type === "CREDIT").reduce((sum: number, l: any) => sum + (Number(l.amount) || 0), 0)
      if (!["BKM", "BKK"].includes(parsed.proofType) || !(Number(parsed.totalAmount) > 0) || !parsed.lines?.length || Math.abs(debit - credit) > 0.01) {
        throw new Error("hasil tidak valid/tidak seimbang")
      }
      return enrichUspChat(
        applyMaintenanceCorrection(
          applyFurnitureProcurement({ ...parsed, engine: "GEMINI_AI", modelUsed: model }, userText, accounts),
          userText, accounts
        ),
        userText
      )
    } catch (err: any) {
      lastGeminiError = err?.message || String(err)
      console.warn(`Model ${model} gagal, mencoba model Gemini berikutnya:`, lastGeminiError)
    }
  }

  // Jika seluruh model Gemini gagal (misal kuota habis / offline), otomatis fallback ke offline rule bila ada teks
  if (imageBase64) {
    throw new Error("Gagal memproses gambar melalui AI. Periksa koneksi internet atau kuota API Key Anda.")
  }

  console.log("Semua model Gemini gagal, beralih ke parser offline cadangan:", lastGeminiError)
  const offlineResult = parseTransactionOffline(userText, accounts)
  return enrichUspChat(
    { ...offlineResult, engine: "OFFLINE_RULES", fallbackReason: `Gemini gagal (${lastGeminiError || "tidak ada respons"})` },
    userText
  )
}

/**
 * Generator Narasi & Analisis LPJ Otomatis untuk Musyawarah Desa (Musdes)
 * Menghasilkan ikhtisar eksekutif profesional untuk lembar CaLK & panduan pidato Direktur BUMDes.
 */
export async function generateLpjMusdesSummary(year: number) {
  const reports = await calculateFinancialReports(year)
  const bumdesSetting = await db.setting.findUnique({ where: { key: "bumdes_name" } })
  const villageSetting = await db.setting.findUnique({ where: { key: "village_name" } })
  const bumdesName = bumdesSetting?.value || "BUM Desa"
  const villageName = villageSetting?.value || "Desa"

  const { labaRugi, neraca, lak } = reports
  const totalRev = labaRugi.totalRevenue
  const totalExp = labaRugi.totalExpense
  const netProfit = labaRugi.netProfit
  const cashEnd = lak.saldoKasAkhir
  const totalAssets = neraca.totalAssets

  const topRevenues = [...labaRugi.revenues].sort((a, b) => b.amount - a.amount).slice(0, 3)
  const topExpenses = [...labaRugi.expenses].sort((a, b) => b.amount - a.amount).slice(0, 3)

  const keySetting = await db.setting.findUnique({ where: { key: "gemini_api_key" } })
  const apiKey = keySetting?.value?.trim() || process.env.GEMINI_API_KEY

  const formatRp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`

  if (!apiKey) {
    // Generator narasi cerdas offline jika API key belum ada
    const profitStatus = netProfit >= 0 ? "memperoleh Sisa Hasil Usaha (laba bersih)" : "mengalami defisit operasional"
    const revSummary = topRevenues.map(r => `${r.name} (${formatRp(r.amount)})`).join(", ") || "tidak ada penerimaan"
    const expSummary = topExpenses.map(e => `${e.name} (${formatRp(e.amount)})`).join(", ") || "tidak ada beban"

    return {
      summary: `Pada Tahun Anggaran ${year}, ${bumdesName} ${villageName} berhasil membukukan total pendapatan operasional sebesar ${formatRp(totalRev)} dengan realisasi beban operasional sebesar ${formatRp(totalExp)}, sehingga ${profitStatus} sebesar ${formatRp(Math.abs(netProfit))}. Posisi total aset tercatat senilai ${formatRp(totalAssets)} dengan saldo kas & bank akhir tahun sebesar ${formatRp(cashEnd)}. Kontributor pendapatan utama berasal dari ${revSummary}, sedangkan alokasi beban terbesar diserap untuk ${expSummary}. Seluruh laporan telah diselaraskan dengan Kepmendesa PDTT No. 136 Tahun 2022.`,
      highlights: [
        `Total Pendapatan TA ${year}: ${formatRp(totalRev)}`,
        `Sisa Hasil Usaha (SHU): ${formatRp(netProfit)}`,
        `Saldo Kas & Bank Akhir: ${formatRp(cashEnd)}`,
        `Total Aset BUMDes: ${formatRp(totalAssets)}`
      ],
      recommendations: [
        "Optimalisasi dan perluasan penetrasi unit usaha dengan kontribusi pendapatan tertinggi.",
        "Pengendalian efisiensi beban operasional rutin perkantoran untuk memaksimalkan margin SHU.",
        "Peningkatan tertib administrasi pembukuan digital dan kelengkapan bukti transaksi fisik sebelum Musdes."
      ],
      engine: "OFFLINE_RULES"
    }
  }

  // Gunakan Gemini Generative AI untuk narasi kaya
  const prompt = `Anda adalah Tenaga Ahli Akuntansi & Pendamping BUM Desa. Buatlah ringkasan eksekutif naratif formal dan santun untuk dibacakan oleh Direktur BUMDes pada forum Musyawarah Desa (Musdes) Laporan Pertanggungjawaban (LPJ) Akhir Tahun ${year}.

DATA KEUANGAN:
- Nama BUMDes: ${bumdesName} (${villageName})
- Tahun Anggaran: ${year}
- Total Pendapatan: ${formatRp(totalRev)}
- Total Beban: ${formatRp(totalExp)}
- Laba Bersih / SHU: ${formatRp(netProfit)}
- Total Aset: ${formatRp(totalAssets)}
- Saldo Kas Akhir: ${formatRp(cashEnd)}
- Unit Pendapatan Terbesar: ${topRevenues.map(r => `${r.name} (${formatRp(r.amount)})`).join(", ")}
- Beban Terbesar: ${topExpenses.map(e => `${e.name} (${formatRp(e.amount)})`).join(", ")}

Buat output JSON:
{
  "summary": "Teks narasi 2 paragraf yang santun, profesional, lugas, dan mudah dipahami oleh BPD dan warga masyarakat desa",
  "highlights": ["Poin penting 1", "Poin penting 2", "Poin penting 3", "Poin penting 4"],
  "recommendations": ["Rekomendasi strategis 1 untuk tahun depan", "Rekomendasi 2", "Rekomendasi 3"]
}`

  try {
    const ai = new GoogleGenAI({ apiKey })
    const modelSetting = await db.setting.findUnique({ where: { key: "gemini_model" } })
    const rawModel = modelSetting?.value?.trim() || "gemini-3.5-flash"; const chosenModel = rawModel.includes("2.5") ? "gemini-3.5-flash" : rawModel
    const response = await ai.models.generateContent({
      model: chosenModel,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["summary", "highlights", "recommendations"]
        }
      }
    })
    const text = response.text
    if (text) {
      return {
        ...JSON.parse(text),
        engine: "GEMINI_AI"
      }
    }
  } catch (err) {
    console.warn("Gagal generate narasi LPJ via Gemini, beralih ke generator offline:", err)
  }

  return {
    summary: `Pada Tahun Anggaran ${year}, ${bumdesName} ${villageName} membukukan total pendapatan ${formatRp(totalRev)} dengan total beban ${formatRp(totalExp)}, menghasilkan SHU sebesar ${formatRp(netProfit)}.`,
    highlights: [`Total Pendapatan: ${formatRp(totalRev)}`, `SHU Bersih: ${formatRp(netProfit)}`],
    recommendations: ["Menjaga efisiensi biaya operasional kantor", "Mendorong ekspansi unit usaha produktif"],
    engine: "OFFLINE_RULES"
  }
}

/**
 * Pemeriksa Kesehatan Keuangan & Deteksi Anomali Pembukuan (Pra-Audit Ringan LPJ)
 */
export async function runFinancialHealthAudit(year: number) {
  const reports = await calculateFinancialReports(year)
  const { labaRugi, neraca, lak } = reports
  const totalRev = labaRugi.totalRevenue
  const totalExp = labaRugi.totalExpense
  const netProfit = labaRugi.netProfit
  const cashEnd = lak.saldoKasAkhir
  const currentAssets = neraca.totalCurrentAssets
  const currentLiabilities = neraca.totalCurrentLiabilities

  // 1. Indikator Keuangan Kunci
  const bopo = totalRev > 0 ? (totalExp / totalRev) * 100 : totalExp > 0 ? 150 : 0
  const npm = totalRev > 0 ? (netProfit / totalRev) * 100 : netProfit < 0 ? -100 : 0
  const currentRatio = currentLiabilities > 0 ? (currentAssets / currentLiabilities) * 100 : 999

  // 2. Pemeriksaan Anomali Transaksi
  const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0))
  const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))

  const entries = await db.journalEntry.findMany({
    where: {
      date: { gte: startDate, lte: endDate }

    },
    include: { lines: true }
  })

  const issues: { type: "critical" | "warning" | "healthy"; title: string; detail: string; recommendation: string }[] = []

  // Check 1: Saldo Kas & Bank
  if (cashEnd < 0) {
    issues.push({
      type: "critical",
      title: "Kas Akhir Bernilai Negatif",
      detail: `Saldo kas & bank tercatat minus (Rp ${Math.round(cashEnd).toLocaleString("id-ID")}). Pengeluaran tercatat lebih dulu sebelum penerimaan kas masuk.`,
      recommendation: "Periksa kembali tanggal transaksi kas masuk (BKM) agar tidak tertulis setelah pengeluaran terjadi."
    })
  } else if (cashEnd === 0 && totalRev > 0) {
    issues.push({
      type: "warning",
      title: "Saldo Kas Nol di Akhir Tahun",
      detail: "Kas dan bank di akhir periode bersaldo Rp 0. Tidak ada bantalan kas untuk operasional awal tahun depan.",
      recommendation: "Pastikan seluruh bukti transaksi kas masuk dan bank telah selesai diinput."
    })
  } else {
    issues.push({
      type: "healthy",
      title: "Likuiditas Kas Positif",
      detail: `Saldo kas dan setara kas akhir tahun aman terkendali sebesar Rp ${Math.round(cashEnd).toLocaleString("id-ID")}.`,
      recommendation: "Lakukan opname kas fisik bersama Badan Pengawas sebelum Musdes."
    })
  }

  // Check 2: Rasio BOPO (Efisiensi Beban)
  if (bopo > 95) {
    issues.push({
      type: "warning",
      title: `Efisiensi Beban Rendah (BOPO ${bopo.toFixed(1)}%)`,
      detail: `Beban operasional menyerap hampir seluruh (${bopo.toFixed(1)}%) pendapatan BUMDes.`,
      recommendation: "Lakukan evaluasi pos-pos beban terbesar untuk efisiensi di tahun anggaran berikutnya."
    })
  } else {
    issues.push({
      type: "healthy",
      title: `Rasio Beban Operasional Sehat (${bopo.toFixed(1)}%)`,
      detail: `Rasio BOPO terjaga di angka ${bopo.toFixed(1)}% (standar sehat di bawah 90%).`,
      recommendation: "Pertahankan proporsi belanja operasional yang produktif."
    })
  }

  // Check 3: Transaksi dengan Keterangan Terlalu Pendek / Ambigu
  const vagueEntries = entries.filter(e => e.proofType !== "MEMORIAL" && (e.description.trim().length <= 4 || e.payeeOrPayer === "-" || !e.payeeOrPayer))
  if (vagueEntries.length > 0) {
    issues.push({
      type: "warning",
      title: `${vagueEntries.length} Transaksi dengan Uraian Kurang Rinci`,
      detail: `Terdapat ${vagueEntries.length} bukti pembukuan dengan deskripsi terlalu singkat atau nama pihak tidak terisi jelas.`,
      recommendation: "Lengkapi nama toko/rekanan dan rincian transaksi sebelum mencetak dokumen LPJ final."
    })
  }

  // Check 4: Keseimbangan Debit Kredit
  const unbalanced = entries.filter(e => {
    const d = e.lines.filter(l => l.type === "DEBIT").reduce((s, l) => s + l.amount, 0)
    const c = e.lines.filter(l => l.type === "CREDIT").reduce((s, l) => s + l.amount, 0)
    return Math.abs(d - c) > 0.01
  })
  if (unbalanced.length > 0) {
    issues.push({
      type: "critical",
      title: `${unbalanced.length} Transaksi Tidak Seimbang (Debit != Kredit)`,
      detail: `Ditemukan ketidakseimbangan pada nomor bukti: ${unbalanced.map(u => u.proofNumber).join(", ")}.`,
      recommendation: "Segera edit dan seimbangkan jurnal transaksi tersebut sebelum penutupan buku."
    })
  } else {
    issues.push({
      type: "healthy",
      title: "Integritas Jurnal 100% Seimbang",
      detail: "Seluruh entri jurnal memiliki total Debit dan Kredit yang tepat dan seimbang.",
      recommendation: "Pembukuan berpasangan memenuhi standar akuntansi SAK EMKM."
    })
  }

  // Check 5: Keseimbangan Neraca (Total Aset == Total Pasiva)
  const totalAset = neraca.totalAssets
  const totalPasiva = neraca.totalLiabilitiesAndEquity
  const diffNeraca = Math.abs(totalAset - totalPasiva)
  if (diffNeraca > 1) {
    issues.push({
      type: "critical",
      title: "Persamaan Neraca Tidak Seimbang",
      detail: `Total Aset (Rp ${Math.round(totalAset).toLocaleString("id-ID")}) tidak sama dengan Total Pasiva (Rp ${Math.round(totalPasiva).toLocaleString("id-ID")}). Selisih: Rp ${Math.round(diffNeraca).toLocaleString("id-ID")}.`,
      recommendation: "Periksa kembali jurnal penyesuaian atau saldo awal untuk memastikan Aset = Kewajiban + Ekuitas."
    })
  } else {
    issues.push({
      type: "healthy",
      title: "Persamaan Neraca 100% Seimbang",
      detail: `Total Aset (Rp ${Math.round(totalAset).toLocaleString("id-ID")}) seimbang sempurna dengan Total Pasiva (Kewajiban + Ekuitas).`,
      recommendation: "Neraca telah memenuhi standar pelaporan Kepmendes 136/2022."
    })
  }

  // Check 6: Rekonsiliasi Subledger Simpan Pinjam USP
  const memberAgg = await db.loanMember.aggregate({
    _sum: {
      simpananPokok: true,
      simpananWajib: true,
      simpananSukarela: true,
      sisaPinjaman: true
    },
    _count: { id: true }
  })
  const memberCount = memberAgg._count.id || 0
  if (memberCount > 0) {
    const totalSimpanan =
      (memberAgg._sum.simpananPokok || 0) +
      (memberAgg._sum.simpananWajib || 0) +
      (memberAgg._sum.simpananSukarela || 0)
    const totalPiutang = memberAgg._sum.sisaPinjaman || 0

    const neracaLiabUSP = (neraca.liabilities || [])
      .filter((l: any) => (l.code ? String(l.code).startsWith("2.1.01") : /simpanan/i.test(l.name)))
      .reduce((s: number, l: any) => s + (l.amount || 0), 0)
    const neracaPiutangUSP = (neraca.currentAssets || [])
      .filter((a: any) => (a.code ? String(a.code).startsWith("1.1.02") : /piutang pinjaman/i.test(a.name)))
      .reduce((s: number, a: any) => s + (a.amount || 0), 0)

    const diffSimpanan = Math.abs(totalSimpanan - neracaLiabUSP)
    const diffPiutang = Math.abs(totalPiutang - neracaPiutangUSP)

    if (diffSimpanan > 1 || diffPiutang > 1) {
      issues.push({
        type: "warning",
        title: "Selisih Rekonsiliasi Simpan Pinjam (USP)",
        detail: `Buku pembantu ${memberCount} anggota berbeda dengan Neraca (Selisih Simpanan: Rp ${Math.round(diffSimpanan).toLocaleString("id-ID")}, Selisih Piutang: Rp ${Math.round(diffPiutang).toLocaleString("id-ID")}).`,
        recommendation: "Sinkronkan mutasi transaksi atau saldo awal USP di menu Simpan Pinjam."
      })
    } else {
      issues.push({
        type: "healthy",
        title: "Subledger Simpan Pinjam USP Klop",
        detail: `Buku tabungan (Rp ${Math.round(totalSimpanan).toLocaleString("id-ID")}) dan sisa pinjaman (${memberCount} anggota) klop 100% dengan akun Neraca.`,
        recommendation: "Buku Pembantu Piutang dan Simpanan USP siap diaudit."
      })
    }
  }

  // Check 7: Rekonsiliasi Register Aset Tetap vs Neraca
  const assetAgg = await db.fixedAsset.aggregate({
    where: { acquisitionDate: { lte: endDate } },
    _sum: { acquisitionCost: true },
    _count: { id: true }
  })
  const assetCount = assetAgg._count.id || 0
  if (assetCount > 0) {
    const totalCostRegister = assetAgg._sum.acquisitionCost || 0
    const neracaCostAset = neraca.fixedAssets?.peralatan || 0
    const diffCost = Math.abs(totalCostRegister - neracaCostAset)
    if (diffCost > 1) {
      issues.push({
        type: "warning",
        title: "Selisih Register Aset Tetap vs Neraca",
        detail: `Total harga perolehan register (${assetCount} item: Rp ${Math.round(totalCostRegister).toLocaleString("id-ID")}) selisih Rp ${Math.round(diffCost).toLocaleString("id-ID")} dengan nilai perolehan di Neraca (Rp ${Math.round(neracaCostAset).toLocaleString("id-ID")}).`,
        recommendation: "Pastikan seluruh pembelian barang inventaris telah tercatat di akun 1.3.xx."
      })
    } else {
      issues.push({
        type: "healthy",
        title: "Register Aset Tetap Sinkron 100%",
        detail: `Nilai perolehan ${assetCount} aset inventaris (Rp ${Math.round(totalCostRegister).toLocaleString("id-ID")}) klop sempurna dengan Neraca.`,
        recommendation: "Lakukan inventarisasi fisik barang bersama Badan Pengawas sebelum Musdes."
      })
    }
  }

  // Check 8: Keterkaitan Arus Kas (LAK) vs Kas di Neraca
  const kasDiNeraca = (neraca.currentAssets || [])
    .filter((c: any) => /kas|bank/i.test(c.name))
    .reduce((s: number, c: any) => s + (c.amount || 0), 0)
  const diffKasLak = Math.abs(cashEnd - kasDiNeraca)
  if (diffKasLak > 1) {
    issues.push({
      type: "critical",
      title: "Selisih Saldo Kas LAK vs Neraca",
      detail: `Saldo kas akhir LAK (Rp ${Math.round(cashEnd).toLocaleString("id-ID")}) berbeda dengan Kas & Bank di Neraca (Rp ${Math.round(kasDiNeraca).toLocaleString("id-ID")}). Selisih: Rp ${Math.round(diffKasLak).toLocaleString("id-ID")}.`,
      recommendation: "Periksa pengelompokan arus kas pada jurnal penerimaan/pengeluaran."
    })
  } else {
    issues.push({
      type: "healthy",
      title: "Arus Kas (LAK) Konsisten dengan Neraca",
      detail: `Saldo kas akhir LAK cocok persis dengan total kas fisik dan rekening bank di Neraca (Rp ${Math.round(cashEnd).toLocaleString("id-ID")}).`,
      recommendation: "Laporan Arus Kas siap diajukan ke Musyawarah Desa."
    })
  }

  // Hitung Skor Kesehatan (0 - 100)
  let healthScore = 100
  issues.forEach(i => {
    if (i.type === "critical") healthScore -= 30
    if (i.type === "warning") healthScore -= 15
  })
  healthScore = Math.max(10, Math.min(100, healthScore))

  let overallStatus: "SEHAT" | "PERHATIAN" | "WASPADA" = "SEHAT"
  if (healthScore < 60) overallStatus = "WASPADA"
  else if (healthScore < 85) overallStatus = "PERHATIAN"

  return {
    year,
    overallStatus,
    healthScore,
    metrics: {
      totalRevenue: totalRev,
      totalExpense: totalExp,
      netProfit,
      cashEnd,
      bopoPercent: Number(bopo.toFixed(1)),
      netMarginPercent: Number(npm.toFixed(1)),
      currentRatio: currentRatio > 900 ? "Bebas Utang" : `${currentRatio.toFixed(1)}%`
    },
    issues
  }
}
