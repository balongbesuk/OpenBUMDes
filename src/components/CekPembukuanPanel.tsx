"use client"
import React, { useState } from "react"
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, ShieldCheck } from "lucide-react"

// Cek pembukuan otomatis sebelum tutup buku: jurnal seimbang, kas/bank,
// piutang & simpanan vs kartu anggota, penyusutan, penyisihan, tanda
// tangan, saldo negatif. Baca saja — hasil berupa daftar yang dibetulkan.
export default function CekPembukuanPanel({ year }: { year: string }) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    setLoading(true); setError(null)
    try {
      const res = await fetch(`/api/closing/check?year=${year}`)
      const json = await res.json()
      if (json.success) setData(json.data); else setError(json.error || "Gagal menjalankan cek pembukuan")
    } catch (e: any) { setError("Koneksi gagal: " + e.message) } finally { setLoading(false) }
  }
  const icon = (s: string) => s === "ok"
    ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
    : s === "warn"
      ? <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      : <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Cek Pembukuan Otomatis {year}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">Jalankan sebelum tutup buku. Merah harus dibetulkan dulu, kuning perlu keputusan/perhatian pengurus.</p>
        </div>
        <button type="button" onClick={run} disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> {loading ? "Memeriksa..." : data ? "Cek Ulang" : "Jalankan Cek"}
        </button>
      </div>
      {error && <div role="status" className="mt-3 p-3 rounded-xl text-xs border bg-rose-50 text-rose-700 border-rose-200">{error}</div>}
      {data && (
        <div className="mt-4 space-y-3">
          <div className={`p-3 rounded-xl text-xs font-semibold border ${data.summary.siapTutupBuku ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>
            {data.summary.siapTutupBuku
              ? `Tidak ada temuan merah — pembukuan ${year} siap tutup buku${data.summary.warn ? `, dengan ${data.summary.warn} catatan kuning di bawah` : ""}.`
              : `${data.summary.error} temuan merah harus dibetulkan sebelum tutup buku ${year}.`}
            {" "}({data.summary.ok} beres · {data.summary.warn} perhatian · {data.summary.error} harus dibetulkan)
          </div>
          <ul className="divide-y divide-slate-100">
            {data.checks.map((c: any) => (
              <li key={c.id} className="py-2.5 flex gap-2.5">
                {icon(c.status)}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800">{c.label}</p>
                  <p className="text-[11px] text-slate-500 leading-relaxed break-words">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
