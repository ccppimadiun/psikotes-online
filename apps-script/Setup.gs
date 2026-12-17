/**
 * PEMASANGAN AWAL — jalankan setup() sekali dari editor Apps Script.
 * Aman dijalankan ulang: lembar yang sudah ada tidak ditimpa, hanya kolom yang kurang yang ditambahkan.
 */
function setup() {
  const ss = ss_();
  Object.keys(LEMBAR).forEach(nama => {
    let sh = ss.getSheetByName(nama);
    const baru = !sh;
    if (baru) sh = ss.insertSheet(nama);
    const kolom = LEMBAR[nama];
    if (baru || sh.getLastColumn() === 0) {
      sh.getRange(1, 1, 1, kolom.length).setValues([kolom]);
    } else {
      const ada = header_(sh);
      kolom.filter(k => ada.indexOf(k) < 0).forEach(k => sh.getRange(1, sh.getLastColumn() + 1).setValue(k));
    }
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground('#0b2a4a').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    if (baru) isiAwal_(nama, sh);
  });
  validasi_();
  if (!prop_('IZINKAN_PESERTA_UJI')) setProp_('IZINKAN_PESERTA_UJI', 'ya');
  rahasia_();
  setProp_('VERSI_BANK', String(Date.now()));
  const awal = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (awal && awal.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(awal);
  console.log('Selesai. Akun psikolog awal: kode ADMIN, PIN 123456 (segera ganti dari dasbor).');
  if (!prop_('DB_SHEET_ID')) console.warn('Properti DB_SHEET_ID belum diisi: Database Taruna dibaca dari lembar lokal "' + LEMBAR_DATABASE + '".');
}

function validasi_() {
  const ss = ss_();
  const daftar = (sh, kolom, nilai) => {
    const i = header_(sh).indexOf(kolom);
    if (i < 0) return;
    sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(nilai, true).setAllowInvalid(false).build());
  };
  daftar(ss.getSheetByName('Tes'), 'Kategori', KATEGORI_TES);
  daftar(ss.getSheetByName('Tes'), 'Aktif', ['Ya', 'Tidak']);
  daftar(ss.getSheetByName('Subtes'), 'Jenis', JENIS_SUBTES);
  daftar(ss.getSheetByName('Subtes'), 'Acak', ['Ya', 'Tidak']);
  daftar(ss.getSheetByName('Soal'), 'Contoh', ['Ya', 'Tidak']);
  daftar(ss.getSheetByName('Psikolog'), 'Aktif', ['Ya', 'Tidak']);
  daftar(ss.getSheetByName('Sesi'), 'Jenis', JENIS_ASESMEN);
  daftar(ss.getSheetByName('Sesi'), 'Pengawasan', PENGAWASAN);
}

function isiAwal_(nama, sh) {
  const data = DATA_AWAL_()[nama];
  if (!data || !data.length) return;
  const kolom = LEMBAR[nama];
  const baris = data.map(o => kolom.map(k => (o[k] === undefined ? '' : o[k])));
  sh.getRange(2, 1, baris.length, kolom.length).setValues(baris);
  if (nama === 'Soal' || nama === 'Subtes') sh.getRange(2, 1, baris.length, kolom.length).setWrap(true).setVerticalAlignment('top');
}

function DATA_AWAL_() {
  const tes = [
    ['DEMO-INT', 'Contoh Tes Inteligensi (demo)', 'Inteligensi', 'Contoh format pilihan ganda & isian. Ganti/aktifkan IST atau CFIT setelah soalnya diisi.', 'Ya'],
    ['KRAEPELIN', 'Tes Kraepelin', 'Sikap Kerja', 'Deret angka dibuat otomatis. Sesuaikan lajur/baris/detik di kolom Pengaturan dengan pedoman yang Anda pakai.', 'Ya'],
    ['BIG5', 'Inventori Big Five (IPIP-BFM-50)', 'Kepribadian', 'Item IPIP berlisensi domain publik (ipip.ori.org). Terjemahan kerja: telaah dan uji coba sebelum dipakai untuk keputusan.', 'Ya'],
    ['DEMO-LEAD', 'Contoh Inventori Gaya Kepemimpinan (demo)', 'Kepemimpinan', 'Contoh format pilihan berpasangan dan paling/kurang sesuai. Bukan alat ukur baku.', 'Ya'],
    ['IST', 'Intelligenz Struktur Test (IST)', 'Inteligensi', 'Kerangka 9 subtes. Isi soal, gambar, dan kunci dari manual; isi Norma; lalu ubah Aktif = Ya.', 'Tidak'],
    ['CFIT3', 'Culture Fair Intelligence Test Skala 3', 'Inteligensi', 'Kerangka 4 subtes bergambar. Isi soal & kunci; lalu Aktif = Ya.', 'Tidak'],
    ['EPPS', 'Edwards Personal Preference Schedule', 'Kepribadian', 'Pilihan berpasangan. Kolom Skala per soal: A=kode|B=kode.', 'Tidak'],
    ['PAPI', 'PAPI Kostick', 'Kepribadian', 'Pilihan berpasangan. Kolom Skala per soal: A=kode|B=kode.', 'Tidak'],
    ['MSDT', 'Management Style Diagnostic Test', 'Kepemimpinan', 'Pilihan berpasangan. Kolom Skala per soal: A=kode|B=kode.', 'Tidak'],
    ['DISC', 'DISC', 'Kepemimpinan', 'Paling/kurang sesuai. Skala (paling) dan SkalaKurang: A=D|B=I|C=S|D=C, * = tidak dihitung.', 'Tidak'],
  ].map(r => ({ KodeTes: r[0], NamaTes: r[1], Kategori: r[2], Keterangan: r[3], Aktif: r[4],
    Pengaturan: r[0] === 'IST' ? 'iq=gesamt' : r[0] === 'CFIT3' ? 'iq=total' : '' }));

  // 16 aspek psikogram mengikuti laporan seleksi penerimaan (Sipencatar). Rumus = saran otomatis, boleh diubah.
  const aspek = [
    ['A01', 'Kemampuan Umum', 'Kemampuan Dasar', 'IST:IQ, CFIT3:IQ'],
    ['A02', 'Kemampuan Verbal', 'Kemampuan Dasar', 'IST:IST-SE, IST:IST-WA, IST:IST-GE'],
    ['A03', 'Kemampuan Berpikir Analisis', 'Kemampuan Dasar', 'IST:IST-AN, IST:IST-ZR'],
    ['A04', 'Kemampuan Hitung', 'Kemampuan Dasar', 'IST:IST-RA, IST:IST-ZR'],
    ['A05', 'Kemampuan Orientasi Bidang Ruang', 'Kemampuan Dasar', 'IST:IST-FA, IST:IST-WU'],
    ['A06', 'Kemampuan Dasar Keteknikan', 'Kemampuan Dasar', 'IST:IST-WU'],
    ['A07', 'Kecepatan Kerja', 'Sikap Belajar', 'KRAEPELIN:PANKER'],
    ['A08', 'Ketelitian dan Konsentrasi', 'Sikap Belajar', 'KRAEPELIN:TIANKER'],
    ['A09', 'Ketahanan Kerja', 'Sikap Belajar', 'KRAEPELIN:HANKER'],
    ['A10', 'Penyesuaian Diri', 'Kepribadian', ''],
    ['A11', 'Stabilitas Emosi', 'Kepribadian', ''],
    ['A12', 'Pengambilan Keputusan', 'Kepribadian', ''],
    ['A13', 'Kerja Sama', 'Kepribadian', ''],
    ['A14', 'Motivasi Berprestasi', 'Kepribadian', ''],
    ['A15', 'Daya Tahan terhadap Stres', 'Kepribadian', ''],
    ['A16', 'Integritas', 'Kepribadian', ''],
  ].map((r, i) => ({ Kode: r[0], Nama: r[1], Kelompok: r[2], Urutan: i + 1, Rumus: r[3],
    Keterangan: r[3] ? 'Saran otomatis butuh baris Norma: KodeTes=ASPEK, Skala=' + r[0] + ', Min–Max → Nilai 1–5.' : 'Isi Rumus sesuai pedoman psikolog (mis. EPPS:ach, PAPI:N).' }));

  const instrPg = 'Setiap soal memiliki beberapa pilihan jawaban. Pilih SATU jawaban yang paling tepat dengan menekan pilihan tersebut.\n' +
    'Anda dapat berpindah soal lewat tombol nomor. Soal yang ditandai "Ragu" tetap dinilai.\n' +
    'Waktu berjalan sejak Anda menekan tombol Mulai. Bila waktu habis, jawaban tersimpan dikirim otomatis.';
  const sub = [
    ['DEMO-INT', 'DEMO-INT-1', 1, 'Penalaran Umum', 'PG', 180, instrPg, '', '', 'Ya', ''],
    ['DEMO-INT', 'DEMO-INT-2', 2, 'Hitungan & Persamaan Kata', 'ISIAN', 240,
      'Ketik jawaban Anda pada kotak isian. Untuk soal hitungan, tulis angkanya saja.\nUntuk soal persamaan kata, tulis SATU kata yang paling tepat mewakili persamaan kedua kata.', '', '', 'Tidak', ''],
    ['KRAEPELIN', 'KRAEP', 1, 'Tes Kraepelin', 'KRAEPELIN', '',
      'Pada setiap lajur terdapat deretan angka. Jumlahkan dua angka yang berdekatan, MULAI DARI BAWAH ke atas, dan ketik ANGKA SATUAN hasilnya saja.\n' +
      'Contoh: 7 + 8 = 15, ketik 5. 3 + 4 = 7, ketik 7.\n' +
      'Kerjakan secepat dan seteliti mungkin. Bila terdengar/tampak perintah "PINDAH", lajur akan berganti otomatis; lanjutkan dari bawah lajur berikutnya.\n' +
      'Jawaban yang sudah diketik tidak dapat diubah.', '', '', 'Tidak', 'lajur=45;baris=60;detik=15'],
    ['BIG5', 'BIG5-1', 1, 'Inventori Kepribadian', 'LIKERT', 900,
      'Berikut adalah pernyataan tentang perilaku sehari-hari. Pilih seberapa sesuai setiap pernyataan dengan diri Anda yang SEBENARNYA saat ini, bukan yang Anda harapkan.\n' +
      'Tidak ada jawaban benar atau salah. Jawablah dengan jujur dan jangan terlalu lama memikirkan satu pernyataan.', '', '', 'Tidak',
      'skala=5;label=Sangat tidak sesuai|Tidak sesuai|Netral|Sesuai|Sangat sesuai'],
    ['DEMO-LEAD', 'DEMO-LEAD-1', 1, 'Pilihan Berpasangan', 'PASANGAN', 300,
      'Setiap nomor berisi dua pernyataan (A dan B). Pilih SATU pernyataan yang paling menggambarkan diri Anda ketika memimpin kelompok, walaupun keduanya terasa sesuai atau tidak sesuai.', '', '', 'Tidak', ''],
    ['DEMO-LEAD', 'DEMO-LEAD-2', 2, 'Paling & Kurang Sesuai', 'MOSTLEAST', 300,
      'Setiap nomor berisi empat pernyataan. Pilih SATU yang PALING sesuai (P) dan SATU yang PALING TIDAK sesuai (K) dengan diri Anda. P dan K tidak boleh pada pernyataan yang sama.', '', '', 'Tidak', ''],
    ['IST', 'IST-SE', 1, 'SE — Melengkapi Kalimat', 'PG', 360, instrPg, '', '', 'Tidak', ''],
    ['IST', 'IST-WA', 2, 'WA — Memilih Kata', 'PG', 360, instrPg, '', '', 'Tidak', ''],
    ['IST', 'IST-AN', 3, 'AN — Analogi', 'PG', 420, instrPg, '', '', 'Tidak', ''],
    ['IST', 'IST-GE', 4, 'GE — Persamaan Kata', 'ISIAN', 480, '(Tempel instruksi dari manual.) Kunci berbobot: kata=2|kata=1.', '', '', 'Tidak', ''],
    ['IST', 'IST-RA', 5, 'RA — Hitungan', 'ISIAN', 600, '(Tempel instruksi dari manual.)', '', '', 'Tidak', 'angka=ya'],
    ['IST', 'IST-ZR', 6, 'ZR — Deret Angka', 'ISIAN', 600, '(Tempel instruksi dari manual.)', '', '', 'Tidak', 'angka=ya'],
    ['IST', 'IST-FA', 7, 'FA — Memilih Bentuk', 'PG', 420, '(Tempel instruksi dari manual.) Gambar soal: unggah ke Drive, isi kolom Gambar.', '', '', 'Tidak', ''],
    ['IST', 'IST-WU', 8, 'WU — Kubus', 'PG', 540, '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['IST', 'IST-ME', 9, 'ME — Ingatan', 'PG', 360, '(Tempel instruksi dari manual.)', '(Tempel materi hafalan di kolom Materi.)', 180, 'Tidak', ''],
    ['CFIT3', 'CFIT-1', 1, 'Subtes 1 — Series', 'PG', 180, '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['CFIT3', 'CFIT-2', 2, 'Subtes 2 — Classifications', 'PG', 240, '(Tempel instruksi.) Pilih DUA gambar: kunci ditulis "B,D".', '', '', 'Tidak', 'pilih=2'],
    ['CFIT3', 'CFIT-3', 3, 'Subtes 3 — Matrices', 'PG', 180, '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['CFIT3', 'CFIT-4', 4, 'Subtes 4 — Conditions', 'PG', 150, '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['EPPS', 'EPPS-1', 1, 'EPPS', 'PASANGAN', '', '(Tempel instruksi dari manual.) DurasiDetik kosong = tanpa batas waktu.', '', '', 'Tidak', ''],
    ['PAPI', 'PAPI-1', 1, 'PAPI Kostick', 'PASANGAN', '', '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['MSDT', 'MSDT-1', 1, 'MSDT', 'PASANGAN', '', '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
    ['DISC', 'DISC-1', 1, 'DISC', 'MOSTLEAST', '', '(Tempel instruksi dari manual.)', '', '', 'Tidak', ''],
  ].map(r => ({ KodeTes: r[0], KodeSubtes: r[1], Urutan: r[2], NamaSubtes: r[3], Jenis: r[4], DurasiDetik: r[5],
    Instruksi: r[6], Materi: r[7], MateriDetik: r[8], Acak: r[9], Pengaturan: r[10] }));

  const soal = [];
  const tambah = (kode, no, contoh, teks, opsi, kunci, skala, skalaK) => {
    const o = { KodeSubtes: kode, No: no, Contoh: contoh ? 'Ya' : 'Tidak', Teks: teks, Kunci: kunci || '', Skala: skala || '', SkalaKurang: skalaK || '' };
    ['A', 'B', 'C', 'D', 'E'].forEach((h, i) => { o[h] = opsi && opsi[i] !== undefined ? opsi[i] : ''; });
    soal.push(o);
  };
  // --- Demo inteligensi (soal buatan sendiri, bukan dari alat tes baku) ---
  tambah('DEMO-INT-1', 'C1', true, '1, 3, 5, 7, ...\nBilangan berikutnya adalah', ['8', '9', '10', '11', '12'], 'B');
  tambah('DEMO-INT-1', 1, false, '2, 4, 8, 16, ...\nBilangan berikutnya adalah', ['24', '30', '32', '34', '36'], 'C');
  tambah('DEMO-INT-1', 2, false, 'KERETA : REL = KAPAL : ...', ['Pelabuhan', 'Laut', 'Jangkar', 'Nakhoda', 'Dermaga'], 'B');
  tambah('DEMO-INT-1', 3, false, '3, 6, 5, 10, 9, ...\nBilangan berikutnya adalah', ['8', '12', '18', '17', '20'], 'C');
  tambah('DEMO-INT-1', 4, false, 'Manakah yang TIDAK termasuk kelompoknya?', ['Masinis', 'Kondektur', 'Teknisi', 'Stasiun', 'Pramugara'], 'D');
  tambah('DEMO-INT-1', 5, false, 'Semua taruna mengikuti apel pagi. Andi adalah taruna. Maka ...',
    ['Andi kadang-kadang mengikuti apel pagi', 'Andi mengikuti apel pagi', 'Andi tidak wajib apel pagi', 'Belum dapat dipastikan', 'Andi memimpin apel pagi'], 'B');
  tambah('DEMO-INT-2', 'C1', true, '5 + 7 = ...', [], '12');
  tambah('DEMO-INT-2', 1, false, 'Kereta berangkat pukul 07.15 dan tiba pukul 09.45. Berapa menit lama perjalanannya?', [], '150');
  tambah('DEMO-INT-2', 2, false, 'Hasil dari 12 + 15 × 2 adalah ...', [], '42');
  tambah('DEMO-INT-2', 3, false, 'Apa persamaan dari MAWAR dan MELATI?', [], 'bunga=2|tanaman=1');
  tambah('DEMO-INT-2', 4, false, 'Apa persamaan dari REL dan JALAN RAYA?', [], 'prasarana=2|lintasan=2|jalur=2|transportasi=1|jalan=1');

  // --- IPIP Big-Five Factor Markers 50 butir (domain publik), terjemahan kerja ---
  // Skala: EKS=Ekstraversi, KER=Keramahan, KES=Kesungguhan, STE=Stabilitas Emosi, INT=Intelek/Imajinasi.
  const ipip = [
    ['Saya menjadi pusat keceriaan dalam acara kumpul-kumpul.', 'EKS', '+'],
    ['Saya kurang peduli terhadap orang lain.', 'KER', '-'],
    ['Saya selalu siap (persiapan saya matang).', 'KES', '+'],
    ['Saya mudah merasa tertekan.', 'STE', '-'],
    ['Saya memiliki perbendaharaan kata yang kaya.', 'INT', '+'],
    ['Saya tidak banyak bicara.', 'EKS', '-'],
    ['Saya tertarik pada orang lain.', 'KER', '+'],
    ['Saya membiarkan barang-barang saya berserakan.', 'KES', '-'],
    ['Sebagian besar waktu saya merasa santai.', 'STE', '+'],
    ['Saya kesulitan memahami gagasan yang abstrak.', 'INT', '-'],
    ['Saya merasa nyaman berada di antara orang lain.', 'EKS', '+'],
    ['Saya suka menghina orang lain.', 'KER', '-'],
    ['Saya memperhatikan hal-hal secara rinci.', 'KES', '+'],
    ['Saya sering mengkhawatirkan banyak hal.', 'STE', '-'],
    ['Saya memiliki daya khayal yang hidup.', 'INT', '+'],
    ['Saya lebih suka berada di belakang layar.', 'EKS', '-'],
    ['Saya ikut merasakan perasaan orang lain.', 'KER', '+'],
    ['Saya sering membuat sesuatu menjadi berantakan.', 'KES', '-'],
    ['Saya jarang merasa sedih.', 'STE', '+'],
    ['Saya tidak tertarik pada gagasan yang abstrak.', 'INT', '-'],
    ['Saya yang memulai percakapan.', 'EKS', '+'],
    ['Saya tidak tertarik pada masalah orang lain.', 'KER', '-'],
    ['Saya segera menyelesaikan pekerjaan sehari-hari.', 'KES', '+'],
    ['Saya mudah merasa terganggu.', 'STE', '-'],
    ['Saya memiliki ide-ide yang sangat baik.', 'INT', '+'],
    ['Saya hanya punya sedikit hal untuk dibicarakan.', 'EKS', '-'],
    ['Saya berhati lembut.', 'KER', '+'],
    ['Saya sering lupa mengembalikan barang ke tempatnya.', 'KES', '-'],
    ['Saya mudah merasa kesal.', 'STE', '-'],
    ['Daya imajinasi saya kurang baik.', 'INT', '-'],
    ['Dalam sebuah acara, saya berbicara dengan banyak orang yang berbeda.', 'EKS', '+'],
    ['Saya tidak benar-benar tertarik pada orang lain.', 'KER', '-'],
    ['Saya menyukai keteraturan.', 'KES', '+'],
    ['Suasana hati saya sering berubah.', 'STE', '-'],
    ['Saya cepat memahami sesuatu.', 'INT', '+'],
    ['Saya tidak suka menarik perhatian orang lain.', 'EKS', '-'],
    ['Saya menyediakan waktu untuk orang lain.', 'KER', '+'],
    ['Saya melalaikan tugas-tugas saya.', 'KES', '-'],
    ['Saya sering mengalami perubahan suasana hati yang tajam.', 'STE', '-'],
    ['Saya menggunakan kata-kata yang sulit.', 'INT', '+'],
    ['Saya tidak keberatan menjadi pusat perhatian.', 'EKS', '+'],
    ['Saya dapat merasakan emosi orang lain.', 'KER', '+'],
    ['Saya mengikuti jadwal.', 'KES', '+'],
    ['Saya mudah tersinggung.', 'STE', '-'],
    ['Saya meluangkan waktu untuk merenungkan berbagai hal.', 'INT', '+'],
    ['Saya pendiam di depan orang yang belum saya kenal.', 'EKS', '-'],
    ['Saya membuat orang lain merasa nyaman.', 'KER', '+'],
    ['Saya menuntut ketepatan dalam pekerjaan saya.', 'KES', '+'],
    ['Saya sering merasa sedih.', 'STE', '-'],
    ['Saya penuh dengan ide.', 'INT', '+'],
  ];
  tambah('BIG5-1', 'C1', true, 'Saya suka makanan yang manis.', [], '', '', '');
  ipip.forEach((x, i) => tambah('BIG5-1', i + 1, false, x[0], [], x[2], x[1]));

  // --- Demo kepemimpinan (pernyataan buatan sendiri) ---
  tambah('DEMO-LEAD-1', 'C1', true, '', ['Saya lebih suka bekerja pada pagi hari.', 'Saya lebih suka bekerja pada sore hari.']);
  tambah('DEMO-LEAD-1', 1, false, '', ['Saya memastikan setiap anggota tim tahu target yang harus dicapai.', 'Saya memastikan setiap anggota tim merasa nyaman dalam kelompok.'], '', 'A=TUGAS|B=HUBUNGAN');
  tambah('DEMO-LEAD-1', 2, false, '', ['Saya mengajak anggota berdiskusi sebelum memutuskan.', 'Saya memutuskan dengan cepat lalu memberi arahan yang jelas.'], '', 'A=PARTISIPATIF|B=DIREKTIF');
  tambah('DEMO-LEAD-1', 3, false, '', ['Saya memperhatikan masalah pribadi anggota yang memengaruhi kerjanya.', 'Saya memeriksa kemajuan pekerjaan secara berkala.'], '', 'A=HUBUNGAN|B=TUGAS');
  tambah('DEMO-LEAD-1', 4, false, '', ['Saya mencontohkan langsung cara mengerjakan tugas.', 'Saya mempercayakan kepada anggota cara menyelesaikan tugasnya.'], '', 'A=DIREKTIF|B=PARTISIPATIF');
  const peta = 'A=TEGAS|B=PERSUASIF|C=STABIL|D=CERMAT';
  tambah('DEMO-LEAD-2', 'C1', true, '', ['Suka olahraga', 'Suka musik', 'Suka membaca', 'Suka memasak']);
  tambah('DEMO-LEAD-2', 1, false, '', ['Berani mengambil keputusan', 'Mudah bergaul', 'Sabar menghadapi orang', 'Teliti dalam bekerja'], '', peta);
  tambah('DEMO-LEAD-2', 2, false, '', ['Senang dengan tantangan', 'Bersemangat dan ekspresif', 'Setia pada tim', 'Mengikuti prosedur'], '', peta);
  tambah('DEMO-LEAD-2', 3, false, '', ['Langsung pada pokok persoalan', 'Pandai meyakinkan orang', 'Tenang dalam tekanan', 'Menganalisis sebelum bertindak'], '', peta);

  return {
    Psikolog: [{ Kode: 'ADMIN', Nama: 'Administrator Psikotes', PIN: '123456', Aktif: 'Ya' }],
    Tes: tes, Subtes: sub, Soal: soal, Aspek: aspek,
  };
}

