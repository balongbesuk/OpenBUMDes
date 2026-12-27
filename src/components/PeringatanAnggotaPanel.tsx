"use client"
import React, { useEffect, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { formatRupiah } from "@/lib/utils"

// Peringatan piutang & simpanan: lama tidak membayar, mendekati macet,
// pinjaman besar, dan simpanan anggota lunas yang bisa ditarik.
export default function PeringatanAnggotaPanel() {
  const [data, setData] = useState<any>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    fetch("/api/loans/warnings").then((r) => r.json()).then((j) => { if (j.success) setData(j.data) }).catch(() => {})
  }, [])
  if (!data || !data.warnings.length) return null
  const r = data.ringkasan
  const chips: [string, number][] = [
    ["mendekati macet", r.mendekatiMacet],
    ["lama tidak membayar", r.lamaTidakBayar],
    ["pinjaman besar", r.pinjamanBesar],
    ["simpanan bisa ditarik", r.simpananBisaDitarik],
  ]
  return (
    <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 shadow-sm">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 text-left">
        <span className="flex items-center gap-2 text-sm font-bold text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600" /> Peringatan Piutang & Simpanan ({data.warnings.length} anggota)
        </span>
        <span className="text-[11px] text-amber-800">
          {chips.filter(([, n]) => n > 0).map(([label, n]) => `${n} ${label}`).join(" · ")}
          {r.totalPiutangBermasalah > 0 && <> · piutang bermasalah {formatRupiah(r.totalPiutangBermasalah)}</>}
        </span>
        <span aria-hidden="true" className="ml-auto text-amber-700">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <ul className="mt-2 divide-y divide-amber-100">
          {data.warnings.map((w: any) => (
            <li key={w.id} className="py-2.5 text-xs">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                <p className="font-bold text-slate-800">{w.name} <span className="font-mono font-normal text-slate-500">{w.memberNo}</span></p>
                <p className="font-mono tabular-nums text-slate-700">
                  {w.sisaPinjaman > 0 ? `sisa ${formatRupiah(w.sisaPinjaman)}` : `simpanan ${formatRupiah(w.simpanan)}`}
                </p>
              </div>
              <p className={`mt-0.5 ${w.tingkat === "tinggi" ? "text-rose-700 font-semibold" : "text-slate-600"}`}>{w.alasan.join("; ")}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
