"use client"
import React, { useEffect, useRef, useState } from "react"
import { formatRupiah, getLocalDateString } from "@/lib/utils"
import { uploadBuktiFile } from "@/lib/upload-bukti"

const inputCls = "w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#6777ef]"
const btnCls = "px-3 py-2 rounded-xl bg-[#6777ef] hover:bg-[#5868e4] disabled:opacity-50 text-white font-bold text-xs"
const btnGhost = "px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 font-bold text-xs text-slate-700"

export default function OperasionalTab({ selectedYear, settings, coaList, onRefresh }: { selectedYear: string; settings: Record<string, string>; coaList: any[]; onRefresh: () => void }) {
  const [section, setSection] = useState<"unit" | "penyisihan" | "coretan" | "impor">("coretan")
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null)
  const [unitData, setUnitData] = useState<any>(null)
  const [penyisihan, setPenyisihan] = useState<any>(null)
  const [coretan, setCoretan] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const units = (settings.business_units || "").split(",").map((s) => s.trim()).filter(Boolean)
  const cashAccounts = coaList.filter((c) => c.code.startsWith("1.1.01"))
  const contraAccounts = coaList.filter((c) => !c.code.startsWith("1.1.01"))

  const load = async () => {
    setLoading(true)
    try {
      const [u, p, c] = await Promise.all([
        fetch(`/api/reports/unit?year=${selectedYear}`).then((r) => r.json()),
        fetch(`/api/penyisihan`).then((r) => r.json()),
        fetch(`/api/coretan`).then((r) => r.json()),
      ])
      if (u.success) setUnitData(u.data)
      if (p.success) setPenyisihan(p.data)
      if (c.success) setCoretan(c.data)
    } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [selectedYear])
  const say = (ok: boolean, text: string) => setMsg({ type: ok ? "success" : "error", text })

  // --- Coretan form ---
  const [form, setForm] = useState<any>({ date: getLocalDateString(), proofType: "BKK", description: "", payeeOrPayer: "", unitName: units[0] || "Umum", amount: "", cashAccount: "1.1.01.01", contraAccount: "", note: "" })
  const [photo, setPhoto] = useState<File | null>(null)
  const submitCoretan = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true)
    try {
      const attachmentUrl = photo ? await uploadBuktiFile(photo) : null
      const res = await fetch("/api/coretan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, amount: form.amount ? Number(String(form.amount).replace(/[^0-9]/g, "")) : null, attachmentUrl }) })
      const json = await res.json()
      say(json.success, json.success ? "Coretan masuk kotak masuk, menunggu review." : json.error)
      if (json.success) { setForm({ ...form, description: "", payeeOrPayer: "", amount: "", note: "" }); setPhoto(null); load() }
    } catch (err: any) { say(false, err.message) } finally { setLoading(false) }
  }
  const actCoretan = async (item: any, action: string) => {
    setLoading(true)
    try {
      const res = await fetch("/api/coretan", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, action }) })
      const json = await res.json()
      say(json.success, json.message || json.error || "Selesai")
      load(); if (json.success && action === "approve") onRefresh()
    } finally { setLoading(false) }
  }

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
    const csv = "tanggal,jenis,dari/kepada,uraian,nominal,kas/bank,akun lawan,unit\n2026-01-05,Masuk,Penyewa Lapak,Sewa lapak Januari,500000,1.1.01.01,4.1.04.02,Unit Persewaan & Properti\n2026-01-06,Keluar,SPBU,Bensin operasional,100000,1.1.01.01,6.1.99.03,Umum\n"
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "template-impor-transaksi.csv"; a.click()
  }

  const postPenyisihan = async (body: any) => {
    setLoading(true)
    try {
      const res = await fetch("/api/penyisihan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const json = await res.json()
      say(json.success, json.message || json.error || "Tersimpan")
      if (json.data?.rows) setPenyisihan(json.data); else if (json.summary) setPenyisihan(json.summary)
      if (body.action === "jurnal" && json.success) onRefresh()
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([["coretan", `Kotak Masuk Coretan (${coretan.filter((c) => c.status === "MENUNGGU" || c.status === "KURANG_DATA").length})`], ["unit", "Laporan per Unit"], ["penyisihan", "Penyisihan Piutang"], ["impor", "Impor Excel"]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setSection(key)} className={section === key ? btnCls : btnGhost}>{label}</button>
        ))}
        <button onClick={load} disabled={loading} className={btnGhost}>{loading ? "Memuat..." : "Muat Ulang"}</button>
      </div>
      {msg && <div role="status" className={`p-3 rounded-xl text-xs font-medium border ${msg.type === "success" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>{msg.text}</div>}

      {section === "coretan" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
          <form onSubmit={submitCoretan} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h3 className="font-bold text-sm text-slate-900">Setor Coretan Staf Lapangan</h3>
            <p className="text-[11px] text-slate-500">Satu coretan = satu transaksi. Belum masuk laporan sebelum disetujui.</p>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="block text-[11px] font-semibold mb-1">Tanggal</label><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div><label className="block text-[11px] font-semibold mb-1">Jenis</label><select className={inputCls} value={form.proofType} onChange={(e) => setForm({ ...form, proofType: e.target.value })}><option value="BKM">Masuk (BKM)</option><option value="BKK">Keluar (BKK)</option></select></div>
            </div>
            <div><label className="block text-[11px] font-semibold mb-1">Dari / Kepada</label><input className={inputCls} value={form.payeeOrPayer} onChange={(e) => setForm({ ...form, payeeOrPayer: e.target.value })} placeholder="Nama penyetor / penerima" /></div>
            <div><label className="block text-[11px] font-semibold mb-1">Uraian *</label><input required className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Untuk apa" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="block text-[11px] font-semibold mb-1">Nominal (Rp)</label><input inputMode="numeric" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="500000" /></div>
              <div><label className="block text-[11px] font-semibold mb-1">Unit Usaha</label><select className={inputCls} value={form.unitName} onChange={(e) => setForm({ ...form, unitName: e.target.value })}>{[...units, "Umum"].map((u) => <option key={u}>{u}</option>)}</select></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="block text-[11px] font-semibold mb-1">Kas / Bank</label><select className={inputCls} value={form.cashAccount} onChange={(e) => setForm({ ...form, cashAccount: e.target.value })}>{cashAccounts.map((c) => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}</select></div>
              <div><label className="block text-[11px] font-semibold mb-1">Akun Lawan</label><select className={inputCls} value={form.contraAccount} onChange={(e) => setForm({ ...form, contraAccount: e.target.value })}><option value="">— pilih saat review —</option>{contraAccounts.map((c) => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}</select></div>
            </div>
            <div><label className="block text-[11px] font-semibold mb-1">Foto Kertas / Nota</label><input type="file" accept="image/*,application/pdf" className={inputCls} onChange={(e) => setPhoto(e.target.files?.[0] || null)} /></div>
            <button disabled={loading} className={`${btnCls} w-full`}>Masukkan ke Kotak Masuk</button>
          </form>
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Antrean Review</h3>
            {coretan.length === 0 && <p className="text-xs text-slate-500">Belum ada coretan.</p>}
            <div className="space-y-2">
              {coretan.map((c) => (
                <div key={c.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{c.proofType || "?"} · {c.description}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-bold">{c.status}</span>
                    {c.amount ? <span className="font-mono font-bold">{formatRupiah(c.amount)}</span> : null}
                  </div>
                  <p className="text-slate-500 mt-1">{c.date ? String(c.date).slice(0, 10) : "tanpa tanggal"} · {c.payeeOrPayer || "tanpa rekanan"} · {c.unitName || "Umum"} · akun {c.contraAccount || "belum dipilih"}{c.createdBy ? ` · oleh ${c.createdBy}` : ""}</p>
                  {c.attachmentUrl && <a className="text-indigo-700 font-bold" href={c.attachmentUrl} target="_blank" rel="noreferrer">Lihat foto bukti</a>}
                  {(c.status === "MENUNGGU" || c.status === "KURANG_DATA") && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button disabled={loading} onClick={() => actCoretan(c, "approve")} className={btnCls}>Setujui Jadi Jurnal</button>
                      <button disabled={loading} onClick={() => actCoretan(c, "kurang")} className={btnGhost}>Kurang Data</button>
                      <button disabled={loading} onClick={() => actCoretan(c, "reject")} className={btnGhost}>Tolak</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === "unit" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <h3 className="font-bold text-sm mb-1">Laporan Laba Rugi per Unit Usaha {selectedYear}</h3>
          <p className="text-[11px] text-slate-500 mb-3">Dari tanda unit pada tiap jurnal. Transaksi lama tanpa unit masuk &quot;Umum&quot;.</p>
          <table className="w-full text-xs min-w-[640px]">
            <thead><tr className="text-left text-slate-500 border-b">{["Unit", "Pendapatan", "Beban", "Laba", "Kas Masuk", "Kas Keluar", "Transaksi"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
            <tbody>
              {(unitData?.rows || []).map((r: any) => (
                <tr key={r.unit} className="border-b border-slate-100"><td className="py-2 pr-3 font-semibold">{r.unit}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.pendapatan)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.beban)}</td><td className="py-2 pr-3 font-mono font-bold">{formatRupiah(r.laba)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.kasMasuk)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(r.kasKeluar)}</td><td className="py-2">{r.jumlahTransaksi}</td></tr>
              ))}
              {unitData?.total && <tr className="font-bold"><td className="py-2 pr-3">Total</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.pendapatan)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.beban)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.laba)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.kasMasuk)}</td><td className="py-2 pr-3 font-mono">{formatRupiah(unitData.total.kasKeluar)}</td><td className="py-2">{unitData.total.jumlahTransaksi}</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {section === "penyisihan" && penyisihan && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
          <h3 className="font-bold text-sm mb-1">Penyisihan Piutang Simpan Pinjam</h3>
          <p className="text-[11px] text-slate-500 mb-3">Lancar 0,5% · Kurang lancar 10% · Diragukan 50% · Macet 100%. Piutang {formatRupiah(penyisihan.totalPiutang)} · target penyisihan {formatRupiah(penyisihan.totalPenyisihan)} · saldo akun 1.1.04.01 {formatRupiah(penyisihan.saldoPenyisihan)} · selisih {formatRupiah(penyisihan.selisih)}</p>
          <table className="w-full text-xs min-w-[560px]">
            <thead><tr className="text-left text-slate-500 border-b">{["Anggota", "Sisa Pinjaman", "Kolektibilitas", "Tarif", "Penyisihan"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
            <tbody>{penyisihan.rows.map((r: any) => (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="py-2 pr-3 font-semibold">{r.name} <span className="text-slate-400">({r.memberNo})</span></td>
                <td className="py-2 pr-3 font-mono">{formatRupiah(r.sisaPinjaman)}</td>
                <td className="py-2 pr-3"><select className="p-1.5 rounded-lg border border-slate-200 bg-white" value={r.kolektibilitas} onChange={(e) => postPenyisihan({ action: "set-kolektibilitas", memberId: r.id, kolektibilitas: e.target.value })}>
                  <option value="LANCAR">Lancar</option><option value="KURANG_LANCAR">Kurang Lancar</option><option value="DIRAGUKAN">Diragukan</option><option value="MACET">Macet</option></select></td>
                <td className="py-2 pr-3">{r.rate}%</td><td className="py-2 font-mono font-bold">{formatRupiah(r.penyisihan)}</td>
              </tr>))}</tbody>
          </table>
          <button disabled={loading || penyisihan.selisih === 0} onClick={() => postPenyisihan({ action: "jurnal", date: getLocalDateString() })} className={`${btnCls} mt-3`}>
            {penyisihan.selisih === 0 ? "Penyisihan Sudah Sesuai" : `Jurnal Penyesuaian ${formatRupiah(Math.abs(penyisihan.selisih))}`}
          </button>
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
