"use client"
import React, { useEffect, useState } from "react"
import { formatRupiah, getLocalDateString } from "@/lib/utils"
import { showAppToast } from "@/components/ui/AppDialog"

const btnCls = "px-3 py-2 rounded-xl bg-[#6777ef] hover:bg-[#5868e4] disabled:opacity-50 text-white font-bold text-xs"
const btnGhost = "px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 font-bold text-xs text-slate-700"

export default function PenyisihanPiutang() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const load = async () => {
    setLoading(true)
    try {
      const json = await fetch("/api/penyisihan").then((r) => r.json())
      if (json.success) setData(json.data)
      else showAppToast(json.error || "Gagal memuat penyisihan piutang", "error")
    } catch (err: any) { showAppToast("Kesalahan jaringan: " + err.message, "error") }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  const post = async (body: any) => {
    setLoading(true)
    try {
      const json = await fetch("/api/penyisihan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json())
      showAppToast(json.message || json.error || "Tersimpan", json.success ? "success" : "error")
      if (json.data?.rows) setData(json.data)
      else if (json.summary) setData(json.summary)
    } catch (err: any) { showAppToast("Kesalahan jaringan: " + err.message, "error") }
    finally { setLoading(false) }
  }
  if (!data) return <div className="p-6 text-xs text-slate-500">{loading ? "Memuat penyisihan piutang..." : "Data penyisihan belum tersedia."} <button onClick={load} className={`${btnGhost} ml-2`}>Muat Ulang</button></div>
  return (
    <div className="overflow-x-auto">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm mb-1">Penyisihan Piutang Simpan Pinjam</h3>
          <p className="text-[11px] text-slate-500 mb-3">Lancar 0,5% · Kurang lancar 10% · Diragukan 50% · Macet 100%. Piutang {formatRupiah(data.totalPiutang)} · target penyisihan {formatRupiah(data.totalPenyisihan)} · saldo akun 1.1.04.01 {formatRupiah(data.saldoPenyisihan)} · selisih {formatRupiah(data.selisih)}</p>
        </div>
        <button onClick={load} disabled={loading} className={btnGhost}>{loading ? "Memuat..." : "Muat Ulang"}</button>
      </div>
      <table className="w-full text-xs min-w-[560px]">
        <thead><tr className="text-left text-slate-500 border-b">{["Anggota", "Sisa Pinjaman", "Kolektibilitas", "Tarif", "Penyisihan"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
        <tbody>{data.rows.map((r: any) => (
          <tr key={r.id} className="border-b border-slate-100">
            <td className="py-2 pr-3 font-semibold">{r.name} <span className="text-slate-400">({r.memberNo})</span></td>
            <td className="py-2 pr-3 font-mono">{formatRupiah(r.sisaPinjaman)}</td>
            <td className="py-2 pr-3"><select aria-label={`Kolektibilitas ${r.name}`} className="p-1.5 rounded-lg border border-slate-200 bg-white" value={r.kolektibilitas} onChange={(e) => post({ action: "set-kolektibilitas", memberId: r.id, kolektibilitas: e.target.value })}>
              <option value="LANCAR">Lancar</option><option value="KURANG_LANCAR">Kurang Lancar</option><option value="DIRAGUKAN">Diragukan</option><option value="MACET">Macet</option></select></td>
            <td className="py-2 pr-3">{r.rate}%</td><td className="py-2 font-mono font-bold">{formatRupiah(r.penyisihan)}</td>
          </tr>))}</tbody>
      </table>
      <button disabled={loading || data.selisih === 0} onClick={() => post({ action: "jurnal", date: getLocalDateString() })} className={`${btnCls} mt-3`}>
        {data.selisih === 0 ? "Penyisihan Sudah Sesuai" : `Jurnal Penyesuaian ${formatRupiah(Math.abs(data.selisih))}`}
      </button>
    </div>
  )
}
