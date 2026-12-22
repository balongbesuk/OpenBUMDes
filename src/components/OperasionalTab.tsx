"use client"
import React, { useEffect, useRef, useState } from "react"
import { formatRupiah } from "@/lib/utils"

const btnCls = "px-3 py-2 rounded-xl bg-[#6777ef] hover:bg-[#5868e4] disabled:opacity-50 text-white font-bold text-xs"
const btnGhost = "px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 font-bold text-xs text-slate-700"

export default function OperasionalTab({ selectedYear, onRefresh }: { selectedYear: string; settings?: Record<string, string>; coaList?: any[]; onRefresh: () => void }) {
  const [section, setSection] = useState<"unit" | "impor">("unit")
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
        {([["unit", "Laporan per Unit"], ["impor", "Impor Excel"]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setSection(key)} className={section === key ? btnCls : btnGhost}>{label}</button>
        ))}
        <button onClick={load} disabled={loading} className={btnGhost}>{loading ? "Memuat..." : "Muat Ulang"}</button>
      </div>
      {msg && <div role="status" className={`p-3 rounded-xl text-xs font-medium border ${msg.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>{msg.text}</div>}

      {section === "unit" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <h3 className="font-bold text-sm mb-1">Laporan Laba Rugi per Unit Usaha {selectedYear}</h3>
          <p className="text-[11px] text-slate-500 mb-3">Dari tanda unit pada tiap jurnal. Unit mengikuti Pengaturan unit usaha instalasi ini; nama lama dipetakan ke unit sepadan, tanpa unit masuk unit pertama.</p>
          <table className="w-full text-xs min-w-[640px]">
            <thead><tr className="text-left text-slate-500 border-b">{["Unit", "Pendapatan", "Beban", "Laba", "Kas Masuk", "Kas Keluar", "Transaksi"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
            <tbody>
              {(unitData?.rows || []).map((r: any) => (
                <React.Fragment key={r.unit}>
                <tr className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold"><button aria-expanded={openUnit === r.unit} onClick={() => setOpenUnit(openUnit === r.unit ? null : r.unit)} className="text-left font-semibold text-[#5868e4]">{openUnit === r.unit ? "▾" : "▸"} {r.unit}</button></td><td className="py-2 pr-3 font-mono">{formatRupiah(r.pendapatan)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.beban)}</td><td className="py-2 pr-3 font-mono font-bold">{formatRupiah(r.laba)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.kasMasuk)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.kasKeluar)}</td><td className="py-2">{r.jumlahTransaksi}</td></tr>
                {openUnit === r.unit && <tr className="bg-slate-50"><td colSpan={7} className="p-3">
                  {!(r.transactions || []).length ? <div className="border border-slate-200 rounded-xl bg-white p-3 text-slate-500">Belum ada transaksi</div> :
                  <div className="space-y-1">{r.transactions.map((t: any, i: number) => (
                    <div key={t.proofNumber || i} className="flex flex-wrap gap-x-3 gap-y-0.5 border-b border-slate-200 py-1.5">
                      <span className="text-slate-500">{String(t.date || "").slice(0, 10)}</span><span className="font-mono text-slate-500">{t.proofNumber}</span>
                      <span className="font-medium">{t.description}</span><span className="text-slate-500">{t.payeeOrPayer}</span>
                      <span className="ml-auto font-mono text-right">{t.pendapatan ? `Pendapatan ${formatRupiah(t.pendapatan)} ` : ""}{t.beban ? `Beban ${formatRupiah(t.beban)} ` : ""}{t.kasMasuk ? `Kas masuk ${formatRupiah(t.kasMasuk)} ` : ""}{t.kasKeluar ? `Kas keluar ${formatRupiah(t.kasKeluar)}` : ""}{!t.pendapatan && !t.beban && !t.kasMasuk && !t.kasKeluar ? "Non-kas" : ""}</span>
                    </div>))}
                    <div className="pt-2 font-bold">Subtotal rincian: Pendapatan {formatRupiah(r.pendapatan)} · Beban {formatRupiah(r.beban)} · Kas masuk {formatRupiah(r.kasMasuk)} · Kas keluar {formatRupiah(r.kasKeluar)} · {r.jumlahTransaksi} transaksi</div>
                  </div>}
                </td></tr>}
                </React.Fragment>
              ))}
              {unitData?.total && <tr className="font-bold"><td className="py-2 pr-3">Total</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.pendapatan)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.beban)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.laba)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.kasMasuk)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.kasKeluar)}</td><td className="py-2">{unitData.total.jumlahTransaksi}</td></tr>}
            </tbody>
          </table>
        </div>
      )}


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
