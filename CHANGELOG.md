# Changelog

## v1.9.0
- Cek pembukuan otomatis sebelum tutup buku (panel di menu Tutup Buku, baca saja): jurnal seimbang per transaksi, saldo kas & bank tidak negatif, piutang pinjaman (1.1.02) dan simpanan pokok/wajib/sukarela (2.1.01.01–03) dibandingkan kartu anggota, penyusutan yang belum terposting (terposting otomatis saat Tutup Buku), selisih penyisihan piutang terhadap target kolektibilitas (menjurnalnya tetap keputusan pengurus/direktur, tidak otomatis), transaksi belum ada bukti bertanda tangan, saldo anggota negatif, dan tanggal masa depan. Hasilnya daftar merah/kuning/hijau beserta cara membetulkannya dan kesimpulan siap/tidak siap tutup buku.
- Peringatan piutang & simpanan di menu Buku Simpan Pinjam: anggota lama tidak membayar (>90 hari sejak angsuran/pencairan terakhir), mendekati macet (kolektibilitas bukan lancar, status macet, atau >180 hari), pinjaman besar (sisa ≥ Rp10.000.000), dan anggota lunas yang simpanannya bisa ditarik, lengkap dengan ringkasan jumlah dan total piutang bermasalah.
- Laporan Unit Ringkas satu halaman untuk direktur (tab Ringkasan Direktur di Laporan Unit, bisa dicetak landscape): per unit pendapatan, beban, laba, arus kas bersih, piutang anggota (unit Simpan Pinjam), dan laba bulan berjalan dibandingkan bulan sebelumnya, plus total.

## v1.8.14
- Halaman /scan (Mobile AI Scanner) disamakan dengan Catat Transaksi Otomatis Chat Gemini AI: Gemini tetap jalur utama lewat endpoint yang sama dan pratinjau kini menampilkan label hasil Gemini atau "Hasil Cadangan Offline" beserta alasan kegagalannya (sebelumnya selalu berlabel hasil AI), nominal tampil format Rupiah Indonesia dan tetap bisa dikoreksi, tanggal/nominal/jurnal divalidasi sebelum simpan (tanggal nyata, tidak di masa depan, nominal bulat positif, seimbang), transaksi mirip yang sudah tercatat diberi peringatan kemungkinan duplikat, nama anggota ambigu dipilih operator dari dropdown (tombol calon dihapus), dan mutasi Simpan Pinjam yang terdeteksi dari nota/teks kini disimpan lewat jalur mutasi anggota (buku bantu + jurnal) dengan panel jenis mutasi, dropdown anggota, dan rincian angsuran/tarik simpanan — sebelumnya tersimpan sebagai jurnal umum saja sehingga kartu anggota tidak ikut berubah. Pilihan sumber kas/bank memuat semua rekening kas, dan login langsung di /scan kini ikut memuat pengaturan serta daftar anggota.

## v1.8.13
- Chat Gemini: nominal pratinjau kini tampil format Rupiah Indonesia (mis. Rp1.000.000, bukan 1000000) pada baris jurnal debit/kredit dan rincian mutasi Simpan Pinjam (pokok/bunga/administrasi/tabungan/total dan tarik simpanan). Kolom tetap bisa dikoreksi operator; ketikan/paste angka dibaca kembali sebagai nilai numerik yang sama untuk validasi dan simpan.

## v1.8.12
- Chat Gemini: schema respons diperbaiki — nilai kosong pada enum `uspType` membuat Gemini menolak permintaan (400 INVALID_ARGUMENT: enum[0] cannot be empty) sehingga semua transaksi jatuh ke cadangan offline. Transaksi umum kini memakai `BUKAN_USP` dan dinormalkan di aplikasi; Gemini jalan lagi sebagai jalur utama, mis. "perbaikan keran air rest area 1jt" menjadi kas keluar (BKK) unit Rest Area, debit Beban Pemeliharaan dan Perbaikan (6.1.03.01) kredit Kas Tunai.

## v1.8.11
- Chat transaksi: Gemini AI kini tegas jadi jalur utama — hasil Gemini yang valid dan seimbang selalu dipakai, model berikutnya dicoba bila satu model gagal/hasilnya tidak valid, dan parser offline hanya cadangan bila semua model Gemini gagal, dengan alasan kegagalan ditampilkan di pratinjau (tidak lagi diam-diam berlabel hemat token). Instruksi Gemini dioptimalkan: jenis transaksi ditentukan kata kerja, kata tempat (lapak/kios/gedung/rest area) hanya menunjukkan unit — "perbaikan listrik lapak 1jt" menjadi kas keluar (BKK) unit Lapak, debit Beban Pemeliharaan dan Perbaikan (6.1.03.01) kredit Kas Tunai, bukan pendapatan sewa; contoh persisnya masuk instruksi dan hasil Gemini yang keliru untuk perbaikan diluruskan sebelum pratinjau. Parser offline cadangan memakai aturan yang sama.

## v1.8.10
- Chat Gemini satu form: "pengadaan kursi rest area 1jt" kini terdeteksi otomatis sebagai kas keluar (BKK) unit Rest Area, debit Meubelair (1.3.04.01) kredit Kas Tunai, aktivitas investasi — sebelumnya kata "pengadaan/kursi" tidak dikenali parser offline sehingga jatuh ke kas masuk pendapatan jasa. Berlaku untuk pengadaan/beli kursi, meja, lemari, rak (unit mengikuti teks: Rest Area/Lapak), aturan yang sama ditambahkan ke instruksi Gemini, dan hasil Gemini yang keliru untuk pengadaan meubelair diluruskan deterministik sebelum pratinjau.

## v1.8.9
- Chat Gemini satu form: pratinjau wajib dikoreksi operator sebelum simpan — tanggal divalidasi nyata dan tidak boleh di masa depan, nominal harus bilangan bulat positif dan jurnal seimbang, total bayar angsuran bisa dikoreksi, rincian tarik simpanan harus sama dengan total. Nama anggota ambigu dipilih operator dari dropdown (tombol calon dihapus, aplikasi tidak menebak). Transaksi tanggal+nominal+uraian mirip yang sudah tercatat diberi peringatan kemungkinan duplikat dan minta konfirmasi sebelum simpan.

## v1.8.8
- Klasifikasi neraca dirinci per kode akun jurnal apa adanya: piutang pinjaman masyarakat (1.1.02.01), poktan/kelompok (1.1.02.02), piutang usaha (1.1.03.01), piutang lainnya (1.1.03.99), dan penyisihan (1.1.04.xx) tampil terpisah; kewajiban selain simpanan anggota dirinci per kode (mis. 2.1.05.01 utang pihak ketiga jk. pendek), tidak dilump "lainnya", tidak digeser jadi simpanan wajib atau utang jangka panjang. Kode neraca sama dengan kode jurnal.
- Label akun standar dibetulkan di semua tampilan (neraca, neraca saldo, buku besar, buku pembantu, jurnal, kwitansi): 1.1.03.01 "Piutang Usaha" (bukan "Cadangan Piutang"), 1.1.04.01 "Penyisihan Piutang Usaha Tak Tertagih" (bukan persediaan), 1.1.02.01 "Piutang Pinjaman Masyarakat" (bukan deposito), 2.1.01.01–03 simpanan pokok/wajib/sukarela (bukan utang usaha), 2.1.05.01 utang pihak ketiga jk. pendek, 2.2.01.01 utang ke bank.
- Rekonsiliasi piutang anggota hanya menghitung akun pinjaman anggota 1.1.02; piutang usaha/lainnya 1.1.03 (mis. modal kerja sama mitra) tidak lagi menutupi selisih kartu anggota. Pra-audit USP memakai batas yang sama.
- Instalasi lama yang saldo awal simpanan wajibnya masih di utang pihak ketiga (2.1.05) atau saldo awal pinjaman anggotanya masih di piutang usaha/lainnya (1.1.03) perlu jurnal reklasifikasi memorial sesudah deploy (langkah aman di README): debit 2.1.05.01 kredit 2.1.01.02 sebesar saldo awal wajib; debit 1.1.02.01/.02 kredit akun lama sebesar saldo awal pinjaman masyarakat/poktan saja. Total aset/kewajiban/SHU tidak berubah; sebelum reklasifikasi selisih rekonsiliasi memang tampil apa adanya.

## v1.8.7
- Label akun piutang/simpanan dibetulkan: 1.1.02.01 selalu tampil "Piutang Pinjaman Masyarakat" dan 2.1.01.01 "Simpanan Pokok Anggota" walau master COA instalasi lama masih bernama "Deposito"/"Utang Usaha"; nama master disamakan saat mutasi Simpan Pinjam berikutnya. Buku Pembantu Bank tidak lagi menghitung akun piutang 1.1.02 sebagai rekening bank.
- Rincian simpanan di neraca tidak lagi menggeser utang pihak ketiga (2.1.05) ke Simpanan Wajib; rekonsiliasi tabungan anggota hanya memakai akun simpanan 2.1.01. Instalasi yang saldo awal simpanan pokoknya terlanjur lumped di 2.1.05 perlu satu jurnal reklasifikasi memorial (debit 2.1.05.01, kredit 2.1.01.01) sebesar saldo pokok awal itu agar rincian pokok/wajib sama dengan kartu anggota.
- Penyusutan garis lurus mulai bulan sesudah perolehan sesuai Kepmendesa 136; posting jurnal penyusutan (menu aset/Tutup Buku) tetap sebesar selisih jadwal vs GL dan idempoten.
- Laporan Perubahan Ekuitas membedakan penyetoran PADes dari pembagian SHU lainnya (pengurus/pelaksana, sosial, pendidikan) berdasarkan akun/uraian, tidak lagi melabeli semuanya PADes.
- Arus kas: penyaluran/pengembalian pinjaman anggota, piutang usaha/lainnya, dan simpanan anggota diklasifikasikan aktivitas operasi. Sewa gedung dari chat offline masuk Pendapatan Sewa Gedung (4.1.04.03), bukan sewa outbound.

## v1.8.6
- Keamanan instalasi: secret contoh nyata di `.env.example` diganti placeholder; aplikasi menolak jalan bila `AUTH_SECRET`/`JWT_SECRET` masih placeholder/contoh lama/kurang dari 32 karakter, dan token sesi tanpa tanda password ditolak. Daftar pengguna hanya untuk Administrator.
- Hapus jurnal kini membalik saldo anggota persis dari baris jurnalnya (penarikan simpanan per jenis dan tabungan wajib angsuran ikut kembali, tidak mengurangi dua kali), hanya mutasi yang tertaut jurnal itu yang terhapus, dan penghapusan ditolak bila pemilik saldo tidak dapat dipastikan. Jurnal Simpan Pinjam di Buku Kas wajib cocok tepat satu anggota bernama persis; nama mirip/ambigu ditolak, bukan ditebak.
- Impor Excel/CSV dan persetujuan coretan menolak akun simpanan/piutang anggota serta akun aset tetap/akumulasi penyusutan dengan pesan jelas (catat lewat menu Simpan Pinjam/Buku Kas) agar kartu anggota dan register aset tidak selisih dari jurnal.
- Penyusutan aset tetap kini benar-benar diposting: tombol/aksi posting jurnal penyusutan di menu aset (Administrator) dan otomatis saat Tutup Buku sebelum snapshot, sebesar selisih jadwal garis lurus vs yang sudah terposting (tidak dobel bila diulang), sehingga beban dan SHU tahun berjalan benar.
- Hak operator dipersempit sesuai peran kasir/BKU: impor, persetujuan coretan, tambah anggota, penarikan simpanan, pencairan pinjaman, tambah akun COA, dan register aset hanya Administrator (COA juga Bendahara); AI dibatasi 20 permintaan/menit/pengguna. Operator tetap mencatat kas, setoran, dan angsuran.

## v1.8.5
- Penarikan simpanan anggota kini bisa dirinci per jenis: simpanan pokok, wajib, dan sukarela (sebelumnya hanya sukarela), dengan tombol Ambil Semua di Catat Mutasi Simpan Pinjam dan rincian yang sama di pratinjau chat satu form. Anggota yang sudah lunas dan keluar bisa mengambil seluruh simpanannya sampai kartu anggota nol. Validasi saldo per jenis di server (tidak bisa melebihi saldo pokok/wajib/sukarela masing-masing, total harus sama dengan jumlah rincian), jurnal seimbang debit akun simpanan per jenis dan kredit kas, rekonsiliasi buku bantu anggota dengan neraca tetap sama. Cara lama (nominal saja) tetap berarti penarikan sukarela.

## v1.8.4
- Audit hardcode agar bisa dipakai semua desa: identitas BUMDes/desa/kecamatan/kabupaten, nama direktur/bendahara/operator, dan daftar unit usaha kini selalu dari Pengaturan per instalasi (default netral "BUM Desa"/"Desa"/"Nama ..."), bukan nama desa tertentu. Akun standar 1.1.01.07 diganti "Kas di Bank Daerah". Fitur tombol "Contoh Data SPJ 2025" beserta aksi muat data contoh dihapus — data awal anggota diisi lewat Tambah Anggota/Impor, bukan data desa lain. Contoh teks isian digenerikkan.

## v1.8.3
- Dashboard: kartu "Total Kas & Bank" dan Likuiditas Kas kini menampilkan kas tunai + bank saja (akun 1.1.01*), bukan subtotal aset lancar yang ikut menghitung piutang/persediaan/aset lain. Baris Struktur Modal diganti label "Aset Lancar" dengan nilai total aset lancar agar jumlahnya cocok ke Total Aset.

## v1.8.2
- Laporan Unit: kartu unit induk/umum (unit pertama di Pengaturan) menampilkan blok "Ringkasan laba unit" — pendapatan, beban, dan laba/rugi tiap unit lain pada tahun terpilih plus total laba unit. Murni tampilan untuk dibaca: tidak dijumlahkan lagi ke pendapatan/beban/total laporan, dan laporan SPJ 1–5 tidak berubah.

## v1.8.1
- Satu form chat untuk semua transaksi: kotak "Catat Transaksi Otomatis dengan Chat Gemini AI" di Buku Kas & Jurnal kini juga mendeteksi mutasi Simpan Pinjam — angsuran empat komponen (pokok/bunga/administrasi/tabungan wajib), setor/tarik simpanan, dan pencairan pinjaman baru. Gemini hanya membaca maksud; aplikasi mencocokkan nama anggota secara deterministik, nama mirip beberapa orang atau rincian kurang ditampilkan sebagai pratinjau yang harus dilengkapi operator (tidak ditebak), dan simpan mutasi lewat jalur yang sama dengan form Bayar Angsuran sehingga buku bantu anggota dan jurnal berubah bersamaan. Transaksi umum dan Scan Nota tetap seperti sebelumnya, dan pratinjau bisa dialihkan kembali ke transaksi umum bila deteksi keliru.

## v1.8.0
- Simpan Pinjam: form angsuran kini dipecah empat komponen dalam satu pembayaran — pokok, bunga, administrasi, dan tabungan wajib — dengan jurnal seimbang dan tabungan wajib anggota ikut bertambah.
- Pendapatan Simpan Pinjam terpisah: bunga masyarakat (4.1.08.01), administrasi (4.1.08.02), dan bunga poktan/kelompok (4.1.08.03), supaya Laba Rugi bisa membedakan masyarakat vs poktan.
- Rekap Simpan Pinjam menambah tabel arus kas unit per tahun: piutang masuk, tabungan masuk/keluar, bunga masyarakat/poktan, administrasi, penyaluran pinjaman, penyetoran ke pengurus, dan kas unit akhir menurut jurnal unit.
- Cetak daftar piutang (tahun lalu, masuk, keluar, sisa) dan daftar tabungan pokok serta wajib sebagai dua daftar terpisah (saldo awal tahun, masuk, sisa).
- Laporan Unit: kartu unit Simpan Pinjam menampilkan blok saldo berjalan (piutang beredar, tabungan anggota, peminjam aktif) tanpa ditambahkan ke pendapatan/total; bila belum ada jurnal tahun ini ada penjelasan kenapa pendapatan masih Rp0.
- Bahasa operator: banner pencocokan tabungan/piutang dengan neraca diberi kalimat penjelas dan petunjuk, kartu ringkasan diberi penanda tanggal mutasi terakhir dan data belum lengkap, keterangan saldo awal di form Tambah Anggota, peringatan bila jurnal otomatis dimatikan, keterangan Penyisihan Piutang berlabel dengan konfirmasi sebelum jurnal penyesuaian, dan istilah disederhanakan (Anggota, Rekap Simpan Pinjam).

## v1.7.10
- Menu "Laporan Unit & Impor" diganti judulnya menjadi "Laporan Unit" saja (sidebar dan judul halaman); sub-tab Impor Excel di dalamnya tetap ada.

## v1.7.9
- Pengaturan: dropdown model Gemini disaring ramping dari daftar Google — hanya versi terbaru per keluarga kelas cepat plus alias latest; model lama yang sudah tergantikan, duplikat, dan kelas non-cepat/mahal (Pro, Neon, Carbon, Argon) disembunyikan, panel Cek Update Model menyebut berapa model lama/usang yang disembunyikan. Model yang sedang dipakai tetap tampil walau lama/non-cepat/sudah tidak ada di daftar Google (bertanda usang + peringatan) agar pengguna pindah sendiri; tidak ada ganti otomatis. Model kelas cepat baru yang belum dikenal tetap tampil.

## v1.7.8
- Pengaturan: model Gemini yang tersedia dari Google otomatis masuk pilihan dropdown saat halaman dibuka; tombol tinggal Cek Update Model untuk menyegarkan daftar. Tombol Pakai dan daftar teks panjang dihapus — pengguna memilih dari dropdown lalu Simpan. Model tersimpan yang sudah usang tetap tampil di dropdown dengan tanda usang, tidak diganti otomatis.

## v1.7.7
- Pengaturan: tombol Cek Update Model membaca daftar model resmi Google (ListModels), menampilkan model dipakai vs terbaru kelas cepat. Model tidak diganti otomatis; admin menekan Pakai lalu Simpan.

## v1.7.6
- Mobile: header HP bisa menyusut (judul menu dipotong ellipsis, tombol scan/Catat/avatar 44px) sehingga halaman tidak lagi lebih lebar dari layar dan bottom nav utuh di dalam layar.
- Kop laporan SPJ 1–5 bertumpuk di HP (logo, identitas, badge); tampilan cetak tetap sejajar.
- Baris filter/sub-tab di HP membungkus ke baris berikutnya (Simpan Pinjam, Neraca Saldo, EIS, COA); tabel lebar tetap geser di dalam kotaknya.

## v1.7.5
- UI/UX mobile: lantai global teks minimum 12px di HP, tombol minimum 44px, input 16px (tidak zoom di iPhone).
- Buku Kas & Jurnal dan Simpan Pinjam (anggota + pinjaman) di HP jadi kartu tanpa geser samping; tabel tetap untuk desktop/cetak.
- Bottom nav HP: Beranda, Buku Kas, Simpan Pinjam, Laporan Unit, Menu; tombol hamburger kini berlabel "Menu".
- Satu warna utama emerald (sesuai token resmi); indigo/ungu diganti emerald di seluruh aplikasi.

## v1.7.4
- Laporan per Unit di HP jadi kartu per unit (tanpa geser samping); rincian transaksi tampil sebagai kartu rapi dengan subtotal, tabel desktop angka rata kanan.

## v1.7.3
- Unit usaha bisa diatur per instalasi di Pengaturan (`business_units`); default generik untuk instalasi baru, instalasi lama mengisi unitnya sendiri.
- Laporan per Unit: ketuk nama unit untuk rincian transaksi di bawahnya (tanggal, bukti, uraian, dari/kepada, nominal) dengan subtotal yang cocok total unit.

## v1.7.2
- Unit usaha disesuaikan persis Excel: BUMDES INDUK, GEDUNG, SIMPAN PINJAM, LAPAK, REST AREA, PPOB. Unit lama/dobel dipetakan ke enam itu di laporan dan jurnal baru; dropdown transaksi/scan hanya enam unit.


All notable changes to OpenBUMDes are documented in this file.

## [1.7.1] - 2026-12-22

### Changed - Operator Tidak Input Dua Kali

* **Kotak Masuk Coretan disembunyikan dari UI**: operator langsung input sekali ke Buku Kas & Jurnal, tidak lagi lewat antrean coretan. Menu operasional menjadi "Laporan Unit & Impor" (Laporan per Unit + Impor Excel). Tabel/API coretan lama dibiarkan dorman agar data lama tidak hilang.
* **Penyisihan Piutang pindah ke Buku Simpan Pinjam (USP)** sebagai sub-tab "Penyisihan Piutang", sejajar Daftar Anggota, Kartu Pinjaman, dan Rekapitulasi.

## [1.7.0] - 2026-12-22

### Added - Operasional Lapangan: Coretan, Unit, Penyisihan, Impor, SHU Tersimpan

* **Kotak masuk coretan staf lapangan** (`CoretanInbox`, `/api/coretan`, tab "Coretan, Unit & Impor"): foto kertas/nota + data coretan masuk antrean review (MENUNGGU/KURANG_DATA/DISETUJUI/DITOLAK); belum masuk laporan sebelum disetujui menjadi jurnal BKM/BKK dengan lampiran foto.
* **Foto scan tersimpan sebagai bukti**: `/scan` dan AI desktop mengunggah foto nota (`/api/cash-book/upload` mode standalone) dan menyimpannya sebagai `attachmentUrl` transaksi.
* **Laporan per unit usaha** (`/api/reports/unit`): pendapatan, beban, laba, kas masuk/keluar per `unitName`; form transaksi manual kini punya pemilih Unit Usaha.
* **Penyisihan piutang** (`/api/penyisihan`, `LoanMember.kolektibilitas`): lancar 0,5%, kurang lancar 10%, diragukan 50%, macet 100%; jurnal penyesuaian memorial Dr 6.1.07.01 / Cr 1.1.04.01 sebesar selisih target vs saldo.
* **Impor Excel/CSV dengan pratinjau** (`/api/cash-book/import`): validasi tanggal/jenis/nominal/COA, peringatan duplikat (tanggal+nominal+rekanan), baris salah/duplikat dilewati; template CSV tersedia di UI.
* **Alokasi SHU tersimpan 25/25/30/10/10**: pengaturan `shu_*_pct` di Pengaturan & form Tutup Buku (tombol "Simpan Alokasi SHU", tanpa tutup buku); tutup buku memakai pengaturan tersimpan bila persentase tidak dikirim.

> Catatan upgrade: jalankan `npx prisma db push` sekali agar tabel `CoretanInbox` dan kolom `kolektibilitas` terbentuk (data lama tidak berubah).

## [1.6.6] - 2026-11-21

### Enhanced - Modern Web Standards, Aksesibilitas Mobile (`/scan`), & UI Antislop

* **Modernisasi Web & Keamanan DOM (`src/lib/utils.ts`, `src/components/LpjPrintModal.tsx`, `src/components/InlinePartyEditor.tsx`, `src/app/api/cash-book/route.ts`)**:
  * Mengganti `body.innerHTML = ""` + `appendChild(...)` dengan `body.replaceChildren(...)` pada modul cetak agar bebas *HTML parsing* dan kompatibel dengan *Trusted Types CSP*.
  * Menambahkan penjagaan komposisi IME (`!e.nativeEvent.isComposing && e.keyCode !== 229`) pada `Enter` di `InlinePartyEditor` untuk mencegah submit prematur di keyboard prediktif/IME.
  * Menambahkan `{ cause: syncErr }` pada error buku pembantu di `cash-book/route.ts` untuk menjaga *stack trace* internal saat debugging.

* **Peningkatan UX Mobile & Aksesibilitas `/scan` (`src/app/scan/page.tsx`)**:
  * Menambahkan `autoComplete="username"` (`spellCheck={false}`) dan `autoComplete="current-password"` pada form login mobile.
  * Mengubah ukuran font input/select/textarea di HP menjadi `16px` (`text-base sm:text-xs`) untuk mencegah auto-zoom Safari iOS, serta mengganti input nominal ke `type="text" inputMode="numeric"`.
  * Menghubungkan seluruh `<label>` via `htmlFor`/`id`, menambahkan `role="status"` (`aria-live="polite"`) dan `role="alert"` pada banner pesan, serta menambahkan `type="button"` pada tombol non-submit.

* **Pembersihan UI Antislop (`src/app/page.tsx`, `src/components/*`, `.agents/skills/antislop/SKILL.md`)**:
  * Menghapus `animate-pulse` dekoratif pada indikator status statis, mengganti ikon `Sparkles` di fitur non-AI (`SettingsTab`, `ManualTransactionModal`, `EisHealthTab`) dengan ikon fungsional, serta menenangkan gradien ungu/pelangi menjadi permukaan `bg-slate-50` / `text-emerald-400` yang solid.
  * Menambahkan skill proyek `.agents/skills/antislop/SKILL.md` sebagai standar kualitas kode, UI, dan dokumentasi.

## [1.6.5] - 2026-11-21

### Added & Enhanced - Kesiapan Universal Nasional, Optimasi AI Zero-Token & Audit Keamanan Transaksi

* **Kesiapan Universal Seluruh Desa Indonesia (`src/components/*`, `src/app/page.tsx`, `src/app/scan/page.tsx`, `prisma/seed.ts`)**:
  * **Pilihan Kas/Bank Dinamis**: Tombol cepat (*pills*) Kas/Bank dan dropdown transaksi manual otomatis membaca akun `1.1.01.xx` dari Bagan Akun (COA) aktif masing-masing desa (mendukung seluruh bank daerah dan bank nasional seperti BRI, BNI, Mandiri, Bank Nagari, Bank Papua, Bank Jateng, dll.).
  * **Unit Usaha Dinamis (`business_units`)**: Penambahan daftar unit usaha BUMDes yang dapat dikonfigurasi di Pengaturan dan ditambahkan langsung via `+ Tambah Unit Usaha Baru...` pada Desktop maupun Mobile Scanner (`/scan`), serta diteruskan ke prompt AI Gemini secara dinamis.
  * **Penghapusan Fallback Spesifik Desa**: Mengganti seluruh *default/fallback* nama desa, pejabat, dan alamat di form Pengaturan, Kop Laporan, Kwitansi, LPJ, dan CaLK menjadi *placeholder* netral standar nasional.

* **Optimasi Chat Gemini AI & Mobile Scanner (`/scan`) (Hemat Token)**:
  * **Deteksi Anggota USP Real-Time (0 Token)**: Verifikasi otomatis nama peminjam/anggota Simpan Pinjam dari database lokal secara *real-time* beserta fitur koreksi nama 1-klik sebelum transaksi disimpan.
  * **Switcher Sumber Kas/Bank 1-Klik**: Pemindahan akun kas/bank (Tunai/Bank) langsung pada kartu pratinjau hasil AI di Desktop dan `/scan` tanpa memanggil ulang API AI.
  * **Sanitasi Nominal Rupiah Mobile (`src/app/scan/page.tsx`)**: Memastikan input angka berformat ribuan (misal `150.000`) terbaca utuh menjadi `150000` saat disimpan.

* **Integritas Database, Refactoring & Pengujian (`src/app/api/*`, `src/components/SettingsTab.tsx`, `tests/self-check.mjs`)**:
  * **Transaksi Atomik Multi-Buku (`src/app/api/cash-book/route.ts`)**: Membungkus mutasi buku pembantu Aset Tetap dan Simpan Pinjam dalam satu transaksi dengan mekanisme *rollback* otomatis jurnal utama jika terjadi kegagalan sinkronisasi.
  * **Batch Saldo Awal & Deduplikasi Akun (`src/app/api/opening-balance/route.ts`, `src/lib/ledger.ts`)**: Menggunakan `createMany` untuk insert saldo awal dan memusatkan konstanta `USP_STANDARD_ACCOUNTS` di `src/lib/ledger.ts`.
  * **Ekstraksi Komponen `SettingsTab` (`src/components/SettingsTab.tsx`)**: Memisahkan modul pengaturan (~520 baris) dari `src/app/page.tsx` untuk keterbacaan dan pemeliharaan kode yang lebih baik.
  * **Ekspansi Uji Mandiri (`tests/self-check.mjs`)**: Menambah pengujian #26–#29 untuk kelengkapan akun USP, simulasi *rollback* atomik, sanitasi nominal Rupiah, dan pelabelan bank multi-desa (seluruh 29 pengujian lulus 100%).

## [1.6.4] - 2026-11-20

### Added & Fixed - Dukungan Penuh Unit Simpan Pinjam (USP), Bank Jombang, & Penguatan Integritas Audit

* **Bagan Akun Rekening Bank Standar Kepmendes 136 (`prisma/coa_kemendes_136.json`, UI)**:
  * Menambahkan akun **`1.1.01.07` Kas di Bank Jombang** sebagai rekening operasional BUMDes Balongbesuk.
  * Mengembalikan dan mengunci akun **`1.1.01.06` Kas di Bank Jatim** sesuai standar baku Kepmendes PDTT No. 136/2022.
  * Memperbarui seluruh dropdown rekening bank pada Buku Kas Umum, Buku Pembantu Bank, Modal Transaksi Manual, dan Cetak Kwitansi.

* **Sinkronisasi Otomatis 2 Arah Buku Kas Umum & Buku Pembantu Simpan Pinjam (`src/app/api/cash-book/route.ts`)**:
  * Transaksi simpan pinjam (simpanan wajib, simpanan sukarela, simpanan pokok, angsuran pinjaman, dan pencairan pinjaman) yang dicatat melalui Buku Kas Umum (baik via Chat AI maupun form manual) otomatis memperbarui saldo `LoanMember` dan mencatat riwayat mutasi `LoanTransaction`.
  * Menambahkan logika *atomic rollback* saat transaksi kas USP dihapus dari Buku Kas Umum: saldo pinjaman dan simpanan anggota otomatis dikembalikan persis ke posisi semula secara konsisten.

* **Peningkatan Antarmuka Hasil Analisis Chat AI (`src/app/page.tsx`)**:
  * Menambahkan dropdown pemilih akun COA interaktif pada setiap baris jurnal hasil rekomendasi AI.
  * Menambahkan tombol *toggle* posisi DEBIT / KREDIT, input nominal yang dapat diedit langsung, tombol `+ Tambah Baris Jurnal`, tombol hapus baris, dan badge status *live balance* (Seimbang / Belum Balance).
  * Menambahkan *label override* pada kode `1.1.02.01` agar menampilkan nama akun resmi **Piutang Pinjaman Masyarakat**.

* **Kepatuhan Audit Akuntansi Kepmendes 136/2022 & Perbaikan Bug Sistem**:
  * **Zona Waktu Jurnal Penutup (`src/app/api/closing/route.ts`)**: Mengoreksi pembuatan tanggal penutupan buku menggunakan `Date.UTC(parsedYear, 11, 31, 12, 0, 0)` sehingga di zona waktu Indonesia (WIB, WITA, WIT) transaksi tetap tercatat pada 31 Desember dan tidak bergeser ke 1 Januari tahun berikutnya.
  * **Koreksi Akun Pendapatan Jasa Pinjaman (`src/app/api/loans/route.ts`)**: Mengarahkan pendapatan bunga pinjaman ke akun **`4.1.08.01` (Pendapatan Simpan Pinjam)**, melindungi akun pendapatan wahana wisata (`4.1.01.02`) agar tidak tertimpa.
  * **Keamanan Kunci Rahasia Sesi (`src/lib/auth.ts`)**: Mengganti ketergantungan fallback rahasia publik dengan pembangkitan kunci acak persisten 256-bit lokal per instalasi (`storage/auth.secret`) untuk mencegah pemalsuan token sesi.
  * **Perbaikan Parser NLP Offline (`src/lib/gemini.ts`)**: Memulihkan karakter *escape* regex (`\b`, `\s*`, `\d+`, `\s{2,}`) agar pembersihan angka nominal tuntas tanpa merusak kata yang memiliki huruf 'ss' ganda (misal "angsuran").
  * **Tampilan Kas Riil Dashboard Eksekutif (`src/app/api/eis/route.ts`)**: Menghilangkan pembatasan `Math.max(0, ...)` sehingga saldo defisit/minus tetap terdeteksi oleh pengawas dan pemerintah desa.
  * **Optimasi Batch Saldo Awal (`src/app/api/opening-balance/route.ts`)**: Mengganti *loop* simpan individual dengan `createMany` atomik.
  * **Uji Mandiri Regresi (`tests/self-check.mjs`)**: Menambahkan pengujian untuk zona waktu 31 Desember, akun pinjaman `4.1.08.01`, dan pembersih uraian offline (seluruh 25 pengujian lulus 100%).

## [1.6.3] - 2026-11-01

### Enhanced & Standardized - Format Cetak Dokumen Resmi & Sampul LPJ Musdes

* **Standarisasi Kop Laporan Dokumen Cetak Standar Kepmendes 136/2022 (`src/components/ReportHeader.tsx`, `src/lib/utils.ts`)**:
  * Mengembangkan komponen `ReportHeader` universal dengan arsitektur tabel HTML murni (`<table>` fixed layout & inline styles anti-collapse) yang menjamin posisi Logo di kiri, Identitas BUMDes di tengah, dan Badge Dokumen di kanan tetap sejajar horizontal secara konsisten di semua mesin peramban dan cetak PDF.
  * Menerapkan `ReportHeader` ke seluruh menu laporan keuangan resmi:
    * Laporan Laba Rugi Komprehensif
    * Laporan Posisi Keuangan (Neraca SAK EMKM)
    * Laporan Perubahan Ekuitas (LPE)
    * Laporan Arus Kas (LAK)
    * Catatan atas Laporan Keuangan (CaLK)
    * Buku Besar Utama & Neraca Saldo
    * Buku Pembantu (Bank, Pajak, Piutang)
    * Buku Pembantu Persediaan & Register Aset Tetap
    * Ringkasan Informasi Eksekutif (EIS)
  * Menambahkan Kop Dokumen Resmi dan 3 pihak tanda tangan pengesahan pada menu Buku Simpan Pinjam USP (Buku Simpanan Anggota, Buku Piutang Pinjaman, dan Rekapitulasi).
  * Menyempurnakan fungsi `safePrintElement` di `src/lib/utils.ts` untuk mengkloning seluruh aturan CSS stylesheet aktif dan memastikan seluruh aset gambar telah selesai dimuat sebelum membuka dialog cetak browser.

* **Penyempurnaan Halaman Sampul (Cover) & Cetak LPJ Musdes (`src/components/LpjPrintModal.tsx`)**:
  * Kalibrasi tinggi halaman sampul A4 (`height: 266mm`, padding `8mm`, `page-break-after: always`) sehingga pas 1 halaman tanpa melorot ke halaman kedua.
  * Mengubah tata letak 3 tanda tangan pengesahan cover ke tabel HTML untuk mencegah elemen bergeser atau bertumpuk saat dicetak.
  * Memperbesar logo BUMDes pada cover dari 90px ke 125px (dimensi gambar 112px) dengan latar belakang putih bersih dan border tipis halus (`border: 1px solid #cbd5e1`, `border-radius: 18px`), serasi dengan estetika kartu resmi.

* **Pembersihan Route Favicon Ganda**:
  * Menghapus route duplikat `src/app/favicon.ico/route.ts` yang bertabrakan dengan favicon statis `public/favicon.ico` untuk menjaga stabilitas rute Next.js.

* **Keandalan Logo & Branding Halaman Login (`src/components/LoginModal.tsx`, `src/app/page.tsx`, `src/app/api/settings/route.ts`)**:
  * Memperbaiki bug di mana `LoginModal` menerima `initialSettings = {}` saat tab pertama kali dibuka dan mengabaikan pengambilan logo via API, sehingga logo kadang tidak muncul dan jatuh ke kotak inisial.
  * Menambahkan pemanggilan mandiri metadata branding publik pada `LoginModal` dan `page.tsx` sejak *mount* awal tanpa menunggu sesi login.
  * Mengganti fallback inisial statis menjadi inisial dinamis nama BUMDes serta menambahkan penanganan *fallback* `onError` pada gambar logo.
  * Membuka field publik non-sensitif (`subdistrict_name`, `regency_name`, `bumdes_address`) pada endpoint `GET /api/settings` untuk pengunjung sebelum login.

## [1.6.2] - 2026-10-31

### Fixed & Enhanced - Rekonsiliasi Data Riil, Subledger, & Arsip Tutup Buku

* **Arsip Tutup Buku Historis pada Laporan & EIS (`src/lib/reports.ts`, `src/app/api/eis/route.ts`)**:
  * `calculateFinancialReports(year)` memprioritaskan pembacaan `snapshotData` berstatus terkunci (`isLocked`) untuk tahun-tahun lampau (2024 & 2025) sehingga skor kesehatan EIS, rasio likuiditas, dan neraca historis tampil akurat sesuai laporan resmi LPJ Musdes.
  * Agregasi akun lancar di EIS (`kasDanBank`, `piutangUsaha`) kini menangani multi-baris data neraca lampau secara case-insensitive.
* **Rekonsiliasi Buku Besar Simpan Pinjam USP (`src/app/api/loans/route.ts`)**:
  * Menyelaraskan rekonsiliasi Buku Besar USP dengan akun roll-forward `1.1.03.xx` (Piutang) dan `2.1.05.xx` (Simpanan Anggota) serta fallback ke arsip neraca lampau jika transaksi detail tahun tersebut sudah diarsipkan.
  * Menambahkan validasi angsuran pinjaman (`validateLoanInstallment`) agar pembayaran pokok tidak dapat melebihi sisa pinjaman serta proteksi penguncian periode (`annualClosing.isLocked`) pada pendaftaran, transaksi, dan penghapusan anggota.
* **Filter Register Aset Tetap Lintas Tahun (`src/app/api/assets/route.ts`)**:
  * Register aset tetap memfilter item berdasarkan tanggal perolehan hingga akhir tahun target (`acquisitionDate <= 31 Des YYYY`) dan membaca arsip Neraca saat periode tersebut terkunci, memastikan nilai perolehan di register dan Neraca sinkron 100% (selisih Rp 0).
  * Menambahkan pencegahan penambahan, pengubahan, dan penghapusan aset pada tahun anggaran yang telah ditutup buku dan berstatus terkunci.
* **Koreksi Kartu Stok & Valuasi Persediaan (`src/lib/ledger.ts`, `src/app/api/inventory/route.ts`)**:
  * Memperbaiki perhitungan moving average pada kartu stok dengan mengecualikan mutasi rekaman saldo awal (`referenceProof === "SALDO-AWAL"`) agar kuantitas awal tidak terhitung ganda.
  * Menangani mutasi penyesuaian (ADJUST) stok opname ke 0 secara akurat.
* **Pengujian Otomatis Inti Akuntansi (`tests/self-check.mjs`)**:
  * Menambahkan 20 pengujian mandiri (*self-check*) otomatis berbasis Node.js yang memuat langsung modul produksi `src/` tanpa memerlukan server eksternal, mencakup pembagian arus kas LAK, eliminasi mutasi internal, validasi angsuran, depresiasi aset, dan pencegahan duplikasi saldo awal.

## [1.6.1] - 2026-10-30

### Added - Buku Kas Pembantu Bank & Buku Pembantu Pajak (Sub-Ledger Kepmendes 136)

* **Buku Kas Pembantu Bank (`/api/audit/subsidiary-ledger?type=BANK`, `SubsidiaryLedgerTab.tsx`)**:
  * Otomatis menarik mutasi rekening bank BUMDes (`1.1.01.02` BNI, `1.1.01.03` Mandiri, `1.1.01.04` BRI, `1.1.01.05` BCA, `1.1.01.06` Bank Jombang, `1.1.01.07` Bank Jatim, dan Deposito `1.1.02.xx`) lengkap dengan opsi gabungan maupun per rekening.
  * Modal **Catat Cepat Mutasi Bank (Auto-Jurnal)**: 1 klik menjurnal Pendapatan Bunga/Jasa Giro Bank (`7.1.01.01`), Biaya Admin Bank (`7.2.01.01`), Pajak Bunga Bank (`7.3.01.02`), Setor Tunai, dan Tarik Tunai.

* **Buku Pembantu Pajak (`/api/audit/subsidiary-ledger?type=PAJAK`, `SubsidiaryLedgerTab.tsx`)**:
  * Otomatis mendeteksi **Utang Pajak Pungut/Potong (`2.1.02.xx`)** (PPN Keluaran, PPh 21, PPh 23, PPh 29) sekaligus **Beban Pajak Badan/Final yang dibayar langsung (`7.3.01.xx`)** lengkap dengan tampilan lencana nomor **NTPN / ID Billing**.
  * Modal **Catat Pungut / Setor / Bayar Pajak Langsung (Auto-Jurnal)** dengan dukungan input kode NTPN.

### Fixed - Hasil Audit Akuntansi & Keamanan (Ponytail Audit)

* **Saldo Normal Kontra-Aset (`1.3.07.xx` & `1.1.04.xx`)**: Memperbaiki perhitungan saldo normal Akumulasi Penyusutan dan Penyisihan Piutang di Buku Besar (`general-ledger`) dan Neraca Saldo (`trial-balance`) agar diakui sebagai normal Kredit (tidak negatif).
* **Jurnal Memorial Penyusutan pada Laba Rugi & EIS (`reports.ts`, `eis/route.ts`)**: Mengikutsertakan jurnal `MEMORIAL` operasional/penyusutan dalam perhitungan Laba Rugi dan mengecualikan secara spesifik jurnal penutup (`JP/`) serta saldo awal (`SA/`).
* **Disambiguasi Akun `1.1.02` (Deposito vs Piutang Pinjaman USP)**: Memisahkan saldo Piutang Pinjaman USP (`SA-USP`) agar tetap berada di Buku Pembantu Piutang dan tidak tercampur ke Buku Kas Pembantu Bank.
* **Rekomendasi COA Aset Tetap (`/api/coa/recommend`)**: Memperbaiki rekomendasi kode akun kendaraan ke `1.3.02` dan peralatan/komputer/mesin ke `1.3.03` (sebelumnya `1.3.01` Tanah).
* **Proteksi Upload Kwitansi pada Periode Terkunci (`/api/cash-book/upload`)**: Menolak unggah/ganti foto bukti fisik pada tahun buku yang sudah dikunci (`isLocked`).
* **Otentikasi & Standarisasi Grup COA (`/api/keuangan/coa`)**: Menambahkan pemeriksaan sesi login pada `GET /api/keuangan/coa` dan menyelaraskan kode kepala `STANDARD_GROUPS` dengan Kepmendes 136.
* **Zona Waktu UTC Ekspor Excel (`/api/cash-book/export-excel`)**: Menyeragamkan rentang tanggal tahun anggaran ke `Date.UTC`.

## [1.6.0] - 2026-10-30

### Added - Mobile AI Scanner, Sinkronisasi Bukti USP, & Favicon Dinamis

* **Mobile AI Receipt Scanner & Text Journaling (`/scan`)**:
  * Route mobile-first `/scan` untuk operator lapangan membaca struk/nota belanja secara instan lewat kamera HP atau input teks transaksi tanpa nota fisik.
  * Kompresi gambar sisi klien menggunakan canvas (`max 1280px`, format JPEG 85%) untuk menghemat kuota dan mempercepat pengiriman payload.
  * Dukungan menyeluruh seluruh akun Bagan Akun (CoA) Kepmendes 136 (Beban Operasional `6.x`, HPP `5.x`, Pendapatan `4.x`, Aset `1.x`, Kewajiban `2.x`, Modal `3.x`) serta pendaftaran otomatis akun hasil analisis AI di form dropdown.
  * Kotak pratinjau visual Jurnal Berpasangan (Debit & Kredit) secara real-time sebelum transaksi disimpan ke Buku Kas Umum.

* **Sinkronisasi Penomoran Bukti USP dengan Jurnal Kas (`/api/loans`, `SimpanPinjamTab.tsx`)**:
  * Penomoran bukti mutasi simpan pinjam otomatis menggunakan format sekuensial resmi: `BKM/YYYY/MM/XXXX` (setoran simpanan & pembayaran angsuran) dan `BKK/YYYY/MM/XXXX` (penarikan simpanan & pencairan pinjaman).
  * Penomoran tersinkronisasi 100% dengan Buku Kas Umum (BKU) dan Buku Besar sehingga tidak terjadi nomor bukti ganda.

* **Penyempurnaan Cetak Kartu Simpan Pinjam Anggota**:
  * Format cetak resmi 2 bagian: Bagian A (Rincian Simpanan Pokok, Wajib, Sukarela) dan Bagian B (Tabel Kontrol Angsuran Pokok & Bunga Pinjaman).
  * Kop surat resmi BUMDes dengan logo dinamis, format tanggal Indonesia, serta penataan 3 pihak penandatangan (Nasabah/Debitur, Pengelola USP, Direktur BUMDes) yang presisi dan rapi pada print preview maupun cetak fisik.

* **Favicon Dinamis Sesuai Logo BUMDes (`/api/favicon`, `/favicon.ico`)**:
  * Penyediaan rute favicon dinamis yang otomatis mengalirkan logo resmi BUMDes dari database (`settings.bumdes_logo`) ke tab peramban pengguna.

### Enhanced & Hardened - Verifikasi AI Desktop, Engine Gemini 3.5, & Hasil Audit Keuangan

* **Fleksibilitas Verifikasi Hasil Analisis AI Desktop (`page.tsx`)**:
  * Operator dapat mengoreksi langsung teks Keterangan/Uraian Transaksi dan Pihak/Toko sebelum disimpan.
  * Penambahan pilihan dropdown Unit Usaha Penanggung Jawab (Kantor Umum, Unit Simpan Pinjam, Unit Persewaan GSG, Unit Pengelolaan Sampah, Kemitraan GAPOKTAN).
  * Pemilih Tanggal Transaksi serta tombol toggle Bukti Kas (BKK / BKM) yang otomatis menyesuaikan posisi Debit dan Kredit kas secara instan.

* **Upgrade Engine AI Gemini ke `gemini-3.5-flash` (`gemini.ts`, `settings`)**:
  * Migrasi engine AI dari model deprecated `gemini-2.5-flash` ke model resmi berkecepatan tinggi `gemini-3.5-flash` (respons multimodal < 1 detik).
  * Rantai fallback otomatis: `gemini-3.5-flash` -> `gemini-flash-latest` -> `gemini-3.5-flash-lite` -> `gemini-3.8-flash`.
  * Pembaruan dropdown pilihan model AI di menu Pengaturan BUMDes.

* **Perbaikan Audit Akuntansi & Integritas Buku Pembantu (`opening-balance`, `inventory`, `assets`, `ledger`)**:
  * **Koreksi Akun Kendaraan (`1.3.02.01`)**: Menghapus `1.3.02` dari daftar kontra-penyusutan di `opening-balance` dan `ClosingTab` sehingga aset kendaraan tetap bersaldo normal Debit pada roll-forward tutup buku.
  * **Proteksi Hapus Barang Berstok (`/api/inventory`)**: Mencegah penghapusan barang gudang jika masih memiliki sisa stok (`currentQty > 0`) untuk menjaga sinkronisasi saldo persediaan di neraca.
  * **Proteksi Hapus Anggota Bersaldo Simpanan (`/api/loans`)**: Memvalidasi saldo simpanan anggota (`totalSimpanan > 0`) sebelum mengizinkan penghapusan data anggota.
  * **Proteksi Aset dari Periode Terkunci (`/api/assets`)**: Mencegah penghapusan register aset tetap dari tahun buku yang telah ditutup dan berstatus terkunci (`AnnualClosing.isLocked`).
  * **Standarisasi Akun Default Aset Tetap**: Mengalihkan akun fallback pendaftaran aset ke `1.3.03.01` (Peralatan dan Mesin) dan `1.3.07.02` (Akumulasi Penyusutan).
  * **Pembersihan Berkas Fisik Lampiran (`/api/cash-book`)**: Menghapus berkas fisik di `public/uploads/` saat transaksi kas terkait dihapus.
  * **Ekspansi Uji Mandiri Otomatis (`tests/self-check.mjs`)**: Menambahkan skenario uji 15 s.d. 20 (penomoran bukti, proteksi simpanan, pencegahan stok minus, saldo debit kendaraan, proteksi stok aktif, proteksi aset terkunci). Seluruh 20 skenario uji lulus 100%.

* **Kompilasi Siap Produksi VPS (`.next-build.tar.gz`)**:
  * Pengetatan tipe TypeScript pada modal konfirmasi (`type: "danger"`) dan penyelesaian return type pada `postJournalEntry`.
  * Pengemasan arsip bersih siap pakai `.next-build.tar.gz` dan `next-build.tar.gz` (~1.2 MB) bebas dari cache webpack.

## [1.5.0] - 2026-10-29

### Added - Buku Pembantu Simpan Pinjam (USP) Universal Berstandar Kepmendes 136/2022

* **Arsitektur Model & Database Universal (`prisma/schema.prisma`)**:
  * Menambahkan model universal `LoanMember` (nomor anggota, nama, NIK, alamat, kelompok/dusun, jenis individu/kelompok, simpanan pokok, simpanan wajib, simpanan sukarela, plafon pinjaman, sisa pinjaman, bunga/jasa %, tenor, status pinjaman).
  * Menambahkan model `LoanTransaction` (mutasi setoran simpanan pokok/wajib/sukarela, penarikan simpanan, pencairan pinjaman, angsuran pokok dan bunga/jasa) dengan relasi cascading dan index performa kueri.

* **API Simpan Pinjam & Rekonsiliasi Otomatis (`/api/loans`)**:
  * **Pencatatan Anggota & Mutasi Transaksi**: Mendukung pendaftaran anggota, mutasi simpanan, pencairan pembiayaan, pembayaran angsuran berbasis transaksi atomik `db.$transaction`.
  * **Otomasi Jurnal Kas Ganda**: Fitur opsional *auto-post journal* untuk menyinkronkan transaksi USP langsung ke Buku Kas dan Jurnal Umum BUMDes.
  * **Audit Rekonsiliasi Otomatis Real-Time**: Otomatis membandingkan saldo buku pembantu simpanan terhadap akun kewajiban `2.1.01` dan saldo buku pembantu pinjaman terhadap akun aset `1.1.02` di Buku Besar.
  * **Preset Data Contoh Awal SPJ 2025 Balongbesuk**: Menyediakan fitur satu klik untuk memuat data awal riil dari SPJ BUMDes Balongbesuk 2025 (Simpanan Pokok & Wajib Rp 14.820.000, Piutang Pinjaman USP Rp 89.000.000) yang terbukti **100% BALANCE (Selisih Rp 0)** dengan laporan neraca.

* **Antarmuka Pengguna & Cetak Laporan (`SimpanPinjamTab.tsx`, `page.tsx`)**:
  * Tab interaktif: "Daftar Anggota & Simpanan", "Kartu Pinjaman & Piutang", serta "Lembar Rekapitulasi USP".
  * Banner status rekonsiliasi audit (Simpanan & Piutang) dengan indikator status hijau saat seimbang.
  * Modal input cepat: Tambah Anggota, Setor/Tarik Simpanan, Penyaluran & Angsuran Pinjaman, serta Kartu Riwayat Mutasi Anggota.
  * Fitur cetak ramah printer (*print-ready*) dengan kop resmi BUMDes, tanda tangan Direktur, Pengawas, dan Pengelola USP.

* **Uji Mandiri Otomatis (`tests/self-check.mjs`)**:
  * Menambahkan skenario uji mandiri ke-13 dan ke-14 untuk verifikasi formula simpanan, amortisasi angsuran pokok/bunga pinjaman, keseimbangan debit-kredit jurnal, serta restriksi hak akses admin.

### Fixed & Hardened - Hasil Audit Kualitas Simpan Pinjam, Keseimbangan Ganda, & Otorisasi

* **Integritas Keseimbangan Jurnal Angsuran (`/api/loans`)**: Memvalidasi kesamaan nilai Debit Kas dengan total Kredit Pokok dan Kredit Bunga Jasa secara ketat sebelum jurnal disimpan ke database, mencegah jurnal tidak seimbang (*unbalanced entries*).
* **Restriksi Hak Akses Hapus Anggota (Admin Only)**: Menambahkan pengecekan `session.role === "ADMIN"` pada method `DELETE /api/loans` agar akun kasir/operator biasa tidak dapat menghapus data nasabah.
* **Integrasi Reset Aplikasi (`/api/system/reset`)**: Menyertakan pembersihan tabel `LoanTransaction` dan `LoanMember` saat konfirmasi `"KOSONGKAN"` dijalankan oleh admin untuk mencegah data yatim yang merusak rekonsiliasi.
* **Proteksi Tahun Buku Terkunci**: Mencegah pencatatan transaksi simpan pinjam dengan *auto-post journal* pada tahun buku yang telah ditutup dan dikunci (`AnnualClosing.isLocked`).
* **Pencegahan Tabrakan Nomor Bukti**: Mengganti pembangkit nomor bukti berbasis potongan milidetik dengan akhiran acak aman (*crypto random*) `USP/${txYear}/${randomHex}`.
* **Penyelarasan Rekonsiliasi Lintas Tahun & Kinerja Kueri**: Mengganti kalkulasi memori `.reduce()` dengan `aggregate` database langsung, serta mendukung parameter `year` dengan pengecekan saldo awal (`SA/...`) untuk mencegah duplikasi saldo.

## [1.4.2] - 2026-10-29

### Fixed & Hardened - Hasil Audit Kualitas Pembukuan, Saldo Ganda, Integritas Relasi & Keamanan

* **Perbaikan Saldo Ganda & Konsistensi Akuntansi Lintas Tahun (`general-ledger`, `trial-balance`, `eis`, `assets`)**:
  * **Pencegahan Duplikasi Saldo Awal Buku Besar (`/api/audit/general-ledger`)**: Menambahkan pengecekan `hasSaLines` dan `obRecord`; jika jurnal saldo awal (`SA/...`) atau catatan saldo awal resmi telah tercatat, kueri mutasi sebelum 1 Januari dilewati sehingga saldo awal tidak terhitung dua kali saat melihat buku besar setahun penuh.
  * **Sinkronisasi Neraca Saldo & Dashboard Eksekutif (`/api/audit/trial-balance` & `/api/eis`)**: Memeriksa keberadaan jurnal buka buku (`SA/${year}/`); jika ada, akumulasi mutasi dibatasi dari 1 Januari tahun berjalan (`date >= Jan 1`) agar tidak menumpuk mutasi transaksi tahun-tahun lampau yang sudah dipindahkan ke saldo awal.
  * **Rekonsiliasi Register Aset Tetap Pasca Buka Buku (`/api/assets`)**: Memeriksa keberadaan jurnal `SA/${targetYear}/` pada buku besar aset tetap dan akumulasi penyusutan, mencegah munculnya selisih palsu (*false reconciliation difference*) antara fisik register dan buku besar.
  * **Filter Tahun Buku Pembantu Piutang & Utang (`/api/audit/subsidiary-ledger`)**: Memfilter kueri mutasi sesuai parameter `year` yang dipilih (`date <= Dec 31` tahun target) sehingga buku pembantu tidak lagi menampilkan total akumulasi sepanjang masa.

* **Penyelarasan Zona Waktu & Penanganan Tanggal Lokal (`utils.ts`, `cash-book`, komponen modal)**:
  * **Utilitas Tanggal Lokal (`getLocalDateString`)**: Menyediakan fungsi pemformatan tanggal berbasis waktu lokal pengguna (`YYYY-MM-DD`), menggantikan `toISOString().split('T')[0]` yang sebelumnya memundurkan tanggal ke kemarin jika diakses pada dini hari (00:00–07:00 WIB, UTC+7).
  * **Penyelarasan Batas Tanggal Buku Kas (`/api/cash-book`)**: Menggunakan `Date.UTC` untuk batas awal dan akhir bulan/tahun agar selaras 100% dengan mesin laporan keuangan (`reports.ts`).
  * **Integrasi Modal (`ManualTransactionModal`, `InventoryTab`, `FixedAssetsTab`, `page.tsx`)**: Seluruh form input transaksi, barang inventaris, dan aset tetap kini otomatis menggunakan tanggal lokal yang akurat.

* **Penguatan Keamanan, Integritas Relasi & Transaksi Atomik (`inventory`, `coa`, `settings`, `system/reset`, `ledger`)**:
  * **Proteksi Transaksi Atomik Mutasi Stok (`/api/inventory`)**: Membungkus pencatatan kartu stok dan pembaruan `currentQty` dalam `db.$transaction` menggunakan operator atomik `increment`/`decrement` untuk mencegah inkonsistensi saat kasir mencatat penjualan secara bersamaan.
  * **Restriksi Hak Akses Hapus Inventaris (Admin Only)**: Menambahkan verifikasi `session.role === "ADMIN"` pada method `DELETE /api/inventory` agar operator kasir tidak dapat menghapus data barang dan riwayat mutasi stok.
  * **Autentikasi Saldo Awal**: Menambahkan validasi sesi pada `GET /api/opening-balance` untuk mengamankan data posisi keuangan desa dari akses tanpa login.
  * **Validasi Relasi Bagan Akun (COA)**: Menolak penghapusan kode akun di `DELETE /api/keuangan/coa` jika akun tersebut masih ditautkan pada barang inventaris (`InventoryItem`) atau aset tetap (`FixedAsset`).
  * **Standarisasi Akun Persediaan Kemendes 136**: Menstandarkan kode akun default persediaan ke `1.1.05.01` di `schema.prisma` dan modul inventaris (bukan `1.1.04` yang merupakan Penyisihan Piutang).
  * **Pembersihan Bersih Saat Reset Sistem (`/api/system/reset`)**: Menghapus `InventoryItem`, `InventoryMovement`, dan `FixedAsset` saat aksi `"KOSONGKAN"` dijalankan agar tidak menyisakan data register yatim (*orphaned records*).
  * **Penanganan Tabrakan Nomor Bukti (`/api/ledger`)**: Menambahkan loop *retry* otomatis hingga 3 kali saat terjadi benturan nomor bukti unik (`P2002`) pada transaksi kas serentak.
  * **Batch Transaksi Pengaturan (`/api/settings`)**: Membungkus penyimpanan pengaturan sistem dalam satu transaksi database tunggal.
  * **Pencegahan Kebocoran Memori Rate Limiter (`/api/auth/login`)**: Otomatis membersihkan entri pembatasan percobaan login yang telah kedaluwarsa.

* **Perampingan Repositori & Penghapusan Kode Mati (*Lean*)**:
  * **Hapus Kode Mati**: Menghapus fungsi `_legacySnapshot` di `closing/route.ts` (-325 baris), fungsi `getAccountBalance` di `ledger.ts` (-60 baris), dan berkas tidak terpakai `src/lib/settings.ts` (-155 baris).
  * **Hapus Dependensi Tak Terpakai**: Menghapus paket redundan `date-fns` dari `package.json`.
  * **Peningkatan Uji Mandiri (`tests/self-check.mjs`)**: Memperluas skenario pengujian mandiri menjadi 12 tes otomatis yang mencakup verifikasi saldo awal, pembersihan rate limiter, dan fungsi tanggal lokal.

## [1.4.1] - 2026-10-29

### Fixed & Improved - Cetak Register Aset Landscape, Hak Akses Hapus Admin, & Kop Kwitansi Dua Kolom

* **Penyempurnaan Cetak Register & Amortisasi Aset Tetap (`FixedAssetsTab.tsx`, `utils.ts`, `globals.css`)**:
  * **Orientasi Otomatis A4 Landscape**: Memperbarui fungsi `safePrintElement` dengan opsi orientasi dan menerapkan ukuran `A4 landscape` (margin 8mm) sehingga seluruh 10 kolom tabel inventaris termuat utuh tanpa terpotong di sisi kanan.
  * **Perbaikan Total Nilai Halaman Ganda (`tfoot`)**: Mengubah aturan cetak footer tabel menjadi `display: table-row-group !important;` agar baris Total Nilai Bersih hanya dicetak 1 kali di halaman paling akhir (penutup tabel), tidak terulang di setiap potongan lembar.
  * **Pencegahan Tanda Tangan Terpisah (*Orphaned Signatures*)**: Menetapkan `break-inside: avoid` dan merapatkan margin blok pengesahan agar tanda tangan Direktur & Bendahara tetap menyatu dengan baris tabel dan tidak terdorong sendiri ke halaman kosong.
  * **Pembersihan Elemen Mobile**: Menyembunyikan petunjuk mobile (*"Geser tabel untuk melihat rincian aset"*) dan kolom tombol aksi saat mencetak dokumen.

* **Pembaruan Kondisi Fisik Aset & Keamanan Hak Akses (`/api/assets` & `FixedAssetsTab.tsx`)**:
  * **Dropdown Interaktif Kondisi Fisik**: Menambahkan menu dropdown instan langsung pada baris tabel untuk mengubah status fisik barang (`BAIK`, `RUSAK RINGAN`, `RUSAK BERAT`) secara langsung ke database SQLite via endpoint baru `PATCH /api/assets`.
  * **Tampilan Khusus Cetak**: Menyediakan badge formal bergaris tepi tanpa ikon panah dropdown saat dokumen dicetak atau diekspor ke PDF.
  * **Restriksi Hak Akses Hapus Aset (Admin Only)**: Membatasi hak akses hapus aset inventaris secara ketat hanya untuk pengguna dengan peran **Admin** (`session.role === "ADMIN"`). Backend menolak upaya hapus dari non-admin dengan status `403 Forbidden`, dan UI otomatis menyembunyikan kolom dan tombol hapus untuk Operator.

* **Desain Ulang Kop Cetak Kwitansi BKK & BKM Dua Kolom (`KwitansiModal.tsx`)**:
  * **Format Dua Kolom Sejajar**: Menata ulang kop surat bukti kas menjadi format horizontal profesional: Logo BUMDes berdampingan horizontal dengan nama dan alamat instansi di sisi kiri, serta Box Nomor Bukti dan Tanggal berbingkai tegas di sisi kanan.
  * **Kerapian & Ketajaman Cetak**: Menambahkan `-webkit-print-color-adjust: exact !important` dan garis pembatas kop utuh (`border-b-2 border-slate-900 pb-4 mb-4`) agar hasil cetak fisik maupun PDF tetap tajam pada printer warna maupun monokrom.

* **Sinkronisasi Saldo Awal & Pengadaan Aset Berjalan (`ClosingTab.tsx`, `ManualTransactionModal.tsx`, `/api/cash-book`)**:
  * **Input Interaktif Buka Buku**: Mendukung pemilihan akun neraca dinamis dan toggle Debit/Kredit untuk pencatatan Saldo Awal (Buka Buku) berbasis data riil SPJ konsolidasi tahun sebelumnya.
  * **Auto-Link Belanja Modal ke Aset**: Otomatis mendeteksi transaksi belanja modal (BKK) dan mendaftarkannya ke Register Aset Tetap sehingga saldo buku besar dan register aset selalu seimbang (*costDiff: 0*).

## [1.4.0] - 2026-10-28

### Added & Optimized - Gemini AI Vision, Pra-Audit LPJ, Executive Summary Musdes & Structured Output

* **Pemindaian Foto Nota / Kuitansi Fisik (Multimodal Vision)**:
  * **Tombol Kamera & Unggah Nota (`[ 📸 Scan Nota ]`)**: Ditempatkan strategis pada kartu Asisten Buku Kas dengan dukungan otomatis kamera belakang HP (`capture="environment"`) maupun unggah berkas gambar dari laptop.
  * **Ekstraksi Otomatis Gambar Nota (`/api/ai/parse`)**: Mengirim foto berkas via `inlineData` base64 ke Google Gemini Vision untuk mendeteksi tanggal transaksi, nama toko/rekanan, daftar item belanja, dan total nominal, serta menyusun jurnal berpasangan otomatis standar Kepmendesa 136/2022.
  * **Panduan Edukatif Aktivasi (Opsi B)**: Jika fitur diklik saat API Key belum diisi, sistem menampilkan dialog konfirmasi yang menjelaskan bahwa kuota harian Gemini tersedia 100% gratis dari Google AI Studio dan menyediakan tombol navigasi instan langsung ke menu Pengaturan.

* **Optimasi Akurasi AI & Pembelajaran Cerdas Dinamis**:
  * **Structured Outputs (`responseSchema`)**: Memanfaatkan parameter skema ketat `@google/genai` `Type.OBJECT` untuk menjamin output JSON selalu 100% valid dan bertipe data tepat tanpa risiko kegagalan parsing.
  * **Pembelajaran Riil dari Jurnal Desa (*Dynamic Few-Shot Learning*)**: Sistem backend otomatis mengambil 5 transaksi riil terakhir yang tersimpan di database desa (`db.journalEntry`) untuk disuntikkan ke instruksi AI, sehingga Gemini otomatis menyesuaikan diri dengan kebiasaan dan pos akun khas desa setempat.
  * **Penyaringan Otomatis Bagan Akun (*Smart Filtered COA*)**: Otomatis menyaring keluar akun-akun penyesuaian non-kas akhir tahun (akumulasi penyusutan, amortisasi, ikhtisar laba rugi, utang jangka panjang) dan memprioritaskan akun-akun favorit desa di urutan teratas, memangkas konsumsi token hingga 50% dan mempercepat waktu tunggu respons AI.

* **Generator Narasi & Analisis LPJ Musyawarah Desa (Executive Summary)**:
  * **Endpoint Khusus & Widget UI (`/api/ai/lpj-narrative` & `ClosingTab.tsx`)**: Menghasilkan naskah narasi formal 2 paragraf yang santun, profesional, dan mudah dipahami warga/BPD mengenai capaian omset, efisiensi beban, laba bersih/SHU, dan rekomendasi tahun depan.
  * **Integrasi Lembar Cetak LPJ 8 Halaman (`LpjPrintModal.tsx`)**: Narasi resmi disematkan langsung pada Halaman 7 (CaLK) sub-bab *5. Ringkasan Eksekutif Kinerja & Evaluasi Usaha (Musdes)*.
  * **Tombol Salin Narasi Cepat**: Memudahkan Direktur BUMDes menyalin naskah pidato/sambutan Musdes ke clipboard hanya dalam 1 klik.
  * **Generator Cadangan Offline**: Tetap dapat menghasilkan narasi terstruktur berbasis data riil pembukuan meskipun tanpa koneksi internet atau tanpa API Key.

* **Pemeriksa Kesehatan Keuangan & Deteksi Anomali Pembukuan (Pra-Audit LPJ)**:
  * **Mesin Pra-Audit Akuntansi Mandiri (`/api/ai/health-audit` & `ClosingTab.tsx`)**: Berjalan 100% lokal di database desa untuk mendeteksi potensi temuan sebelum pembukuan resmi ditutup dan dikunci.
  * **Indikator Kesehatan Finansial (Skor 0-100)**: Menampilkan badge status visual (🟢 *SEHAT*, 🟡 *PERHATIAN*, 🔴 *WASPADA*) dengan 3 metrik kunci: Rasio BOPO (%), Margin Laba Bersih (%), dan Posisi Kas & Bank Akhir.
  * **Deteksi Masalah Otomatis**: Memeriksa saldo kas negatif, transaksi dengan uraian terlalu ambigu, dan memvalidasi integritas 100% keseimbangan Debit vs Kredit di seluruh jurnal.

* **Penyederhanaan Dokumentasi & Perampingan Repositori**:
  * **Perampingan `README.md`**: Memangkas 114 baris dokumentasi redundan (daftar isi manual yang sudah digantikan tombol outline bawaan GitHub dan rincian bab berulang) tanpa mengurangi informasi teknis, regulasi, maupun panduan instalasi VPS.

## [1.3.0] - 2026-10-27

### Added - Buku Pembantu Persediaan, Register Aset Tetap & Indikator Rekonsiliasi Otomatis

* **Buku Pembantu Persediaan & Kartu Stok (`InventoryTab.tsx` & `/api/inventory`)**:
  * **Master SKU & Valuasi Persediaan**: Model data `InventoryItem` dan `InventoryMovement` mendukung pencatatan saldo awal, batas minimum stok (*reorder warning*), dan kode akun neraca (Akun `1.1.04.01`).
  * **Metode Biaya Rata-Rata Bergerak (*Moving Average*)**: Perhitungan otomatis nilai perolehan rata-rata per unit dan total nilai persediaan akhir setiap terjadi mutasi masuk (*IN*), keluar (*OUT*), atau penyesuaian (*ADJUST*).
  * **Kartu Stok & Riwayat Mutasi Lengkap**: Pratinjau riwayat pergerakan stok per SKU dengan format kartu stok resmi dan verifikasi sisa kuantiti.
  * **Cetak Lembar Rekapitulasi Persediaan Standar**: Lembar cetak formal bertaraf audit lengkap dengan Kop BUMDes resmi, tabel bergaris (*full grid*), dan kolom pengesahan bertanda tangan Direktur & Pengelola Barang/Bendahara.
  * **Indikator Kontrol Rekonsiliasi Otomatis**: Banner visual otomatis yang membandingkan total fisik gudang di Buku Pembantu terhadap saldo pembukuan Akun `1.1.04` di Buku Besar/Neraca untuk mendeteksi selisih *stock opname*.

* **Daftar Register & Jadwal Penyusutan Aset Tetap (`FixedAssetsTab.tsx` & `/api/assets`)**:
  * **Inventarisasi & Registrasi Barang Modal**: Model data `FixedAsset` mencatat nomor registrasi, nama unit aset, kategori (Peralatan & Mesin, Kendaraan, Gedung, Mebel, dll.), tanggal perolehan, harga beli, nilai residu/sisa, lokasi, dan kondisi fisik (Baik / Rusak Ringan / Rusak Berat).
  * **Penyusutan Metode Garis Lurus (*Straight-Line Depreciation*)**: Perhitungan amortisasi otomatis berbasis umur ekonomis (tahun), beban depresiasi per bulan/tahun, akumulasi penyusutan hingga tanggal pelaporan, dan sisa nilai buku bersih.
  * **Cetak Register Aset & Jadwal Amortisasi**: Format dokumen cetak resmi ber-Kop BUMDes untuk lampiran LPJ Musdes dengan tanda tangan pengesahan Direktur dan Pengurus Barang/Bendahara.
  * **Indikator Kontrol Rekonsiliasi Neraca Ganda**: Banner visual otomatis yang memverifikasi keselarasan dua akun neraca sekaligus:
    * Harga Perolehan Register vs Saldo Buku Besar Akun `1.2.01` (Aset Tetap).
    * Akumulasi Penyusutan Register vs Saldo Buku Besar Akun `1.2.02` (Akumulasi Penyusutan Aset Tetap).

* **Penyempurnaan Antarmuka, Dialog Sistem & Ekspor Excel**:
  * **Komponen Dialog Kustom (`AppDialog`)**: Menggantikan seluruh popup bawaan browser (`window.alert`, `window.confirm`) menjadi modal modern terpadu bernuansa premium.
  * **Opsi Durasi Sesi ("Ingat Sesi Masuk")**: Menambahkan opsi perpanjangan sesi masuk hingga 30 hari pada portal login vs sesi reguler 1 hari.
  * **Pencetakan Dokumen Lintas Elemen (`safePrintElement`)**: Optimalisasi fungsi cetak dokumen yang polymorfik mendukung elemen DOM langsung maupun selektor ID elemen cetak.
  * **Tombol Cepat Ekspor Excel 1 Tahun Penuh**: Menambahkan tombol langsung unduh seluruh transaksi kas & jurnal 1 tahun penuh ke format `.xlsx` pada panel Buku Kas.

## [1.2.0] - 2026-10-27

### Security, Financial Audit & Lean Engine Optimization

* **Pengamanan Autentikasi & Proteksi Endpoint API**:
  * **Wajib Sesi pada Endpoint Data**: Menambahkan validasi sesi pengguna (`getUserSession`) pada endpoint Buku Kas (`/api/cash-book`), Ekspor Excel (`/api/cash-book/export-excel`), Laporan Keuangan (`/api/reports`), EIS (`/api/eis`), Arsip Tutup Buku (`/api/closing`), AI Parser (`/api/ai/parse`), dan Buku Besar Audit (`general-ledger`, `subsidiary-ledger`, `trial-balance`).
  * **Proteksi Kunci Rahasia AI**: Menyensor nilai `gemini_api_key` (`"********"`) pada respon `GET /api/settings` untuk pengunjung atau non-admin guna mencegah kebocoran kuota token.
  * **Perlindungan Serangan Timing & Sesi**: Memperbarui verifikasi token di `src/lib/auth.ts` dengan `crypto.timingSafeEqual` dan mewajibkan env secret di mode produksi.
  * **Perlindungan Administrator Terakhir**: Mencegah penurunan peran (*demotion*) satu-satunya akun Administrator menjadi Operator pada endpoint pembaruan pengguna.

* **Integritas Akuntansi & Perbaikan Kalkulasi Multi-Tahun**:
  * **Mesin Laporan Terpadu (`src/lib/reports.ts`)**: Mengonsolidasikan logika kalkulasi 4 laporan keuangan standar Kepmendes 136/2022 menjadi satu sumber kebenaran (*single source of truth*) yang dipakai bersama oleh modul laporan dinamis dan arsip penutupan tahun.
  * **Pencegahan Double Counting Saldo Awal**: Menyelaraskan rentang waktu agregasi Neraca. Jika jurnal Buka Buku (`SA/{year}/01/0001`) tercatat, neraca menghitung mutasi dari 1 Januari tahun berjalan sehingga saldo tahun lalu tidak terhitung dua kali.
  * **Penghapusan Nilai Hardcode**: Menghapus nilai konstan `2750000` pada kalkulasi liabilitas simpanan anggota dan menghitungnya riil dari akun pembukuan.
  * **Transparansi Kas Defisit**: Menghapus pembungkus `Math.max(0, ...)` agar defisit kas tetap terlihat jujur dan persamaan akuntansi (Aset = Kewajiban + Ekuitas) terbukti seimbang.
  * **Penyempurnaan Penomoran Bukti Transaksi**: Menghitung nomor urut bukti harian berbasis nilai numerik maksimum secara atomik di `src/lib/ledger.ts` guna mencegah benturan (*unique constraint collision*) pada transaksi bersamaan.
  * **Validasi Transaksi Ketat**: Menolak baris jurnal bernilai $\le 0$ atau kode akun yang tidak terdaftar di master Bagan Akun (COA).
  * **Keamanan SQLite Backup & Restore**: Menjalankan checkpoint WAL (`PRAGMA wal_checkpoint(TRUNCATE)`) sebelum backup dan membersihkan file sisa `-wal`/`-shm` saat pemulihan basis data.

* **Optimalisasi Ramping (*Lean*) & Uji Otomatis**:
  * **Pembersihan Kode Mati**: Menghapus komponen tidak terpakai (`CalkTab.tsx`, `ArusKasModalTab.tsx`, `api/keuangan/reports/route.ts`, dan `validation.ts`) menghemat lebih dari 1.000 baris kode redundan.
  * **Pembersihan Dependensi**: Menghapus paket npm yang tidak terpakai (`jsonwebtoken`, `jose`, `zod`).
  * **Suite Uji Mandiri (`tests/self-check.mjs`)**: Menambahkan skrip verifikasi otomatis terintegrasi ke `npm test` untuk memverifikasi keamanan token, hashing kata sandi, penomoran urut bukti, dan keseimbangan debit-kredit.

## [1.1.0] - 2026-10-25

### Added & Improved - LPJ Musdes A4, Rollover Saldo Awal, & Audit Grid

* **Penyempurnaan Cetak Dokumen Resmi LPJ BUMDes (8 Halaman A4 Standar Kemendesa)**:
  * **Halaman 1 (Cover A4 Presisi)**: Bingkai ganda formal (*double border*) dikalibrasi presisi dengan tinggi lembar A4 portrait (`272mm`) dan tata letak vertikal seimbang (`justify-content: space-between`), memastikan cover membingkai penuh dari atas ke bawah tanpa celah kosong dan tanpa memicu lembaran kosong tambahan (*orphan page*).
  * **Kop Surat Cetak Standar & Tahan-Banting**: Memperbaiki tata letak Kop Surat pada mode cetak/ekspor PDF dengan *inline styles* dan kelas CSS khusus (`.kop-header-container`, `.kop-brand-box`, `.kop-badge`, dll.), mencegah badge `Kepmendes PDTT 136/2022` meregang ke samping secara horizontal sehingga hasil cetak PDF 100% identik dengan tampilan pratinjau (*preview*).
  * **Kop Surat & Logo Resmi di Halaman 8**: Halaman 8 (Lembar Pengesahan LPJ Musdes) kini dilengkapi dengan Kop Surat resmi BUMDes dan logo instansi.
  * **Konsolidasi Tanda Tangan SPJ Terpusat**: Menghilangkan kolom tanda tangan pada Halaman 2 sampai Halaman 7 agar tabel keuangan lebih leluasa dan proporsional, serta mengonsolidasikan tanda tangan pengesahan resmi secara terpusat di Halaman 8 untuk 4 pilar pengesahan (Bendahara BUMDes, Direktur Utama BUMDes, Ketua Badan Pengawas, dan Kepala Desa selaku Penasihat).
* **Konektivitas Saldo Awal Otomatis (Rollover Awal Tahun 1 Januari)**:
  * **Laporan Arus Kas (LAK Metode Langsung)**: Saldo kas awal 1 Januari kini otomatis terkoneksi dan terisi dari saldo kas akhir penutupan buku tahun sebelumnya / saldo awal buka buku, menjamin saldo akhir sinkron 100% dengan Neraca.
  * **Buku Besar Umum (General Ledger)**: Saldo awal periode kini terisi otomatis dari entri saldo awal pembukuan (`OpeningBalance`), memisahkan saldo awal dengan mutasi berjalan operasional secara akurat.
* **Paginasi Dinamis Bagan Akun (COA Dinamis)**:
  * Menambahkan fitur paginasi interaktif pada Master Bagan Akun dengan pilihan 15, 25, 50, dan 100 baris per halaman untuk navigasi cepat dan tampilan yang lebih rapi.
* **Tampilan Tabel Audit Full Grid pada Buku Kas & Jurnal**:
  * Pembaruan tampilan tabel transaksi Buku Kas Umum dan Jurnal Transaksi dengan gaya bergaris formal (*Full Grid*) dan baris total mutasi seimbang untuk memudahkan verifikasi dan pemeriksaan audit.
* **Rombak Total Widget Profil Pengguna di Header (Top Navigation)**:
  * Menghilangkan batas pemotongan teks (`max-w-[130px]`) yang sebelumnya memotong nama menjadi "Kepala / Direktur BU...". Nama pengguna kini tampil utuh dan proporsional.
  * Memperbarui visual avatar dengan gradien modern (`indigo-purple`) dan indikator status aktif (*green online dot*).
  * Menambahkan kartu menu dropdown interaktif: menampilkan kartu identitas profil lengkap, username (@admin), hak akses sesi, pintasan navigasi cepat (Pengaturan Instansi & AI, Kelola Akun & Database, Buku Kas), serta tombol Keluar (Logout) yang aman dan elegan dengan deteksi klik luar (*click outside*).
* **Pelindung Bagan Akun (COA) Permanen & Kustomisasi Fleksibel Akun Pengguna**:
  * **Jaminan Akun COA Tidak Terhapus saat Mengosongkan Database**: Proses pengosongan aplikasi di `/api/system/reset` secara sengaja mempertahankan seluruh Master Bagan Akun (`ledgerAccount`) dan akun kustom pengguna. Dilengkapi safeguard otomatis: jika tabel akun pernah kosong, sistem akan otomatis melakukan *auto-seed* dari master resmi `coa_kemendes_136.json`.
  * **Fitur Sesuaikan / Kustomisasi Akun (Edit Akun COA)**: Pengguna kini dapat menyesuaikan nama akun standar (misalnya: mengganti "Kas di Bank BNI" menjadi "Kas di Bank BNI Unit Balongbesuk" atau bank lokal lainnya) melalui tombol Aksi Edit (`✏️`). Perubahan nama akun secara otomatis tersinkronisasi ke seluruh buku jurnal dan template formulir transaksi.
  * **Indikator Status Akun Transparan**: Tabel COA dilengkapi kolom Status dengan badge visual:
    * `Standar`: Akun resmi bawaan sistem Kepmendesa No. 136/2022.
    * `Disesuaikan`: Akun standar yang telah disesuaikan namanya oleh pengguna, dilengkapi informasi nama bawaan aslinya di bawah nama akun.
    * `Kustom`: Akun dinamis tambahan baru buatan pengguna (dapat dihapus dengan aman jika belum memiliki riwayat jurnal).
  * **Fitur Pulihkan COA Bawaan Sistem**: Menambahkan tombol `Pulihkan COA Bawaan Sistem` (`/api/keuangan/coa/reset-default`) untuk mengembalikan seluruh nama akun standar ke nama resmi Kepmendes 136/2022 kapan saja tanpa menghapus akun-akun kustom pengguna.
* **Rombak Total Halaman Masuk (Split-Screen 2-Panel Modern Login Page & Optimalisasi Mobile)**:
  * Mengganti modal popup login lama dengan tata letak layar ganda (*Split Screen / Dua Layar*) beresolusi penuh (*full viewport*).
  * **Layar Kiri (Identitas & Prestise BUMDes)**: Latar gradien gelap elegan dengan ambient glow, menampilkan logo resmi dan identitas Pemdes BUMDes, lencana kepatuhan Kepmendesa 136/2022, 3 kartu pilar keunggulan (5 Laporan Keuangan EMKM, LPJ Musdes 8 Halaman A4, Asisten AI & EIS). Pada layar perangkat bergerak (*mobile*), header otomatis menjadi ringkas dan proporsional untuk navigasi masuk yang instan.
  * **Layar Kanan (Portal Autentikasi Pengguna Bersih & Aman)**: Antarmuka formulir yang bersih dan berfokus tinggi tanpa elemen demo (*akses cepat dihapus*), dilengkapi kolom username & password dengan fitur lihat/sembunyikan sandi (*Eye/EyeOff toggle*), kotak centang "Ingat sesi masuk", tombol submit bergradasi dinamis, dan jaminan keamanan koneksi SSL terenkripsi.
* **Penanganan Status Database Kosong pada Modul EIS (Kesehatan Keuangan)**:
  * Memperbaiki kalkulasi API `/api/eis` agar memverifikasi keberadaan data transaksi dan saldo awal pembukuan sebelum menghitung rasio.
* **Keamanan Aplikasi (Penyelesaian GitHub CodeQL Alert - DOM XSS Prevention)**:
  * Mengeliminasi seluruh kerentanan *DOM text reinterpreted as HTML* (`js/xss-through-dom`, CWE-79, CWE-116) pada seluruh fitur cetak dokumen laporan keuangan dan LPJ.
  * Menghapus pemanggilan rawan `document.write(...)` dan menggantikannya dengan fungsi utilitas aman `safePrintElement` di `src/lib/utils.ts` yang mengkloning elemen DOM langsung via `element.cloneNode(true)`, mengisolasi stylesheet via `<style>`, dan menetapkan judul via properti `document.title` tanpa parsing string HTML mentah.
  * Menerapkan perbaikan keamanan cetak pada seluruh modul: Dokumen Laporan (Halaman Utama), Neraca Saldo, Buku Besar Pembantu, Buku Besar Umum, Analisis Kesehatan EIS, dan Modal Cetak LPJ Musdes.

## [1.0.0] - 2026-10-25

### Released - OpenBUMDes (Standar Kepmendes PDTT No. 136/2022)

* **Arsitektur Tunggal \& Modern**: Antarmuka terpadu berbasis Next.js 15, React 19, dan Tailwind CSS.
* **Bagan Akun Standar (COA Dinamis)**: Integrasi penuh 220+ akun standar Kepmendesa PDTT No. 136/2022 dengan kodefikasi 5 level, dilengkapi kartu ringkasan kategori (Aset, Kewajiban, Ekuitas, Pendapatan, Beban), pencarian real-time kode/nama akun, filter kategori cepat, opsi baris per halaman (15/25/50/100 baris), serta paginasi dinamis yang rapi dan responsif.
* **Buku Kas Umum \& Jurnal (Standar Grid Audit & Kartu Metrik)**: Pencatatan kas masuk (BKM), kas keluar (BKK), memorial (BM/SA), integrasi Gemini AI, dilengkapi 5 kartu ringkasan eksekutif (Total Transaksi, Kas Masuk, Kas Keluar, Keseimbangan 100% Klir, Kelengkapan TTD Kwitansi), pencarian real-time (no. bukti, uraian, rekanan, akun), filter multi-dimensi, opsi baris per halaman, serta tabel bergaris formal (Full Grid) dengan baris total mutasi seimbang.
* **Laporan Keuangan Otomatis (Standar Grid Audit & Kartu Metrik Eksekutif)**:
  * Laporan Posisi Keuangan (Neraca SAK EMKM): Tampilan tabel formal berdampingan (Aktiva vs Pasiva) dengan badge status keseimbangan (100% Klir).
  * Laporan Laba Rugi Komprehensif: Tabel bergaris formal (Full Grid) dengan rincian pendapatan, beban, dan margin laba bersih.
  * Laporan Perubahan Ekuitas (LPE): Pelacakan mutasi modal desa, cadangan modal, penyetoran PADes, dan saldo ekuitas akhir.
  * Laporan Arus Kas (LAK) Metode Langsung: Klasifikasi arus kas Operasi, Investasi, Pendanaan, rekonsiliasi otomatis Saldo Kas Awal 1 Jan dari Buka Buku/Tutup Buku tahun lalu, dan rekonsiliasi kas akhir sinkron 100% dengan Neraca.
  * Catatan atas Laporan Keuangan (CaLK): Pengungkapan lengkap aset lancar, aset tetap & akumulasi penyusutan, kewajiban, ekuitas, dan kinerja usaha.
  * Ringkasan Kartu Metrik Eksekutif di bagian atas tiap laporan untuk analisis visual cepat.
* **Tutup & Buka Buku & Cetak Dokumen Resmi LPJ (8 Halaman Penuh)**:
  * Otomasi penutupan buku tahunan, pemindahan SHU ke laba ditahan, dan pembentukan saldo awal tahun berikutnya.
  * **Rombak Total Cetak LPJ 100% Selaras dengan Menu Laporan Keuangan**: Seluruh 8 halaman cetak LPJ kini mengacu langsung pada tata letak, KOP resmi BUMDes (lengkap dengan logo, identitas desa, kecamatan, kabupaten, nomor standar Kepmendes 136/2022), kolom tabel, dan tanda tangan resmi dari masing-masing menu:
    * **Halaman 1**: Cover resmi Musdes BUMDes dengan ornamen formal bingkai ganda dan pengesahan desa.
    * **Halaman 2**: Laporan Laba Rugi Komprehensif Full Grid persis menu Laba Rugi (Pendapatan Usaha, Beban Operasional, dan SHU Bersih).
    * **Halaman 3**: Rencana & Realisasi Alokasi SHU Musdes sesuai ketetapan AD/ART (PADes, Cadangan Modal, Pengurus, Sosial, Pendidikan).
    * **Halaman 4**: Laporan Posisi Keuangan (Neraca SAK EMKM) dengan tabel 2 kolom berdampingan persis menu Neraca (Aktiva vs Pasiva) dan badge status balance 100% Klir.
    * **Halaman 5**: Laporan Perubahan Ekuitas (LPE) persis menu LPE (Penyertaan modal awal, mutasi, saldo laba, penyetoran PADes, dan total ekuitas akhir).
    * **Halaman 6**: Laporan Arus Kas (LAK) Metode Langsung persis menu LAK (Aktivitas Operasi, Investasi, Pendanaan, kenaikan kas bersih, saldo awal, dan saldo akhir kas).
    * **Halaman 7**: Catatan atas Laporan Keuangan (CaLK) terbaru persis menu CaLK (Informasi Umum, Kebijakan Akuntansi, Sub-tabel A. Aset Lancar, Sub-tabel B. Aset Tetap & Akumulasi Penyusutan, Sub-tabel C. Kewajiban & Ekuitas, Ringkasan Kinerja Operasional Laba Rugi, dan Pengesahan Musdes).
    * **Halaman 8**: Lembar Pengesahan Resmi Keputusan Musdes 4 Pihak (Bendahara BUMDes, Direktur Utama BUMDes, Ketua Badan Pengawas, dan Kepala Desa selaku Penasihat).
  * Pratinjau LPJ Draft langsung sebelum penutupan buku serta pencetakan arsip resmi LPJ terkunci.
* **EIS (Executive Information System) Tingkat Kesehatan Keuangan**:
  * Perhitungan 8 Indikator Keuangan standar PPAK BUMDes Ver 4.5 & Kemendesa (ROE, ROI, Cash Ratio, Current Ratio, Collection Period, Perputaran Persediaan, TATO, Rasio Modal).
  * Transparansi rincian formula, data dasar pembilang-penyebut, perolehan skor (Total 100 Poin), dan predikat (SEHAT / KURANG SEHAT / TIDAK SEHAT).
  * Format Cetak Dokumen Eksekutif A4 resmi lengkap dengan tanda tangan Penasihat (Kepala Desa) dan Direktur BUMDes.
* **Modul Terpisah: Buku & Audit Inspektorat**:
  * **Buku Besar Umum (General Ledger)**: Filter akun COA, rekonsiliasi otomatis saldo awal periode dari tabel OpeningBalance/Buka Buku, mutasi debit/kredit murni operasional, lawan akun, dan fitur Cetak Dokumen Pemeriksaan A4.
  * **Neraca Saldo (Trial Balance)**: Kertas kerja verifikasi keseimbangan akuntansi dengan badge status *100% Seimbang (Selisih Rp 0)* dan fitur Cetak Resmi.
  * **Buku Pembantu Piutang & Utang (Subsidiary Ledger)**: Kartu kontrol per pelanggan/debitur dan kreditur/vendor dengan fitur Cetak Kartu Pengawasan.
  * **100% Single-Entry & Otomatis**: Terhubung langsung dari transaksi BKU tanpa perlu input ganda.
* **Pemeliharaan & Keamanan**: Backup database SQLite, restore instan, reset sistem, dan sanitasi kredensial bawaan.

