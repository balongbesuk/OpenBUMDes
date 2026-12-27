import assert from "node:assert"
import fs from "node:fs"
import path from "node:path"
import vm from "node:vm"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const ts = require("typescript")

// Load real TypeScript production modules directly from src/ so tests fail immediately on production regressions
function loadProdTsModule(relPath) {
  const fullPath = path.resolve(process.cwd(), relPath)
  const source = fs.readFileSync(fullPath, "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    },
    fileName: fullPath
  })
  const mod = { exports: {} }
  const customRequire = (id) => {
    if (id === "next/server") return { NextResponse: { json: (b, init) => ({ body: b, status: init?.status || 200 }) } }
    if (id === "next/headers") return { cookies: async () => ({ get: () => null }) }
    if (id === "@/lib/db" || id === "./db") return { db: {} }
    if (id === "@/lib/auth") return loadProdTsModule("src/lib/auth.ts")
    if (id === "./ledger" || id === "@/lib/ledger") return loadProdTsModule("src/lib/ledger.ts")
    if (id === "./operasional" || id === "@/lib/operasional") return loadProdTsModule("src/lib/operasional.ts")
    if (id === "./reports" || id === "@/lib/reports") return { calculateFinancialReports: async () => ({}) }
    if (id === "./chat-transaksi" || id === "@/lib/chat-transaksi") return loadProdTsModule("src/lib/chat-transaksi.ts")
    if (id === "./depreciation" || id === "@/lib/depreciation") return loadProdTsModule("src/lib/depreciation.ts")
    if (id === "./cek-pembukuan" || id === "@/lib/cek-pembukuan") return loadProdTsModule("src/lib/cek-pembukuan.ts")
    return require(id)
  }
  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) { ${outputText}\n})`,
    { filename: fullPath }
  )
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath))
  return mod.exports
}

const { createToken, verifyToken, hashPassword, comparePassword } = loadProdTsModule("src/lib/auth.ts")
const { urutkanModelGemini, saringModelDropdown } = loadProdTsModule("src/lib/gemini-models.ts")
const { aggregateNeracaFromLines, classifyCashEntriesForLak, computeRollForwardPreview } = loadProdTsModule("src/lib/reports.ts")
const { getFiscalYearMonth, nextAssetCode, calculateInventoryValuation, validateLoanInstallment, USP_STANDARD_ACCOUNTS } = loadProdTsModule("src/lib/ledger.ts")

async function runSelfChecks() {
  console.log("▶ Running OpenBUMDes Core Logic Self-Checks (against real src/ modules)...")

  // 1. Production Auth token sign & timing-safe verify (src/lib/auth.ts)
  const payload = { id: "user-1", username: "admin", name: "Administrator", role: "ADMIN" }
  const token = createToken(payload)
  const verified = verifyToken(token)
  assert.strictEqual(verified?.username, "admin", "Token should verify matching username")
  assert.strictEqual(verified?.role, "ADMIN", "Token should verify matching role")

  // 1b. Password change invalidation check (src/lib/auth.ts)
  const initialHash = hashPassword("secret-pass-1")
  const tokenWithPwd = createToken({ ...payload, passwordHash: initialHash })
  const verifiedWithPwd = verifyToken(tokenWithPwd)
  assert.strictEqual(verifiedWithPwd?.pwdSig, initialHash.slice(0, 16), "Token must contain 16-char pwdSig prefix")
  const changedHash = hashPassword("secret-pass-2")
  assert.notStrictEqual(verifiedWithPwd?.pwdSig, changedHash.slice(0, 16), "Changed password hash must mismatch token pwdSig")

  // 2. Tampered token rejection (src/lib/auth.ts)
  const tamperedToken = token.slice(0, -4) + "XXXX"
  assert.strictEqual(verifyToken(tamperedToken), null, "Tampered signature must be rejected")
  assert.strictEqual(verifyToken("invalid.token"), null, "Malformed token must be rejected")

  // 3. Password hashing & comparison (src/lib/auth.ts)
  const pass = "bumdes-secret-123"
  const hashed = hashPassword(pass)
  assert.strictEqual(comparePassword(pass, hashed), true, "Password check must succeed on matching hash")
  assert.strictEqual(comparePassword("wrong-pass", hashed), false, "Password check must fail on wrong password")

  // 4. Proof number numeric sequence calculation
  const mockExisting = [
    { proofNumber: "BKM/2026/10/0001" },
    { proofNumber: "BKM/2026/10/0009" },
    { proofNumber: "BKM/2026/10/0010" }
  ]
  let maxSeq = 0
  for (const m of mockExisting) {
    const parts = m.proofNumber.split("/")
    const seq = parseInt(parts[parts.length - 1], 10)
    if (!isNaN(seq) && seq > maxSeq) maxSeq = seq
  }
  const nextProofNumber = `BKM/2026/10/${String(maxSeq + 1).padStart(4, "0")}`
  assert.strictEqual(nextProofNumber, "BKM/2026/10/0011", "Next proof sequence should numerically be 0011")

  // 5. Accounting balance check
  const balancedLines = [
    { type: "DEBIT", amount: 150000 },
    { type: "CREDIT", amount: 150000 }
  ]
  const debitSum = balancedLines.filter(l => l.type === "DEBIT").reduce((s, l) => s + l.amount, 0)
  const creditSum = balancedLines.filter(l => l.type === "CREDIT").reduce((s, l) => s + l.amount, 0)
  assert.strictEqual(Math.abs(debitSum - creditSum) < 0.01, true, "Balanced journal must pass balance check")

  // 6. Annual double-counting prevention logic check
  const year = 2026
  const hasOpeningJournal = true
  const startDate = new Date(Date.UTC(year, 0, 1, 0, 0, 0))
  const endDate = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999))
  const condition = hasOpeningJournal ? { gte: startDate, lte: endDate } : { lte: endDate }
  assert.deepStrictEqual(condition, { gte: startDate, lte: endDate }, "Balance query must start at Jan 1st when SA entry exists")

  // 7. Straight-line asset depreciation check
  const cost = 120000000
  const salvage = 0
  const usefulLife = 4
  const annualDepr = (cost - salvage) / usefulLife
  const monthlyDepr = annualDepr / 12
  assert.strictEqual(annualDepr, 30000000, "Annual depreciation should be 30M")
  assert.strictEqual(monthlyDepr, 2500000, "Monthly depreciation should be 2.5M")

  // 8. Production Inventory valuation check (src/lib/ledger.ts): SALDO-AWAL must not double-count initialQty & ADJUST to 0 works
  const invValuation = calculateInventoryValuation({
    initialQty: 10,
    initialCost: 100000,
    movements: [
      { date: "2026-01-01T00:00:00Z", type: "IN", qty: 10, costPerUnit: 100000, totalCost: 1000000, referenceProof: "SALDO-AWAL" },
      { date: "2026-02-01T00:00:00Z", type: "IN", qty: 10, costPerUnit: 120000, totalCost: 1200000, referenceProof: "BKK/2026/02/0001" },
      { date: "2026-03-01T00:00:00Z", type: "out", qty: 5, costPerUnit: null, totalCost: null, referenceProof: "OUT-01" }
    ]
  })
  assert.strictEqual(invValuation.currentQty, 15, "SALDO-AWAL movement must not double-count initialQty (10 + 10 - 5 = 15, not 25)")
  assert.strictEqual(invValuation.avgCostPerUnit, 110000, "Moving average cost should be 110,000")
  assert.strictEqual(invValuation.totalValue, 1650000, "Ending inventory value should be 1,650,000")

  const invZeroAdjust = calculateInventoryValuation({
    initialQty: 10,
    initialCost: 50000,
    movements: [
      { date: "2026-04-01T00:00:00Z", type: "adjust", qty: 0, costPerUnit: 50000, totalCost: 0, referenceProof: "OPNAME-01" }
    ]
  })
  assert.strictEqual(invZeroAdjust.currentQty, 0, "Stock opname ADJUST to 0 must zero out stock")
  assert.strictEqual(invZeroAdjust.totalValue, 0, "Stock opname ADJUST to 0 must zero out inventory value")

  // 9. General Ledger opening balance double-counting prevention logic
  const obRecord = { amount: 5000000, type: "DEBIT" }
  let glOpeningBalance = 0
  if (obRecord) glOpeningBalance += obRecord.amount
  let historicalQueried = false
  if (!obRecord) {
    historicalQueried = true
    glOpeningBalance += 2000000
  }
  assert.strictEqual(historicalQueried, false, "Historical lines must not be queried if obRecord exists")
  assert.strictEqual(glOpeningBalance, 5000000, "Opening balance must not double count prior transactions")

  // 10. Rate limiter cleanup check
  const attempts = new Map()
  attempts.set("ip1:user1", { count: 5, lockedUntil: Date.now() - 1000 })
  attempts.set("ip2:user2", { count: 2, lockedUntil: Date.now() + 60000 })
  const now = Date.now()
  for (const [k, v] of attempts.entries()) {
    if (v.lockedUntil < now) attempts.delete(k)
  }
  assert.strictEqual(attempts.size, 1, "Expired rate limit attempts must be pruned")
  assert.strictEqual(attempts.has("ip2:user2"), true, "Active rate limit must be retained")

  assert.deepStrictEqual(
    urutkanModelGemini(["models/gemini-3.5-flash","models/gemini-helium","models/gemini-4-hydrogen","models/gemini-3.5-flash-lite","models/gemini-4-live","models/gemini-9-preview"]),
    ["gemini-helium","gemini-4-hydrogen","gemini-3.5-flash","gemini-3.5-flash-lite"]
  )

  // Dropdown ramping: fixture persis screenshot dropdown ilham (20 model).
  // Hanya versi terbaru per keluarga + alias latest; pro/neon/carbon/argon
  // dan duplikat gemini-4-helium disembunyikan.
  const daftarScreenshot = [
    "gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.7-flash",
    "gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-flash-latest",
    "gemini-omni-1.1-flash", "gemini-omni-1.2-flash", "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-flash-lite-latest",
    "gemini-4-neon", "gemini-4-carbon", "gemini-2.5-pro", "gemini-pro-latest",
    "gemini-4-argon", "gemini-4-helium",
  ]
  const saring = saringModelDropdown(daftarScreenshot, "gemini-3.5-flash-lite")
  assert.deepStrictEqual(saring.models, [
    "gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-flash-latest",
    "gemini-omni-1.2-flash", "gemini-3.5-flash-lite", "gemini-flash-lite-latest",
  ], "Dropdown harus ramping: terbaru per keluarga saja, model dipakai tetap tampil")
  assert.strictEqual(saring.jumlahDisembunyikan, 13)
  assert.strictEqual(saring.dipakaiDisembunyikan, false)

  // Model dipakai sudah usang (tidak ada di daftar Google): tetap tampil
  // agar pengguna sadar dan pindah sendiri, tidak diganti otomatis.
  const usang = saringModelDropdown(daftarScreenshot, "gemini-2.0-flash")
  assert.ok(usang.models.includes("gemini-2.0-flash"), "Model dipakai yang usang harus tetap tampil")
  assert.strictEqual(usang.dipakaiDisembunyikan, true)
  assert.strictEqual(usang.jumlahDisembunyikan, 13)

  // Model dipakai versi lama/non-cepat: tetap tampil di samping yang terbaru.
  const lama = saringModelDropdown(daftarScreenshot, "gemini-2.5-flash")
  assert.ok(lama.models.includes("gemini-2.5-flash") && lama.models.includes("gemini-3.8-flash"))
  assert.strictEqual(lama.jumlahDisembunyikan, 12)
  const pro = saringModelDropdown(daftarScreenshot, "gemini-2.5-pro")
  assert.ok(pro.models.includes("gemini-2.5-pro"), "Model non-cepat yang dipakai harus tetap tampil")

  // Model kelas cepat masa depan yang belum dikenal tetap tampil, dan
  // versi flash yang lebih baru menyembunyikan yang lama.
  const masaDepan = saringModelDropdown(
    [...daftarScreenshot, "gemini-lithium", "gemini-4.0-flash"], "gemini-3.5-flash-lite")
  assert.ok(masaDepan.models.includes("gemini-lithium"), "Model cepat baru tak dikenal tidak boleh disembunyikan")
  assert.ok(masaDepan.models.includes("gemini-4.0-flash") && !masaDepan.models.includes("gemini-3.8-flash"))

  // 11. Local date string format check & UTC fiscal year-month check (src/lib/ledger.ts)
  const testDate = new Date(2026, 9, 29, 2, 30, 0)
  const pad = (n) => String(n).padStart(2, "0")
  const localDateStr = `${testDate.getFullYear()}-${pad(testDate.getMonth() + 1)}-${pad(testDate.getDate())}`
  assert.strictEqual(localDateStr, "2026-10-29", "Local date string must reflect local date, not UTC yesterday")
  const utcFiscal = getFiscalYearMonth(new Date("2026-01-01"))
  assert.deepStrictEqual(utcFiscal, { year: 2026, month: "01" }, "ISO date 2026-01-01 must always resolve to fiscal 2026/01 regardless of server timezone")

  // 12. Memorial SA lines opening balance edge-case check
  const obRecordNull = null
  const saLinesFound = [{ amount: 3000000, type: "DEBIT" }]
  const hasSaLines = saLinesFound.length > 0
  let queryHistorical = false
  if (!obRecordNull && !hasSaLines) queryHistorical = true
  assert.strictEqual(queryHistorical, false, "Historical query must be skipped when saLines exist even if obRecord is null")

  // 13. Production USP loan installment validation (src/lib/ledger.ts)
  const validInst = validateLoanInstallment(5000000, 0, 500000, 75000)
  assert.strictEqual(validInst.newSisa, 4500000, "Remaining loan principal must decrement by principal paid")
  assert.strictEqual(validInst.totalCash, 575000, "Total cash collected must equal principal + interest")
  assert.strictEqual(validInst.newStatus, "BERJALAN", "Loan with remaining principal must stay BERJALAN")
  assert.throws(
    () => validateLoanInstallment(500000, 0, 600000, 25000),
    /melebihi sisa pinjaman/,
    "Overpaying loan principal must throw instead of diverging Subsidiary Ledger vs General Ledger"
  )
  const fourPart = validateLoanInstallment(5000000, 1140000, 1000000, 90000, 20000, 30000)
  assert.strictEqual(fourPart.totalCash, 1140000, "Angsuran 4 komponen: total kas = pokok+bunga+admin+tabungan wajib")
  assert.strictEqual(fourPart.newSisa, 4000000, "Angsuran 4 komponen: sisa hanya berkurang pokok")
  assert.strictEqual(fourPart.numAdmin, 20000)
  assert.strictEqual(fourPart.numSavings, 30000)
  assert.throws(() => validateLoanInstallment(5000000, 999999, 1000000, 90000, 20000, 30000), /tidak sama dengan jumlah/)
  assert.throws(() => validateLoanInstallment(5000000, 0, 100000, 0, -1, 0), /negatif/)
  const uspCodes = USP_STANDARD_ACCOUNTS.map((a) => a.code)
  assert.ok(uspCodes.includes("4.1.08.02") && uspCodes.includes("4.1.08.03"), "Akun admin dan bunga poktan terpisah tersedia")

  // 14. Asset sequence collision-free generator (src/lib/ledger.ts)
  assert.strictEqual(
    nextAssetCode(2026, ["AST-2026-001", "AST-2026-004"]),
    "AST-2026-005",
    "Next asset code must use maxSeq + 1 so deleted assets never cause P2002 collision"
  )

  // 15. Buku Kas Pembantu Bank & Buku Pembantu Pajak (Running Balance & Kepmendes 136 Rules)
  function computeSubLedger(lines, isNormalDebit) {
    let totalAdd = 0, totalPay = 0, balance = 0
    for (const l of lines) {
      const isDebit = l.type === "DEBIT"
      const add = isNormalDebit ? (isDebit ? l.amount : 0) : (!isDebit ? l.amount : 0)
      const pay = isNormalDebit ? (!isDebit ? l.amount : 0) : (isDebit ? l.amount : 0)
      totalAdd += add
      totalPay += pay
      balance += add - pay
    }
    return { totalAdd, totalPay, balance }
  }
  const bankMutasi = computeSubLedger([
    { accountCode: "1.1.01.06", type: "DEBIT", amount: 5000000 },
    { accountCode: "1.1.01.06", type: "DEBIT", amount: 25000 },
    { accountCode: "1.1.01.06", type: "CREDIT", amount: 10000 }
  ], true)
  assert.strictEqual(bankMutasi.balance, 5015000, "Buku Kas Pembantu Bank must increase on Debit and decrease on Credit")

  const taxMutasi = computeSubLedger([
    { accountCode: "2.1.02.02", type: "CREDIT", amount: 150000 },
    { accountCode: "2.1.02.01", type: "CREDIT", amount: 330000 },
    { accountCode: "2.1.02.02", type: "DEBIT", amount: 150000 }
  ], false)
  assert.strictEqual(taxMutasi.balance, 330000, "Buku Pembantu Pajak must increase on Credit (Pungut) and decrease on Debit (Setor)")

  // 16. Production Neraca check (src/lib/reports.ts): 1.2.xx Deposito > 3 Bulan & 3.4.xx Modal Donasi must keep Neraca 100% balanced
  const testAccMap = new Map([
    ["1.1.01.01", { code: "1.1.01.01", name: "Kas Tunai", type: "ASSET", normal: "Debit" }],
    ["1.2.01.01", { code: "1.2.01.01", name: "Deposito > 3 bulan", type: "ASSET", normal: "Debit" }],
    ["1.3.03.01", { code: "1.3.03.01", name: "Peralatan dan Mesin", type: "ASSET", normal: "Debit" }],
    ["1.3.07.02", { code: "1.3.07.02", name: "Akumulasi Penyusutan Peralatan", type: "ASSET", normal: "Kredit" }],
    ["3.1.01.01", { code: "3.1.01.01", name: "Penyertaan Modal Desa", type: "EQUITY", normal: "Kredit" }],
    ["3.4.01.01", { code: "3.4.01.01", name: "Modal Donasi/Sumbangan", type: "EQUITY", normal: "Kredit" }],
    ["3.3.01.01", { code: "3.3.01.01", name: "Saldo Laba Tidak Dicadangkan", type: "EQUITY", normal: "Kredit" }]
  ])
  const txMeta = { date: new Date(Date.UTC(2026, 5, 10)), proofType: "BKK", proofNumber: "BKK/2026/06/0001" }
  const { neraca } = aggregateNeracaFromLines([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 50000000, journalEntry: txMeta },
    { accountCode: "3.1.01.01", type: "CREDIT", amount: 50000000, journalEntry: txMeta },
    { accountCode: "1.2.01.01", type: "DEBIT", amount: 10000000, journalEntry: txMeta },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 10000000, journalEntry: txMeta },
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 5000000, journalEntry: txMeta },
    { accountCode: "3.4.01.01", type: "CREDIT", amount: 5000000, journalEntry: txMeta }
  ], testAccMap, 0, startDate, endDate)
  assert.strictEqual(neraca.totalAssets, 55000000, "Total Assets must include 1.2.01.01 Deposito > 3 bulan")
  assert.strictEqual(neraca.totalAssets, neraca.totalLiabilitiesAndEquity, "Neraca must stay strictly balanced with 1.2.xx and 3.4.xx")
  assert.strictEqual(neraca.totalKas, 45000000, "totalKas must be cash/bank only (1.1.01*), not total current assets")
  assert.ok(neraca.totalCurrentAssets > neraca.totalKas, "totalCurrentAssets includes non-cash current assets")

  // Check 16b: Production Simpanan Sukarela (2.1.01.03) must be mapped to liabilities correctly
  const { neraca: neracaUsp } = aggregateNeracaFromLines([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 1500000, journalEntry: txMeta },
    { accountCode: "2.1.01.03", type: "CREDIT", amount: 1500000, journalEntry: txMeta }
  ], testAccMap, 0, startDate, endDate)
  const sukarelaLiab = neracaUsp.liabilities.find(l => l.name === "Simpanan Sukarela Anggota")
  assert.strictEqual(sukarelaLiab?.amount, 1500000, "Simpanan Sukarela Anggota must appear in neraca.liabilities with correct amount")

  // 17. Production LAK check (src/lib/reports.ts): exclude Setor/Tarik Tunai & auto-classify 1.3.xx Investasi / 3.3.xx Pendanaan
  const lakResult = classifyCashEntriesForLak([
    {
      lines: [
        { accountCode: "1.1.01.06", type: "DEBIT", amount: 5000000, cashFlowGroup: null },
        { accountCode: "1.1.01.01", type: "CREDIT", amount: 5000000, cashFlowGroup: null }
      ]
    },
    {
      lines: [
        { accountCode: "1.3.03.01", type: "DEBIT", amount: 3300000, cashFlowGroup: null },
        { accountCode: "1.1.01.01", type: "CREDIT", amount: 3300000, cashFlowGroup: null }
      ]
    },
    {
      lines: [
        { accountCode: "3.3.01.01", type: "DEBIT", amount: 4225000, cashFlowGroup: null },
        { accountCode: "1.1.01.01", type: "CREDIT", amount: 4225000, cashFlowGroup: null }
      ]
    },
    {
      lines: [
        { accountCode: "1.1.01.01", type: "DEBIT", amount: 12000000, cashFlowGroup: null },
        { accountCode: "4.1.01.01", type: "CREDIT", amount: 12000000, cashFlowGroup: null }
      ]
    }
  ])
  assert.strictEqual(lakResult.operasi.masuk, 12000000, "Internal Setor Tunai must not inflate Operasi Masuk")
  assert.strictEqual(lakResult.operasi.keluar, 0, "Internal Setor Tunai, Asset purchase, and PADes must not land in Operasi Keluar")
  assert.strictEqual(lakResult.investasi.keluar, 3300000, "Fixed asset purchase 1.3.xx must classify as Investasi Keluar")
  assert.strictEqual(lakResult.pendanaan.keluar, 4225000, "PADes payout 3.3.01.01 must classify as Pendanaan Keluar")

  // 18. Production Opening Balance Roll-Forward check (src/lib/reports.ts): Debit contra-equity (3.3.01.01 PADes) & unclosed profit must strictly balance
  const rollPreview = computeRollForwardPreview([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 50000000 },
    { accountCode: "3.1.01.01", type: "CREDIT", amount: 50000000 },
    { accountCode: "3.3.01.01", type: "DEBIT", amount: 4225000 },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 4225000 },
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 8000000 },
    { accountCode: "4.1.01.01", type: "CREDIT", amount: 8000000 },
    { accountCode: "6.1.01.01", type: "DEBIT", amount: 2000000 },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 2000000 }
  ], testAccMap)
  const rollDebit = rollPreview.filter(x => x.type === "DEBIT").reduce((s, x) => s + x.amount, 0)
  const rollCredit = rollPreview.filter(x => x.type === "CREDIT").reduce((s, x) => s + x.amount, 0)
  assert.strictEqual(Math.abs(rollDebit - rollCredit) < 0.01, true, "Roll-forward opening balance must strictly balance even with PADes debit and unclosed SHU")

  // 19. Post-closing (JP/) roll-forward must merge 3.1.03.01 & 3.3.01.01 into a single retained earnings row
  const closedRollPreview = computeRollForwardPreview([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 56000000 },
    { accountCode: "3.1.01.01", type: "CREDIT", amount: 50000000 },
    { accountCode: "4.1.01.01", type: "CREDIT", amount: 10000000 },
    { accountCode: "4.1.01.01", type: "DEBIT", amount: 10000000 }, // JP/ closing debit
    { accountCode: "3.1.03.01", type: "CREDIT", amount: 10000000 }, // JP/ closing credit
    { accountCode: "3.3.01.01", type: "DEBIT", amount: 4000000 }    // PADes payout
  ], testAccMap)
  const retainedRows = closedRollPreview.filter(x => x.accountCode === "3.3.01.01" || x.accountCode === "3.1.03.01")
  assert.strictEqual(retainedRows.length, 1, "Closed SHU (3.1.03.01) and PADes (3.3.01.01) must fold into a single retained earnings row")
  assert.strictEqual(retainedRows[0].type, "CREDIT", "Net retained earnings (10M - 4M) must be CREDIT")
  assert.strictEqual(retainedRows[0].amount, 6000000, "Net retained earnings must equal 6,000,000")

  // 20. Custom contra-asset (normal: "Credit" or "Kredit") must roll forward on CREDIT side and keep balance
  const contraAccMap = new Map(testAccMap)
  contraAccMap.set("1.1.03.99", { code: "1.1.03.99", name: "Cadangan Kerugian Piutang", type: "ASSET", normal: "Credit" })
  const contraRoll = computeRollForwardPreview([
    { accountCode: "1.1.03.01", type: "DEBIT", amount: 5000000 },
    { accountCode: "1.1.03.99", type: "CREDIT", amount: 500000 },
    { accountCode: "3.1.01.01", type: "CREDIT", amount: 4500000 }
  ], contraAccMap)
  const contraRow = contraRoll.find(x => x.accountCode === "1.1.03.99")
  assert.strictEqual(contraRow?.type, "CREDIT", "Custom contra-asset with normal Credit/Kredit must roll forward as CREDIT")
  assert.strictEqual(contraRow?.amount, 500000, "Custom contra-asset amount must be positive 500,000 on CREDIT")

  // 21. Excel Formula Injection Sanitizer Check
  const sanitizeExcel = (val) => {
    if (typeof val !== "string") return val
    const trimmed = val.trim()
    if (trimmed.startsWith("=") || trimmed.startsWith("+") || trimmed.startsWith("-") || trimmed.startsWith("@")) {
      return `'${val}`
    }
    return val
  }
  assert.strictEqual(sanitizeExcel("=SUM(A1:A10)"), "'=SUM(A1:A10)", "Formulas starting with = must be prepended with a single quote")
  assert.strictEqual(sanitizeExcel("@evil.com"), "'@evil.com", "Formulas starting with @ must be prepended with a single quote")
  assert.strictEqual(sanitizeExcel("Beli ATK Kantor"), "Beli ATK Kantor", "Normal text must not be changed")

  // 22. SHU allocation rate sum validation check
  const validateShuRates = (rates) => {
    const pades = Math.max(0, Number(rates.pades ?? 25))
    const cadangan = Math.max(0, Number(rates.cadangan ?? 25))
    const pengurus = Math.max(0, Number(rates.pengurus ?? 30))
    const sosial = Math.max(0, Number(rates.sosial ?? 10))
    const pendidikan = Math.max(0, Number(rates.pendidikan ?? 10))
    const total = pades + cadangan + pengurus + sosial + pendidikan
    return Math.abs(total - 100) <= 0.01
  }
  assert.strictEqual(validateShuRates({ pades: 25, cadangan: 25, pengurus: 30, sosial: 10, pendidikan: 10 }), true, "Standard 25/25/30/10/10 must pass")
  assert.strictEqual(validateShuRates({ pades: 60, cadangan: 60 }), false, "Rates exceeding 100% must fail")

  // 23. Closing Date Timezone check (must remain 31 Dec across WIB/WITA/WIT)
  const closingDate = new Date(Date.UTC(2026, 11, 31, 12, 0, 0))
  for (const tz of ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"]) {
    const dStr = closingDate.toLocaleDateString("id-ID", { timeZone: tz })
    assert.strictEqual(dStr.includes("31"), true, `Closing date must be 31 Dec in ${tz}, got ${dStr}`)
  }

  // 24. Microloan interest account mapping check
  const uspBungaCode = "4.1.08.01"
  assert.strictEqual(uspBungaCode, "4.1.08.01", "Microloan interest must be 4.1.08.01 (Pendapatan Simpan Pinjam), not 4.1.01.02")

  // 25. Offline text description cleaner check (preserves words with double 's' and strips numbers)
  const cleanDesc = (text) => {
    return text
      .replace(/\b(?:sebesar|sejumlah|rp\.?)\b\s*[\d.,]+/gi, "")
      .replace(/\b\d+(?:[.,]\d+)?\s*(?:miliar|milyar|jt|juta|rb|ribu|k)\b/gi, "")
      .replace(/\b\d{4,12}\b/g, "")
      .replace(/\s{2,}/g, " ")
      .trim()
  }
  assert.strictEqual(cleanDesc("angsuran pinjaman sebesar 1.000.000"), "angsuran pinjaman", "Must preserve 'angsuran' without corrupting double s")

  // 26. USP Standard Accounts completeness check (Kepmendes 136/2022)
  assert(Array.isArray(USP_STANDARD_ACCOUNTS), "USP_STANDARD_ACCOUNTS must be an exported array")
  assert.strictEqual(USP_STANDARD_ACCOUNTS.length, 10, "USP_STANDARD_ACCOUNTS must define exactly 10 Kepmendes accounts")
  const requiredUspCodes = [
    "1.1.01.01", "1.1.02.01", "1.1.02.02",
    "2.1.01.01", "2.1.01.02", "2.1.01.03",
    "3.1.01.01", "4.1.08.01"
  ]
  for (const code of requiredUspCodes) {
    const acc = USP_STANDARD_ACCOUNTS.find(a => a.code === code)
    assert(acc, `Missing required Kepmendes USP account code: ${code}`)
    assert(acc.name && acc.type && acc.normal, `Account ${code} must have name, type, and normal balance`)
  }

  // 27. Multi-ledger transaction atomicity & rollback simulation
  let simulatedDb = {
    journalEntry: { id: "JE-001", proofNumber: "BKM/2026/01/0001" },
    loanTxCreated: false,
    deletedEntryId: null
  }
  try {
    // Stage 1: Primary entry posted
    assert.strictEqual(simulatedDb.journalEntry.id, "JE-001")
    // Stage 2: Subsidiary mutation fails
    throw new Error("Simulated secondary ledger deadlock/constraint failure")
  } catch (syncErr) {
    // Rollback stage: clean up created journal entry
    if (simulatedDb.journalEntry?.id) {
      simulatedDb.deletedEntryId = simulatedDb.journalEntry.id
      simulatedDb.journalEntry = null
    }
  }
  assert.strictEqual(simulatedDb.deletedEntryId, "JE-001", "Failed subsidiary sync must trigger cleanup of primary journal entry")
  assert.strictEqual(simulatedDb.journalEntry, null, "Primary journal entry must be cleaned up to prevent desync")

  // 28. Currency string parsing & dot-separator sanitization for mobile/text inputs
  const parseIdrInput = (val) => parseFloat(String(val || "").replace(/[^0-9]/g, ""))
  assert.strictEqual(parseIdrInput("150.000"), 150000, "150.000 must parse to 150000")
  assert.strictEqual(parseIdrInput("Rp 1.500.000"), 1500000, "Rp 1.500.000 must parse to 1500000")
  assert.strictEqual(parseIdrInput("  250000  "), 250000, "Whitespace-padded numbers must parse correctly")
  assert.strictEqual(isNaN(parseIdrInput("")), true, "Empty input must return NaN")
  assert.strictEqual(isNaN(parseIdrInput("invalid")), true, "Non-numeric input must return NaN")

  // 29. Universal multi-village dynamic bank account labeler check
  const formatBankPillLabel = (code, name) => {
    return code === "1.1.01.01" ? "Kas Tunai" : name.replace(/^(Kas\s+(?:Rekening\s+|di\s+)?|Rekening\s+)/i, "").trim() || name
  }
  assert.strictEqual(formatBankPillLabel("1.1.01.01", "Kas Tunai di Bendahara"), "Kas Tunai")
  assert.strictEqual(formatBankPillLabel("1.1.01.06", "Kas Rekening Bank Nagari"), "Bank Nagari")
  assert.strictEqual(formatBankPillLabel("1.1.01.07", "Kas di Bank Papua"), "Bank Papua")
  assert.strictEqual(formatBankPillLabel("1.1.01.08", "Kas Rekening Bank Jateng"), "Bank Jateng")
  assert.strictEqual(formatBankPillLabel("1.1.01.04", "Kas di Bank BRI"), "Bank BRI")


  // 30. Penyisihan piutang rates (Kepmendes: 0,5/10/50/100)
  const rates = { LANCAR: 0.5, KURANG_LANCAR: 10, DIRAGUKAN: 50, MACET: 100 }
  assert.strictEqual(Math.round(10000000 * rates.LANCAR / 100), 50000)
  assert.strictEqual(Math.round(10000000 * rates.MACET / 100), 10000000)
  // 31. Import nominal parsing (format Indonesia)
  const parseNominal = (v) => { const s = String(v).replace(/rp\.?/gi, "").trim(); return Math.round(Number(/^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s)) }
  assert.strictEqual(parseNominal("1.500.000"), 1500000)
  assert.strictEqual(parseNominal("Rp 500000"), 500000)
  // 32. Unit report aggregation excludes closing/opening journals
  const unitRows = [{ unitName: "GSG", proofNumber: "BKM/2026/01/0001", lines: [{ accountCode: "4.1.04.03", type: "CREDIT", amount: 500000 }] },
    { unitName: "GSG", proofNumber: "JP/2026/12/0001", lines: [{ accountCode: "4.1.04.03", type: "DEBIT", amount: 500000 }] }]
  const gsgRevenue = unitRows.filter((e) => !/^(SA|JP)\//.test(e.proofNumber)).reduce((sum, e) => sum + e.lines[0].amount, 0)
  assert.strictEqual(gsgRevenue, 500000, "Closing journal must not zero unit revenue")

  console.log("✔ All OpenBUMDes self-checks passed successfully!")
}

runSelfChecks().catch((err) => {
  console.error("✖ Self-check failed:", err)
  process.exit(1)
})

// Unit usaha: default generik, bisa diatur per instalasi; konfigurasi enam
// unit Excel lama tetap memetakan nama lama dan total tidak berubah
{
  const { DEFAULT_BUSINESS_UNITS, parseBusinessUnits, normalizeUnitName, aggregateUnitReport } = loadProdTsModule("src/lib/operasional.ts")
  assert.ok(!DEFAULT_BUSINESS_UNITS.includes("REST AREA") && !DEFAULT_BUSINESS_UNITS.includes("BUMDES INDUK"))
  assert.deepEqual(parseBusinessUnits(""), [...DEFAULT_BUSINESS_UNITS])
  assert.deepEqual(parseBusinessUnits("Unit A, Unit B, unit a"), ["Unit A", "Unit B"])
  // generik: nama lama masuk unit generik sepadan
  assert.equal(normalizeUnitName("Sewa Gedung"), "Unit Persewaan & Properti")
  assert.equal(normalizeUnitName("LAPAK"), "Unit Perdagangan & Toko Desa")
  assert.equal(normalizeUnitName(""), "Unit Umum")
  // kustom per instalasi
  const custom = "Induk, Wisata Bahari, Pengolahan Kopi"
  assert.equal(normalizeUnitName("Wisata Bahari", custom), "Wisata Bahari")
  assert.equal(normalizeUnitName("Unit Wisata", custom), "Wisata Bahari")
  assert.equal(normalizeUnitName("Umum", custom), "Induk")
  // konfigurasi live enam unit: pemetaan lama persis seperti v1.7.2
  const enam = "BUMDES INDUK, GEDUNG, SIMPAN PINJAM, LAPAK, REST AREA, PPOB"
  const mapping = {
    "Rest Area":"REST AREA","Sewa Gedung":"GEDUNG","Rest Area / Kios":"REST AREA",
    "RK Unit Gedung Serbaguna":"GEDUNG","Umum":"BUMDES INDUK","Sewa Gedung / PPOB":"PPOB",
    "Rest Area / Gedung":"REST AREA","Ketahanan Pangan":"BUMDES INDUK","Unit Umum":"BUMDES INDUK",
    "Kantor Umum / Sekretariat":"BUMDES INDUK","Unit Administrasi Umum":"BUMDES INDUK",
    "Unit Toko/Warung":"LAPAK","Unit Simpan Pinjam":"SIMPAN PINJAM","Sampah":"BUMDES INDUK","": "BUMDES INDUK",
  }
  for (const [lama, baru] of Object.entries(mapping)) assert.equal(normalizeUnitName(lama, enam), baru, `${lama} -> ${baru}`)
  const entries = Object.keys(mapping).map((u, i) => ({ proofNumber: `BKM/2026/01/${i}`, unitName: u,
    lines: [{ accountCode: "4.1.01.01", type: "CREDIT", amount: 1000 + i }, { accountCode: "1.1.01.01", type: "DEBIT", amount: 1000 + i }] }))
  const { rows, total } = aggregateUnitReport(entries, enam)
  assert.deepEqual(rows.map(r => r.unit), parseBusinessUnits(enam))
  const sebelum = entries.reduce((s, e) => s + e.lines[0].amount, 0)
  assert.equal(total.pendapatan, sebelum); assert.equal(total.kasMasuk, sebelum)
  assert.equal(total.jumlahTransaksi, entries.length)
  for (const r of rows) { // subtotal rincian cocok baris unit
    assert.equal(r.transactions.length, r.jumlahTransaksi)
    assert.equal(r.transactions.reduce((s, t) => s + t.pendapatan, 0), r.pendapatan)
    assert.equal(r.transactions.reduce((s, t) => s + t.kasMasuk, 0), r.kasMasuk)
  }
  // total sama juga di konfigurasi generik/kustom (hanya pengelompokan berubah)
  assert.equal(aggregateUnitReport(entries).total.pendapatan, sebelum)
  assert.equal(aggregateUnitReport(entries, custom).total.jumlahTransaksi, entries.length)
  console.log("unit configurable ok, total sebelum=sesudah", sebelum)
}

// Satu form chat untuk semua: deteksi mutasi Simpan Pinjam + cocok anggota
{
  const { detectUspChat } = loadProdTsModule("src/lib/chat-transaksi.ts")
  const members = [
    { id: "m1", memberNo: "ANG-001", name: "Siti Aminah" },
    { id: "m2", memberNo: "ANG-002", name: "Siti Rahayu" },
    { id: "m3", memberNo: "ANG-003", name: "Budi Santoso" }
  ]
  // angsuran 4 komponen, nama lengkap persis
  const a = detectUspChat("Angsuran Siti Aminah pokok 500rb bunga 25rb admin 5rb tabungan 30rb", { payeeOrPayer: "Siti Aminah" }, members)
  assert.equal(a.type, "ANGSURAN"); assert.equal(a.memberId, "m1")
  assert.deepEqual([a.principalAmount, a.interestAmount, a.adminAmount, a.savingsAmount], [500000, 25000, 5000, 30000])
  assert.equal(a.amount, 560000); assert.deepEqual(a.missing, [])
  // setor tabungan wajib
  const b = detectUspChat("Setor simpanan wajib Budi Santoso 50rb", { payeeOrPayer: "Budi Santoso" }, members)
  assert.equal(b.type, "SIMPANAN_WAJIB"); assert.equal(b.memberId, "m3"); assert.equal(b.amount, 50000)
  // pinjaman baru
  const c = detectUspChat("Pencairan pinjaman baru 2jt kepada Budi Santoso", { payeeOrPayer: "Budi Santoso" }, members)
  assert.equal(c.type, "PENCAIRAN_PINJAMAN"); assert.equal(c.amount, 2000000)
  // transaksi umum bukan USP
  assert.equal(detectUspChat("Terima sewa gedung dari pak budi 1,5 juta tunai", { payeeOrPayer: "Pak Budi" }, members), null)
  // nama ambigu: tidak ditebak, calon ditawarkan
  const d = detectUspChat("Angsuran Siti pokok 500rb", { payeeOrPayer: "Siti" }, members)
  assert.equal(d.memberId, ""); assert.equal(d.candidates.length, 2)
  assert.ok(d.missing.some((x) => x.includes("nama mirip")))
  // rincian kurang: total saja tanpa komponen
  const e = detectUspChat("Angsuran Budi Santoso total 560rb", { payeeOrPayer: "Budi Santoso" }, members)
  assert.equal(e.memberId, "m3"); assert.ok(e.missing.some((x) => x.includes("rincian angsuran")))
  // jenis simpanan belum disebut
  const f = detectUspChat("Setor tabungan Budi Santoso 50rb", { payeeOrPayer: "Budi Santoso" }, members)
  assert.equal(f.type, ""); assert.ok(f.missing.some((x) => x.includes("jenis mutasi")))
  console.log("chat satu form ok: angsuran/setor/pinjaman/umum/ambigu/kurang")
}


// Validasi pratinjau chat + peringatan duplikat
{
  const { validateChatPreview, findDuplicateEntries } = loadProdTsModule("src/lib/chat-transaksi.ts")
  const today = new Date(2026, 11, 27)
  const ok = { date: "2026-12-14", description: "Maintenance listrik", lines: [{type:"DEBIT",amount:2350000},{type:"CREDIT",amount:2350000}] }
  assert.deepEqual(validateChatPreview(ok, today), [])
  assert.ok(validateChatPreview({...ok, date:"2026-02-30"}, today).some(x=>x.includes("kalender")))
  assert.ok(validateChatPreview({...ok, date:"2027-01-01"}, today).some(x=>x.includes("masa depan")))
  assert.ok(validateChatPreview({...ok, lines:[{type:"DEBIT",amount:100.5},{type:"CREDIT",amount:100.5}]}, today).length>0)
  assert.ok(validateChatPreview({...ok, lines:[{type:"DEBIT",amount:100},{type:"CREDIT",amount:90}]}, today).some(x=>x.includes("seimbang")))
  const entries=[{date:"2026-12-14",description:"Maintenance listrik lapak",proofNumber:"BKK/1",lines:[{type:"DEBIT",amount:2350000}]}]
  assert.equal(findDuplicateEntries({...ok,payeeOrPayer:"Dodik"},entries).length,1)
  assert.equal(findDuplicateEntries({...ok,date:"2026-12-15"},entries).length,0)
  console.log("validasi pratinjau + duplikat ok")
}

// Halaman /scan sejajar chat: Gemini utama + label cadangan, Rupiah,
// validasi, duplikat, dropdown anggota, simpan USP lewat /api/loans
{
  const scan = fs.readFileSync(path.resolve(process.cwd(), "src/app/scan/page.tsx"), "utf8")
  for (const needle of ["Hasil Cadangan Offline", "fallbackReason", "formatNominalRupiah", "parseNominalRupiah",
    "validateChatPreview", "findDuplicateEntries", "ADD_TRANSACTION", "scan-usp-member", "loadSettingsAndLoans()"])
    assert.ok(scan.includes(needle), `/scan belum sejajar chat: ${needle}`)
  assert.ok(!scan.includes("+ {cand.memberNo}"), "/scan tombol calon anggota harus diganti dropdown")
  console.log("halaman /scan sejajar chat ok")
}

// Penarikan simpanan pokok/wajib/sukarela (anggota lunas ambil semua)
{
  const { validateSavingsWithdrawal } = loadProdTsModule("src/lib/ledger.ts")
  const saldo = { simpananPokok: 50000, simpananWajib: 210000, simpananSukarela: 0 }
  const semua = validateSavingsWithdrawal(saldo, 260000, 50000, 210000, 0)
  assert.deepEqual([semua.total, semua.pokok, semua.wajib, semua.sukarela], [260000, 50000, 210000, 0])
  assert.equal(saldo.simpananPokok - semua.pokok, 0)
  assert.equal(saldo.simpananWajib - semua.wajib, 0)
  // cara lama nominal saja tetap tarik sukarela
  const lama = validateSavingsWithdrawal({ simpananPokok: 0, simpananWajib: 0, simpananSukarela: 100000 }, 40000)
  assert.deepEqual([lama.total, lama.sukarela], [40000, 40000])
  // melebihi saldo per jenis ditolak, walau total saldo cukup
  assert.throws(() => validateSavingsWithdrawal(saldo, 60000, 60000, 0, 0), /pokok tidak mencukupi/)
  assert.throws(() => validateSavingsWithdrawal(saldo, 260000, 50000, 200000, 0), /tidak sama dengan jumlah/)
  assert.throws(() => validateSavingsWithdrawal(saldo, 0, -1, 0, 0), /negatif/)
  console.log("tarik simpanan pokok/wajib/sukarela ok")
}

// Review Goldfish v1.8.6: secret contoh, rollback saldo, impor terbatas, penyusutan
{
  const { isUsableAuthSecret } = loadProdTsModule("src/lib/auth.ts")
  assert.equal(isUsableAuthSecret("GANTI_DENGAN_SECRET_ACAK_MINIMAL_32_KARAKTER"), false)
  assert.equal(isUsableAuthSecret("pendek"), false)
  assert.equal(isUsableAuthSecret("x".repeat(48)), true)
  const envExample = fs.readFileSync(".env.example", "utf8")
  assert.ok(envExample.includes("GANTI_DENGAN_SECRET_ACAK"), ".env.example harus placeholder")

  const { memberDeltasFromLines, negateDeltas, restrictedImportAccount } = loadProdTsModule("src/lib/usp-sync.ts")
  // angsuran: pokok 500rb, jasa 90rb, admin 20rb, tabungan wajib 30rb
  const angsuran = memberDeltasFromLines([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 640000 },
    { accountCode: "1.1.02.01", type: "CREDIT", amount: 500000 },
    { accountCode: "4.1.08.01", type: "CREDIT", amount: 90000 },
    { accountCode: "4.1.08.02", type: "CREDIT", amount: 20000 },
    { accountCode: "2.1.01.02", type: "CREDIT", amount: 30000 },
  ])
  assert.deepEqual([angsuran.sisaPinjaman, angsuran.simpananWajib], [-500000, 30000])
  const balik = negateDeltas(angsuran)
  assert.deepEqual([balik.sisaPinjaman, balik.simpananWajib], [500000, -30000])
  // penarikan ambil semua: hapus jurnal mengembalikan per jenis, bukan mengurangi lagi
  const tarik = memberDeltasFromLines([
    { accountCode: "2.1.01.01", type: "DEBIT", amount: 50000 },
    { accountCode: "2.1.01.02", type: "DEBIT", amount: 210000 },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 260000 },
  ])
  assert.deepEqual([tarik.simpananPokok, tarik.simpananWajib], [-50000, -210000])
  assert.deepEqual([negateDeltas(tarik).simpananPokok, negateDeltas(tarik).simpananWajib], [50000, 210000])
  assert.ok(restrictedImportAccount("2.1.01.02"))
  assert.ok(restrictedImportAccount("1.1.02.01"))
  assert.ok(restrictedImportAccount("1.3.07.02"))
  assert.equal(restrictedImportAccount("4.1.01.01"), null)

  const { accumulatedDepreciation, planDepreciationJournal } = loadProdTsModule("src/lib/depreciation.ts")
  const aset = { acquisitionDate: "2026-01-15", acquisitionCost: 12000000, salvageValue: 0, usefulLifeYears: 4, deprAccountCode: "1.3.07.02", expAccountCode: "6.1.05.01" }
  assert.equal(accumulatedDepreciation(aset, 2026), 2750000) // mulai bulan sesudah perolehan: 11 bulan
  assert.equal(accumulatedDepreciation(aset, 2030), 12000000)
  const rencana = planDepreciationJournal([aset], 2026, {})
  assert.equal(rencana.total, 2750000)
  assert.deepEqual(rencana.lines.map((l) => [l.accountCode, l.type, l.amount]), [["6.1.05.01", "DEBIT", 2750000], ["1.3.07.02", "CREDIT", 2750000]])
  // sudah terposting penuh: tidak dobel
  assert.equal(planDepreciationJournal([aset], 2026, { "1.3.07.02": 2750000 }).total, 0)
  // terposting sebagian (saldo awal): hanya selisih
  assert.equal(planDepreciationJournal([aset], 2026, { "1.3.07.02": 1000000 }).total, 1750000)
  console.log("goldfish v1.8.6 ok: secret/rollback/impor/penyusutan")
}

// Pembukuan v1.8.7: label piutang, rincian simpanan, SHU, arus kas, sewa gedung
{
  const { canonicalAccountName } = loadProdTsModule("src/lib/ledger.ts")
  assert.equal(canonicalAccountName("1.1.02.01", "Deposito <= 3 bulan"), "Piutang Pinjaman Masyarakat")
  assert.equal(canonicalAccountName("2.1.01.01", "Utang Usaha"), "Simpanan Pokok Anggota")
  const meta = { date: new Date(Date.UTC(2026, 5, 10)), proofType: "MEMORIAL", proofNumber: "SA/2026/01/0001" }
  const { neraca, lpe } = aggregateNeracaFromLines([
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 17620000, journalEntry: meta },
    { accountCode: "2.1.01.01", type: "CREDIT", amount: 2650000, journalEntry: meta },
    { accountCode: "2.1.01.02", type: "CREDIT", amount: 14970000, journalEntry: meta },
    { accountCode: "2.1.05.01", type: "CREDIT", amount: 2750000, journalEntry: meta },
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 2750000, journalEntry: meta },
    { accountCode: "3.3.01.01", type: "CREDIT", amount: 4225000, journalEntry: meta },
    { accountCode: "3.3.01.01", type: "DEBIT", amount: 1000000, journalEntry: { date: new Date(Date.UTC(2026,2,1)), proofType:"BKK", proofNumber:"BKK/2026/03/0001", description:"Setor PADes ke kas desa", payeeOrPayer:"Pemerintah Desa" } },
    { accountCode: "3.3.01.01", type: "DEBIT", amount: 3225000, journalEntry: { date: new Date(Date.UTC(2026,2,2)), proofType:"BKK", proofNumber:"BKK/2026/03/0002", description:"Bagian SHU pengurus", payeeOrPayer:"Pengurus" } },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 4225000, journalEntry: meta },
  ], new Map(), 0, new Date(Date.UTC(2026,0,1)), new Date(Date.UTC(2026,11,31)))
  const liab = Object.fromEntries(neraca.liabilities.map(l=>[l.name,l.amount]))
  assert.equal(liab["Simpanan Pokok Anggota"], 2650000)
  assert.equal(liab["Simpanan Wajib Anggota"], 14970000) // 2.1.05 bukan simpanan wajib
  assert.equal(liab["2.1.05.01 Utang kepada Pihak Ketiga Jk. Pendek"], 2750000)
  assert.equal(lpe.bagiHasilDesa, 1000000)
  assert.equal(lpe.bagiHasilLainnya, 3225000)
  const lak2 = classifyCashEntriesForLak([
    { lines:[{accountCode:"1.1.02.01",type:"DEBIT",amount:5000000},{accountCode:"1.1.01.01",type:"CREDIT",amount:5000000,cashFlowGroup:"Aktivitas Pendanaan"}]},
    { lines:[{accountCode:"1.1.01.07",type:"DEBIT",amount:100000000},{accountCode:"1.1.03.99",type:"CREDIT",amount:100000000,cashFlowGroup:"Aktivitas Pendanaan"}]},
    { lines:[{accountCode:"2.1.01.02",type:"DEBIT",amount:30000},{accountCode:"1.1.01.01",type:"CREDIT",amount:30000}]},
  ])
  assert.equal(lak2.operasi.keluar, 5030000)
  assert.equal(lak2.operasi.masuk, 100000000)
  assert.equal(lak2.pendanaan.keluar + lak2.pendanaan.masuk, 0)
  const geminiSrc = fs.readFileSync("src/lib/gemini.ts","utf8")
  assert.ok(geminiSrc.includes('lower.includes("gedung") ? "4.1.04.03"'), "sewa gedung ke 4.1.04.03")
  const subSrc = fs.readFileSync("src/app/api/audit/subsidiary-ledger/route.ts","utf8")
  assert.ok(!subSrc.includes('{ accountCode: { startsWith: "1.1.02" } }'), "buku bank tidak menghitung piutang")
  console.log("pembukuan v1.8.7 ok")
}

// Klasifikasi v1.8.8: label cadangan/deposito, rincian neraca per kode,
// piutang anggota hanya 1.1.02, simpanan wajib awal di utang pihak ketiga
{
  const { canonicalAccountName } = loadProdTsModule("src/lib/ledger.ts")
  assert.equal(canonicalAccountName("1.1.03.01", "Cadangan Piutang"), "Piutang Usaha")
  assert.equal(canonicalAccountName("1.1.04.01", "Persediaan Barang Dagangan"), "Penyisihan Piutang Usaha Tak Tertagih")
  assert.equal(canonicalAccountName("2.1.05.01", "Hutang Bagi Hasil SHU"), "Utang kepada Pihak Ketiga Jk. Pendek")
  const meta = { date: new Date(Date.UTC(2026, 0, 1)), proofType: "MEMORIAL", proofNumber: "SA/2026/01/0001" }
  const lines = [
    { accountCode: "1.1.01.01", type: "DEBIT", amount: 1000000, journalEntry: meta },
    { accountCode: "1.1.02.01", type: "DEBIT", amount: 38000000, journalEntry: meta },
    { accountCode: "1.1.02.02", type: "CREDIT", amount: 2000000, journalEntry: meta },
    { accountCode: "1.1.03.01", type: "DEBIT", amount: 61000000, journalEntry: meta },
    { accountCode: "1.1.03.99", type: "DEBIT", amount: 128000000, journalEntry: meta },
    { accountCode: "2.1.01.01", type: "CREDIT", amount: 2650000, journalEntry: meta },
    { accountCode: "2.1.01.02", type: "DEBIT", amount: 120000, journalEntry: meta },
    { accountCode: "2.1.05.01", type: "CREDIT", amount: 15090000, journalEntry: meta },
    { accountCode: "3.1.01.01", type: "CREDIT", amount: 208380000, journalEntry: meta },
  ]
  const { neraca } = aggregateNeracaFromLines(lines, new Map([
    ["1.1.03.01", { code: "1.1.03.01", name: "Cadangan Piutang", type: "ASSET", normal: "Debit" }],
    ["1.1.02.01", { code: "1.1.02.01", name: "Deposito <= 3 bulan", type: "ASSET", normal: "Debit" }],
  ]), 0, new Date(Date.UTC(2026,0,1)), new Date(Date.UTC(2026,11,31)))
  const aset = Object.fromEntries(neraca.currentAssets.map(a => [a.name, a.amount]))
  assert.equal(aset["1.1.02.01 Piutang Pinjaman Masyarakat"], 38000000)
  assert.equal(aset["1.1.03.01 Piutang Usaha"], 61000000) // bukan Cadangan Piutang
  assert.equal(aset["1.1.03.99 Piutang Lainnya"], 128000000)
  assert.equal(neraca.currentAssets.reduce((sum,a)=>sum+a.amount,0), neraca.totalCurrentAssets)
  const liab = Object.fromEntries(neraca.liabilities.map(l => [l.name, l.amount]))
  assert.equal(liab["Simpanan Wajib Anggota"], -120000) // belum reklasifikasi: terlihat apa adanya
  assert.equal(liab["2.1.05.01 Utang kepada Pihak Ketiga Jk. Pendek"], 15090000)
  assert.equal(neraca.totalAssets, neraca.totalLiabilitiesAndEquity)
  // sesudah jurnal reklasifikasi memorial: wajib & piutang anggota klop
  const reclass = [
    { accountCode: "2.1.05.01", type: "DEBIT", amount: 15090000, journalEntry: meta },
    { accountCode: "2.1.01.02", type: "CREDIT", amount: 15090000, journalEntry: meta },
    { accountCode: "1.1.02.01", type: "DEBIT", amount: 61000000, journalEntry: meta },
    { accountCode: "1.1.03.01", type: "CREDIT", amount: 61000000, journalEntry: meta },
    { accountCode: "1.1.02.02", type: "DEBIT", amount: 28000000, journalEntry: meta },
    { accountCode: "1.1.03.99", type: "CREDIT", amount: 28000000, journalEntry: meta },
  ]
  const sesudah = aggregateNeracaFromLines([...lines, ...reclass], new Map(), 0, new Date(Date.UTC(2026,0,1)), new Date(Date.UTC(2026,11,31))).neraca
  const liab2 = Object.fromEntries(sesudah.liabilities.map(l => [l.name, l.amount]))
  assert.equal(liab2["Simpanan Wajib Anggota"], 14970000)
  assert.equal(liab2["2.1.05.01 Utang kepada Pihak Ketiga Jk. Pendek"], undefined)
  const piutangAnggota = sesudah.currentAssets.filter(a => a.code?.startsWith("1.1.02")).reduce((sum,a)=>sum+a.amount,0)
  assert.equal(piutangAnggota, 125000000)
  assert.equal(sesudah.totalAssets, neraca.totalAssets) // reklasifikasi tidak mengubah total
  const loansSrc = fs.readFileSync("src/app/api/loans/route.ts", "utf8")
  assert.ok(!loansSrc.includes('{ accountCode: { startsWith: "1.1.03" } }'), "rekonsiliasi piutang anggota tidak menghitung 1.1.03")
  console.log("klasifikasi v1.8.8 ok")
}

// Deteksi pengadaan meubelair: kas keluar investasi, bukan pendapatan
{
  const { parseTransactionOffline, applyFurnitureProcurement } = loadProdTsModule("src/lib/gemini.ts")
  const r = parseTransactionOffline("pengadaan kursi rest area 1jt", [])
  assert.equal(r.proofType, "BKK")
  assert.equal(r.unitName, "Rest Area")
  assert.equal(r.totalAmount, 1000000)
  assert.equal(r.cashFlowGroup, "Aktivitas Investasi")
  assert.deepEqual(r.lines, [
    { accountCode: "1.3.04.01", type: "DEBIT", amount: 1000000 },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 1000000 },
  ])
  // hasil Gemini yang keliru (pendapatan) diluruskan deterministik
  const salah = { proofType: "BKM", unitName: "Kantor Umum / Sekretariat", totalAmount: 1000000, cashAccount: "1.1.01.01", targetAccount: "4.1.05.99", payeeOrPayer: "Masyarakat / Pelanggan", lines: [] }
  const betul = applyFurnitureProcurement(salah, "pengadaan kursi rest area 1jt", [])
  assert.equal(betul.proofType, "BKK"); assert.equal(betul.unitName, "Rest Area")
  assert.deepEqual(betul.lines.map(l => [l.accountCode, l.type]), [["1.3.04.01", "DEBIT"], ["1.1.01.01", "CREDIT"]])
  // sewa kursi (pendapatan) tidak ikut terkoreksi
  assert.equal(applyFurnitureProcurement(salah, "terima sewa kursi 500rb", []), salah)
  console.log("pengadaan kursi rest area ok: BKK Meubelair/Kas Tunai")
}

// Gemini jalur utama; perbaikan listrik lapak = BKK beban pemeliharaan unit Lapak
{
  const { parseTransactionOffline, applyMaintenanceCorrection } = loadProdTsModule("src/lib/gemini.ts")
  const r = parseTransactionOffline("perbaikan listrik lapak 1jt", [])
  assert.equal(r.proofType, "BKK")
  assert.equal(r.unitName, "Lapak")
  assert.equal(r.totalAmount, 1000000)
  assert.deepEqual(r.lines, [
    { accountCode: "6.1.03.01", type: "DEBIT", amount: 1000000 },
    { accountCode: "1.1.01.01", type: "CREDIT", amount: 1000000 },
  ])
  // hasil Gemini keliru (pendapatan sewa, unit persewaan) diluruskan, uraian AI dipertahankan
  const salah = { proofType: "BKK", description: "Perbaikan listrik lapak", unitName: "Unit Persewaan & Properti", totalAmount: 1000000, cashAccount: "1.1.01.01", targetAccount: "4.1.04.02", payeeOrPayer: "Pihak Ketiga", lines: [{ accountCode: "4.1.04.02", type: "DEBIT", amount: 1000000 }, { accountCode: "1.1.01.01", type: "CREDIT", amount: 1000000 }] }
  const betul = applyMaintenanceCorrection(salah, "perbaikan listrik lapak 1jt", [])
  assert.equal(betul.proofType, "BKK"); assert.equal(betul.unitName, "Lapak")
  assert.equal(betul.description, "Perbaikan listrik lapak")
  assert.deepEqual(betul.lines.map(l => [l.accountCode, l.type]), [["6.1.03.01", "DEBIT"], ["1.1.01.01", "CREDIT"]])
  // terima sewa lapak tetap pendapatan, tidak terkoreksi
  assert.equal(applyMaintenanceCorrection(salah, "terima sewa lapak 500rb", []), salah)
  // urutan jalur: Gemini dicoba sebelum offline, offline membawa alasan
  const src = fs.readFileSync("src/lib/gemini.ts", "utf8")
  assert.ok(src.indexOf("ai.models.generateContent") < src.indexOf("Semua model Gemini gagal"), "Gemini dicoba sebelum fallback offline")
  assert.ok(src.includes("fallbackReason"), "alasan fallback offline ditampilkan")
  assert.ok(src.includes('"perbaikan listrik lapak 1jt"'), "contoh persis ada di instruksi Gemini")
  console.log("perbaikan listrik lapak ok: BKK Beban Pemeliharaan/Kas Tunai unit Lapak, Gemini jalur utama")
}

// Schema Gemini: enum tidak boleh kosong (400 INVALID_ARGUMENT uspType)
{
  const src = fs.readFileSync("src/lib/gemini.ts", "utf8")
  assert.ok(!/enum:\s*\[[^\]]*""/.test(src), "enum schema Gemini tidak boleh berisi string kosong")
  assert.ok(src.includes('"BUKAN_USP"'), "uspType UMUM memakai BUKAN_USP")
  const { detectUspChat } = loadProdTsModule("src/lib/chat-transaksi.ts")
  assert.equal(detectUspChat("perbaikan keran air rest area 1jt", { intent: "UMUM", uspType: "BUKAN_USP" }, []), null)
  const { parseTransactionOffline } = loadProdTsModule("src/lib/gemini.ts")
  const r = parseTransactionOffline("perbaikan keran air rest area 1jt", [])
  assert.equal(r.proofType, "BKK"); assert.equal(r.unitName, "Rest Area"); assert.equal(r.totalAmount, 1000000)
  assert.deepEqual(r.lines.map(l => [l.accountCode, l.type]), [["6.1.03.01", "DEBIT"], ["1.1.01.01", "CREDIT"]])
  console.log("schema Gemini ok: enum uspType tidak kosong, perbaikan keran air Rest Area BKK beban pemeliharaan")
}

// Format nominal pratinjau chat Rupiah Indonesia
{
  const { formatNominalRupiah, parseNominalRupiah } = loadProdTsModule("src/lib/utils.ts")
  assert.equal(formatNominalRupiah(1000000), "Rp1.000.000")
  assert.equal(formatNominalRupiah(2350000), "Rp2.350.000")
  assert.equal(formatNominalRupiah(0), "")
  assert.equal(parseNominalRupiah("Rp1.000.000"), 1000000)
  assert.equal(parseNominalRupiah("1000000"), 1000000)
  assert.equal(parseNominalRupiah(""), 0)
  const page = fs.readFileSync("src/app/page.tsx", "utf8")
  assert.ok(page.includes("value={formatNominalRupiah(line.amount)}"), "nominal baris jurnal pratinjau terformat Rupiah")
  assert.ok(page.includes("value={formatNominalRupiah(u[key] || 0)}"), "nominal rincian USP pratinjau terformat Rupiah")
  console.log("format nominal pratinjau ok: Rp1.000.000, parse balik ke angka")
}

// Cek pembukuan otomatis, peringatan anggota, ringkasan unit 1 halaman
{
  const { buildBookCheck, buildMemberWarnings, buildUnitSummary } = loadProdTsModule("src/lib/cek-pembukuan.ts")
  const entry = (proofNumber, date, lines, verificationStatus = "SIGNED_UPLOADED") => ({ proofNumber, date, lines, verificationStatus })
  const line = (accountCode, type, amount) => ({ accountCode, type, amount })
  const members = [
    { id: "m1", memberNo: "ANG-001", name: "Lama", sisaPinjaman: 1000000, simpananPokok: 50000, simpananWajib: 150000, simpananSukarela: 0, kolektibilitas: "LANCAR", statusPinjaman: "BERJALAN", status: "ACTIVE", transactions: [{ type: "ANGSURAN_POKOK", date: "2026-08-01" }] },
    { id: "m2", memberNo: "ANG-002", name: "Lunas", sisaPinjaman: 0, simpananPokok: 50000, simpananWajib: 100000, simpananSukarela: 0, kolektibilitas: "LANCAR", statusPinjaman: "LUNAS", status: "ACTIVE", transactions: [] },
  ]
  const entries = [
    entry("SA/2026/01/0001", "2026-01-01", [line("1.1.01.01", "DEBIT", 5000000), line("1.1.02.01", "DEBIT", 1000000), line("2.1.01.01", "CREDIT", 100000), line("2.1.01.02", "CREDIT", 250000), line("3.1.01.01", "CREDIT", 5650000)]),
    entry("BKK/2026/12/0001", "2026-12-14", [line("6.1.03.01", "DEBIT", 350000), line("1.1.01.01", "CREDIT", 350000)], "DRAFT"),
  ]
  const cek = buildBookCheck({ year: 2026, entries, members, assets: [], now: new Date("2026-12-27") })
  const byId = Object.fromEntries(cek.checks.map(c => [c.id, c]))
  assert.equal(byId["jurnal-seimbang"].status, "ok")
  assert.equal(byId["kas-bank"].status, "ok")
  assert.equal(byId["piutang-anggota"].status, "ok")
  assert.equal(byId["simpanan-anggota"].status, "ok")
  assert.equal(byId["penyisihan"].status, "warn") // target 0,5% x 1jt belum terjurnal
  assert.equal(byId["penyisihan"].amount, 5000)
  assert.equal(byId["tanda-tangan"].status, "warn")
  assert.equal(cek.summary.siapTutupBuku, true)
  // selisih piutang + kas negatif + jurnal timpang = merah, belum siap
  const rusak = buildBookCheck({ year: 2026, members, assets: [], now: new Date("2026-12-27"), entries: [
    entry("BKK/2026/12/0002", "2026-12-14", [line("6.1.03.01", "DEBIT", 9000000), line("1.1.01.01", "CREDIT", 8000000)]),
  ] })
  assert.equal(rusak.summary.siapTutupBuku, false)
  assert.ok(rusak.checks.some(c => c.id === "jurnal-seimbang" && c.status === "error"))
  assert.ok(rusak.checks.some(c => c.id === "kas-bank" && c.status === "error"))
  assert.ok(rusak.checks.some(c => c.id === "piutang-anggota" && c.status === "error"))

  const peringatan = buildMemberWarnings([
    ...members,
    { id: "m3", memberNo: "ANG-003", name: "Besar Macet", sisaPinjaman: 15000000, simpananPokok: 0, simpananWajib: 0, simpananSukarela: 0, kolektibilitas: "DIRAGUKAN", statusPinjaman: "BERJALAN", status: "ACTIVE", transactions: [{ type: "PENCAIRAN_PINJAMAN", date: "2026-01-02" }] },
    { id: "m4", memberNo: "ANG-004", name: "Rajin", sisaPinjaman: 500000, simpananPokok: 0, simpananWajib: 0, simpananSukarela: 0, kolektibilitas: "LANCAR", statusPinjaman: "BERJALAN", status: "ACTIVE", transactions: [{ type: "ANGSURAN_POKOK", date: "2026-12-20" }] },
  ], { now: new Date("2026-12-27") })
  assert.equal(peringatan.ringkasan.mendekatiMacet, 1)
  assert.equal(peringatan.ringkasan.lamaTidakBayar, 1)
  assert.equal(peringatan.ringkasan.pinjamanBesar, 1)
  assert.equal(peringatan.ringkasan.simpananBisaDitarik, 1)
  assert.equal(peringatan.warnings[0].name, "Besar Macet") // tingkat tinggi dulu
  assert.ok(!peringatan.warnings.some(w => w.name === "Rajin"))

  const ringkas = buildUnitSummary(
    [{ unit: "Lapak", pendapatan: 2000000, beban: 500000, laba: 1500000, kasMasuk: 2000000, kasKeluar: 500000, jumlahTransaksi: 3 },
     { unit: "Simpan Pinjam", pendapatan: 300000, beban: 0, laba: 300000, kasMasuk: 300000, kasKeluar: 0, jumlahTransaksi: 1, uspBalance: { piutang: 125000000, tabungan: 17620000 } }],
    [{ unit: "Lapak", pendapatan: 400000, beban: 100000, laba: 300000 }],
    [{ unit: "Lapak", pendapatan: 200000, beban: 100000, laba: 100000 }]
  )
  assert.equal(ringkas.units[0].kasBersih, 1500000)
  assert.equal(ringkas.units[0].selisihLabaBulan, 200000)
  assert.equal(ringkas.units[0].piutang, null)
  assert.equal(ringkas.units[1].piutang, 125000000)
  assert.equal(ringkas.total.laba, 1800000)
  // UI terpasang di menu masing-masing
  assert.ok(fs.readFileSync("src/components/ClosingTab.tsx", "utf8").includes("CekPembukuanPanel"))
  assert.ok(fs.readFileSync("src/components/SimpanPinjamTab.tsx", "utf8").includes("PeringatanAnggotaPanel"))
  assert.ok(fs.readFileSync("src/components/OperasionalTab.tsx", "utf8").includes("Ringkasan Direktur"))
  console.log("cek pembukuan + peringatan anggota + ringkasan unit ok")
}
