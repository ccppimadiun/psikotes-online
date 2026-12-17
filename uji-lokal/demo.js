// Tes contoh (demo) KHUSUS simulator lokal: tidak dipasang di produksi. Dipakai uji-api.js & uji-fitur.js.
module.exports = function demo() {
  const tes = [
    ['DEMO-INT', 'Contoh Tes Inteligensi (demo)', 'Inteligensi', 'Contoh format pilihan ganda & isian. Ganti/aktifkan IST atau CFIT setelah soalnya diisi.', 'Ya'],
    ['DEMO-LEAD', 'Contoh Inventori Gaya Kepemimpinan (demo)', 'Kepemimpinan', 'Contoh format pilihan berpasangan dan paling/kurang sesuai. Bukan alat ukur baku.', 'Ya'],
  ].map(r => ({ KodeTes: r[0], NamaTes: r[1], Kategori: r[2], Keterangan: r[3], Aktif: r[4], Pengaturan: '' }));
  const instrPg = 'Setiap soal memiliki beberapa pilihan jawaban. Pilih SATU jawaban yang paling tepat dengan menekan pilihan tersebut.\n' +
    'Anda dapat berpindah soal lewat tombol nomor. Soal yang ditandai "Ragu" tetap dinilai.\n' +
    'Waktu berjalan sejak Anda menekan tombol Mulai. Bila waktu habis, jawaban tersimpan dikirim otomatis.';
  const sub = [
    ['DEMO-INT', 'DEMO-INT-1', 1, 'Penalaran Umum', 'PG', 180, instrPg, '', '', 'Ya', ''],
    ['DEMO-INT', 'DEMO-INT-2', 2, 'Hitungan & Persamaan Kata', 'ISIAN', 240,
      'Ketik jawaban Anda pada kotak isian. Untuk soal hitungan, tulis angkanya saja.\nUntuk soal persamaan kata, tulis SATU kata yang paling tepat mewakili persamaan kedua kata.', '', '', 'Tidak', ''],
    ['DEMO-LEAD', 'DEMO-LEAD-1', 1, 'Pilihan Berpasangan', 'PASANGAN', 300,
      'Setiap nomor berisi dua pernyataan (A dan B). Pilih SATU pernyataan yang paling menggambarkan diri Anda ketika memimpin kelompok, walaupun keduanya terasa sesuai atau tidak sesuai.', '', '', 'Tidak', ''],
    ['DEMO-LEAD', 'DEMO-LEAD-2', 2, 'Paling & Kurang Sesuai', 'MOSTLEAST', 300,
      'Setiap nomor berisi empat pernyataan. Pilih SATU yang PALING sesuai (P) dan SATU yang PALING TIDAK sesuai (K) dengan diri Anda. P dan K tidak boleh pada pernyataan yang sama.', '', '', 'Tidak', ''],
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

  return { Tes: tes, Subtes: sub, Soal: soal };
};
