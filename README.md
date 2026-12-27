# OpenBUMDes

<p align="center">
  <strong>Sistem Informasi Akuntansi & Laporan Keuangan BUMDes Terpadu</strong><br>
  Standar Resmi <strong>Keputusan Menteri Desa, PDTT No. 136 Tahun 2022</strong> & <strong>SAK EMKM</strong>
</p>

<p align="center">
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/Version-v1.9.0-emerald.svg?style=flat-square" alt="Versi 1.9.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPLv3-blue.svg?style=flat-square" alt="Lisensi GPL v3"></a>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Framework-Next.js%2015-black?style=flat-square" alt="Next.js 15"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/UI-React%2019-61dafb?style=flat-square" alt="React 19"></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-38bdf8?style=flat-square" alt="Tailwind CSS"></a>
  <a href="https://www.sqlite.org/"><img src="https://img.shields.io/badge/Database-SQLite%20(WAL)-003b57?style=flat-square" alt="SQLite WAL"></a>
  <a href="https://www.prisma.io/"><img src="https://img.shields.io/badge/ORM-Prisma%205-2d3748?style=flat-square" alt="Prisma 5"></a>
  <a href="https://aistudio.google.com/"><img src="https://img.shields.io/badge/AI-Google%20Gemini%203.5-orange?style=flat-square" alt="Google Gemini 3.5 Flash"></a>
</p>

<img width="1464" height="817" alt="Tampilan Antarmuka OpenBUMDes" src="https://github.com/user-attachments/assets/cd2b4de9-1dd6-45c8-aed8-e805cc5ed1c7" />

---

## 📌 Tentang OpenBUMDes

**OpenBUMDes** adalah aplikasi akuntansi dan pelaporan keuangan berbasis web sumber terbuka (*open source*) yang dibangun khusus untuk memudahkan Badan Usaha Milik Desa (**BUMDes** maupun **BUMDesa Bersama**) di seluruh Indonesia dalam mengelola pembukuan kas harian dan menyusun laporan pertanggungjawaban tahunan secara transparan, akuntabel, dan mandiri.

Aplikasi ini patuh penuh terhadap dua regulasi akuntansi utama:
1. **Keputusan Menteri Desa, PDTT No. 136 Tahun 2022** tentang Panduan Penyusunan Laporan Keuangan BUM Desa (PPAK BUMDesa).
2. **Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (SAK EMKM)** dari Ikatan Akuntan Indonesia (IAI).

---

## ⚖️ Keunggulan Dibandingkan Excel Manual

| Aspek | Excel / Spreadsheet Manual | OpenBUMDes (Kepmendes 136/2022) |
| :--- | :--- | :--- |
| **Pencatatan Transaksi** | Input manual debit & kredit terpisah di baris spreadsheet | **Otomatis Berpasangan (*Double-Entry*)**: 1 input kas langsung menjurnal akun lawan |
| **Keseimbangan Laporan** | Rumus sering terhapus/bergeser sehingga Neraca tidak seimbang | **Dijamin Seimbang 100%**: Neraca, Laba Rugi, dan Arus Kas dihitung dari basis data |
| **Audit & Bukti Fisik** | Kwitansi tersimpan terpisah di binder, sulit diverifikasi | **Digital Audit Trail**: Status tanda tangan & foto bukti fisik tercatat langsung di BKU |
| **Simpan Pinjam (USP)** | Kartu pinjaman manual terpisah dari neraca BUMDes | **Terintegrasi Penuh**: Simpanan & piutang anggota otomatis sinkron dengan akun kewajiban & aset Neraca |
| **Pajak & Bukti Bank** | Rekap manual mutasi rekening dan pajak pungut/setor | **Sub-Ledger Otomatis**: Kontrol per rekening bank & pencatatan nomor NTPN / ID Billing pajak desa |
| **Tutup Buku Akhir Tahun** | Saldo harus dipindahkan manual satu per satu ke file Excel baru | **Otomatis 1 Klik**: Menutup laba berjalan ke Laba Ditahan & membuka saldo awal tahun baru |
| **Multi-Pengguna** | Rawan bentrok file (*file lock / conflicted copy*) | **Multi-Role**: Pemisahan hak akses antara Administrator dan Kasir/Operator |
| **Ekspor Data** | Sulit diekspor secara terstruktur | **Ekspor Excel 1 Tahun Multi-Sheet**: Seluruh bulan Januari s.d. Desember dalam 1 file |

---

## 🌟 Fitur-Fitur Utama

### 1. 📊 Dashboard Eksekutif & EIS Kesehatan Keuangan
* **Kalkulasi Indeks Otomatis:** Menilai 4 pilar kesehatan keuangan (Likuiditas, Margin Laba, Solvabilitas Utang, dan Akumulasi Ekuitas) secara *real-time*.
* **Evaluasi 8 Rasio PPAK 4.5 Kemendesa:** Menilai ROE, ROI, Cash Ratio, Current Ratio, Collection Period, Perputaran Persediaan, TATO, dan Rasio Modal Sendiri dengan predikat **SEHAT**, **KURANG SEHAT**, atau **TIDAK SEHAT**.

### 2. 📖 Buku Kas Umum (BKU) & Pencatatan Jurnal Otomatis
* **Double-Entry Otomatis:** Mengklasifikasikan bukti kas masuk (BKM), kas keluar (BKK), dan bukti memorial (BM/SA) lengkap dengan cetak kuitansi resmi bertanda tangan.
* **Tabel Full Grid Audit:** Format tabel bergaris formal standar akuntansi audit dengan baris ringkasan mutasi seimbang.
* **Ekspor Excel 1 Tahun Penuh (Multi-Sheet):** Sekali klik untuk mengunduh rekapitulasi BKU 1 tahun fiskal lengkap (Januari s.d. Desember + Rekap Tahunan).
* **Responsif Mobile & Fast Inline Edit:** Nyaman digunakan di smartphone dengan gesture geser tabel horizontal dan edit nama rekanan langsung.

### 3. 📑 5 Laporan Keuangan Standar & Dokumen Resmi LPJ Musdes
* **5 Laporan Keuangan EMKM:** Laporan Laba Rugi Komprehensif, Neraca SAK EMKM (100% Seimbang), Perubahan Ekuitas (LPE), Arus Kas Langsung (LAK 3 aktivitas), dan Catatan atas Laporan Keuangan (CaLK).
* **Cetak LPJ Musdes 8 Halaman A4 Presisi:** Dokumen pertanggungjawaban lengkap siap cetak & ekspor PDF:
  * Halaman 1 (Cover formal berbingkai presisi A4 dengan logo desa).
  * Halaman 2–7 (5 Laporan Keuangan resmi & Rencana Alokasi SHU Musdes).
  * Halaman 8 (Lembar Pengesahan Resmi bertanda tangan 4 Pilar: Bendahara, Direktur Utama, Ketua Badan Pengawas/BPD, dan Kepala Desa).

### 4. 🏦 Unit Simpan Pinjam (USP) & Kartu Anggota Digital
* **Manajemen Simpanan & Pinjaman Anggota:** Pengawasan Simpanan Pokok, Simpanan Wajib, Simpanan Sukarela, dan kontrol sisa pokok pinjaman anggota. Angsuran dicatat dalam satu pembayaran berisi pokok, bunga, administrasi, dan tabungan wajib; pendapatan bunga masyarakat, administrasi, dan bunga poktan/kelompok terpisah akunnya (4.1.08.01–03). Rekap Simpan Pinjam menampilkan arus kas unit per tahun, cetakan daftar piutang dan tabungan mengikuti format saldo awal–masuk–sisa, dan Laporan Unit menampilkan saldo berjalan piutang/tabungan tanpa mengubah total.
* **Penomoran Bukti Sekuensial Resmi:** Mutasi simpanan dan pinjaman otomatis tersinkronisasi dengan BKU menggunakan format sekuensial `BKM/YYYY/MM/XXXX` dan `BKK/YYYY/MM/XXXX`.
* **Cetak Resmi Kartu Simpan Pinjam Anggota:** Lembar kontrol resmi 2 bagian (Rincian Simpanan & Tabel Angsuran) ber-kop surat resmi dengan 3 penandatangan (Anggota, Pengelola USP, dan Direktur Utama BUMDes).
* **Validasi Anti-Overpayment:** Perlindungan otomatis agar pembayaran pokok angsuran tidak dapat melebihi sisa pinjaman anggota.

### 5. 🔍 Modul Audit Pemeriksaan & Buku Pembantu (Sub-Ledger Kepmendes 136)
* **Buku Besar Umum (General Ledger) & Neraca Saldo (Trial Balance):** Rincian mutasi akun, saldo berjalan, rekonsiliasi saldo awal, dan lembar kerja audit.
* **Buku Kas Pembantu Bank:** Kontrol mutasi per rekening bank BUMDes (Bank Jombang, Bank Jatim, BNI, Mandiri, BRI, BCA) lengkap dengan fitur auto-jurnal cepat untuk bunga bank (`7.1.01`), admin bank (`7.2.01`), dan pajak bunga (`7.3.01`).
* **Buku Pembantu Pajak (NTPN):** Pelaporan pajak potong/pungut desa (`2.1.02.xx`) dan beban pajak langsung (`7.3.01.xx`) disertai input lencana nomor **NTPN / ID Billing**.
* **Buku Pembantu Persediaan & Kartu Stok:** Master SKU barang dagang, mutasi stok (Masuk/Keluar/Opname), kalkulasi biaya rata-rata bergerak (*Moving Average*), dan Berita Acara Rekapitulasi Stok.
* **Register & Jadwal Penyusutan Aset Tetap:** Pencatatan barang modal BUMDes, penyusutan garis lurus mulai bulan sesudah perolehan, jurnal penyusutan terposting dari menu aset/Tutup Buku, dan filter perolehan tahun berjalan.
* **Catatan saldo awal simpanan & piutang anggota (reklasifikasi):** saldo awal simpanan pokok/wajib/sukarela dicatat terpisah di akun 2.1.01.01/02/03, dan saldo awal pinjaman anggota di 1.1.02.01 (masyarakat) / 1.1.02.02 (poktan/kelompok). Bila instalasi lama melumped-nya di akun lain, betulkan dengan jurnal reklasifikasi **memorial** (bukan BKM/BKK, tanpa kas, tanggal saldo awal, backup dulu, satu jurnal per pos, cek tidak dobel): simpanan pokok debit 2.1.05.01 kredit 2.1.01.01; simpanan wajib debit 2.1.05.01 kredit 2.1.01.02; pinjaman masyarakat debit 1.1.02.01 kredit akun lama (mis. 1.1.03.01); pinjaman poktan debit 1.1.02.02 kredit akun lama (mis. 1.1.03.99) — masing-masing sebesar saldo awal pos itu saja, bukan seluruh saldo akun lama bila akun lama juga berisi pos lain (mis. modal kerja sama mitra tetap di piutang lainnya). Reklasifikasi tidak mengubah total aset/kewajiban/SHU; sesudahnya rincian neraca per kode dan rekonsiliasi kartu anggota (piutang hanya 1.1.02, simpanan hanya 2.1.01) harus sama. Jurnal memorial agregat seperti ini tidak mengubah kartu anggota per orang.
* **Indikator Kontrol Rekonsiliasi Neraca:** Banner audit visual *real-time* yang memastikan fisik buku pembantu cocok 100% (selisih Rp 0) dengan akun terkait di Neraca.

### 6. 📱 Mobile AI Receipt Scanner (`/scan`)
* **Pindai Struk/Nota Kamera HP:** Rute mobile-first khusus `/scan` bagi operator lapangan untuk memotret nota belanja fisik langsung dari kamera smartphone.
* **Client-Side Image Compression:** Kompresi gambar cerdas berbasis canvas HTML5 (max 1280px, format JPEG) untuk menghemat kuota internet dan mempercepat upload.
* **Live Double-Entry Preview:** Kotak pratinjau jurnal berpasangan sebelum disimpan langsung ke Buku Kas Umum.

### 7. 🔒 Tutup & Buka Buku Otomatis dengan Pra-Audit AI 7 Pilar
* **Pra-Audit Kesehatan Keuangan AI:** Pengecekan 7 pilar kepatuhan otomatis sebelum penutupan buku (Likuiditas Kas, Rasio BOPO, Keseimbangan Jurnal, Persamaan Neraca Mutlak, Subledger USP, Register Aset, dan Konsistensi LAK vs Neraca).
* **Otomasi Akhir Tahun (1 Klik):** Menutup laba/rugi berjalan ke Saldo Laba Ditahan per 31 Desember dan menghitung pembagian alokasi SHU Musdes (PADes 40%, Cadangan 20%, Pengurus 20%, Sosial 10%, Pendidikan 10%).
* **Rollover Saldo Awal Aman:** Memindahkan saldo neraca penutupan menjadi saldo awal (*Opening Balance*) tahun baru tanpa menduplikasi transaksi masa lalu.

### 8. 🤖 Asisten Pintar Gemini AI 3.5 & NLP Offline
* **Natural Language Parser:** Ketik transaksi dengan bahasa santai sehari-hari (contoh: *"Beli bensin motor dinas 50rb"*), sistem otomatis menentukan akun debit-kredit, jenis BKM/BKK, dan pos Arus Kas.
* **Mode Cerdas Offline:** Tetap dapat mencatat otomatis tanpa koneksi internet atau API key menggunakan mesin aturan NLP bawaan (0ms latency, hemat kuota).
* **Generator Narasi LPJ Otomatis:** Sekali klik untuk menghasilkan teks pidato laporan pertanggungjawaban direktur pada forum Musyawarah Desa.

### 9. 🛡️ Bagan Akun (COA Dinamis), Multi-User & Pemeliharaan
* **Bagan Akun Resmi Kepmendes 136:** 220+ akun standar 5 level kodefikasi dengan paginasi dinamis dan fitur tambah akun bank/unit usaha kustom.
* **Pemisahan Peran (Multi-Role):** Hak akses Administrator (pengaturan, pejabat, audit, backup/restore) dan Operator (kasir & BKU).
* **Pencadangan Mandiri:** Backup basis data lokal SQLite WAL, restore instan, dan reset sistem berkeamanan tinggi.

### 10. 🏪 Laporan per Unit Usaha & Impor Excel
* **Unit Usaha per Instalasi:** Daftar unit diatur sendiri di Pengaturan (`business_units`), tidak terikat nama unit desa tertentu. Laporan per unit menampilkan pendapatan, beban, laba, dan kas tiap unit; ketuk unit untuk melihat rincian transaksinya.
* **Impor Excel/CSV:** Pratinjau dulu, validasi server, peringatan duplikat, lalu masuk jurnal lewat jalur simpan yang sama dengan transaksi manual.
* **Cek Pembukuan & Peringatan Anggota:** Panel cek pembukuan otomatis sebelum tutup buku (jurnal seimbang, kas/bank, piutang dan simpanan vs kartu anggota, penyusutan, penyisihan, bukti bertanda tangan, saldo negatif) dengan daftar yang harus dibetulkan; menu Simpan Pinjam menampilkan peringatan anggota lama tidak membayar, mendekati macet, pinjaman besar, dan simpanan lunas yang bisa ditarik; Laporan Unit punya Ringkasan Direktur satu halaman (pendapatan, beban, laba, kas bersih, piutang, laba bulan ini vs bulan lalu) yang bisa dicetak.
* **Penyisihan Piutang:** Di sub-tab Simpan Pinjam, dihitung dari kolektibilitas (lancar 0,5%, kurang lancar 10%, diragukan 50%, macet 100%) sesuai Kepmendes 136.
* **Cek Update Model Gemini:** Model yang tersedia dari daftar resmi Google (ListModels) otomatis masuk pilihan dropdown di Pengaturan; tombol Cek Update Model hanya menyegarkan daftar dan memberi peringatan bila model sudah obsolete. Dropdown disaring ramping — hanya versi terbaru per keluarga model kelas cepat; model lama/usang dan kelas non-cepat (mis. Pro) disembunyikan, kecuali model yang sedang dipakai tetap tampil bertanda agar admin pindah sendiri. Model tidak diganti tanpa admin memilih dari dropdown lalu menekan Simpan.

### 11. 🧠 Custom AI Skill Audit BUMDes (`.agents/skills/`)
* **Kolaborasi Tim AI Terpadu:** Dilengkapi skill auditor mandiri di [`.agents/skills/bumdes-accounting-auditor/`](.agents/skills/bumdes-accounting-auditor/SKILL.md) yang dapat dijalankan melalui AI coding assistant dengan perintah `/bumdes-audit` untuk verifikasi kepatuhan SAK EMKM dan Kepmendes 136/2022.

---

## 💻 Tech Stack & Arsitektur

* **Framework Utama:** [Next.js 15 (App Router)](https://nextjs.org/)
* **UI Library:** [React 19](https://react.dev/)
* **Bahasa Pemrograman:** [TypeScript 5.6](https://www.typescriptlang.org/)
* **Styling & Desain:** [Tailwind CSS 3.4](https://tailwindcss.com/) dengan palet HSL modern dan antarmuka responsif
* **Basis Data:** [SQLite 3](https://www.sqlite.org/) mode *Write-Ahead Logging* (WAL) – tanpa instalasi database server eksternal yang rumit
* **ORM:** [Prisma ORM 5.21](https://www.prisma.io/)
* **Ekspor Excel:** [SheetJS (xlsx 0.20.3)](https://docs.sheetjs.com/)
* **Mesin AI:** [@google/genai](https://www.npmjs.com/package/@google/genai) (Google Gemini 3.5 Flash)
* **Ikon:** [Lucide React](https://lucide.dev/)

---

## 🚀 Panduan Instalasi

OpenBUMDes menggunakan basis data bawaan **SQLite (WAL mode)**, sehingga **tidak memerlukan instalasi server database eksternal (MySQL/PostgreSQL)**.

### Prasyarat Dasar
* **Node.js** versi **18.18.0** atau **20.x ke atas** ([Unduh Node.js](https://nodejs.org/))
* **Git** ([Unduh Git](https://git-scm.com/))

---

### 💻 1. Instalasi di Komputer Lokal (PC / Laptop)

Jalankan perintah berikut di terminal (PowerShell, Command Prompt, atau Terminal Linux/macOS):

```bash
# 1. Kloning repositori & masuk ke folder
git clone https://github.com/balongbesuk/OpenBUMDes.git
cd OpenBUMDes

# 2. Pasang dependensi
npm install

# 3. Atur password akun awal di .env (min. 12 karakter, pilihan sendiri)
#    SEED_ADMIN_PASSWORD=...
#    SEED_OPERATOR_PASSWORD=...

# 4. Setup database & muat data awal (COA Standar Kepmendes 136 & akun awal)
npm run db:setup

# 5. Jalankan aplikasi
npm run dev
```

Buka peramban (browser) dan akses: 👉 **http://localhost:3000**

> [!NOTE]
> Perintah `npm run db:setup` otomatis menjalankan migrasi skema database SQLite dan seeder Bagan Akun Standar (COA) beserta akun awal. Seeder berhenti bila `SEED_ADMIN_PASSWORD` / `SEED_OPERATOR_PASSWORD` belum diisi (min. 12 karakter) — tidak ada password bawaan.

---

### 🌐 2. Instalasi di VPS / Server Produksi (Ubuntu/Debian)

OpenBUMDes sangat ringan dan hemat sumber daya (dapat berjalan lancar di VPS RAM 1 GB):

```bash
# 1. Kloning repositori & masuk ke folder
git clone https://github.com/balongbesuk/OpenBUMDes.git /var/www/openbumdes
cd /var/www/openbumdes

# 2. Pasang dependensi & atur environment
npm install
cp .env.example .env.local
# WAJIB: isi JWT_SECRET di .env.local dengan secret acak sendiri
# (openssl rand -base64 32) dan SEED_ADMIN_PASSWORD/SEED_OPERATOR_PASSWORD
# di .env. Aplikasi menolak jalan bila secret masih placeholder/contoh.

# 3. Inisialisasi basis data (hanya untuk instalasi pertama)
npm run db:setup

# 4. Build aplikasi untuk mode produksi
npm run build

# 5. Jalankan di background dengan PM2 (Auto-restart)
npm install -g pm2
pm2 start npm --name "openbumdes" -- run start
pm2 save
pm2 startup
```

Aplikasi siap diakses di port `3000` (atau sambungkan ke domain desa via reverse proxy Nginx).

> [!TIP]
> **Cara Update Versi di VPS (di kemudian hari):**  
> Anda **tidak perlu** menjalankan `db:setup` lagi agar data pembukuan yang ada tidak terganggu.
> 
> * **Opsi Standar (Jika VPS RAM $\ge$ 2 GB):**
>   ```bash
>   git pull && npm install && npx prisma db push && npm run build && pm2 restart openbumdes
>   ```
> * **Opsi Cepat & Aman (Untuk VPS Hemat RAM 512 MB – 1 GB):**  
>   Kompilasi di PC lokal agar VPS tidak kehabisan memori (*out of memory / killed*):
>   1. Di PC lokal: Gunakan berkas `openbumdes-vX.Y.Z-prod.zip` siap pakai.
>   2. Kirim ke VPS: `scp openbumdes-vX.Y.Z-prod.zip user@IP_VPS:/var/www/`
>   3. Di VPS: `cd /var/www/openbumdes && unzip -o /var/www/openbumdes-vX.Y.Z-prod.zip -d . && npx prisma generate && npx prisma db push && pm2 restart openbumdes`

---

## 🔑 Akun Pengguna Awal

Tidak ada password bawaan. Sebelum menjalankan seeder (`npm run db:setup` / `prisma db seed`), isi di `.env`:

```bash
SEED_ADMIN_PASSWORD=password-pilihan-sendiri
SEED_OPERATOR_PASSWORD=password-pilihan-sendiri
```

Masing-masing minimal 12 karakter. Seeder berhenti bila keduanya belum diisi. Login memakai password pilihan sendiri tersebut:

| Peran (Role) | Username | Password | Otoritas & Tanggung Jawab |
|:---|:---:|:---:|:---|
| **Administrator** | `admin` | dari `SEED_ADMIN_PASSWORD` | **Akses Penuh:** Pengaturan identitas instansi, pejabat penandatangan, manajemen akun user, kunci periode, integrasi Gemini AI, serta backup, restore, dan reset database. |
| **Operator** | `operator` | dari `SEED_OPERATOR_PASSWORD` | **Kasir & BKU:** Mencatat transaksi kas masuk/keluar, setoran dan angsuran Simpan Pinjam, cetak kwitansi BKM/BKK, dan meninjau laporan keuangan. Impor Excel, persetujuan coretan, tambah anggota, penarikan simpanan, pencairan pinjaman, akun COA, dan register aset hanya Administrator. |

---

## 📋 Langkah Awal Penggunaan (Setup Instansi)

1. Masuk (*login*) sebagai **Administrator** (`admin` dengan password dari `SEED_ADMIN_PASSWORD`).
2. Masuk ke tab **Pengaturan & AI** pada bilah menu samping:
   * **Identitas Lembaga:** Masukkan Nama BUMDes, Nama Desa, Kecamatan, Kabupaten, Alamat Kantor, dan unggah Logo Resmi.
   * **Pejabat Penandatangan:** Masukkan Nama dan NIP untuk **Direktur**, **Bendahara**, **Penasihat (Kepala Desa)**, dan **Pengawas (Ketua BPD)**.
   * **Integrasi AI (Opsional):** Masukkan API Key gratis dari [Google AI Studio](https://aistudio.google.com/) agar asisten pembaca kwitansi aktif.
3. Masuk ke tab **Tutup & Buka Buku**:
   * Masukkan **Saldo Awal Kas / Bank** pada awal tahun buku jika BUMDes telah memiliki saldo berjalan sebelumnya.
4. Masuk ke tab **Buku Kas & Jurnal**:
   * Mulai catat transaksi penerimaan (BKM) atau pengeluaran (BKK) secara tertib!

---

## 📁 Struktur Direktori Proyek

```text
OpenBUMDes/
├── .agents/
│   └── skills/
│       └── bumdes-accounting-auditor/ # Custom skill audit Kepmendes 136 (AI Agent)
├── prisma/
│   ├── coa_kemendes_136.json   # 130+ daftar akun standar Kepmendes 136/2022
│   ├── schema.prisma           # Skema tabel database SQLite
│   └── seed.ts                 # Skrip seeder akun awal & COA
├── public/                     # Aset publik statis (logo, favicon)
├── src/
│   ├── app/
│   │   ├── api/                # REST API backend (cash-book, coa, closing, auth, ai, loans, assets, etc.)
│   │   ├── globals.css         # Styling global Tailwind CSS
│   │   ├── layout.tsx          # Root layout & font metadata
│   │   ├── page.tsx            # Antarmuka tunggal terpadu OpenBUMDes
│   │   ├── scan/page.tsx       # Antarmuka khusus Mobile AI Receipt Scanner
│   │   └── robots.ts           # Konfigurasi crawler robots.txt
│   ├── components/             # Komponen UI modal & tab (BKU, Kwitansi, USP, Aset, Closing, Subledger, dll.)
│   └── lib/                    # Logika bisnis akuntansi (Double-Entry Ledger, Gemini AI, Auth, Reports, Version)
├── tests/
│   └── self-check.mjs          # Pengujian otomatis rumus akuntansi & keamanan token (20 skenario)
├── CHANGELOG.md                # Catatan riwayat versi rilis
├── LICENSE                     # Lisensi GNU General Public License v3.0
├── package.json                # Dependensi dan script npm
├── README.md                   # Dokumentasi resmi proyek
└── SECURITY.md                 # Kebijakan pelaporan keamanan
```

---

## 🤝 Berkontribusi

Kami mengundang para pegiat desa, *software engineer*, akuntan, dan akademisi untuk bersama-sama menyempurnakan OpenBUMDes:

1. **Fork** repositori ini.
2. Buat cabang fitur baru: `git checkout -b fitur/nama-fitur-anda`.
3. Simpan perubahan Anda: `git commit -m 'feat: menambahkan fitur pelaporan baru'`.
4. Unggah ke cabang Anda: `git push origin fitur/nama-fitur-anda`.
5. Buat **Pull Request** melalui antarmuka GitHub.

---

## 📄 Lisensi

Proyek ini dilisensikan di bawah **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)**.  
Anda bebas menggunakan, memodifikasi, dan mendistribusikan aplikasi ini untuk kemandirian, transparansi, dan kemajuan ekonomi desa di seluruh Indonesia.
