"use client"
import React, { useEffect, useRef, useState } from "react"
import { formatRupiah } from "@/lib/utils"
import LaporanUnitRingkas from "@/components/LaporanUnitRingkas"

const btnCls = "px-3 py-2 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-50 text-white font-bold text-xs"
const btnGhost = "px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 font-bold text-xs text-slate-700"


const metrics = (r: any) => [["Pendapatan", r.pendapatan], ["Beban", r.beban], ["Laba", r.laba], ["Kas Masuk", r.kasMasuk], ["Kas Keluar", r.kasKeluar]] as const
function MetricGrid({ r }: { r: any }) {
  return <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
    {metrics(r).map(([label, v]) => <div key={label} className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className={`font-mono text-xs tabular-nums break-words ${label === "Laba" ? "font-bold" : ""}`}>{formatRupiah(v)}</dd></div>)}
    <div><dt className="text-[11px] text-slate-500">Transaksi</dt><dd className="text-xs font-semibold">{r.jumlahTransaksi}</dd></div>
  </dl>
}
function UspBalance({ r }: { r: any }) {
  if (!r.uspBalance) return null
  const b = r.uspBalance
  return <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
    <p className="font-bold text-emerald-900">Saldo berjalan Simpan Pinjam</p>
    <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
      <div className="min-w-0"><dt className="text-[11px] text-slate-500">Piutang beredar</dt><dd className="font-mono tabular-nums break-words">{formatRupiah(b.piutang)}</dd></div>
      <div className="min-w-0"><dt className="text-[11px] text-slate-500">Tabungan anggota</dt><dd className="font-mono tabular-nums break-words">{formatRupiah(b.tabungan)}</dd></div>
      <div className="min-w-0"><dt className="text-[11px] text-slate-500">Peminjam aktif</dt><dd className="font-semibold">{b.jumlahPeminjam} dari {b.jumlahAnggota} anggota</dd></div>
    </dl>
    <p className="mt-1 text-[11px] text-slate-500">{r.jumlahTransaksi === 0
      ? "Belum ada jurnal tahun ini, jadi pendapatan di atas masih Rp0. Saldo piutang dan tabungan berjalan ada di blok ini dan di menu Buku Simpan Pinjam."
      : "Saldo ini dari buku bantu anggota dan tidak ditambahkan ke pendapatan/total di atas."}</p>
  </div>
}
function UnitSummary({ rows }: { rows: any[] }) {
  const others = (rows || []).slice(1)
  if (!others.length) return null
  const totalLaba = others.reduce((s, r) => s + (Number(r.laba) || 0), 0)
  return <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
    <p className="font-bold text-emerald-900">Ringkasan laba unit</p>
    <div className="mt-2 space-y-2">
      {others.map((r) => <div key={r.unit} className="min-w-0">
        <p className="font-semibold break-words">{r.unit}</p>
        <dl className="mt-0.5 grid grid-cols-3 gap-x-3 gap-y-1">
          {[["Pendapatan", r.pendapatan], ["Beban", r.beban], ["Laba", r.laba]].map(([label, v]: any) =>
            <div key={label} className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className={`font-mono tabular-nums break-words ${label === "Laba" ? "font-bold" : ""}`}>{formatRupiah(v)}</dd></div>)}
        </dl>
      </div>)}
    </div>
    <p className="mt-2 border-t border-emerald-200 pt-2 font-bold">Total laba unit: <span className="font-mono tabular-nums">{formatRupiah(totalLaba)}</span></p>
    <p className="mt-1 text-[11px] text-slate-500">Ringkasan saja, tidak dijumlahkan lagi ke pendapatan/beban/total laporan.</p>
  </div>
}
function Rincian({ r }: { r: any }) {
  if (!(r.transactions || []).length) return <div className="border border-slate-200 rounded-xl bg-white p-3 text-xs text-slate-500">Belum ada transaksi</div>
  return <div className="space-y-2">
    {r.transactions.map((t: any, i: number) => {
      const amounts = [["Pendapatan", t.pendapatan], ["Beban", t.beban], ["Kas masuk", t.kasMasuk], ["Kas keluar", t.kasKeluar]].filter(([, v]) => v)
      return <article key={t.proofNumber || i} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500"><span>{String(t.date || "").slice(0, 10)}</span><span className="font-mono break-all">{t.proofNumber}</span></div>
        <p className="mt-1 font-semibold leading-snug break-words">{t.description}</p>
        {t.payeeOrPayer && <p className="mt-0.5 text-slate-500 break-words">{t.payeeOrPayer}</p>}
        {amounts.length ? <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-100 pt-2">{amounts.map(([label, v]: any) => <div key={label} className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className="font-mono tabular-nums break-words">{formatRupiah(v)}</dd></div>)}</dl>
        : <p className="mt-2 border-t border-slate-100 pt-2 text-slate-500">Non-kas</p>}
      </article>
    })}
    <div className="rounded-xl bg-slate-100 p-3 text-xs"><p className="mb-2 font-bold">Subtotal rincian · {r.jumlahTransaksi} transaksi</p><MetricGrid r={r} /></div>
  </div>
}

export default function OperasionalTab({ selectedYear, onRefresh }: { selectedYear: string; settings?: Record<string, string>; coaList?: any[]; onRefresh: () => void }) {
  const [section, setSection] = useState<"unit" | "ringkas" | "impor">("unit")
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null)
  const [unitData, setUnitData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [openUnit, setOpenUnit] = useState<string | null>(null)
  const load = async () => {
    setLoading(true)
    try {
      const u = await fetch(`/api/reports/unit?year=${selectedYear}`).then((r) => r.json())
      if (u.success) setUnitData(u.data)
    } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [selectedYear])
  const say = (ok: boolean, text: string) => setMsg({ type: ok ? "success" : "error", text })
  // --- Impor Excel ---
  const [importRows, setImportRows] = useState<any[]>([])
  const [preview, setPreview] = useState<any>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const onImportFile = async (file: File) => {
    setLoading(true); setPreview(null)
    try {
      const XLSX = await import("xlsx")
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" })
      setImportRows(rows as any[])
      const res = await fetch("/api/cash-book/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows, dryRun: true }) })
      const json = await res.json()
      if (json.success) setPreview(json.data); else say(false, json.error)
    } catch (err: any) { say(false, "Gagal membaca file: " + err.message) } finally { setLoading(false) }
  }
  const runImport = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/cash-book/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: importRows }) })
      const json = await res.json()
      say(json.success, json.message || json.error)
      if (json.success) { setPreview(null); setImportRows([]); load(); onRefresh() }
    } finally { setLoading(false) }
  }
  const downloadTemplate = () => {
    const csv = "tanggal,jenis,dari/kepada,uraian,nominal,kas/bank,akun lawan,unit\n2026-01-05,Masuk,Penyewa Lapak,Sewa lapak Januari,500000,1.1.01.01,4.1.04.02,Unit Perdagangan & Toko Desa\n2026-01-06,Keluar,SPBU,Bensin operasional,100000,1.1.01.01,6.1.99.03,Unit Umum\n"
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "template-impor-transaksi.csv"; a.click()
  }


  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([["unit", "Laporan per Unit"], ["ringkas", "Ringkasan Direktur"], ["impor", "Impor Excel"]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setSection(key)} className={section === key ? btnCls : btnGhost}>{label}</button>
        ))}
        <button onClick={load} disabled={loading} className={btnGhost}>{loading ? "Memuat..." : "Muat Ulang"}</button>
      </div>
      {msg && <div role="status" className={`p-3 rounded-xl text-xs font-medium border ${msg.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>{msg.text}</div>}

      {section === "unit" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4">
          <h3 className="font-bold text-sm mb-1">Laporan Laba Rugi per Unit Usaha {selectedYear}</h3>
          <p className="text-[11px] text-slate-500 mb-3">Ketuk nama unit untuk rincian transaksinya. Unit mengikuti Pengaturan unit usaha instalasi ini.</p>
          {/* Mobile: kartu per unit, tanpa geser samping */}
          <div className="space-y-3 md:hidden">
            {(unitData?.rows || []).map((r: any, idx: number) => (
              <section key={r.unit} className="rounded-xl border border-slate-200 p-3">
                <button aria-expanded={openUnit === r.unit} onClick={() => setOpenUnit(openUnit === r.unit ? null : r.unit)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-bold text-sm text-[#065f46]"><span className="min-w-0 break-words">{r.unit}</span><span aria-hidden="true">{openUnit === r.unit ? "▾" : "▸"}</span></button>
                <MetricGrid r={r} />
                {idx === 0 && <UnitSummary rows={unitData.rows} />}
                <UspBalance r={r} />
                {openUnit === r.unit && <div className="mt-3 border-t border-slate-100 pt-3"><Rincian r={r} /></div>}
              </section>
            ))}
            {unitData?.total && <section className="rounded-xl bg-slate-50 border border-slate-200 p-3"><h4 className="mb-2 text-sm font-bold">Total</h4><MetricGrid r={unitData.total} /></section>}
          </div>
          {/* Desktop: tabel */}
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2 pr-3">Unit</th>{["Pendapatan", "Beban", "Laba", "Kas Masuk", "Kas Keluar"].map((h) => <th key={h} className="py-2 px-3 text-right">{h}</th>)}<th className="py-2 pl-3 text-right">Transaksi</th></tr></thead>
            <tbody>
              {(unitData?.rows || []).map((r: any, idx: number) => (
                <React.Fragment key={r.unit}>
                <tr className="border-b border-slate-100"><td className="py-1 pr-3 font-semibold"><button aria-expanded={openUnit === r.unit} onClick={() => setOpenUnit(openUnit === r.unit ? null : r.unit)} className="min-h-11 text-left font-semibold text-[#065f46]">{openUnit === r.unit ? "▾" : "▸"} {r.unit}</button></td>{metrics(r).map(([label, v]) => <td key={label} className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${label === "Laba" ? "font-bold" : ""}`}>{formatRupiah(v)}</td>)}<td className="py-2 pl-3 text-right">{r.jumlahTransaksi}</td></tr>
                {idx === 0 && unitData.rows.length > 1 && <tr className="border-b border-slate-100"><td colSpan={7} className="pb-3"><UnitSummary rows={unitData.rows} /></td></tr>}
                {r.uspBalance && <tr className="border-b border-slate-100"><td colSpan={7} className="pb-3"><UspBalance r={r} /></td></tr>}
                {openUnit === r.unit && <tr className="bg-slate-50"><td colSpan={7} className="p-3"><Rincian r={r} /></td></tr>}
                </React.Fragment>
              ))}
              {unitData?.total && <tr className="font-bold"><td className="py-2 pr-3">Total</td>{metrics(unitData.total).map(([label, v]) => <td key={label} className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatRupiah(v)}</td>)}<td className="py-2 pl-3 text-right">{unitData.total.jumlahTransaksi}</td></tr>}
            </tbody>
          </table>
          </div>
        </div>
      )}


      {section === "ringkas" && <LaporanUnitRingkas year={selectedYear} ringkas={unitData?.ringkas} />}

      {section === "impor" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="font-bold text-sm">Impor Transaksi Excel / CSV</h3>
          <p className="text-[11px] text-slate-500">Kolom: tanggal, jenis (Masuk/Keluar), dari/kepada, uraian, nominal, kas/bank, akun lawan, unit. Pratinjau dulu — baris salah/duplikat tidak ikut tersimpan.</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={downloadTemplate} className={btnGhost}>Unduh Template CSV</button>
            <button onClick={() => fileRef.current?.click()} disabled={loading} className={btnCls}>Pilih File & Pratinjau</button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportFile(f) }} />
          </div>
          {preview && (
            <div className="overflow-x-auto">
              <p className="text-xs font-bold mb-2">{preview.validCount} siap impor · {preview.errorCount} baris salah · {preview.duplicateCount} duplikat</p>
              <table className="w-full text-xs min-w-[720px]">
                <thead><tr className="text-left text-slate-500 border-b">{["Baris", "Tanggal", "Jenis", "Dari/Kepada", "Uraian", "Nominal", "Akun Lawan", "Unit", "Status"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
                <tbody>{preview.rows.map((r: any) => (
                  <tr key={r.row} className="border-b border-slate-100">
                    <td className="py-2 pr-3">{r.row}</td><td className="py-2 pr-3">{r.date}</td><td className="py-2 pr-3">{r.proofType || "-"}</td>
                    <td className="py-2 pr-3">{r.payeeOrPayer}</td><td className="py-2 pr-3">{r.description}</td>
                    <td className="py-2 pr-3 font-mono">{Number.isFinite(r.amount) ? formatRupiah(r.amount) : "-"}</td>
                    <td className="py-2 pr-3">{r.contraAccount}</td><td className="py-2 pr-3">{r.unitName}</td>
                    <td className={`py-2 font-semibold ${r.errors.length || r.duplicate ? "text-rose-600" : "text-emerald-700"}`}>{r.errors.length ? r.errors.join("; ") : r.duplicate ? "duplikat — dilewati" : "siap"}</td>
                  </tr>))}</tbody>
              </table>
              <button disabled={loading || preview.validCount === 0} onClick={runImport} className={`${btnCls} mt-3`}>Impor {preview.validCount} Transaksi</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
