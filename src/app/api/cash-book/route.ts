import { NextResponse } from "next/server"
import fs from "fs"
import path from "path"
import { db } from "@/lib/db"
import { postJournalEntry, nextAssetCode } from "@/lib/ledger"
import { getUserSession } from "@/lib/auth"
import { memberDeltasFromLines, negateDeltas, hasMemberDeltas, USP_SAVINGS_ACCOUNTS } from "@/lib/usp-sync"

export async function GET(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Akses ditolak. Silakan login terlebih dahulu." },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const month = searchParams.get("month")
    const year = searchParams.get("year")
    const proofType = searchParams.get("proofType")

    const where: any = {}
    if (proofType && proofType !== "all") where.proofType = proofType

    if (year && year !== "all") {
      const y = parseInt(year, 10)
      if (month && month !== "all") {
        const m = parseInt(month, 10)
        where.date = {
          gte: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0)),
          lte: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999))
        }
      } else {
        where.date = {
          gte: new Date(Date.UTC(y, 0, 1, 0, 0, 0)),
          lte: new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999))
        }
      }
    }

    const entries = await db.journalEntry.findMany({
      where,
      orderBy: { date: "desc" },
      include: { lines: true }
    })

    return NextResponse.json({ success: true, data: entries })
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sesi tidak sah atau telah berakhir. Silakan login kembali." },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { date, proofType, description, payeeOrPayer, unitName, note, lines, attachmentUrl } = body

    if (!proofType || !description || !payeeOrPayer || !lines || lines.length < 2) {
      return NextResponse.json(
        { success: false, error: "Mohon lengkapi jenis bukti, keterangan, pihak terkait, dan minimal 2 baris jurnal." },
        { status: 400 }
      )
    }

    for (const l of lines) {
      const amt = Number(l.amount)
      if (isNaN(amt) || amt <= 0) {
        return NextResponse.json(
          { success: false, error: "Nominal setiap baris jurnal harus berupa angka positif lebih dari 0." },
          { status: 400 }
        )
      }
    }

    const uniqueCodes: string[] = Array.from(new Set(lines.map((l: any) => String(l.accountCode).trim())))
    const existingAccounts = await db.ledgerAccount.findMany({
      where: { code: { in: uniqueCodes } },
      select: { code: true }
    })
    if (existingAccounts.length !== uniqueCodes.length) {
      return NextResponse.json(
        { success: false, error: "Terdapat kode akun yang tidak terdaftar dalam Bagan Akun (COA) resmi." },
        { status: 400 }
      )
    }

    const txDate = date ? new Date(date) : new Date()
    const txYear = txDate.getUTCFullYear()

    // Validasi apakah tahun transaksi telah ditutup buku dan terkunci
    const closed = await db.annualClosing.findUnique({
      where: { year: txYear }
    })
    if (closed && closed.isLocked) {
      return NextResponse.json(
        {
          success: false,
          error: `Transaksi ditolak. Tahun pembukuan ${txYear} telah ditutup buku dan statusnya terkunci (Arsip LPJ Resmi).`
        },
        { status: 403 }
      )
    }

    const result = await postJournalEntry(
      txDate,
      proofType,
      description,
      payeeOrPayer,
      lines,
      unitName,
      note,
      attachmentUrl
    )

    // Otomatis sinkronisasi ke Buku Pembantu Aset Tetap & Simpan Pinjam (Atomic Rollback jika gagal)
    try {
      await db.$transaction(async (tx) => {
        // Otomatis Daftarkan ke Register Aset Tetap jika belanja aset (Akun 1.3.xx)
        if (proofType === "BKK") {
          const assetLine = lines.find((l: any) => {
            const code = String(l.accountCode || "").trim()
            return code.startsWith("1.3.") && !code.startsWith("1.3.07") && l.type === "DEBIT"
          })

          if (assetLine && body.autoRegisterAsset !== false) {
            const codeYear = txDate.getUTCFullYear()
            const existingAssets = await tx.fixedAsset.findMany({
              where: { code: { startsWith: `AST-${codeYear}-` } },
              select: { code: true }
            })
            const autoCode = nextAssetCode(
              codeYear,
              existingAssets.map((a) => a.code)
            )
            const deprCode = assetLine.accountCode.startsWith("1.3.02")
              ? "1.3.07.01"
              : assetLine.accountCode.startsWith("1.3.04")
              ? "1.3.07.03"
              : assetLine.accountCode.startsWith("1.3.05")
              ? "1.3.07.04"
              : "1.3.07.02"

            const category = assetLine.accountCode.startsWith("1.3.02")
              ? "Kendaraan"
              : assetLine.accountCode.startsWith("1.3.04")
              ? "Meubelair"
              : assetLine.accountCode.startsWith("1.3.05")
              ? "Gedung & Bangunan"
              : "Peralatan & Mesin"

            const assetName = body.assetName?.trim() || description.trim()

            await tx.fixedAsset.create({
              data: {
                code: body.assetCode?.trim().toUpperCase() || autoCode,
                name: assetName,
                category: body.assetCategory?.trim() || category,
                acquisitionDate: txDate,
                acquisitionCost: assetLine.amount,
                usefulLifeYears: Math.max(1, parseInt(body.usefulLifeYears, 10) || 4),
                salvageValue: Math.max(0, parseFloat(body.salvageValue) || 0),
                assetAccountCode: assetLine.accountCode,
                deprAccountCode: deprCode,
                expAccountCode: "6.1.05.01",
                location: body.location?.trim() || "Kantor BUMDes",
                condition: "BAIK",
                notes: `Otomatis dari BKK (${result?.entry?.proofNumber || proofType}): ${description}`
              }
            })
          }
        }

        // Sinkronisasi kartu anggota Simpan Pinjam dari baris jurnal.
        // Akun saldo anggota (simpanan/piutang) wajib cocok tepat satu
        // anggota bernama persis sama; nama mirip/ambigu/tidak ketemu
        // ditolak agar GL dan kartu anggota tidak selisih permanen.
        const deltas = memberDeltasFromLines(lines)
        if (hasMemberDeltas(deltas)) {
          const cleanParty = String(payeeOrPayer || "").replace(/^(?:Pak|Bpk|Bapak|Ibu|Bu|Sdr|Sdri)\s+/i, "").trim()
          const candidates = await tx.loanMember.findMany({
            where: { name: { equals: cleanParty } }
          })
          if (candidates.length !== 1) {
            throw new Error(
              candidates.length === 0
                ? `Jurnal menyentuh akun simpanan/piutang anggota, tetapi anggota bernama persis "${cleanParty}" tidak ditemukan. Catat lewat menu Simpan Pinjam agar kartu anggota ikut berubah.`
                : `Nama "${cleanParty}" cocok ke ${candidates.length} anggota. Catat lewat menu Simpan Pinjam dan pilih anggota yang tepat.`
            )
          }
          const member = candidates[0]
          const entryId = result?.entry?.id
          const finalProof = result?.entry?.proofNumber || proofType
          const newSisa = member.sisaPinjaman + deltas.sisaPinjaman
          if (newSisa < -0.001) throw new Error(`Angsuran pokok melebihi sisa pinjaman ${member.name}.`)
          for (const field of ["simpananPokok", "simpananWajib", "simpananSukarela"] as const) {
            if (member[field] + deltas[field] < -0.001) {
              throw new Error(`Penarikan melebihi saldo ${field} ${member.name}.`)
            }
          }
          await tx.loanMember.update({
            where: { id: member.id },
            data: {
              simpananPokok: { increment: deltas.simpananPokok },
              simpananWajib: { increment: deltas.simpananWajib },
              simpananSukarela: { increment: deltas.simpananSukarela },
              sisaPinjaman: { increment: deltas.sisaPinjaman },
              totalPinjaman: { increment: deltas.totalPinjaman },
              statusPinjaman: newSisa > 0.001 ? "BERJALAN" : "LUNAS"
            }
          })
          const sumLines = (codes: string[], type: string) =>
            lines.filter((l: any) => codes.includes(String(l.accountCode).trim()) && l.type === type)
              .reduce((sum: number, l: any) => sum + Number(l.amount), 0)
          const bunga = sumLines(["4.1.08.01", "4.1.08.03", "4.1.01.02"], "CREDIT")
          const admin = sumLines(["4.1.08.02"], "CREDIT")
          const pokokAngsuran = sumLines(["1.1.02.01", "1.1.02.02"], "CREDIT")
          const pencairan = sumLines(["1.1.02.01", "1.1.02.02"], "DEBIT")
          const tarikPokok = Math.max(0, -deltas.simpananPokok)
          const tarikWajib = Math.max(0, -deltas.simpananWajib)
          const tarikSukarela = Math.max(0, -deltas.simpananSukarela)
          const txRows: any[] = []
          if (pencairan > 0) {
            txRows.push({ type: "PENCAIRAN_PINJAMAN", amount: pencairan, principalAmount: pencairan })
          }
          if (pokokAngsuran > 0 || bunga > 0 || admin > 0) {
            txRows.push({
              type: "ANGSURAN",
              amount: pokokAngsuran + bunga + admin + Math.max(0, deltas.simpananWajib),
              principalAmount: pokokAngsuran,
              interestAmount: bunga,
              adminAmount: admin,
              savingsAmount: Math.max(0, deltas.simpananWajib)
            })
          }
          if (tarikPokok + tarikWajib + tarikSukarela > 0) {
            txRows.push({
              type: "TARIK_SIMPANAN",
              amount: tarikPokok + tarikWajib + tarikSukarela,
              principalAmount: tarikPokok,
              savingsAmount: tarikWajib,
              interestAmount: tarikSukarela
            })
          }
          for (const [code, field] of Object.entries(USP_SAVINGS_ACCOUNTS)) {
            const setor = sumLines([code], "CREDIT")
            if (setor > 0 && !(field === "simpananWajib" && txRows.some((r) => r.type === "ANGSURAN"))) {
              txRows.push({
                type: field === "simpananPokok" ? "SIMPANAN_POKOK" : field === "simpananWajib" ? "SIMPANAN_WAJIB" : "SIMPANAN_SUKARELA",
                amount: setor
              })
            }
          }
          for (const row of txRows) {
            await tx.loanTransaction.create({
              data: {
                memberId: member.id,
                date: txDate,
                proofNumber: finalProof,
                description: description || `Transaksi Simpan Pinjam (${finalProof})`,
                journalEntryId: entryId,
                principalAmount: 0,
                interestAmount: 0,
                adminAmount: 0,
                savingsAmount: 0,
                ...row
              }
            })
          }
        }
      })
    } catch (syncErr: any) {
      if (result?.entry?.id) {
        await db.journalEntry.delete({ where: { id: result.entry.id } }).catch(() => {})
      }
      throw new Error(`Gagal mencatat transaksi buku pembantu: ${syncErr.message}`, { cause: syncErr })
    }

    return NextResponse.json({ success: true, data: result })
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sesi tidak sah atau telah berakhir. Silakan login kembali." },
        { status: 401 }
      )
    }

    if (session.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Akses ditolak. Hanya akun Admin yang berwenang menghapus transaksi kas." },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)
    let id = searchParams.get("id")
    if (!id) {
      const body = await request.json().catch(() => ({}))
      id = body.id
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID transaksi tidak ditemukan." },
        { status: 400 }
      )
    }

    const existing = await db.journalEntry.findUnique({
      where: { id },
      include: { lines: true }
    })

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan atau sudah dihapus." },
        { status: 404 }
      )
    }

    // Cek apakah tahun transaksi sudah ditutup buku dan terkunci
    const txYear = new Date(existing.date).getUTCFullYear()
    const closed = await db.annualClosing.findUnique({
      where: { year: txYear }
    })
    if (closed && closed.isLocked) {
      return NextResponse.json(
        {
          success: false,
          error: `Penghapusan ditolak. Transaksi berada pada Tahun Pembukuan ${txYear} yang telah ditutup buku dan berstatus Terkunci (Arsip LPJ Resmi).`
        },
        { status: 403 }
      )
    }

    // Hapus berkas lampiran fisik di storage/uploads maupun legacy public/uploads
    if (existing.attachmentUrl && existing.attachmentUrl.startsWith("/uploads/")) {
      try {
        const fileName = path.basename(existing.attachmentUrl)
        for (const dir of [
          path.join(process.cwd(), "storage", "uploads"),
          path.join(process.cwd(), "public", "uploads")
        ]) {
          const filePath = path.join(dir, fileName)
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
        }
      } catch (err) {
        console.warn("Gagal menghapus berkas lampiran fisik:", err)
      }
    }

    // Hapus jurnal + balik saldo anggota persis dari baris jurnalnya,
    // atomik. Hanya mutasi anggota yang tertaut jurnal ini (journalEntryId)
    // yang ikut terhapus; nomor bukti saja tidak cukup karena bisa kembar
    // dengan mutasi pembantu tanpa jurnal.
    await db.$transaction(async (tx) => {
      if (existing.proofNumber) {
        await tx.fixedAsset.deleteMany({
          where: { notes: { contains: `(${existing.proofNumber})` } }
        })
      }

      const deltas = memberDeltasFromLines(existing.lines)
      if (hasMemberDeltas(deltas)) {
        const linkedLoans = await tx.loanTransaction.findMany({
          where: { journalEntryId: id },
          select: { id: true, memberId: true }
        })
        const memberIds = [...new Set(linkedLoans.map((l) => l.memberId))]
        let memberId: string | null = memberIds.length === 1 ? memberIds[0] : null
        if (!memberId && memberIds.length === 0) {
          // Jurnal lama tanpa tautan mutasi: hanya boleh bila nama pihak
          // cocok persis satu anggota, selain itu tolak daripada selisih.
          const cleanParty = String(existing.payeeOrPayer || "").replace(/^(?:Pak|Bpk|Bapak|Ibu|Bu|Sdr|Sdri)\s+/i, "").trim()
          const candidates = await tx.loanMember.findMany({ where: { name: { equals: cleanParty } }, select: { id: true } })
          if (candidates.length === 1) memberId = candidates[0].id
        }
        if (!memberId) {
          throw new Error(
            "Jurnal ini menyentuh saldo anggota tetapi anggota pemiliknya tidak dapat dipastikan (tautan mutasi tidak ada/lebih dari satu). Penghapusan ditolak agar kartu anggota tidak selisih; perbaiki lewat menu Simpan Pinjam."
          )
        }
        const member = await tx.loanMember.findUnique({ where: { id: memberId } })
        if (!member) throw new Error("Anggota pemilik jurnal tidak ditemukan; penghapusan ditolak.")
        const rev = negateDeltas(deltas)
        const newSisa = member.sisaPinjaman + rev.sisaPinjaman
        await tx.loanMember.update({
          where: { id: memberId },
          data: {
            simpananPokok: { increment: rev.simpananPokok },
            simpananWajib: { increment: rev.simpananWajib },
            simpananSukarela: { increment: rev.simpananSukarela },
            sisaPinjaman: { increment: rev.sisaPinjaman },
            totalPinjaman: { increment: rev.totalPinjaman },
            statusPinjaman: newSisa > 0.001 ? "BERJALAN" : "LUNAS"
          }
        })
        if (linkedLoans.length > 0) {
          await tx.loanTransaction.deleteMany({ where: { id: { in: linkedLoans.map((l) => l.id) } } })
        }
      }

      // Coretan yang menjadi jurnal ini kembali menunggu, bukan menggantung.
      await tx.coretanInbox.updateMany({
        where: { journalEntryId: id },
        data: { status: "MENUNGGU", journalEntryId: null, reviewedBy: null, reviewedAt: null }
      })

      await tx.journalEntry.delete({ where: { id } })
    })

    return NextResponse.json({
      success: true,
      message: `Transaksi ${existing.proofNumber || existing.description} berhasil dihapus.`
    })
  } catch (error: any) {
    console.error("Delete Journal Entry Error:", error)
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus transaksi" },
      { status: 500 }
    )
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getUserSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sesi tidak sah atau telah berakhir. Silakan login kembali." },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { id, payeeOrPayer, description } = body

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID transaksi tidak ditemukan." },
        { status: 400 }
      )
    }

    const existing = await db.journalEntry.findUnique({
      where: { id }
    })

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Transaksi tidak ditemukan." },
        { status: 404 }
      )
    }

    // Cek apakah tahun transaksi sudah ditutup buku dan terkunci
    const txYear = new Date(existing.date).getUTCFullYear()
    const closed = await db.annualClosing.findUnique({
      where: { year: txYear }
    })
    if (closed && closed.isLocked) {
      return NextResponse.json(
        {
          success: false,
          error: `Pengubahan ditolak. Transaksi berada pada Tahun Pembukuan ${txYear} yang telah ditutup buku dan berstatus Terkunci (Arsip LPJ Resmi).`
        },
        { status: 403 }
      )
    }

    const updated = await db.journalEntry.update({
      where: { id },
      data: {
        ...(payeeOrPayer !== undefined ? { payeeOrPayer: payeeOrPayer.trim() } : {}),
        ...(description !== undefined ? { description: description.trim() } : {})
      }
    })

    return NextResponse.json({
      success: true,
      data: updated,
      message: "Data transaksi berhasil diperbarui."
    })
  } catch (error: any) {
    console.error("Patch Journal Entry Error:", error)
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui transaksi" },
      { status: 500 }
    )
  }
}
