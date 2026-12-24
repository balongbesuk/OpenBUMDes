import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getUserSession } from "@/lib/auth"
import { getFiscalYearMonth, validateLoanInstallment, USP_STANDARD_ACCOUNTS } from "@/lib/ledger"

export async function GET(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json({ success: false, error: "Akses ditolak. Silakan masuk terlebih dahulu." }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const search = searchParams.get("search")?.toLowerCase().trim() || ""
    const memberType = searchParams.get("type") || "ALL"
    const statusPinjaman = searchParams.get("loanStatus") || "ALL"
    const memberId = searchParams.get("memberId")

    if (memberId) {
      const member = await db.loanMember.findUnique({
        where: { id: memberId },
        include: {
          transactions: {
            orderBy: [{ date: "desc" }, { createdAt: "desc" }]
          }
        }
      })
      if (!member) {
        return NextResponse.json({ success: false, error: "Anggota tidak ditemukan" }, { status: 404 })
      }
      return NextResponse.json({ success: true, data: member })
    }

    const where: any = {}
    if (memberType !== "ALL") {
      where.memberType = memberType
    }
    if (statusPinjaman !== "ALL") {
      where.statusPinjaman = statusPinjaman
    }
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { memberNo: { contains: search } },
        { nik: { contains: search } },
        { groupName: { contains: search } },
        { address: { contains: search } }
      ]
    }

    const members = await db.loanMember.findMany({
      where,
      include: {
        transactions: {
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          take: 5
        }
      },
      orderBy: [{ statusPinjaman: "asc" }, { memberNo: "asc" }]
    })

    const [totalMembers, totalActiveBorrowers, sums] = await Promise.all([
      db.loanMember.count(),
      db.loanMember.count({ where: { sisaPinjaman: { gt: 0 } } }),
      db.loanMember.aggregate({
        _sum: {
          simpananPokok: true,
          simpananWajib: true,
          simpananSukarela: true,
          totalPinjaman: true,
          sisaPinjaman: true
        }
      })
    ])

    const summary = {
      totalMembers,
      totalActiveBorrowers,
      totalSimpananPokok: sums._sum.simpananPokok || 0,
      totalSimpananWajib: sums._sum.simpananWajib || 0,
      totalSimpananSukarela: sums._sum.simpananSukarela || 0,
      totalSimpanan: 0,
      totalPinjamanDisalurkan: sums._sum.totalPinjaman || 0,
      totalSisaPinjaman: sums._sum.sisaPinjaman || 0
    }
    summary.totalSimpanan = summary.totalSimpananPokok + summary.totalSimpananWajib + summary.totalSimpananSukarela

    const yearParam = searchParams.get("year")
    const targetYear = parseInt(yearParam || `${new Date().getUTCFullYear()}`, 10)

    let dateCondition: any = undefined
    if (targetYear) {
      const saEntry = await db.journalEntry.findFirst({
        where: {
          proofType: "MEMORIAL",
          date: {
            gte: new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0)),
            lte: new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999))
          },
          OR: [
            { proofNumber: { startsWith: `SA/${targetYear}` } },
            { proofNumber: { startsWith: "SA-USP" } }
          ]
        }
      })
      if (saEntry) {
        dateCondition = {
          gte: new Date(Date.UTC(targetYear, 0, 1, 0, 0, 0)),
          lte: new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999))
        }
      } else {
        dateCondition = {
          lte: new Date(Date.UTC(targetYear, 11, 31, 23, 59, 59, 999))
        }
      }
    }

    const glLines = await db.journalLine.findMany({
      where: {
        OR: [
          { accountCode: { startsWith: "2.1.01" } },
          { accountCode: { startsWith: "2.1.05" } },
          { accountCode: { startsWith: "1.1.02" } },
          { accountCode: { startsWith: "1.1.03" } }
        ],
        ...(dateCondition ? { journalEntry: { date: dateCondition } } : {})
      }
    })

    let glSimpananTotal = 0
    let glPiutangTotal = 0

    glLines.forEach((l) => {
      if (l.accountCode.startsWith("2.1.01") || l.accountCode.startsWith("2.1.05")) {
        glSimpananTotal += l.type === "CREDIT" ? l.amount : -l.amount
      } else if (l.accountCode.startsWith("1.1.02") || l.accountCode.startsWith("1.1.03")) {
        glPiutangTotal += l.type === "DEBIT" ? l.amount : -l.amount
      }
    })

    if (glSimpananTotal === 0 && glPiutangTotal === 0 && targetYear) {
      const archivedClosing = await db.annualClosing.findUnique({ where: { year: targetYear } })
      if (archivedClosing?.isLocked && archivedClosing.snapshotData) {
        try {
          const snap = JSON.parse(archivedClosing.snapshotData)
          if (snap?.neraca) {
            glSimpananTotal = snap.neraca.totalLiabilities || 0
            glPiutangTotal = (snap.neraca.currentAssets || [])
              .filter((a: any) => String(a.name || "").toLowerCase().includes("piutang"))
              .reduce((s: number, a: any) => s + (a.amount || 0), 0)
          }
        } catch {}
      }
    }

    const reconciliation = {
      subsidiarySimpanan: summary.totalSimpanan,
      glSimpanan: glSimpananTotal,
      diffSimpanan: summary.totalSimpanan - glSimpananTotal,
      isSimpananBalanced: Math.abs(summary.totalSimpanan - glSimpananTotal) < 1,

      subsidiaryPiutang: summary.totalSisaPinjaman,
      glPiutang: glPiutangTotal,
      diffPiutang: summary.totalSisaPinjaman - glPiutangTotal,
      isPiutangBalanced: Math.abs(summary.totalSisaPinjaman - glPiutangTotal) < 1
    }

    // Rekap cash flow unit tahun terpilih (ala lembar ringkasan SP) dari buku
    // bantu anggota + jurnal kas unit. Mutasi saldo awal tidak dihitung sebagai
    // arus kas tahun berjalan. Angka ini tampilan rekap, bukan jurnal baru.
    const allMembers = await db.loanMember.findMany({ select: { id: true, memberType: true, simpananPokok: true, simpananWajib: true, simpananSukarela: true, sisaPinjaman: true } })
    const memberTypeById = new Map(allMembers.map((m) => [m.id, m.memberType]))
    const allTx = await db.loanTransaction.findMany({
      select: { memberId: true, date: true, type: true, amount: true, principalAmount: true, interestAmount: true, adminAmount: true, savingsAmount: true, description: true, journalEntryId: true },
      orderBy: { date: "asc" }
    })
    const isSaldoAwal = (t: any) => /saldo awal/i.test(t.description || "")
    const inYear = (t: any) => new Date(t.date).getUTCFullYear() === targetYear
    const recap = {
      year: targetYear, piutangMasuk: 0, tabunganMasuk: 0, tabunganKeluar: 0,
      bungaMasyarakat: 0, bungaPoktan: 0, administrasi: 0, penyaluranPinjaman: 0,
      penyetoranPengurus: 0, kasAwal: 0, kasAkhir: 0
    }
    const yearByMember = new Map<string, any>()
    const ym = (id: string) => {
      if (!yearByMember.has(id)) yearByMember.set(id, { piutangMasuk: 0, piutangKeluar: 0, pokokMasuk: 0, wajibMasuk: 0, sukarelaMasuk: 0, sukarelaKeluar: 0 })
      return yearByMember.get(id)
    }
    for (const t of allTx) {
      if (!inYear(t) || isSaldoAwal(t)) continue
      const y = ym(t.memberId)
      if (t.type === "ANGSURAN") {
        recap.piutangMasuk += t.principalAmount || 0
        recap.tabunganMasuk += t.savingsAmount || 0
        recap.administrasi += t.adminAmount || 0
        if (memberTypeById.get(t.memberId) === "KELOMPOK") recap.bungaPoktan += t.interestAmount || 0
        else recap.bungaMasyarakat += t.interestAmount || 0
        y.piutangMasuk += t.principalAmount || 0
        y.wajibMasuk += t.savingsAmount || 0
      } else if (t.type === "PENCAIRAN_PINJAMAN") {
        recap.penyaluranPinjaman += t.amount; y.piutangKeluar += t.amount
      } else if (t.type === "SIMPANAN_POKOK") { recap.tabunganMasuk += t.amount; y.pokokMasuk += t.amount }
      else if (t.type === "SIMPANAN_WAJIB") { recap.tabunganMasuk += t.amount; y.wajibMasuk += t.amount }
      else if (t.type === "SIMPANAN_SUKARELA") { recap.tabunganMasuk += t.amount; y.sukarelaMasuk += t.amount }
      else if (t.type === "TARIK_SIMPANAN") { recap.tabunganKeluar += t.amount; y.sukarelaKeluar += t.amount }
    }
    // Kas unit menurut jurnal unit simpan pinjam; kas keluar yang bukan mutasi
    // anggota (tidak terhubung buku bantu) = penyetoran ke pengurus/lainnya.
    const linkedJournalIds = new Set(allTx.map((t) => t.journalEntryId).filter(Boolean))
    const uspEntries = await db.journalEntry.findMany({
      where: { unitName: { contains: "Simpan Pinjam" } },
      select: { id: true, date: true, lines: { select: { accountCode: true, type: true, amount: true } } }
    })
    for (const e of uspEntries) {
      const y = new Date(e.date).getUTCFullYear()
      for (const l of e.lines) {
        if (!l.accountCode.startsWith("1.1.01")) continue
        const signed = l.type === "DEBIT" ? l.amount : -l.amount
        if (y < targetYear) recap.kasAwal += signed
        if (y <= targetYear) recap.kasAkhir += signed
        if (y === targetYear && l.type === "CREDIT" && !linkedJournalIds.has(e.id)) recap.penyetoranPengurus += l.amount
      }
    }
    const membersWithYear = members.map((m: any) => {
      const y = ym(m.id)
      return { ...m, yearSummary: {
        ...y,
        piutangAwal: (m.sisaPinjaman || 0) - y.piutangKeluar + y.piutangMasuk,
        pokokAwal: (m.simpananPokok || 0) - y.pokokMasuk,
        wajibAwal: (m.simpananWajib || 0) - y.wajibMasuk,
        sukarelaAwal: (m.simpananSukarela || 0) - y.sukarelaMasuk + y.sukarelaKeluar
      } }
    })
    const lastTx = allTx.length ? allTx[allTx.length - 1].date : null

    return NextResponse.json({
      success: true,
      data: membersWithYear,
      summary: { ...summary, year: targetYear, lastTransactionDate: lastTx },
      reconciliation,
      recap
    })
  } catch (error: any) {
    console.error("GET /api/loans error:", error)
    return NextResponse.json({ success: false, error: error.message || "Gagal memuat data simpan pinjam" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json({ success: false, error: "Akses ditolak" }, { status: 401 })
    }

    const body = await request.json()
    const { action } = body

    // 1. CREATE_MEMBER
    if (action === "CREATE_MEMBER") {
      const {
        memberNo,
        name,
        nik,
        phone,
        address,
        groupName,
        memberType = "INDIVIDU",
        simpananPokok = 0,
        simpananWajib = 0,
        simpananSukarela = 0,
        initialLoan = 0,
        bungaPersen = 1.5,
        jangkaWaktuBulan = 12,
        notes
      } = body

      if (!memberNo || !name) {
        return NextResponse.json({ success: false, error: "Nomor anggota dan nama wajib diisi" }, { status: 400 })
      }

      const existing = await db.loanMember.findUnique({ where: { memberNo } })
      if (existing) {
        return NextResponse.json({ success: false, error: `Nomor anggota ${memberNo} sudah terdaftar` }, { status: 400 })
      }

      const initPokok = Math.max(0, Number(simpananPokok) || 0)
      const initWajib = Math.max(0, Number(simpananWajib) || 0)
      const initSukarela = Math.max(0, Number(simpananSukarela) || 0)
      const initLoan = Math.max(0, Number(initialLoan) || 0)

      const hasInitialBalances = initPokok > 0 || initWajib > 0 || initSukarela > 0 || initLoan > 0
      if (hasInitialBalances) {
        const curYear = new Date().getUTCFullYear()
        const closed = await db.annualClosing.findUnique({ where: { year: curYear } })
        if (closed?.isLocked) {
          return NextResponse.json(
            { success: false, error: `Tahun pembukuan ${curYear} telah ditutup buku dan dikunci.` },
            { status: 403 }
          )
        }
      }

      const member = await db.$transaction(async (tx) => {
        const created = await tx.loanMember.create({
          data: {
            memberNo,
            name,
            nik: nik || null,
            phone: phone || null,
            address: address || null,
            groupName: groupName || null,
            memberType,
            simpananPokok: initPokok,
            simpananWajib: initWajib,
            simpananSukarela: initSukarela,
            totalPinjaman: initLoan,
            sisaPinjaman: initLoan,
            bungaPersen: Math.max(0, Number(bungaPersen) || 1.5),
            jangkaWaktuBulan: Math.max(1, Number(jangkaWaktuBulan) || 12),
            statusPinjaman: initLoan > 0 ? "BERJALAN" : "LUNAS",
            notes: notes || null
          }
        })

        if (initPokok > 0) {
          await tx.loanTransaction.create({
            data: {
              memberId: created.id,
              type: "SIMPANAN_POKOK",
              amount: initPokok,
              description: "Setoran Saldo Awal Simpanan Pokok"
            }
          })
        }
        if (initWajib > 0) {
          await tx.loanTransaction.create({
            data: {
              memberId: created.id,
              type: "SIMPANAN_WAJIB",
              amount: initWajib,
              description: "Setoran Saldo Awal Simpanan Wajib"
            }
          })
        }
        if (initSukarela > 0) {
          await tx.loanTransaction.create({
            data: {
              memberId: created.id,
              type: "SIMPANAN_SUKARELA",
              amount: initSukarela,
              description: "Setoran Saldo Awal Simpanan Sukarela"
            }
          })
        }
        if (initLoan > 0) {
          await tx.loanTransaction.create({
            data: {
              memberId: created.id,
              type: "PENCAIRAN_PINJAMAN",
              amount: initLoan,
              principalAmount: initLoan,
              description: "Penyaluran Pinjaman Saldo Awal"
            }
          })
        }

        return created
      })

      return NextResponse.json({ success: true, data: member })
    }

    // 2. ADD_TRANSACTION
    if (action === "ADD_TRANSACTION") {
      const {
        memberId,
        type,
        date = new Date().toISOString(),
        amount,
        principalAmount = 0,
        interestAmount = 0,
        adminAmount = 0,
        savingsAmount = 0,
        description,
        proofNumber,
        autoPostJournal = false
      } = body

      const ALLOWED_LOAN_TYPES = [
        "SIMPANAN_POKOK",
        "SIMPANAN_WAJIB",
        "SIMPANAN_SUKARELA",
        "TARIK_SIMPANAN",
        "PENCAIRAN_PINJAMAN",
        "ANGSURAN"
      ]
      if (!memberId || !type || !ALLOWED_LOAN_TYPES.includes(type)) {
        return NextResponse.json({ success: false, error: "Jenis transaksi tidak valid atau data tidak lengkap" }, { status: 400 })
      }

      const numAmount = Number(amount)
      const numPrincipal = Number(principalAmount) || 0
      const numInterest = Number(interestAmount) || 0
      const numAdmin = Number(adminAmount) || 0
      const numSavings = Number(savingsAmount) || 0

      if (type === "ANGSURAN") {
        if (![numPrincipal, numInterest, numAdmin, numSavings].every((v) => Number.isFinite(v) && v >= 0) || numPrincipal + numInterest + numAdmin + numSavings <= 0) {
          return NextResponse.json({ success: false, error: "Komponen angsuran (pokok/bunga/administrasi/tabungan wajib) tidak boleh negatif dan totalnya harus lebih dari 0" }, { status: 400 })
        }
      } else {
        if (!Number.isFinite(numAmount) || numAmount <= 0) {
          return NextResponse.json({ success: false, error: "Nominal transaksi harus berupa angka positif lebih dari 0" }, { status: 400 })
        }
      }

      const txDate = new Date(date)
      const { year: txYear, month: monthStr } = getFiscalYearMonth(txDate)

      const result = await db.$transaction(async (tx) => {
        const closed = await tx.annualClosing.findUnique({ where: { year: txYear } })
        if (closed && closed.isLocked) {
          throw new Error(`Tahun pembukuan ${txYear} telah ditutup buku dan dikunci secara permanen.`)
        }

        const freshMember = await tx.loanMember.findUnique({ where: { id: memberId } })
        if (!freshMember) {
          throw new Error("Anggota tidak ditemukan")
        }

        const inst =
          type === "ANGSURAN"
            ? validateLoanInstallment(freshMember.sisaPinjaman, numAmount, numPrincipal, numInterest, numAdmin, numSavings)
            : null

        let updatedMemberData: any = {}

        if (type === "SIMPANAN_POKOK") {
          updatedMemberData = { simpananPokok: { increment: numAmount } }
        } else if (type === "SIMPANAN_WAJIB") {
          updatedMemberData = { simpananWajib: { increment: numAmount } }
        } else if (type === "SIMPANAN_SUKARELA") {
          updatedMemberData = { simpananSukarela: { increment: numAmount } }
        } else if (type === "TARIK_SIMPANAN") {
          if (freshMember.simpananSukarela < numAmount) {
            throw new Error(`Saldo simpanan sukarela tidak mencukupi (Tersedia: Rp ${freshMember.simpananSukarela.toLocaleString("id-ID")})`)
          }
          updatedMemberData = { simpananSukarela: { decrement: numAmount } }
        } else if (type === "PENCAIRAN_PINJAMAN") {
          updatedMemberData = {
            totalPinjaman: { increment: numAmount },
            sisaPinjaman: { increment: numAmount },
            statusPinjaman: "BERJALAN"
          }
        } else if (type === "ANGSURAN" && inst) {
          updatedMemberData = {
            sisaPinjaman: inst.newSisa,
            statusPinjaman: inst.newStatus,
            ...(inst.numSavings > 0 ? { simpananWajib: { increment: inst.numSavings } } : {})
          }
        }

        const updatedMember = await tx.loanMember.update({
          where: { id: memberId },
          data: updatedMemberData
        })

        // Penomoran bukti otomatis cek gabungan JournalEntry + LoanTransaction agar tidak pernah kembar
        const autoProofType = type === "TARIK_SIMPANAN" || type === "PENCAIRAN_PINJAMAN" ? "BKK" : "BKM"
        let finalProofNumber = proofNumber ? String(proofNumber).trim() : ""
        if (!finalProofNumber) {
          const prefix = `${autoProofType}/${txYear}/${monthStr}/`
          const [matchingJournals, matchingLoans] = await Promise.all([
            tx.journalEntry.findMany({ where: { proofNumber: { startsWith: prefix } }, select: { proofNumber: true } }),
            tx.loanTransaction.findMany({ where: { proofNumber: { startsWith: prefix } }, select: { proofNumber: true } })
          ])
          let maxSeq = 0
          for (const m of [...matchingJournals, ...matchingLoans]) {
            if (!m.proofNumber) continue
            const parts = m.proofNumber.split("/")
            const seq = parseInt(parts[parts.length - 1], 10)
            if (!isNaN(seq) && seq > maxSeq) maxSeq = seq
          }
          finalProofNumber = `${prefix}${String(maxSeq + 1).padStart(4, "0")}`
        } else if (autoPostJournal) {
          const duplicateJournal = await tx.journalEntry.findUnique({
            where: { proofNumber: finalProofNumber },
            select: { id: true }
          })
          if (duplicateJournal) {
            throw new Error(`Nomor bukti ${finalProofNumber} sudah digunakan pada Buku Kas Umum.`)
          }
        }

        const txRecord = await tx.loanTransaction.create({
          data: {
            memberId,
            date: txDate,
            type,
            amount: inst ? inst.totalCash : numAmount,
            principalAmount: inst ? inst.actualPrincipal : numPrincipal,
            interestAmount: inst ? inst.numInterest : numInterest,
            adminAmount: inst ? inst.numAdmin : 0,
            savingsAmount: inst ? inst.numSavings : 0,
            proofNumber: finalProofNumber,
            description: description || `Transaksi ${type} anggota ${freshMember.name}`
          }
        })

        if (autoPostJournal) {
          for (const acc of USP_STANDARD_ACCOUNTS) {
            await tx.ledgerAccount.upsert({
              where: { code: acc.code },
              update: {},
              create: acc
            })
          }

          let debitCode = "1.1.01.01"
          let creditCode = "1.1.01.01"
          const entryDesc = description || `Transaksi Simpan Pinjam: ${freshMember.name}`

          if (type === "SIMPANAN_POKOK") {
            debitCode = "1.1.01.01"
            creditCode = "2.1.01.01"
          } else if (type === "SIMPANAN_WAJIB") {
            debitCode = "1.1.01.01"
            creditCode = "2.1.01.02"
          } else if (type === "SIMPANAN_SUKARELA") {
            debitCode = "1.1.01.01"
            creditCode = "2.1.01.03"
          } else if (type === "TARIK_SIMPANAN") {
            debitCode = "2.1.01.03"
            creditCode = "1.1.01.01"
          } else if (type === "PENCAIRAN_PINJAMAN") {
            debitCode = freshMember.memberType === "KELOMPOK" ? "1.1.02.02" : "1.1.02.01"
            creditCode = "1.1.01.01"
          }

          if (type !== "ANGSURAN") {
            const entry = await tx.journalEntry.create({
              data: {
                proofNumber: finalProofNumber,
                proofType: type === "TARIK_SIMPANAN" || type === "PENCAIRAN_PINJAMAN" ? "BKK" : "BKM",
                date: txDate,
                description: entryDesc,
                payeeOrPayer: freshMember.name,
                unitName: "Unit Simpan Pinjam",
                verificationStatus: "VERIFIED",
                lines: {
                  create: [
                    {
                      accountCode: debitCode,
                      type: "DEBIT",
                      amount: numAmount,
                      cashFlowGroup: debitCode.startsWith("1.1.01") ? "Aktivitas Operasi" : null
                    },
                    {
                      accountCode: creditCode,
                      type: "CREDIT",
                      amount: numAmount,
                      cashFlowGroup: creditCode.startsWith("1.1.01") ? "Aktivitas Operasi" : null
                    }
                  ]
                }
              }
            })
            await tx.loanTransaction.update({
              where: { id: txRecord.id },
              data: { journalEntryId: entry.id }
            })
          } else if (inst) {
            const piutangCode = freshMember.memberType === "KELOMPOK" ? "1.1.02.02" : "1.1.02.01"
            const lines: any[] = [
              { accountCode: "1.1.01.01", type: "DEBIT", amount: inst.totalCash, cashFlowGroup: "Aktivitas Operasi" }
            ]
            if (inst.actualPrincipal > 0) {
              lines.push({ accountCode: piutangCode, type: "CREDIT", amount: inst.actualPrincipal })
            }
            if (inst.numInterest > 0) {
              lines.push({ accountCode: freshMember.memberType === "KELOMPOK" ? "4.1.08.03" : "4.1.08.01", type: "CREDIT", amount: inst.numInterest })
            }
            if (inst.numAdmin > 0) {
              lines.push({ accountCode: "4.1.08.02", type: "CREDIT", amount: inst.numAdmin })
            }
            if (inst.numSavings > 0) {
              lines.push({ accountCode: "2.1.01.02", type: "CREDIT", amount: inst.numSavings })
            }

            const debits = lines.filter((l) => l.type === "DEBIT").reduce((s, l) => s + l.amount, 0)
            const credits = lines.filter((l) => l.type === "CREDIT").reduce((s, l) => s + l.amount, 0)
            if (Math.abs(debits - credits) >= 0.01) {
              throw new Error(`Jurnal tidak seimbang: Total Debit (Rp ${debits}) != Total Kredit (Rp ${credits})`)
            }

            const entry = await tx.journalEntry.create({
              data: {
                proofNumber: finalProofNumber,
                proofType: "BKM",
                date: txDate,
                description: entryDesc,
                payeeOrPayer: freshMember.name,
                unitName: "Unit Simpan Pinjam",
                verificationStatus: "VERIFIED",
                lines: { create: lines }
              }
            })
            await tx.loanTransaction.update({
              where: { id: txRecord.id },
              data: { journalEntryId: entry.id }
            })
          }
        }

        return { member: updatedMember, transaction: txRecord }
      })

      return NextResponse.json({ success: true, data: result })
    }

    // 3. SEED_SAMPLE_DATA: Balongbesuk 2025 SPJ Data (Generalized & Balanced)
    if (action === "SEED_SAMPLE_DATA") {
      if (session.role !== "ADMIN") {
        return NextResponse.json({
          success: false,
          error: "Akses ditolak. Hanya Administrator yang berwenang memuat ulang data awal."
        }, { status: 403 })
      }

      const closed2025 = await db.annualClosing.findUnique({ where: { year: 2025 } })
      if (closed2025?.isLocked) {
        return NextResponse.json({
          success: false,
          error: "Tahun pembukuan 2025 telah ditutup buku dan dikunci secara permanen."
        }, { status: 403 })
      }

      const path = await import("path")
      const fs = await import("fs")
      const membersFilePath = path.join(process.cwd(), "prisma", "spj_2025_members.json")
      let sampleMembers: any[] = []
      if (fs.existsSync(membersFilePath)) {
        sampleMembers = JSON.parse(fs.readFileSync(membersFilePath, "utf-8"))
      }

      if (!sampleMembers || sampleMembers.length === 0) {
        return NextResponse.json({
          success: false,
          error: "Berkas data awal contoh (prisma/spj_2025_members.json) tidak ditemukan pada instalasi server ini. Mohon sediakan berkas data sebelum menjalankan pemuatan awal."
        }, { status: 404 })
      }

      const count = await db.loanMember.count()
      if (count > 0 && !body.force) {
        return NextResponse.json({
          success: false,
          error: "Data anggota simpan pinjam sudah ada. Gunakan force=true jika ingin menimpa data awal."
        }, { status: 400 })
      }

      await db.$transaction(async (tx) => {
        if (body.force) {
          await tx.loanTransaction.deleteMany()
          await tx.loanMember.deleteMany()
        }

        for (const acc of USP_STANDARD_ACCOUNTS) {
          await tx.ledgerAccount.upsert({
            where: { code: acc.code },
            update: {},
            create: acc
          })
        }

        const saProofNumber = "SA-USP-2025"
        await tx.journalEntry.deleteMany({ where: { proofNumber: saProofNumber } })
        await tx.journalEntry.create({
          data: {
            proofNumber: saProofNumber,
            proofType: "MEMORIAL",
            date: new Date("2025-01-01T00:00:00Z"),
            description: "Saldo Awal Unit Simpan Pinjam (SPJ BUMDes 2025 Balongbesuk)",
            payeeOrPayer: "Unit Simpan Pinjam BUMDes",
            unitName: "Unit Simpan Pinjam",
            verificationStatus: "VERIFIED",
            lines: {
              create: [
                { accountCode: "1.1.02.01", type: "DEBIT", amount: 61000000 },
                { accountCode: "1.1.02.02", type: "DEBIT", amount: 28000000 },
                { accountCode: "2.1.01.01", type: "CREDIT", amount: 2750000 },
                { accountCode: "2.1.01.02", type: "CREDIT", amount: 15090000 },
                { accountCode: "3.1.01.01", type: "CREDIT", amount: 71160000 }
              ]
            }
          }
        })

        for (const m of sampleMembers) {
          const created = await tx.loanMember.create({ data: m })

          if (m.simpananPokok > 0) {
            await tx.loanTransaction.create({
              data: {
                memberId: created.id,
                date: new Date("2025-01-10T08:00:00Z"),
                type: "SIMPANAN_POKOK",
                amount: m.simpananPokok,
                description: `Setoran Simpanan Pokok Anggota ${m.name}`
              }
            })
          }
          if (m.simpananWajib > 0) {
            await tx.loanTransaction.create({
              data: {
                memberId: created.id,
                date: new Date("2025-06-15T09:30:00Z"),
                type: "SIMPANAN_WAJIB",
                amount: m.simpananWajib,
                description: `Akumulasi Setoran Simpanan Wajib Anggota ${m.name}`
              }
            })
          }
          if (m.totalPinjaman > 0) {
            await tx.loanTransaction.create({
              data: {
                memberId: created.id,
                date: new Date("2025-02-01T10:00:00Z"),
                type: "PENCAIRAN_PINJAMAN",
                amount: m.totalPinjaman,
                principalAmount: m.totalPinjaman,
                description: `Penyaluran Pinjaman Modal Usaha ${m.name}`
              }
            })
          }
        }
      })

      return NextResponse.json({
        success: true,
        message: "Data contoh standar Simpan Pinjam BUMDes Balongbesuk 2025 berhasil dimuat."
      })
    }

    return NextResponse.json({ success: false, error: "Aksi tidak dikenali" }, { status: 400 })
  } catch (error: any) {
    console.error("POST /api/loans error:", error)
    const msg = error.message || "Gagal memproses permintaan"
    const isValidation = /melebihi|tidak mencukupi|lebih dari 0|tidak seimbang|sudah digunakan|negatif|tidak sama dengan jumlah/i.test(msg)
    return NextResponse.json({ success: false, error: msg }, { status: isValidation ? 400 : 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getUserSession()
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({
        success: false,
        error: "Akses ditolak. Hanya Administrator yang memiliki hak akses untuk menghapus data anggota."
      }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json({ success: false, error: "ID anggota wajib disertakan" }, { status: 400 })
    }

    const member = await db.loanMember.findUnique({
      where: { id },
      include: { transactions: { select: { date: true } } }
    })
    if (!member) {
      return NextResponse.json({ success: false, error: "Anggota tidak ditemukan" }, { status: 404 })
    }

    const lockedClosings = await db.annualClosing.findMany({ where: { isLocked: true }, select: { year: true } })
    const lockedYears = new Set(lockedClosings.map((c) => c.year))
    const txLockedYear = member.transactions
      .map((t) => new Date(t.date).getUTCFullYear())
      .find((y) => lockedYears.has(y))
    if (txLockedYear) {
      return NextResponse.json({
        success: false,
        error: `Penghapusan ditolak. Anggota memiliki riwayat transaksi pada Tahun Anggaran ${txLockedYear} yang telah ditutup buku dan berstatus Terkunci (Arsip LPJ Resmi).`
      }, { status: 403 })
    }

    const totalSimpanan = (member.simpananPokok || 0) + (member.simpananWajib || 0) + (member.simpananSukarela || 0)
    if (member.sisaPinjaman > 0) {
      return NextResponse.json({
        success: false,
        error: `Anggota tidak dapat dihapus karena masih memiliki pinjaman aktif sebesar Rp ${member.sisaPinjaman.toLocaleString("id-ID")}`
      }, { status: 400 })
    }

    if (totalSimpanan > 0) {
      return NextResponse.json({
        success: false,
        error: `Anggota tidak dapat dihapus karena masih memiliki saldo simpanan sebesar Rp ${totalSimpanan.toLocaleString("id-ID")}. Harap tarik atau mutasikan simpanan terlebih dahulu.`
      }, { status: 400 })
    }

    await db.loanMember.delete({ where: { id } })

    return NextResponse.json({ success: true, message: `Anggota ${member.name} berhasil dihapus.` })
  } catch (error: any) {
    console.error("DELETE /api/loans error:", error)
    return NextResponse.json({ success: false, error: error.message || "Gagal menghapus anggota" }, { status: 500 })
  }
}
