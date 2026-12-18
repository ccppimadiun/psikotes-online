// Alur ujian taruna: masuk → beranda → (instruksi → kerjakan → jeda) per subtes → selesai.
(function () {
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* penuh */ } },
    del(k) { localStorage.removeItem(k); },
  };
  const S = {
    token: null, peserta: null, sesi: null, urutan: [], info: null, data: null, kode: null,
    jawaban: {}, ragu: {}, idx: 0, batas: 0, kotor: false, pel: 0, aktif: false, mengirim: false,
    layarPenuh: false, dialogLanggar: false, waktuLanggar: 0,
  };
  let kunciAJ = '', tik = null, simpanTik = null;

  // ---------- Umum ----------
  function perangkat() {
    let id = localStorage.getItem('psikotes:perangkat');
    if (!id) {
      id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      localStorage.setItem('psikotes:perangkat', id);
    }
    return id;
  }
  function layar(id) {
    $$('body > section').forEach(s => s.classList.toggle('tersembunyi', s.id !== id));
    document.body.classList.toggle('ujian', ['layar-soal', 'layar-kraep', 'layar-materi', 'layar-instruksi'].indexOf(id) >= 0);
    window.scrollTo(0, 0);
  }
  function masukLayarPenuh() {
    const d = document.documentElement;
    if (document.fullscreenElement || !d.requestFullscreen) return;
    d.requestFullscreen({ navigationUI: 'hide' }).then(() => { S.layarPenuh = true; }).catch(() => {});
  }
  function keluarLayarPenuh() {
    S.layarPenuh = false;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
  function koneksi(ok) {
    ['#s-koneksi', '#k-koneksi'].forEach(s => {
      const e = $(s);
      e.classList.toggle('putus', !ok);
      e.textContent = ok ? 'Tersambung' : 'Koneksi terputus';
    });
  }
  async function galatUmum(e) {
    memuat(false);
    const login = /login|masuk ulang|ditutup pengawas/i.test(e.message);
    await Dialog.pesan(login ? 'Perlu masuk ulang' : 'Terjadi kendala', '<p>' + esc(e.message) + '</p>');
    if (login) { S.aktif = false; hentikanWaktu(); keluarLayarPenuh(); layar('layar-masuk'); }
  }

  // ---------- Masuk ----------
  async function masuk(nit, tokenSesi, otomatis) {
    $('#m-galat').classList.add('tersembunyi');
    memuat(true, 'Memeriksa data…');
    try {
      const seb = await Pengawas.siapkanSeb();
      const r = await Api.panggil('masuk', { nit: nit, token: tokenSesi, perangkat: perangkat(), seb: seb });
      LS.set('psikotes:login', { nit: nit, token: tokenSesi });
      S.token = r.token; S.peserta = r.peserta; S.sesi = r.sesi; S.urutan = r.urutan;
      kunciAJ = 'psikotes:' + S.sesi.kode + ':' + S.peserta.nit;
      document.querySelectorAll('.pratinjau-saja').forEach(x => x.classList.toggle('tersembunyi', !S.sesi.pratinjau));
      document.querySelectorAll('.bukan-pratinjau').forEach(x => x.classList.toggle('tersembunyi', !!S.sesi.pratinjau));
      S.pel = Number(LS.get(kunciAJ + ':pel')) || 0;
      pasangTandaAir();
      Pengawas.atur({ mode: S.sesi.pengawasan || 'standar', detik: S.sesi.detikCuplikan || 15, token: S.token,
        kodeAktif: () => (S.aktif ? S.kode : ''), pel: () => S.pel, padaBerhenti: berbagiBerhenti });
      Pengawas.catat('masuk', seb.ada ? 'Safe Exam Browser ' + seb.versi : navigator.userAgent.slice(0, 70));
      $('#b-aturan-layar').classList.toggle('tersembunyi', Pengawas.mode !== 'layar');
      memuat(false);
      const jalan = S.urutan.find(u => u.status === 'berjalan');
      if (jalan) {
        await Dialog.tampil({
          judul: 'Lanjutkan tes',
          isi: '<p>Anda sedang mengerjakan <b>' + esc(jalan.namaTes + ' — ' + jalan.nama) + '</b>. Waktu terus berjalan sejak subtes dimulai.</p>',
          tombol: [{ teks: 'Lanjutkan sekarang', kelas: 'aksen', nilai: true }],
        });
        if (!(await Pengawas.pastikan())) return tampilBeranda();
        masukLayarPenuh();
        return mulai(jalan.kode);
      }
      if (S.urutan.every(u => u.status === 'selesai')) return layar('layar-selesai');
      tampilBeranda();
    } catch (e) {
      memuat(false);
      if (otomatis) LS.del('psikotes:login');
      layar('layar-masuk');
      const g = $('#m-galat');
      g.textContent = e.message;
      g.classList.remove('tersembunyi');
    }
  }

  function pasangTandaAir() {
    const t = $('#tanda-air');
    t.innerHTML = '';
    for (let i = 0; i < 60; i++) t.appendChild(el('span', {}, S.peserta.nit));
  }

  // ---------- Beranda ----------
  function tampilBeranda() {
    layar('layar-beranda');
    const p = S.peserta;
    $('#b-sapa').textContent = 'Selamat datang, ' + p.nama;
    $('#b-sesi').textContent = S.sesi.nama + (S.sesi.pratinjau ? ' (pratinjau)' : '');
    const dl = $('#b-identitas');
    dl.innerHTML = '';
    [['NIT', p.nit], ['Program studi', p.prodi], ['Tingkat', p.tingkat || '-'], ['Kelas', p.kelas || '-']].forEach(x => {
      dl.appendChild(el('dt', {}, x[0]));
      dl.appendChild(el('dd', {}, String(x[1])));
    });
    const ol = $('#b-urutan');
    ol.innerHTML = '';
    const berikut = S.urutan.find(u => u.status !== 'selesai');
    S.urutan.forEach((u, i) => {
      const kelas = u.status === 'selesai' ? 'selesai' : u === berikut ? 'sekarang' : '';
      ol.appendChild(el('li', { class: kelas }, [
        el('span', { class: 'nomor' }, u.status === 'selesai' ? '✓' : String(i + 1)),
        el('div', { class: 'isi-penuh' }, [
          el('div', { class: 'nama' }, u.namaTes + (u.namaTes === u.nama ? '' : ' — ' + u.nama)),
          el('div', { class: 'redup kecil' }, u.kategori + (u.jenis === 'PAULI' ? '' : ' · ' + formatMenit(u.durasi))),
        ]),
        u.status === 'selesai' ? el('span', { class: 'lencana hijau' }, 'Selesai') : null,
      ]));
    });
    const adaSelesai = S.urutan.some(u => u.status === 'selesai');
    $('#b-mulai').textContent = adaSelesai ? 'Lanjutkan tes' : 'Mulai tes';
    $('#b-setuju').checked = adaSelesai;
    $('#b-mulai').disabled = !adaSelesai;
  }

  // ---------- Instruksi & contoh ----------
  async function lanjut() {
    const u = S.urutan.find(x => x.status !== 'selesai');
    if (!u) return selesaiSemua();
    if (!(await Pengawas.pastikan())) return;
    masukLayarPenuh();
    if (u.status === 'berjalan') return mulai(u.kode);
    memuat(true, 'Menyiapkan subtes…');
    try { S.info = await Api.panggil('bukaSubtes', { t: S.token, kode: u.kode }); } catch (e) { return galatUmum(e); }
    memuat(false);
    tampilInstruksi();
  }

  function tampilInstruksi() {
    const f = S.info;
    layar('layar-instruksi');
    $('#i-nama').textContent = f.nama;
    $('#i-tes').textContent = f.namaTes + ' · ' + f.kategori;
    $('#i-durasi').textContent = f.jenis === 'PAULI' ? 'Pauli' : f.durasi ? formatMenit(f.durasi) : 'Tanpa batas';
    let teks = f.instruksi || '';
    if (f.jenis === 'KRAEPELIN') teks += '\n\nJumlah lajur: ' + f.jumlahSoal + ', waktu per lajur: ' + (f.atur.detik || 15) + ' detik.';
    else if (f.jenis === 'PAULI') teks += '\n\nTOMBOL GARIS: tekan ENTER atau SPASI pada keyboard (di HP/tablet: tombol GARIS di layar). Cobalah pada latihan di bawah.';
    else teks += '\n\nJumlah soal: ' + f.jumlahSoal + '.' + (f.materiDetik ? ' Sebelum soal muncul, Anda diberi waktu ' + formatMenit(f.materiDetik) + ' untuk menghafal materi.' : '');
    $('#i-teks').textContent = teks.trim();
    const wadah = $('#i-contoh');
    wadah.innerHTML = '';
    if (f.jenis === 'KRAEPELIN') return latihanKraepelin(wadah);
    if (f.jenis === 'PAULI') return latihanKraepelin(wadah, true);
    f.contoh.forEach((q, i) => {
      const blok = el('div', { class: 'contoh-blok' }, el('div', { class: 'label-contoh' }, 'Contoh ' + (f.contoh.length > 1 ? i + 1 : '')));
      const badan = el('div');
      const umpan = el('div', { class: 'umpan' });
      blok.appendChild(badan);
      blok.appendChild(umpan);
      let nilai;
      const periksa = () => {
        const b = Soal.benarContoh(f.jenis, q.kunci, nilai);
        if (b === null) { umpan.textContent = ''; return; }
        umpan.className = 'umpan ' + (b ? 'ok' : 'tidak');
        umpan.textContent = b ? 'Tepat!' : 'Belum tepat. Jawaban yang benar: ' + Soal.teksKunci(f.jenis, q.kunci);
      };
      Soal.render(badan, q, f.jenis, f.atur, undefined, v => { nilai = v; if (f.jenis === 'PG') periksa(); }, { fokus: false, enter: periksa });
      if (f.jenis === 'ISIAN' && q.kunci) blok.appendChild(el('button', { class: 'tombol garis kecil', type: 'button', onclick: periksa, style: 'margin-top:.6rem' }, 'Periksa jawaban'));
      if (!q.kunci) umpan.textContent = '';
      wadah.appendChild(blok);
    });
  }

  // ---------- Mengerjakan ----------
  async function mulai(kode) {
    memuat(true, 'Memuat soal…');
    let d;
    try { d = await Api.panggil('mulaiSubtes', { t: S.token, kode: kode, pelanggaran: S.pel }); } catch (e) { return galatUmum(e); }
    memuat(false);
    if (d.kadaluarsa) {
      S.urutan = d.urutan;
      await Dialog.pesan('Waktu subtes telah habis', '<p>Waktu subtes ini sudah habis ketika Anda tidak terhubung. Jawaban terakhir yang tersimpan sudah dikirim.</p>');
      return setelahSelesai(d);
    }
    S.data = d; S.kode = kode;
    const lokal = LS.get(kunciAJ + ':' + kode) || {};
    S.jawaban = Object.assign({}, d.jawaban || {}, lokal.j || {});
    S.ragu = lokal.r || {};
    S.idx = Math.min(lokal.i || 0, Math.max(0, (d.soal || []).length - 1));
    S.batas = Date.now() + d.sisaMs;
    S.aktif = true; S.mengirim = false; S.kotor = false;
    $('#tanda-air').classList.remove('tersembunyi');
    jalankanWaktu();
    if (d.jenis === 'KRAEPELIN') return mulaiKraepelin();
    if (d.jenis === 'PAULI') return mulaiPauli();
    if (d.materiMs > 0 && d.materi) return tampilMateri(d);
    tampilSoal();
  }

  function jalankanWaktu() {
    hentikanWaktu();
    const perbarui = () => {
      const sisa = S.batas - Date.now();
      const teks = S.data.jenis === 'PAULI' ? '' : S.data.tanpaWaktu ? 'Bebas' : formatDurasi(sisa / 1000);
      ['#s-waktu', '#k-waktu', '#h-waktu'].forEach(s => {
        const e = $(s);
        e.textContent = teks;
        e.classList.toggle('kritis', !S.data.tanpaWaktu && sisa < 60000);
      });
      if (S.materiSampai && Date.now() >= S.materiSampai) { S.materiSampai = 0; tampilSoal(); }
      if (S.materiSampai) $('#h-waktu').textContent = formatDurasi((S.materiSampai - Date.now()) / 1000);
      if (sisa <= 0 && S.aktif) kirimSelesai(true);
    };
    perbarui();
    tik = setInterval(perbarui, 250);
    simpanTik = setInterval(simpanServer, (KONFIG.SIMPAN_OTOMATIS_DETIK || 40) * 1000);
  }
  function hentikanWaktu() { clearInterval(tik); clearInterval(simpanTik); }

  function simpanLokal() { LS.set(kunciAJ + ':' + S.kode, { j: S.jawaban, r: S.ragu, i: S.idx }); }
  async function simpanServer() {
    if (!S.aktif || !S.kotor || S.mengirim) return;
    S.kotor = false;
    try {
      const kej = Pengawas.ambilAntre();
      let r;
      try { r = await Api.panggil('simpan', { t: S.token, kode: S.kode, jawaban: S.jawaban, pelanggaran: S.pel, kejadian: kej }, { ulang: 0 }); }
      catch (e) { Pengawas.kembalikan(kej); throw e; }
      koneksi(true);
      if (r.habis) kirimSelesai(true);
      else if (r.sisaMs !== undefined && Math.abs(Date.now() + r.sisaMs - S.batas) > 3000) S.batas = Date.now() + r.sisaMs;
    } catch (e) {
      S.kotor = true;
      if (e.server && /login|masuk ulang/i.test(e.message)) return galatUmum(e);
      koneksi(false);
    }
  }

  function tampilMateri(d) {
    layar('layar-materi');
    $('#h-nama').textContent = d.namaTes + ' — ' + d.nama;
    $('#h-teks').textContent = d.materi;
    S.materiSampai = Date.now() + d.materiMs;
  }

  function tampilSoal() {
    layar('layar-soal');
    $('#h-teks').textContent = '';
    $('#s-nama').textContent = S.data.nama;
    $('#s-tes').textContent = S.data.namaTes;
    const kisi = $('#s-kisi');
    kisi.innerHTML = '';
    S.data.soal.forEach((q, i) => kisi.appendChild(el('button', { type: 'button', onclick: () => tampilNo(i), 'aria-label': 'Soal ' + (i + 1) }, String(i + 1))));
    tampilNo(S.idx);
  }

  function tampilNo(i) {
    const soal = S.data.soal;
    S.idx = Math.max(0, Math.min(i, soal.length - 1));
    const q = soal[S.idx];
    $('#s-no').textContent = 'Soal ' + (S.idx + 1) + ' dari ' + soal.length;
    $('#s-jenis').textContent = { PG: 'Pilihan ganda', ISIAN: 'Isian', PASANGAN: 'Pilih satu pernyataan', LIKERT: 'Skala kesesuaian', MOSTLEAST: 'Paling & paling tidak sesuai' }[S.data.jenis] || '';
    Soal.render($('#s-badan'), q, S.data.jenis, S.data.atur, S.jawaban[q.no], v => {
      if (v === '' || v === undefined) delete S.jawaban[q.no]; else S.jawaban[q.no] = v;
      S.kotor = true;
      simpanLokal();
      perbaruiKisi();
      // Tes inventori (kepribadian, sikap kerja, kepemimpinan): begitu soal terjawab lengkap, langsung pindah ke
      // soal berikutnya (kecuali soal terakhir). MOSTLEAST pindah setelah "paling" dan "paling tidak" dipilih.
      if (pindahOtomatis_() && Soal.terjawab(S.data.jenis, S.jawaban[q.no]) && S.idx < soal.length - 1) setTimeout(() => { if (soal[S.idx] === q) tampilNo(S.idx + 1); }, 220);
    }, { enter: () => tampilNo(S.idx + 1) });
    $('#s-sebelum').disabled = S.idx === 0;
    $('#s-berikut').textContent = S.idx === soal.length - 1 ? 'Selesai subtes' : 'Berikutnya ›';
    $('#s-ragu').classList.toggle('aksen', !!S.ragu[q.no]);
    simpanLokal();
    perbaruiKisi();
    $('.panel-soal').scrollIntoView({ block: 'nearest' });
  }

  function pindahOtomatis_() {
    const j = S.data.jenis;
    if (j === 'PASANGAN' || j === 'LIKERT' || j === 'MOSTLEAST') return true;
    // PG inventori (mis. MMPI, 16PF, CBI): bukan tes inteligensi dan hanya satu pilihan per soal.
    return j === 'PG' && S.data.kategori && S.data.kategori !== 'Inteligensi' && Number((S.data.atur || {}).pilih || 1) <= 1;
  }

  function perbaruiKisi() {
    const soal = S.data.soal;
    let n = 0;
    $$('#s-kisi button').forEach((b, i) => {
      const q = soal[i];
      const j = Soal.terjawab(S.data.jenis, S.jawaban[q.no]);
      if (j) n++;
      b.className = (S.ragu[q.no] ? 'ragu' : j ? 'terjawab' : '') + (i === S.idx ? ' aktif' : '');
    });
    $('#s-ringkas').textContent = 'Terjawab ' + n + ' dari ' + soal.length;
  }

  async function konfirmasiSelesai() {
    const soal = S.data.soal;
    const kosong = soal.filter(q => !Soal.terjawab(S.data.jenis, S.jawaban[q.no])).length;
    const ragu = soal.filter(q => S.ragu[q.no]).length;
    if (kosong && S.data.wajibLengkap) {
      const i = soal.findIndex(q => !Soal.terjawab(S.data.jenis, S.jawaban[q.no]));
      await Dialog.pesan('Masih ada soal yang belum dijawab',
        '<p><b>' + kosong + ' soal belum dijawab.</b> Pada tes ini semua soal wajib dijawab — tidak ada jawaban benar atau salah, ' +
        'pilih yang paling sesuai dengan diri Anda.</p><p>Soal yang belum dijawab adalah kotak nomor yang belum berwarna. Anda akan dibawa ke soal nomor ' + soal[i].no + '.</p>');
      return tampilNo(i);
    }
    const ok = await Dialog.tanya('Selesaikan subtes?',
      '<p>' + (kosong ? '<b>' + kosong + ' soal belum dijawab.</b> ' : 'Semua soal sudah dijawab. ') +
      (ragu ? ragu + ' soal ditandai ragu-ragu. ' : '') + '</p><p>Setelah selesai, jawaban subtes ini tidak dapat diubah.</p>',
      'Ya, selesai', 'Kembali');
    if (ok) kirimSelesai(false);
  }

  async function kirimSelesai(otomatis) {
    if (S.mengirim) return;
    S.mengirim = true; S.aktif = false;
    hentikanWaktu();
    hentikanKraepelin();
    hentikanPauli();
    simpanLokal();
    memuat(true, otomatis ? 'Waktu habis. Mengirim jawaban…' : 'Mengirim jawaban…');
    let r, coba = 0;
    for (;;) {
      try {
        const kej = Pengawas.ambilAntre();
        try { r = await Api.panggil('selesaiSubtes', { t: S.token, kode: S.kode, jawaban: S.jawaban, pelanggaran: S.pel, kejadian: kej }, { ulang: 1 }); }
        catch (e) { Pengawas.kembalikan(kej); throw e; }
        break;
      } catch (e) {
        if (e.server && /belum dijawab/.test(e.message)) {
          // Ditolak karena belum lengkap: kembali mengerjakan.
          memuat(false); S.mengirim = false; S.aktif = true; jalankanWaktu();
          return Dialog.pesan('Masih ada soal yang belum dijawab', '<p>' + esc(e.message) + '</p>');
        }
        if (e.server) { S.mengirim = false; return galatUmum(e); }
        coba++;
        memuat(true, 'Koneksi terputus. Mencoba mengirim lagi (' + coba + ')… Jangan tutup halaman ini.');
        await tidur(3000);
      }
    }
    memuat(false);
    LS.del(kunciAJ + ':' + S.kode);
    S.mengirim = false;
    setelahSelesai(r);
  }

  function setelahSelesai(r) {
    S.urutan = r.urutan;
    $('#tanda-air').classList.add('tersembunyi');
    if (r.semuaSelesai) return selesaiSemua();
    const berikut = S.urutan.find(u => u.status !== 'selesai');
    const sisa = S.urutan.filter(u => u.status !== 'selesai').length;
    layar('layar-jeda');
    $('#j-judul').textContent = 'Subtes selesai';
    $('#j-teks').innerHTML = 'Berikutnya: <b>' + esc(berikut.namaTes + (berikut.namaTes === berikut.nama ? '' : ' — ' + berikut.nama)) +
      '</b><br>' + esc(berikut.kategori + (berikut.jenis === 'PAULI' ? '' : ' · ' + formatMenit(berikut.durasi))) + '<br><span class="kecil">Tersisa ' + sisa + ' subtes. Tarik napas sejenak, lalu lanjutkan.</span>';
  }

  function selesaiSemua() {
    S.aktif = false;
    hentikanWaktu();
    Pengawas.berhenti();
    keluarLayarPenuh();
    LS.del('psikotes:login');
    layar('layar-selesai');
  }

  // ---------- Pengawasan ----------
  function langgar(alasan) {
    if (!S.aktif) return;
    const now = Date.now();
    if (now - S.waktuLanggar < 1500) return;
    S.waktuLanggar = now;
    S.pel++;
    Pengawas.catat(/layar penuh/.test(alasan) ? 'keluar-layar-penuh' : /berbagi/.test(alasan) ? 'berbagi-berhenti' : 'pindah-tab', alasan);
    S.kotor = true;
    LS.set(kunciAJ + ':pel', S.pel);
    if (S.dialogLanggar) return;
    S.dialogLanggar = true;
    Dialog.tampil({
      judul: 'Peringatan',
      isi: '<p>' + esc(alasan) + '. Kejadian ini <b>tercatat (' + S.pel + ' kali)</b> dan dilaporkan ke psikolog.</p><p>Tetap berada di halaman tes sampai subtes selesai. Waktu terus berjalan.</p>',
      tombol: [{ teks: 'Kembali ke tes', kelas: 'utama', nilai: true }],
    }).then(() => { S.dialogLanggar = false; masukLayarPenuh(); });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) langgar('Anda meninggalkan halaman tes'); });
  window.addEventListener('blur', () => {
    // Jendela kehilangan fokus tanpa tab tersembunyi = aplikasi/jendela lain di atasnya (mis. kalkulator, chat).
    setTimeout(() => { if (!document.hidden && !document.hasFocus() && S.aktif) Pengawas.catat('fokus-hilang', 'Jendela tes tidak aktif'); }, 400);
  });
  async function berbagiBerhenti() {
    if (S.aktif) langgar('Berbagi layar dihentikan');
    if (!S.token) return;
    await tidur(300);
    if (!(await Pengawas.pastikan()) && S.aktif) toast('Tes tetap berjalan, tetapi layar Anda tidak terpantau. Kejadian ini dilaporkan.', 'galat');
    else masukLayarPenuh();
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) { S.layarPenuh = true; return; }
    if (S.layarPenuh && S.aktif) langgar('Anda keluar dari mode layar penuh');
    S.layarPenuh = false;
  });
  ['contextmenu', 'copy', 'cut', 'dragstart'].forEach(ev => document.addEventListener(ev, e => {
    if (document.body.classList.contains('ujian') && !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault();
  }));
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('ujian')) return;
    if ((e.ctrlKey || e.metaKey) && /^[pscu]$/i.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault();
  });
  window.addEventListener('beforeunload', e => { if (S.aktif) { simpanLokal(); e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('online', () => { koneksi(true); simpanServer(); });
  window.addEventListener('offline', () => koneksi(false));

  // ---------- Kraepelin ----------
  const K = { tik: null, j: -1 };
  let audio = null;

  function bunyi() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.18, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
      o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.35);
    } catch (e) { /* tanpa suara */ }
  }

  // Perintah lisan (PINDAH / GARIS) dengan suara bawaan peramban; bunyi tetap diputar bila suara tidak tersedia.
  function ucap(teks) {
    try {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(teks);
      u.lang = 'id-ID'; u.rate = 1.05; u.volume = 1;
      const v = speechSynthesis.getVoices().find(x => /^id/i.test(x.lang));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* tanpa suara */ }
  }
  function perintah(teks) { bunyi(); setTimeout(() => ucap(teks), 120); }
  if (window.speechSynthesis) { speechSynthesis.getVoices(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', () => speechSynthesis.getVoices()); }

  // Menggambar potongan lajur di sekitar posisi aktif. a = jawaban (dari bawah), cek = fungsi(i) -> true/false/null
  function gambarLajur(wadah, d, a, cek) {
    const L = d.length, pos = a.length;
    const bawah = Math.max(1, L - 1 - pos);        // indeks angka bawah pasangan aktif
    const hp = window.innerWidth < 900;
    const atas = Math.min(L - 1, bawah + (hp ? 1 : 3)), awal = Math.max(0, atas - (hp ? 5 : 10));
    wadah.innerHTML = '';
    for (let r = awal; r <= atas; r++) {
      const baris = el('div', { class: 'kraep-baris' + ((pos < L - 1) && (r === bawah || r === bawah - 1) ? ' pasangan-aktif' : '') });
      baris.appendChild(el('div', { class: 'kraep-angka' }, d[r]));
      const i = L - 2 - r; // jawaban ke-i berada di antara baris r dan r+1
      if (i >= 0 && i < pos) {
        const b = cek ? cek(i) : null;
        baris.appendChild(el('div', { class: 'kraep-jawab', style: b === false ? 'color:var(--merah)' : b === true ? 'color:var(--hijau)' : '' }, a[i]));
      } else if (i === pos && pos < L - 1) {
        baris.appendChild(el('div', { class: 'kraep-kursor' }));
      }
      wadah.appendChild(baris);
    }
  }

  // hapus: dipanggil tombol ⌫ (dan Backspace/Delete di keyboard) untuk menghapus isian terakhir.
  function papanTik(wadah, ketik, hapus) {
    wadah.innerHTML = '';
    [7, 8, 9, 4, 5, 6, 1, 2, 3, 0].forEach(n => {
      const b = el('button', { type: 'button', class: n === 0 ? 'nol' : '' }, String(n));
      b.addEventListener('pointerdown', e => { e.preventDefault(); ketik(String(n)); });
      wadah.appendChild(b);
    });
    if (hapus) {
      const h = el('button', { type: 'button', class: 'hapus', 'aria-label': 'Hapus isian terakhir' }, '⌫');
      h.addEventListener('pointerdown', e => { e.preventDefault(); hapus(); });
      wadah.appendChild(h);
    }
  }

  function latihanKraepelin(wadah, pauli) {
    let d = '';
    for (let i = 0; i < 9; i++) d += String(1 + Math.floor(Math.random() * 9));
    let a = '';
    const garis = [];
    const blok = el('div', { class: 'contoh-blok' }, el('div', { class: 'label-contoh' }, 'Latihan (tidak dinilai)'));
    const kisi = el('div', { class: 'dua-kolom' });
    const kol = el('div', { class: 'kraep-kolom' });
    const kanan = el('div');
    const papan = el('div', { class: 'papan-tik' });
    const umpan = el('div', { class: 'umpan' }, 'Jumlahkan dua angka yang ditebalkan (mulai dari ' + (pauli ? 'atas' : 'bawah') + '), ketik angka satuannya.');
    kanan.appendChild(papan);
    if (pauli) kanan.appendChild(el('button', { type: 'button', class: 'tombol aksen blok', style: 'margin-top:.5rem', onclick: () => {
      if (a.length && garis.indexOf(a.length) < 0) garis.push(a.length);
      umpan.className = 'umpan ok';
      umpan.textContent = 'Garis dibuat di bawah jawaban terakhir. Pada tes sebenarnya, tekan GARIS hanya saat ada perintah.';
      gambar();
    } }, 'GARIS (latihan)'));
    kanan.appendChild(umpan);
    kisi.appendChild(kol);
    kisi.appendChild(kanan);
    blok.appendChild(kisi);
    wadah.appendChild(blok);
    const benar = pauli ? i => Number(a[i]) === (Number(d[i]) + Number(d[i + 1])) % 10
      : i => Number(a[i]) === (Number(d[d.length - 1 - i]) + Number(d[d.length - 2 - i])) % 10;
    const gambar = () => (pauli ? gambarKolomPauli(kol, d, a, benar, garis) : gambarLajur(kol, d, a, benar));
    const ketik = x => {
      if (a.length >= d.length - 1) return;
      a += x;
      const ok = benar(a.length - 1);
      umpan.className = 'umpan ' + (ok ? 'ok' : 'tidak');
      umpan.textContent = a.length >= d.length - 1 ? (pauli ? 'Latihan selesai. Pada tes sebenarnya kolom berikutnya muncul otomatis.' : 'Latihan selesai. Pada tes sebenarnya lajur berganti otomatis.')
        : ok ? (pauli ? 'Tepat. Lanjutkan ke bawah.' : 'Tepat. Lanjutkan ke atas.') : 'Kurang tepat. Ingat: ketik angka satuannya saja.';
      gambar();
    };
    const hapus = () => {
      if (!a.length) return;
      a = a.slice(0, -1);
      while (garis.length && garis[garis.length - 1] > a.length) garis.pop();
      umpan.className = 'umpan';
      umpan.textContent = 'Isian terakhir dihapus. Ketik ulang angka yang benar.';
      gambar();
    };
    papanTik(papan, ketik, hapus);
    K.latihan = ketik;
    K.latihanHapus = hapus;
    gambar();
  }

  function mulaiKraepelin() {
    const d = S.data;
    K.lajur = d.lajur; K.detik = d.detik; K.n = d.lajur.length; K.j = -1; K.kunci = false;
    K.jeda = Math.max(0, Number(d.jeda) || 0) * 1000;
    $('#k-label').textContent = 'Lajur';
    $('#k-garis').classList.add('tersembunyi');
    $('#k-waktu').classList.remove('tersembunyi');
    $('#k-bilah').parentNode.classList.remove('tersembunyi');
    $('#k-pindah').textContent = 'PINDAH!';
    K.t0 = Date.now() - (d.durasi * 1000 - d.sisaMs);
    K.latihan = null; K.latihanHapus = null;
    layar('layar-kraep');
    $('#k-nama').textContent = d.nama;
    papanTik($('#k-papan'), ketikKraepelin, hapusKraepelin);
    clearInterval(K.tik);
    K.tik = setInterval(tikKraepelin, 100);
    tikKraepelin();
  }
  function hentikanKraepelin() { clearInterval(K.tik); K.tik = null; }

  // Tiap lajur: K.detik detik kerja, lalu jeda K.jeda ms. Saat jeda lajur berikutnya sudah tampil
  // tetapi ketikan diabaikan, agar ketikan yang masih tertuju ke lajur lama tidak masuk ke lajur baru.
  function tikKraepelin() {
    const lewat = Date.now() - K.t0, per = K.detik * 1000, siklus = per + K.jeda;
    const j = Math.floor(lewat / siklus), dalam = lewat - j * siklus;
    const jeda = dalam >= per;
    const aktif = jeda ? j + 1 : j;
    if (aktif >= K.n) { if (S.aktif) kirimSelesai(true); return; }
    if (aktif !== K.j) {
      const pindah = K.j >= 0;
      K.j = aktif;
      if (pindah) {
        perintah('Pindah');
        if (aktif % 4 === 0) simpanServer();
      }
      gambarKraepelin();
    }
    if (jeda !== K.kunci) { K.kunci = jeda; gambarKraepelin(); }
    $('#k-pindah').classList.toggle('tampil', jeda || (dalam < 600 && K.j > 0));
    $('#k-bilah').style.width = (jeda ? 100 : 100 - (dalam / per) * 100) + '%';
  }

  function gambarKraepelin() {
    const d = K.lajur[K.j], a = String(S.jawaban[K.j] || '');
    $('#k-lajur').textContent = (K.j + 1) + ' / ' + K.n;
    $('#k-info').textContent = 'Lajur ' + (K.j + 1) + ' dari ' + K.n + ' · ' + K.detik + ' detik per lajur · hapus: BACKSPACE';
    $('#k-pesan').textContent = K.kunci ? 'Bersiap — lajur baru dimulai sebentar lagi.' : a.length >= d.length - 1 ? 'Lajur ini sudah penuh. Tunggu perintah PINDAH.' : 'Jumlahkan dua angka yang ditebalkan, ketik angka satuannya.';
    gambarLajur($('#k-kolom'), d, a);
  }

  function ketikKraepelin(x) {
    if (!S.aktif || K.j < 0 || K.kunci) return;
    const d = K.lajur[K.j], a = String(S.jawaban[K.j] || '');
    if (a.length >= d.length - 1) return;
    S.jawaban[K.j] = a + x;
    S.kotor = true;
    simpanLokal();
    gambarKraepelin();
  }

  // Backspace/Delete: hapus isian terakhir pada lajur yang sedang dikerjakan saja (lajur yang sudah lewat
  // setelah PINDAH tidak dapat diubah, sama seperti di kertas).
  function hapusKraepelin() {
    if (!S.aktif || K.j < 0 || K.kunci) return;
    const a = String(S.jawaban[K.j] || '');
    if (!a.length) return;
    S.jawaban[K.j] = a.slice(0, -1);
    S.kotor = true;
    simpanLokal();
    gambarKraepelin();
  }

  // ---------- Pauli ----------
  // Kolom dikerjakan dari ATAS ke bawah, berlanjut ke kolom berikutnya tanpa perintah pindah.
  // Setiap interval terdengar perintah GARIS; taruna menekan tombol GARIS (Enter/spasi) seperti menggaris di kertas.
  // S.jawaban.ga = jumlah jawaban saat perintah (catatan sistem), S.jawaban.gm = saat taruna menekan GARIS.
  const P = { tik: null, aktif: false };
  function totalPauli() { let n = 0; for (let j = 0; j < P.lajur.length; j++) n += String(S.jawaban[j] || '').length; return n; }
  function kolomPauli() {
    for (let j = 0; j < P.lajur.length; j++) if (String(S.jawaban[j] || '').length < P.lajur[j].length - 1) return j;
    return P.lajur.length - 1;
  }
  function gambarKolomPauli(wadah, d, a, cek, garis) {
    const L = d.length, pos = a.length;
    const hp = window.innerWidth < 900;
    const awal = Math.max(0, pos - (hp ? 3 : 7)), akhir = Math.min(L - 1, awal + (hp ? 5 : 10));
    wadah.innerHTML = '';
    for (let r = awal; r <= akhir; r++) {
      const ada = pos < L - 1 && (r === pos || r === pos + 1);
      const baris = el('div', { class: 'kraep-baris' + (ada ? ' pasangan-aktif' : '') });
      baris.appendChild(el('div', { class: 'kraep-angka' }, d[r]));
      if (r < pos) {
        const b = cek ? cek(r) : null;
        const sel = el('div', { class: 'kraep-jawab', style: b === false ? 'color:var(--merah)' : b === true ? 'color:var(--hijau)' : '' }, a[r]);
        if (garis && garis.indexOf(r + 1) >= 0) sel.classList.add('pauli-garis');
        baris.appendChild(sel);
      } else if (r === pos && pos < L - 1) {
        baris.appendChild(el('div', { class: 'kraep-kursor' }));
      }
      wadah.appendChild(baris);
    }
  }
  function mulaiPauli() {
    const d = S.data;
    P.lajur = d.lajur; P.interval = (Number(d.interval) || 180) * 1000;
    P.t0 = Date.now() - (d.durasi * 1000 - d.sisaMs);
    S.jawaban.ga = Array.isArray(S.jawaban.ga) ? S.jawaban.ga : [];
    S.jawaban.gm = Array.isArray(S.jawaban.gm) ? S.jawaban.gm : [];
    P.aktif = true;
    K.latihan = null; K.latihanHapus = null;
    layar('layar-kraep');
    $('#k-nama').textContent = d.nama;
    $('#k-label').textContent = 'Kolom';
    $('#k-garis').classList.remove('tersembunyi');
    $('#k-waktu').classList.add('tersembunyi');                // waktu tidak ditampilkan pada Pauli
    $('#k-bilah').parentNode.classList.add('tersembunyi');
    P.jeda = Math.max(0, Number(d.jeda) || 0) * 1000;
    $('#k-pindah').textContent = 'GARIS!';
    papanTik($('#k-papan'), ketikPauli, hapusPauli);
    clearInterval(P.tik);
    P.tik = setInterval(tikPauli, 200);
    tikPauli();
    gambarPauli();
  }
  function hentikanPauli() { clearInterval(P.tik); P.tik = null; P.aktif = false; }
  function tikPauli() {
    const lewat = Date.now() - P.t0;
    const ke = Math.floor(lewat / P.interval); // jumlah perintah GARIS yang seharusnya sudah diberikan
    const ga = S.jawaban.ga;
    if (ke > ga.length && lewat < S.data.durasi * 1000) {
      const n = totalPauli();
      while (ga.length < ke) { ga.push(n); S.jawaban.gm.push(null); }
      S.kotor = true; simpanLokal(); simpanServer();
      perintah('Garis');
      P.tunggu = Date.now();
      gambarPauli();
    }
    const menunggu = ga.length && S.jawaban.gm[ga.length - 1] === null;
    $('#k-pindah').classList.toggle('tampil', !!menunggu || Date.now() - (P.tunggu || 0) < P.jeda);
    $('#k-garis').classList.toggle('menunggu', !!menunggu);
  }
  // Saat perintah GARIS, taruna tetap dapat melanjutkan penjumlahan (waktu terus berjalan); perintah tetap tampil
  // sampai GARIS ditekan. Garis yang tidak ditekan sampai perintah berikutnya tercatat sebagai garis terlewat.
  // Batas hapus: isian di atas garis terakhir yang sudah dibuat tidak dapat dihapus (garis sudah tertulis).
  function hapusPauli() {
    if (!S.aktif || !P.aktif) return;
    const n = totalPauli();
    const batas = S.jawaban.gm.reduce((m, x) => (x !== null && x > m ? x : m), 0);
    if (n <= batas) { if (n) toast('Isian di atas garis tidak dapat dihapus.', 'info'); return; }
    for (let j = P.lajur.length - 1; j >= 0; j--) {
      const a = String(S.jawaban[j] || '');
      if (a.length) { S.jawaban[j] = a.slice(0, -1); break; }
    }
    S.kotor = true;
    simpanLokal();
    gambarPauli();
  }
  function garisPauli() {
    if (!P.aktif || !S.aktif) return;
    const gm = S.jawaban.gm, i = S.jawaban.ga.length - 1;
    if (i < 0 || gm[i] !== null) { toast('Tekan GARIS hanya ketika ada perintah GARIS.', 'info'); return; }
    gm[i] = totalPauli();
    S.kotor = true; simpanLokal();
    gambarPauli();
  }
  function gambarPauli() {
    const j = kolomPauli(), d = P.lajur[j], a = String(S.jawaban[j] || '');
    let awal = 0;
    for (let x = 0; x < j; x++) awal += String(S.jawaban[x] || '').length;
    const garis = S.jawaban.gm.filter(m => m !== null && m > awal && m <= awal + a.length).map(m => m - awal);
    const ke = S.jawaban.ga.length;
    const menunggu = ke && S.jawaban.gm[ke - 1] === null;
    $('#k-lajur').textContent = String(j + 1);
    $('#k-info').textContent = 'Kolom ' + (j + 1) + ' · garis: ENTER / SPASI · hapus: BACKSPACE';
    $('#k-pesan').textContent = menunggu ? 'Perintah GARIS! Tekan ENTER atau SPASI (atau tombol GARIS), lalu lanjutkan menjumlahkan.'
      : 'Jumlahkan dua angka yang ditebalkan dari atas ke bawah, ketik angka satuannya. Saat perintah GARIS: tekan ENTER/SPASI.';
    gambarKolomPauli($('#k-kolom'), d, a, null, garis);
  }
  function ketikPauli(x) {
    if (!S.aktif || !P.aktif) return;
    const j = kolomPauli(), d = P.lajur[j], a = String(S.jawaban[j] || '');
    if (a.length >= d.length - 1) return;
    S.jawaban[j] = a + x;
    S.kotor = true;
    simpanLokal();
    gambarPauli();
  }

  document.addEventListener('keydown', e => {
    if (P.aktif && !$('#layar-kraep').classList.contains('tersembunyi') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return garisPauli(); }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (!$('#layar-kraep').classList.contains('tersembunyi')) { e.preventDefault(); return P.aktif ? hapusPauli() : hapusKraepelin(); }
      if (K.latihanHapus && !$('#layar-instruksi').classList.contains('tersembunyi')) { e.preventDefault(); K.latihanHapus(); }
      return;
    }
    if (!/^[0-9]$/.test(e.key)) return;
    if (P.aktif && !$('#layar-kraep').classList.contains('tersembunyi')) { e.preventDefault(); ketikPauli(e.key); }
    else if (!$('#layar-kraep').classList.contains('tersembunyi')) { e.preventDefault(); ketikKraepelin(e.key); }
    else if (K.latihan && !$('#layar-instruksi').classList.contains('tersembunyi')) { e.preventDefault(); K.latihan(e.key); }
  });

  // ---------- Pengikat tombol ----------
  document.addEventListener('DOMContentLoaded', () => {
    pasangKop();
    $('#form-masuk').addEventListener('submit', e => {
      e.preventDefault();
      masuk($('#m-nit').value.trim(), $('#m-token').value.trim());
    });
    $('#b-setuju').addEventListener('change', e => { $('#b-mulai').disabled = !e.target.checked; });
    $('#b-mulai').addEventListener('click', () => { masukLayarPenuh(); lanjut(); });
    $('#i-mulai').addEventListener('click', async () => {
      const f = S.info;
      const ok = await Dialog.tanya('Mulai ' + f.nama + '?',
        (f.jenis === 'PAULI' ? '<p>Tes berjalan terus sampai berhenti sendiri. Ingat: saat perintah GARIS, tekan <b>ENTER</b> atau <b>SPASI</b>.</p>'
          : '<p>Waktu ' + esc(f.durasi ? formatMenit(f.durasi) : 'pengerjaan') + ' mulai berjalan dan tidak dapat dihentikan.</p>'), 'Mulai', 'Belum');
      if (!ok) return;
      masukLayarPenuh();
      mulai(f.kode);
    });
    $('#s-sebelum').addEventListener('click', () => tampilNo(S.idx - 1));
    $('#s-berikut').addEventListener('click', () => (S.idx === S.data.soal.length - 1 ? konfirmasiSelesai() : tampilNo(S.idx + 1)));
    $('#s-ragu').addEventListener('click', () => {
      const q = S.data.soal[S.idx];
      if (S.ragu[q.no]) delete S.ragu[q.no]; else S.ragu[q.no] = 1;
      $('#s-ragu').classList.toggle('aksen', !!S.ragu[q.no]);
      simpanLokal();
      perbaruiKisi();
    });
    $('#s-selesai').addEventListener('click', konfirmasiSelesai);
    // Mode pratinjau (sesi uji psikolog): lewati subtes, lewati hafalan, hentikan Kraepelin/Pauli.
    $('#i-lewati').addEventListener('click', async () => {
      if (!(await Dialog.tanya('Lewati subtes?', '<p>Subtes ini ditandai selesai tanpa jawaban.</p>', 'Ya, lewati', 'Batal'))) return;
      memuat(true, 'Melewati subtes…');
      try {
        await Api.panggil('mulaiSubtes', { t: S.token, kode: S.info.kode, pelanggaran: S.pel });
        const r = await Api.panggil('selesaiSubtes', { t: S.token, kode: S.info.kode, jawaban: {}, pelanggaran: S.pel });
        memuat(false);
        LS.del(kunciAJ + ':' + S.info.kode);
        setelahSelesai(r);
      } catch (e) { galatUmum(e); }
    });
    $('#h-lewati').addEventListener('click', () => { S.materiSampai = 0; tampilSoal(); });
    $('#k-hentikan').addEventListener('click', async () => {
      if (await Dialog.tanya('Hentikan subtes?', '<p>Jawaban sampai saat ini dikirim dan subtes ditandai selesai.</p>', 'Ya, hentikan', 'Lanjutkan')) kirimSelesai(false);
    });
    $('#k-garis').addEventListener('pointerdown', e => { e.preventDefault(); garisPauli(); });
    $('#j-lanjut').addEventListener('click', () => { masukLayarPenuh(); lanjut(); });
    const keluar = async () => {
      if (!(await Dialog.tanya('Keluar?', '<p>Anda dapat masuk lagi dengan NIT dan token yang sama di perangkat ini.</p>', 'Keluar', 'Batal'))) return;
      LS.del('psikotes:login');
      location.reload();
    };
    $('#tombol-keluar').addEventListener('click', keluar);
    $('#x-keluar').addEventListener('click', () => { LS.del('psikotes:login'); location.reload(); });

    const login = LS.get('psikotes:login');
    if (login && login.nit && login.token) {
      $('#m-nit').value = login.nit;
      $('#m-token').value = login.token;
      masuk(login.nit, login.token, true);
    } else layar('layar-masuk');
  });
})();
