"use client"
import React from "react"
import { Printer } from "lucide-react"
import { formatRupiah, safePrintElement } from "@/lib/utils"

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]

// Laporan unit ringkas satu halaman untuk direktur: pendapatan, beban,
// laba, arus kas bersih, piutang (unit Simpan Pinjam), dan laba bulan
// ini dibandingkan bulan lalu. Bisa dicetak satu halaman.
export default function LaporanUnitRingkas({ year, ringkas }: { year: string; ringkas: any }) {
  if (!ringkas) return <div className="border border-slate-200 rounded-xl bg-white p-4 text-xs text-slate-500">Ringkasan unit belum tersedia.</div>
  const bulanIni = BULAN[(ringkas.month || 1) - 1]
  const bulanLalu = BULAN[((ringkas.month || 1) + 10) % 12]
  const selisih = (v: number) => (
    <span className={v > 0 ? "text-emerald-700 font-semibold" : v < 0 ? "text-rose-600 font-semibold" : "text-slate-500"}>
      {v > 0 ? "+" : v < 0 ? "−" : ""}{formatRupiah(Math.abs(v))}
    </span>
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">Satu halaman untuk direktur. Laba {bulanIni} dibandingkan {bulanLalu}; kas adalah arus kas bersih unit tahun {year}, piutang hanya unit Simpan Pinjam.</p>
        <button type="button" onClick={() => safePrintElement("laporan-unit-ringkas", `Laporan Unit Ringkas ${year}`, { orientation: "landscape" })}
          className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-bold text-xs text-slate-700 flex items-center gap-1.5">
          <Printer className="w-3.5 h-3.5" /> Cetak 1 Halaman
        </button>
      </div>
      <div id="laporan-unit-ringkas" className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4">
        <h3 className="font-bold text-sm mb-3">Laporan Unit Ringkas {year}</h3>
        {/* HP: kartu per unit */}
        <div className="space-y-3 md:hidden">
          {ringkas.units.map((u: any) => (
            <section key={u.unit} className="rounded-xl border border-slate-200 p-3 text-xs">
              <p className="font-bold text-sm text-[#065f46] break-words">{u.unit}</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                {[["Pendapatan", u.pendapatan], ["Beban", u.beban], ["Laba", u.laba], ["Kas bersih", u.kasBersih]].map(([label, v]: any) => (
                  <div key={label} className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className={`font-mono tabular-nums break-words ${label === "Laba" ? "font-bold" : ""}`}>{formatRupiah(v)}</dd></div>
                ))}
                {u.piutang !== null && <div className="min-w-0"><dt className="text-[11px] text-slate-500">Piutang anggota</dt><dd className="font-mono tabular-nums break-words">{formatRupiah(u.piutang)}</dd></div>}
                <div className="min-w-0"><dt className="text-[11px] text-slate-500">Laba {bulanIni} vs {bulanLalu}</dt><dd className="font-mono tabular-nums break-words">{formatRupiah(u.bulanIni.laba)} ({selisih(u.selisihLabaBulan)})</dd></div>
              </dl>
            </section>
          ))}
          <section className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
            <p className="font-bold text-sm">Total</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
              {[["Pendapatan", ringkas.total.pendapatan], ["Beban", ringkas.total.beban], ["Laba", ringkas.total.laba], ["Kas bersih", ringkas.total.kasBersih]].map(([label, v]: any) => (
                <div key={label} className="min-w-0"><dt className="text-[11px] text-slate-500">{label}</dt><dd className="font-mono font-bold tabular-nums break-words">{formatRupiah(v)}</dd></div>
              ))}
            </dl>
          </section>
        </div>
        {/* Desktop/cetak: tabel satu halaman */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b">
                <th className="py-2 pr-3">Unit</th>
                {["Pendapatan", "Beban", "Laba", "Kas Bersih", "Piutang"].map((h) => <th key={h} className="py-2 px-3 text-right">{h}</th>)}
                <th className="py-2 px-3 text-right">Laba {bulanIni}</th>
                <th className="py-2 pl-3 text-right">vs {bulanLalu}</th>
              </tr>
            </thead>
            <tbody>
              {ringkas.units.map((u: any) => (
                <tr key={u.unit} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-semibold">{u.unit}</td>
                  {[u.pendapatan, u.beban, u.laba, u.kasBersih].map((v: number, i: number) => (
                    <td key={i} className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${i === 2 ? "font-bold" : ""}`}>{formatRupiah(v)}</td>
                  ))}
                  <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{u.piutang !== null ? formatRupiah(u.piutang) : "—"}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatRupiah(u.bulanIni.laba)}</td>
                  <td className="py-2 pl-3 text-right font-mono tabular-nums whitespace-nowrap">{selisih(u.selisihLabaBulan)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="py-2 pr-3">Total</td>
                {[ringkas.total.pendapatan, ringkas.total.beban, ringkas.total.laba, ringkas.total.kasBersih].map((v: number, i: number) => (
                  <td key={i} className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatRupiah(v)}</td>
                ))}
                <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatRupiah(ringkas.units.reduce((s: number, u: any) => s + (u.piutang || 0), 0))}
                </td>
                <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">{formatRupiah(ringkas.total.bulanIniLaba)}</td>
                <td className="py-2 pl-3 text-right font-mono tabular-nums whitespace-nowrap">{selisih(ringkas.total.selisihLabaBulan)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
