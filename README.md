# Psikotes Online Taruna

Aplikasi psikotes daring untuk asesmen taruna Politeknik Perkeretaapian Indonesia Madiun. Aplikasi ini
memakai **Database Taruna** yang sama dengan aplikasi Reservasi Konseling.

- **Taruna** masuk dengan **NIT + token sesi** (dibacakan pengawas), mengerjakan tes berurutan dalam layar penuh,
  dan hanya melihat keterangan "tes selesai".
- **Admin aplikasi** mengatur seluruh aplikasi: membuat dan mengubah sesi, bank soal, akun dasbor, dan impor data.
- **Psikolog** memantau pelaksanaan, mengisi psikogram, mengecek skor dan profil, lalu mencetak laporan PDF
  atau mengekspornya ke Google Sheet/CSV. Psikolog tidak dapat mengubah sesi, bank soal, atau akun.

```
 GitHub Pages (web/)                    Google Apps Script (apps-script/)          Google Sheet
 ┌───────────────────────┐   POST JSON  ┌────────────────────────────┐   baca/tulis ┌──────────────────────────┐
 │ index.html  (taruna)  │ ───────────► │ doPost → API               │ ───────────► │ Tes, Subtes, Soal, Norma │
 │ admin.html  (psikolog)│ ◄─────────── │ penilaian di server        │              │ Sesi, Peserta, Jawaban,  │
 └───────────────────────┘              │ kunci TIDAK dikirim ke HP  │              │ Hasil, Psikolog          │
                                        └─────────────┬──────────────┘              └──────────────────────────┘
                                                      │ baca saja
                                                      ▼
                                   Spreadsheet Reservasi Konseling → lembar "Database Taruna"
```

## Jenis tes yang didukung

| Jenis | Untuk | Contoh alat tes | Penilaian otomatis |
|---|---|---|---|
| `PG` | Inteligensi | IST (SE, WA, AN, FA, WU, ME), CFIT | Benar/salah, berbobot, atau pilih-dua (CFIT subtes 2) |
| `ISIAN` | Inteligensi | IST (GE, RA, ZR) | Daftar jawaban benar + bobot (mis. GE: 2/1/0) |
| `KRAEPELIN` | Sikap kerja | Kraepelin | Panker, Tianker, Janker, Hanker, grafik per lajur. Perintah PINDAH berupa bunyi + suara, lalu jeda singkat (bawaan 1,5 detik) yang mengabaikan ketikan |
| `PAULI` | Sikap kerja | Pauli | Dari atas ke bawah, kolom berlanjut otomatis. Tiap interval ada perintah GARIS (bunyi + suara); taruna menekan tombol **GARIS** (Enter/spasi) seperti menggaris di kertas. Jumlah, rata-rata per garis, salah, simpangan, arah grafik, garis terlewat |
| `LIKERT` | Kepribadian | Big Five (IPIP-50 sudah tersedia) | Jumlah per skala, butir terbalik |
| `PASANGAN` | Kepribadian/kepemimpinan | EPPS, PAPI Kostick, MSDT | Hitung pilihan per skala |
| `MOSTLEAST` | Kepemimpinan | DISC | M, L, dan selisih (M − L) per dimensi |

Pilihan subtes juga bisa diatur: materi hafalan berwaktu sebelum soal (IST-ME), soal dan pilihan bergambar,
pengacakan urutan soal per taruna, dan subtes tanpa batas waktu.

Setelah `setup()` dijalankan, Google Sheet langsung berisi:

- **Siap pakai**: *Tes Kraepelin* dan *Tes Pauli* (angka dibuat otomatis), serta *Inventori Big Five IPIP-BFM-50*
  (50 butir domain publik dari ipip.ori.org, terjemahan kerja yang perlu ditelaah).
- **Kerangka kosong** (status nonaktif): IST (9 subtes beserta waktunya), CFIT 3 (4 subtes), EPPS, PAPI, MSDT, dan DISC.
  Anda tinggal menyalin soal dan kunci dari manual yang Anda miliki.

## Isi folder

| Berkas | Fungsi |
|---|---|
| `apps-script/Code.gs` | API, penilaian, sesi, pemantauan, hasil |
| `apps-script/Setup.gs` | `setup()`: membuat lembar, contoh tes, 16 aspek psikogram, dan akun awal |
| `apps-script/Undangan.gs`, `LogoEmail.gs` | Undangan email ke taruna sasaran sesi (tombol **Kirim undangan** di kartu sesi) |
| `apps-script/Psikogram.gs` | Psikogram & riwayat taruna, impor laporan seleksi, layar pengawasan, impor bank soal |
| `apps-script/appsscript.json` | Manifes (zona waktu WIB, Aplikasi Web) |
| `web/index.html`, `web/js/ujian.js`, `web/js/soal.js` | Ruang ujian taruna |
| `web/js/pengawas.js` | Wajib berbagi layar, cuplikan layar, catatan kejadian, deteksi Safe Exam Browser |
| `web/admin.html`, `web/js/admin.js`, `web/js/grafik.js` | Dasbor psikolog |
| `web/js/psikogram.js` | Halaman *Psikogram & riwayat*, impor laporan seleksi, impor bank soal dari Excel |
| `web/config.js` | **URL Apps Script** dan nama instansi |
| `uji-lokal/` | Simulator Apps Script untuk mencoba semuanya di komputer sendiri |
| `bank-soal/` *(hanya di komputer Anda, tidak ikut repositori)* | `konversi_bahan.py` + hasilnya `bank-ppi.xlsx` dan `gambar/` |
| `.github/workflows/` | Terbit otomatis ke GitHub Pages dan uji simulator tiap push |
| `alat/sinkron.sh` | Sinkronisasi otomatis ke GitHub dan Apps Script setelah Claude Code selesai |

---

## Undangan email

Admin dan psikolog dapat mengirim undangan ke seluruh taruna sasaran sesi lewat tombol **Kirim undangan** di kartu sesi.
Lokasi tes wajib diisi saat mengirim (tersimpan di sesi), dan taruna diminta hadir 15 menit sebelum jadwal mulai.
Kop email memuat logo PPI Madiun, BPSDM Perhubungan, dan Kementerian Perhubungan (`apps-script/LogoEmail.gs`).
Alamat email dibaca dari kolom berjudul *Email* (atau *Alamat Email*, *Email Taruna*) di lembar Database Taruna;
kolom email orang tua atau wali diabaikan. Email dikirim gratis dari akun pemilik Apps Script dengan kuota harian
Google (sekitar 100 penerima/hari untuk Gmail biasa dan 1.500 penerima/hari untuk Google Workspace). Setiap pengiriman
dicatat di lembar **Undangan**, sehingga taruna yang sudah diundang tidak dikirimi dua kali kecuali dipilih *kirim ulang*.
Bila kuota habis, klik tombol yang sama keesokan harinya untuk melanjutkan.

Setelah pembaruan ini dipasang, jalankan fungsi `izinkanEmail` **sekali** dari editor Apps Script agar skrip
diizinkan mengirim email.

## A. Memasang backend (Google Apps Script)

1. Masuk dengan akun Google yang **dapat membuka spreadsheet Reservasi Konseling**. Buat Google Sheet baru,
   misalnya *Psikotes Online Taruna*.
2. Buka **Ekstensi → Apps Script**. Ganti isi `Code.gs` dengan `apps-script/Code.gs`, lalu tambahkan file skrip
   `Setup` dan `Psikogram`, dan isi masing-masing dengan `apps-script/Setup.gs` dan `apps-script/Psikogram.gs`.
   Di **Setelan proyek**, centang *Tampilkan file manifes "appsscript.json"*, lalu ganti isinya dengan
   `apps-script/appsscript.json`.
3. Pilih fungsi `setup` lalu klik **Jalankan**, dan izinkan aksesnya. Lembar-lembar beserta contoh tes akan dibuat.
4. Buka **Setelan proyek → Properti skrip** dan tambahkan:

   | Properti | Isi |
   |---|---|
   | `DB_SHEET_ID` | ID spreadsheet Reservasi Konseling (bagian URL di antara `/d/` dan `/edit`) |
   | `NAMA_LEMBAR_DATABASE` | (opsional) bila lembarnya bukan bernama `Database Taruna` |
   | `BULAN_AWAL_TA` | (opsional) bulan awal tahun akademik untuk menghitung tingkat, bawaan `8` |
   | `IZINKAN_PESERTA_UJI` | `tidak` untuk menonaktifkan NIT uji coba berawalan `UJI` |
   | `GAMBAR_FOLDER_ID` | ID folder Drive berisi gambar soal (`file:nama.png` di lembar Soal dicari di folder ini) |
   | `ANGKATAN_I_TAHUN` | (opsional) tahun masuk Angkatan I, bawaan `2014` (Angkatan XI = 2024) |
   | `TAHUN_DARI_NIT` | (opsional) `tidak` bila dua digit awal NIT **bukan** tahun masuk |
   | `SEB_CONFIG_KEY` | (opsional) *Config Key* dari SEB Config Tool, agar hanya berkas `.seb` resmi yang diterima |
   | `SIMPAN_BUKTI` | (opsional) `ya` untuk menyimpan cuplikan layar saat terjadi pelanggaran ke folder Drive *Bukti Pengawasan Psikotes* |

5. Jalankan `cekDatabaseTaruna`. Log menampilkan jumlah taruna aktif per tingkat dan prodi.
6. Klik **Terapkan → Deployment baru → Aplikasi Web**, dengan *Jalankan sebagai: Saya* dan *Yang memiliki akses:
   Siapa saja*. Salin URL yang berakhiran `/exec`.

> Pembaruan kode berikutnya: buka **Terapkan → Kelola deployment → Edit → Versi baru**. Dengan cara ini URL tidak berubah.
> Kolom baru di lembar lama (mis. `Jenis`, `DaftarNIT`, `Pengawasan` di `Sesi`) ditambahkan otomatis saat dipakai;
> jalankan ulang `setup()` sekali agar lembar `Aspek`/`Psikogram` dan daftar pilihan (validasi) ikut dibuat.
> `setup()` tidak menghapus data yang sudah ada.

## B. Memasang frontend (GitHub Pages)

1. Buat repositori GitHub (misalnya `psikotes-ppi`) lalu unggah isi folder ini.
   Repositori **boleh publik**: soal, kunci, norma, dan hasil hanya tersimpan di Google Sheet, tidak di repositori.
2. Ubah `web/config.js`, ganti `GANTI_DENGAN_ID_DEPLOYMENT` dengan URL `/exec` dari langkah A6.
   Sesuaikan juga nama unit dan logo bila perlu.
3. Buka **Settings → Pages → Build and deployment → Source: GitHub Actions**. Workflow `pages.yml` akan
   menerbitkan folder `web/` setiap ada push ke `main`.
4. Alamat yang dipakai:
   - Taruna: `https://<akun>.github.io/<repo>/`
   - Psikolog: `https://<akun>.github.io/<repo>/admin.html`
5. Masuk ke dasbor dengan kode **ADMIN** dan PIN **123456**, lalu **langsung ganti PIN** di menu *Akun & data*.
6. Buat akun untuk tiap psikolog di **Akun & data → Akun dasbor → + Akun baru** dengan peran **Psikolog**.
   Sampaikan PIN awal langsung kepada pemiliknya dan minta ia menggantinya di menu *Akun*. Akun lama tanpa
   isian `Peran` dianggap Admin. Aplikasi menolak menonaktifkan atau menurunkan Admin aktif terakhir.

   | Fitur | Admin | Psikolog |
   |---|:---:|:---:|
   | Melihat sesi dan token, pemantauan, buka kunci perangkat | ✓ | ✓ |
   | Hasil, profil, CSV, ekspor ke Google Sheet | ✓ | ✓ |
   | Mengisi psikogram dan melihat riwayat | ✓ | ✓ |
   | Membuat, mengubah, menutup sesi; ulang subtes; hitung ulang | ✓ | – |
   | Bank soal (impor, hapus tes), impor hasil seleksi, akun dasbor | ✓ | – |

### Pembaruan otomatis dari Claude Code

Setiap kali Claude Code selesai bekerja di folder ini, hook `Stop` (di `reservasi-konseling/.claude/settings.json`)
menjalankan `alat/sinkron.sh`:

1. Perubahan di-commit lalu di-push ke GitHub **ccppimadiun**, dan `pages.yml` menerbitkan `web/` ke GitHub Pages.
2. Bila `apps-script/` berubah, uji simulator dijalankan lebih dulu. Bila lulus, kode dikirim dengan `clasp` memakai
   akun **careercenter@ppi.ac.id** (`--user careercenter`), dan deployment Aplikasi Web diperbarui sehingga URL
   `/exec` tetap. Bila uji gagal, Apps Script tidak dikirim.

Kredensial Google hanya tersimpan di komputer ini (`~/.clasprc.json`), tidak di GitHub. Pengaturan lokal ada di
`alat/sinkron.conf` (tidak ikut repositori): `DEPLOYMENT_ID=AKfy…` dan `CLASP_USER=careercenter`. Untuk menjeda
sinkronisasi, buat berkas kosong `alat/.jeda`. Catatan proses ada di `.git/sinkron.log`. Workflow `uji.yml` juga
menjalankan uji simulator di GitHub setiap ada push.

## C. Mengisi alat tes

### C.1 Bank soal PPI (IST, CFIT 3A, EPPS, PAPI Kostick, MSDT) dari bahan Puspeka

Bahan Word/PDF/Excel sudah dikonversi menjadi satu berkas impor oleh `bank-soal/konversi_bahan.py`. Folder ini
hanya ada di komputer Anda dan tidak ikut repositori, karena berisi soal, kunci, dan norma berhak cipta.

1. Di dasbor, buka **Bank soal → Unggah gambar soal**, lalu pilih semua isi `bank-soal/gambar/` sekaligus (gambar
   IST-FA, IST-WU, CFIT, WPT, SPM). Gambar disimpan ke folder Google Drive **Psikotes Online - Gambar Soal** milik akun
   pemilik Apps Script (dibuat otomatis bila belum ada); gambar bernama sama diganti. Bisa juga diunggah manual ke folder itu. Server menemukan folder itu sendiri dan mengisi
   `GAMBAR_FOLDER_ID` (atau isi properti itu dengan ID folder lain). **Jangan bagikan folder ini**: gambar dikirim
   server sebagai data gambar hanya kepada taruna yang sudah login, sehingga berkasnya tetap privat.
2. Di dasbor, buka **Bank soal → Impor bank soal dari Excel** lalu pilih `bank-soal/bank-ppi.xlsx`. Tes dengan kode
   yang sama akan diganti seluruhnya, sehingga impor ulang aman.
3. Telaah sebelum dipakai: buka beberapa soal tiap subtes, periksa durasi di lembar `Subtes`, lalu ubah `Aktif`
   menjadi **Ya** untuk tes yang siap.

Isi berkas impor:

| Tes | Skoring | Norma |
|---|---|---|
| IST (9 subtes, 176 butir) | Benar/salah; GE berbobot 2/1; `iq=gesamt` | RW→SW per kelompok usia; GESAMT→SW; SW→IQ |
| CFIT 3A (4 subtes, 50 butir bergambar) | Subtes 2 pilih dua; `iq=total` | Skor total → IQ (17 tahun ke atas) |
| EPPS (225 pasangan) | 15 kebutuhan + konsistensi (`KONS`); 15 butir pengulangan tidak dihitung | Persentil mahasiswa: Laki-laki / Perempuan |
| PAPI Kostick (90 pasangan) | 20 peran (G L I T V S R D C E N A P X B O Z K F W) | Rendah 0–3 / Sedang 4–6 / Tinggi 7–9 |
| MSDT (64 pasangan) | 8 gaya + koreksi (`tambah`), dimensi TO/RO/EF/O (`gabung`) | Konversi 0–4 (tinggi > 2) |

Berkas impor kedua `bank-mmpi-spm.xlsx` (dari `konversi_mmpi_spm.py`, butuh salinan `.xlsx` workbook skoring MMPI & SPM):

| Tes | Skoring | Norma |
|---|---|---|
| MMPI (566 pernyataan Ya/Tidak) | PG dengan `peta=ya`: pilihan Ya/Tidak menambah skala sesuai kunci (`A=L+F\|B=K`); `kosong=?`; koreksi K (`koreksi=Hs:K,…` + tabel `Hs+K` di Norma); Mf dengan kunci L/P | T-skor per jenis kelamin + kategori dan tafsiran per skala (kolom `Keterangan`) |
| SPM (60 soal bergambar, set A–E) | PG dengan `huruf=angka` (pilihan 1–6 / 1–8); skor per set di detail; `iq=total` | Skor total → IQ + kategori |

- Kelompok norma `Usia a-b` dicocokkan dengan usia peserta yang dihitung dari kolom tempat/tanggal lahir di Database
  Taruna. Bila tanggal lahir tidak terbaca, dipakai norma tanpa kelompok (IST: kelompok usia 19–20).
- Kraepelin memakai pengaturan yang ada (`lajur`, `baris`, `detik`); sesuaikan dengan pedoman Puspeka.
- Pada pindaian buku CFIT, tiga butir pertama subtes 1 memuat coretan pada huruf jawaban yang benar. Konverter
  sudah menghapus coretan itu, tetapi tetap periksa ulang gambar yang lain sebelum dipakai.
- Untuk menjalankan ulang konverter: lihat petunjuk di kepala berkas `konversi_bahan.py` (butuh Python dengan
  `pymupdf`, `openpyxl`, dan `pillow`; berkas `.xls` dibuka dulu dan disimpan sebagai `.xlsx`).

### C.2 Mengedit atau menambah tes secara manual

Semua isi tes diedit di Google Sheet. Setelah selesai mengedit, klik **Bank soal → Muat ulang dari Sheet** di dasbor.
Halaman *Bank soal* menandai bagian yang belum lengkap, misalnya soal tanpa kunci atau tanpa pemetaan skala.

**Lembar `Subtes`**: satu baris per subtes, berisi `Jenis`, `DurasiDetik` (kosong = tanpa batas), `Instruksi`,
`Materi` + `MateriDetik` (untuk hafalan), `Acak` (Ya/Tidak), dan `Pengaturan`:

| Pengaturan | Contoh |
|---|---|
| Kraepelin | `lajur=45;baris=60;detik=15;jeda=1.5` (jeda = detik ketikan diabaikan setelah PINDAH, 0 = tanpa jeda) |
| Pauli | DurasiDetik `3600` dan `baris=51;kolom=150;interval=180;koreksi=13-20;jeda=1.5`: 50 penjumlahan per kolom, GARIS tiap 3 menit (20 kali), kesalahan dikoreksi pada kolom 13–20, saat perintah GARIS taruna tetap dapat melanjutkan penjumlahan (waktu terus berjalan), dan garis yang tidak ditekan sampai perintah berikutnya tercatat sebagai garis terlewat. Backspace/Delete atau tombol ⌫ menghapus isian terakhir di bawah garis terakhir. Waktu tidak ditampilkan kepada taruna |
| PASANGAN: butir pengulangan | `konsistensi=1:151,7:157` (skala `KONS` = jumlah jawaban yang sama) |
| Konstanta koreksi skala | `tambah=Ds:1,Mi:2,E:-4` |
| Skala gabungan | `gabung=TO:Au+Co+Ba+E,RO:Mi+Co+Dv+E` |
| Likert | `skala=5;label=Sangat tidak sesuai\|Tidak sesuai\|Netral\|Sesuai\|Sangat sesuai` |
| PG pilih dua (CFIT-2) | `pilih=2` |
| Isian angka (RA, ZR) | `angka=ya` (papan ketik angka di HP) |
| Semua butir wajib dijawab | `lengkap=ya` / `lengkap=tidak`. Bawaan: wajib untuk tes kategori Kepribadian, Kepemimpinan, dan Sikap Kerja (kecuali Kraepelin); tidak wajib untuk Inteligensi. Bila waktu habis, jawaban tetap dikirim apa adanya. |

**Lembar `Soal`**: satu baris per butir.

| Jenis | Teks / Gambar / A–E | Kunci | Skala / SkalaKurang |
|---|---|---|---|
| PG | soal + pilihan A–F (teks, ID/URL gambar Drive, atau `file:nama.png`) | `C` · `A=1\|C=0.5` · `B,D` | opsional (subskala) |
| ISIAN | soal | `150` · `bunga=2\|tanaman=1` | opsional |
| PASANGAN | A dan B | – | `A=Ach\|B=Def` |
| LIKERT | pernyataan | `+` atau `-` (dibalik) | kode skala, mis. `EKS` |
| MOSTLEAST | A–D | – | `A=D\|B=I\|C=S\|D=C`; `*` = tidak dihitung |

- Skala `-` berarti butir tidak dihitung (mis. butir pengulangan EPPS).
- Lembar `Tes` kolom `Pengaturan`: `iq=total` (skor total → norma skala `IQ`), `iq=sw` (jumlah SW subtes → IQ),
  atau `iq=gesamt` (cara IST: jumlah RW → norma `GESAMT` per usia → norma `IQ`).
- Baris dengan **Contoh = Ya** tampil sebagai latihan di layar instruksi, sebelum waktu berjalan, dan tidak dinilai.
- **Gambar**: unggah ke folder Google Drive, bagikan dengan setelan *Siapa saja yang memiliki link → Pelihat*,
  lalu tempel link atau ID berkasnya ke kolom `Gambar` atau `A`–`E`.
- Untuk menyalin dari Word, tempel per kolom. Untuk soal yang banyak, siapkan dulu di Excel dengan urutan kolom
  yang sama, lalu salin dan tempel sekaligus.
- Setelah tes lengkap, ubah `Aktif` di lembar `Tes` menjadi **Ya**. Tes tersebut lalu bisa dipilih saat membuat sesi.

**Lembar `Norma`** (opsional): satu baris per rentang skor, berisi `KodeTes`, `Skala`, `Kelompok`, `Min`, `Max`,
`Nilai`, dan `Kategori`.
- Skala mengikuti nama di hasil, misalnya `IST-SE`, `TOTAL`, `PANKER`, `EKS`, atau `C_D`.
- `Kelompok` boleh kosong (berlaku untuk semua), atau diisi `Tingkat 1`, nama prodi, `Laki-laki`, `Perempuan`,
  atau `Usia 19-20`. Kelompok yang paling khusus didahulukan, kosong menjadi cadangan.
- Setelah norma atau kunci diubah, klik **Hasil → Hitung ulang** agar skor lama ikut diperbarui.

## D. Menjalankan tes

1. Admin membuka **Sesi tes → + Sesi baru**: isi nama sesi, **tujuan asesmen** (bebas, dengan saran seperti
   Asesmen Rutin Tahunan atau Seleksi Pengurus Batalyon/Demustar/Tibtar), pilih tes sesuai urutan pengerjaan, waktu buka/tutup, dan token (kosongkan
   agar dibuat otomatis). Sasaran dapat berupa tingkat, atau **daftar NIT peserta** (tempel dari Excel) untuk seleksi
   pengurus: hanya NIT di daftar itu yang dapat masuk. Pilih juga **mode pengawasan** (lihat bagian G).
2. Di ruang tes, bacakan alamat situs dan **token**. Taruna masuk dengan NIT. Setiap akun terkunci ke satu
   perangkat; bila taruna perlu berganti perangkat, klik **Pemantauan → Buka kunci**.
3. Halaman **Pemantauan** diperbarui tiap 20 detik dan menampilkan progres, subtes yang sedang dikerjakan, sisa waktu,
   pelanggaran (pindah tab atau keluar layar penuh), serta taruna sasaran yang belum masuk.
   Bila ada gangguan teknis, gunakan **Ulang subtes**.
4. Halaman **Hasil** menampilkan **ringkasan tafsiran per tes**: IQ + kategori (IST, CFIT, WPT, SPM), gaya
   kepemimpinan (MSDT), tipe DISC, skala menonjol (EPPS, PAPI, 16PF, Big Five), risiko kontraproduktif (CBI), dan
   profil MMPI (validitas + skala klinis menonjol, diberi warna merah). Centang *Tampilkan skor per skala* untuk tabel
   skor lengkap. Klik baris untuk detail per subtes dan skala beserta tafsirannya (grafik + *Cetak / simpan PDF*).
   Unduhan CSV dan ekspor ke Google Sheet memuat ringkasan dan skor.
5. Setelah selesai, klik **Tutup sesi**, lalu isi psikogram tiap taruna (bagian F).

Ketahanan sistem: jawaban tersimpan di perangkat setiap kali berubah dan dikirim ke server tiap 40 detik.
Bila halaman dimuat ulang, taruna kembali ke soal yang sama dengan sisa waktu yang benar. Batas waktu ditegakkan
di server. Bila waktu habis saat taruna terputus, jawaban terakhir yang tersimpan dipakai.

## E. Mencoba di komputer sendiri

Butuh Node.js 18 atau lebih baru. Simulator menjalankan `Code.gs` yang sama dan membuat data taruna fiktif
(NIT `241001`–`241012`).

```powershell
node uji-lokal/server.js
```

Buka http://localhost:8787 (taruna) dan http://localhost:8787/admin.html (ADMIN / 123456). Simulator memuat juga tes
contoh `DEMO-INT` dan `DEMO-LEAD` dari `uji-lokal/demo.js`. Tes contoh ini hanya ada di simulator, tidak di produksi. Untuk uji otomatis
seluruh alur, jalankan perintah berikut di terminal lain:

```powershell
node uji-lokal/uji-api.js
```

Hapus `uji-lokal/data.json` untuk mengulang dari data kosong. Uji fitur lanjutan (daftar NIT, SEB, cuplikan layar,
psikogram, dan, bila `bank-soal/bank-ppi.json` ada, skoring IST/EPPS/MSDT dengan norma):

```powershell
node uji-lokal/uji-fitur.js
```

## F. Psikogram dan riwayat taruna

Psikogram memakai format laporan seleksi penerimaan: **IQ**, **16 aspek berskala 1–5** (Kemampuan Dasar, Sikap
Belajar/Kerja, Kepribadian), **rekomendasi**, dan catatan. Karena formatnya sama, hasil seleksi penerimaan, asesmen
rutin tahunan, dan seleksi pengurus dapat dibandingkan dari waktu ke waktu.

1. **Impor hasil seleksi penerimaan**: **Psikogram & riwayat → Impor hasil seleksi (Excel)**, lalu pilih laporan
   (mis. *Laporan Taruna Angkatan XII.xlsx*). Lembar dan kolom dikenali otomatis dari nomor aspek ("1. KEMAMPUAN
   UMUM"…). Periksa pemetaan kolom, isi nama sumber (mis. *Seleksi Penerimaan Angkatan XII*), lalu impor. Berkas
   dibaca di peramban; yang dikirim ke server hanya kolom yang dipetakan. Kolom tambahan seperti LMMPI disimpan
   sebagai catatan khusus. Impor ulang dari sumber yang sama memperbarui data, tidak menggandakan.
2. **Isi psikogram hasil asesmen online**: dari profil peserta di **Hasil**, atau dari riwayat taruna, klik
   **Isi psikogram**. Editor menampilkan saran nilai dari skor tes dan nilai sebelumnya. **Psikolog yang
   menetapkan nilai akhir.**
3. **Riwayat taruna** menampilkan semua psikogram seorang taruna (seleksi → asesmen tahun berikutnya) dalam tabel
   dan grafik garis, dan dapat dicetak. **Rekap per sumber** membandingkan rata-rata tiap aspek antarsumber atau
   antarangkatan, dengan penanda ▲▼.

**Saran otomatis** (berjalan di server sendiri, gratis, data tidak dikirim ke layanan luar):

- **Aspek 1–6 (Kemampuan Dasar)**: rata-rata skor sumber pada kolom `Rumus` lembar `Aspek` → 1–5 lewat `Norma`
  dengan `KodeTes = ASPEK` (ikut dalam `bank-ppi.xlsx`). Kemampuan Umum memakai IQ dari IST, CFIT, WPT, atau SPM.
- **Aspek 7–16 (Sikap Kerja dan Kepribadian)**: tiap indikator di kolom `Rumus` diubah dari kategori normanya ke 1–5
  (Sangat Rendah 1 … Sedang/Normal/Average 3 … Sangat Tinggi/Superior 5), lalu dirata-rata. Awalan `-` membalik arah
  (mis. `-MMPI:Pt`: kecemasan tinggi menurunkan Stabilitas Emosi). Indikator bawaan memakai Kraepelin, PAPI, EPPS,
  16PF, Big Five, MSDT, CBI, dan MMPI, dan boleh diubah psikolog di lembar `Aspek`. Arahkan kursor ke kolom saran di
  editor untuk melihat indikator yang dipakai.
- **Rekomendasi**: dari rata-rata dan nilai terendah aspek, dibatasi bila IQ < 90, skala klinis MMPI menonjol, atau
  indeks CBI tinggi. Alasannya ditampilkan di editor.
- **Draf catatan**: taraf kecerdasan, aspek kuat dan yang perlu dikembangkan, gaya kepemimpinan, tipe DISC, dan
  tafsiran MMPI. Tombol **Pakai semua saran** mengisi semuanya; psikolog tetap meninjau dan menetapkan nilai akhir.
- Big Five memakai kategori kriteria (rata-rata jawaban butir), bukan norma populasi. Kraepelin dan Pauli belum punya
  norma (norma pada aplikasi skoring Kraepelin tersimpan di makro); tambahkan baris `Norma` untuk `PANKER`,
  `TIANKER`, `JANKER`, `HANKER` (kolom `Kategori`) agar ikut dihitung.

## G. Pengawasan (proctoring)

Pilihan di formulir sesi:

| Mode | Yang terjadi |
|---|---|
| **Standar** | Layar penuh; pindah tab atau keluar layar penuh dicatat sebagai pelanggaran |
| **Wajib berbagi layar** | Taruna harus membagikan **seluruh layar** (berbagi tab/jendela ditolak) sebelum mulai dan setiap kali melanjutkan. Cuplikan layar terkirim tiap *N* detik ke **Pemantauan → Layar peserta**: kisi hingga 24 layar per halaman, dengan penanda merah bila berbagi layar berhenti atau tidak diperbarui. Klik satu layar untuk melihatnya besar beserta catatan kejadiannya. |
| **Wajib Safe Exam Browser** | Hanya bisa dikerjakan dari aplikasi Safe Exam Browser (SEB), yang benar-benar mengunci komputer: aplikasi lain, tab lain, salin-tempel, dan tangkapan layar diblokir. |

Catatan kejadian (masuk, pindah tab, keluar layar penuh, jendela kehilangan fokus, berbagi layar berhenti/mulai)
tersimpan bertanda waktu di profil peserta.

**Batas yang perlu dipahami.** Situs web tidak dapat mencegah peserta membuka aplikasi lain, HP kedua, atau
bantuan orang lain; situs hanya dapat **mendeteksi dan merekam**. Berbagi layar juga tidak tersedia di HP. Untuk
pengunciannya, gunakan mode SEB (laptop Windows/macOS): buat berkas `.seb` dengan SEB Config Tool (Start URL = alamat
situs psikotes), bagikan ke peserta, dan isi `SEB_CONFIG_KEY` bila ingin menolak konfigurasi lain.

**Zoom.** Galeri Zoom tidak dapat menampilkan layar bersama banyak peserta sekaligus; hanya satu layar yang dibagikan
pada satu waktu. Susunan yang disarankan:
- layar laptop diawasi lewat mode **Wajib berbagi layar** (atau SEB) di aplikasi ini;
- **Zoom dibuka di HP** peserta sebagai kamera samping yang menyorot wajah, tangan, dan layar laptop, dengan
  mikrofon menyala;
- satu pengawas per 15–25 peserta di ruang Zoom (atau *breakout room*), pengawas utama memantau dasbor.

## H. Catatan penting

- **Hak cipta alat tes.** IST, CFIT, EPPS, PAPI Kostick, MSDT, dan DISC adalah alat tes berhak cipta dengan
  distribusi terbatas. Pakai hanya materi yang lisensinya sah dimiliki unit Anda. Simpan materi itu hanya di
  Google Sheet/Drive yang aksesnya terbatas, **jangan** di repositori GitHub. `.gitignore` sudah menolak berkas
  `.docx`, `.pdf`, dan `.xlsx`.
- **Validitas.** Tes yang dikerjakan di layar (terutama yang awalnya berbasis kertas seperti Kraepelin) dapat
  menghasilkan skor yang berbeda dari versi kertas. Gunakan norma dari data daring Anda sendiri bila memungkinkan.
  Terjemahan IPIP-50 perlu ditelaah dan diuji coba sebelum dipakai untuk keputusan.
- **Etika dan kerahasiaan.** Hasil hanya terlihat di dasbor psikolog. Skor otomatis adalah data mentah; interpretasi
  dan kesimpulan ditetapkan oleh psikolog yang berwenang. Jalankan tes dengan pengawas di ruangan; pengawasan
  layar penuh dan pindah tab hanya mencatat, tidak mencegah sepenuhnya.
- **Kapasitas.** Apps Script dengan akun biasa mengizinkan sekitar 30 eksekusi bersamaan. Simpan otomatis dibuat
  ringan (cache), sehingga 100–150 taruna per gelombang masih wajar. Mulailah tiap gelombang secara bertahap
  (misalnya per kelas, berselang beberapa menit) agar permintaan "Mulai" tidak menumpuk pada detik yang sama.
  Mode *Wajib berbagi layar* menambah satu kiriman cuplikan per peserta tiap *N* detik: untuk lebih dari 60 peserta
  dalam satu sesi, pakai interval 20–30 detik.
- **Data pribadi.** Laporan seleksi dan cuplikan layar memuat data pribadi taruna. Batasi akses spreadsheet dan folder
  Drive hanya untuk tim psikolog, dan hapus folder *Bukti Pengawasan Psikotes* bila sudah tidak diperlukan.
