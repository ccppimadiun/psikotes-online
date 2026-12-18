// Dasbor psikolog: sesi, pemantauan, hasil, bank soal, akun.
(function () {
  const A = { token: null, nama: '', data: null, view: 'sesi', pilihSesi: '', pantauTik: null, hasil: null };

  async function api(aksi, data, teks) {
    if (teks !== false) memuat(true, teks || 'Memuat…');
    try {
      return await Api.panggil(aksi, Object.assign({ t: A.token }, data || {}));
    } catch (e) {
      if (/login|masuk ulang/i.test(e.message)) { keluar(); }
      throw e;
    } finally { if (teks !== false) memuat(false); }
  }
  function gagal(e) { Dialog.pesan('Terjadi kendala', '<p>' + esc(e.message) + '</p>'); }

  function keluar() {
    sessionStorage.removeItem('psikotes:admin');
    clearInterval(A.pantauTik);
    A.token = null;
    $('#layar-dasbor').classList.add('tersembunyi');
    $('#layar-masuk').classList.remove('tersembunyi');
  }

  async function muatData() {
    A.data = await api('adminData', {}, 'Memuat data…');
    if (!A.pilihSesi && A.data.sesi.length) A.pilihSesi = A.data.sesi[0].kode;
  }

  function ganti(v) {
    A.view = v;
    clearInterval(A.pantauTik);
    $$('#menu button').forEach(b => b.classList.toggle('aktif', b.dataset.v === v));
    ['sesi', 'pantau', 'hasil', 'psiko', 'bank', 'akun'].forEach(x => $('#v-' + x).classList.toggle('tersembunyi', x !== v));
    if (v === 'bank' && !isAdmin()) v = 'sesi';
    ({ sesi: vSesi, pantau: vPantau, hasil: vHasil, psiko: () => Psikogram.tampil($('#v-psiko')), bank: vBank, akun: vAkun })[v]();
  }

  const isAdmin = () => !A.data || A.data.peran !== 'Psikolog';
  function terapkanPeran() {
    const adm = isAdmin();
    $$('#menu button').forEach(b => { if (b.dataset.v === 'bank') b.classList.toggle('tersembunyi', !adm); });
    $('#menu [data-v="akun"]').textContent = adm ? 'Akun & data' : 'Akun';
    $('#d-peran').textContent = adm ? 'Admin aplikasi' : 'Psikolog';
  }

  function namaTes(kode) { const t = A.data.tes.find(x => x.kode === kode); return t ? t.nama : kode; }
  function statusSesi(s) {
    const now = Date.now();
    if (!s.aktif) return ['Nonaktif', 'abu'];
    if (s.mulai && now < s.mulai) return ['Terjadwal', 'kuning'];
    if (s.selesai && now > s.selesai) return ['Berakhir', 'abu'];
    return ['Dibuka', 'hijau'];
  }
  function pilihanSesi(onChange) {
    const s = el('select', { style: 'max-width:420px' });
    A.data.sesi.forEach(x => s.appendChild(el('option', { value: x.kode }, x.nama + ' (' + x.token + ')')));
    s.value = A.pilihSesi;
    s.addEventListener('change', () => { A.pilihSesi = s.value; onChange(); });
    return s;
  }
  function kosong(teks) { return el('div', { class: 'kartu tengah redup' }, teks); }

  // ================= SESI =================
  function vSesi() {
    const v = $('#v-sesi');
    v.innerHTML = '';
    v.appendChild(el('div', { class: 'judul-bagian' }, [
      el('h2', {}, 'Sesi tes'),
      el('div', { class: 'kanan' }, [
        el('button', { class: 'tombol garis', onclick: async () => { try { await muatData(); vSesi(); } catch (e) { gagal(e); } } }, 'Segarkan'),
        isAdmin() ? el('button', { class: 'tombol utama', onclick: () => formSesi() }, '+ Sesi baru') : null,
      ]),
    ]));
    v.appendChild(el('p', { class: 'redup' }, 'Satu sesi = satu rangkaian tes (baterai) dengan satu token. Bacakan token kepada taruna di ruang tes; taruna masuk dengan NIT + token.' +
      (isAdmin() ? '' : ' Sesi dibuat dan diubah oleh Admin aplikasi.')));
    if (!A.data.sesi.length) return v.appendChild(kosong('Belum ada sesi. Klik "+ Sesi baru".'));
    const kisi = el('div', { class: 'kisi-sesi' });
    A.data.sesi.forEach(s => {
      const st = statusSesi(s);
      kisi.appendChild(el('div', { class: 'kartu-sesi' }, [
        el('div', { class: 'baris antara' }, [el('b', {}, s.nama), el('span', { class: 'lencana ' + st[1] }, st[0])]),
        el('div', { class: 'baris antara' }, [el('span', { class: 'token' }, s.token), el('span', { class: 'redup kecil' }, s.peserta + ' peserta · ' + s.selesaiPeserta + ' selesai')]),
        el('div', { class: 'kecil' }, s.baterai.map(namaTes).join(' → ')),
        el('div', { class: 'redup kecil' }, (s.mulai ? formatWaktu(s.mulai) : 'Kapan saja') + ' s.d. ' + (s.selesai ? formatWaktu(s.selesai) : 'ditutup manual')),
        el('div', { class: 'kecil' }, [el('span', { class: 'redup' }, 'Tujuan: '), s.tujuan || s.jenis]),
        el('div', { class: 'baris kecil' }, [el('span', { class: 'lencana ' + (s.pengawasan === 'standar' ? 'abu' : 'kuning') }, NAMA_AWAS[s.pengawasan] || s.pengawasan), s.pratinjau ? el('span', { class: 'lencana kuning' }, 'Pratinjau') : null]),
        el('div', { class: 'redup kecil' }, 'Sasaran: ' + teksSasaran(s)),
        el('div', { class: 'baris', style: 'margin-top:.4rem' }, [
          el('button', { class: 'tombol kecil utama', onclick: () => { A.pilihSesi = s.kode; ganti('pantau'); } }, 'Pantau'),
          el('button', { class: 'tombol kecil garis', onclick: () => { A.pilihSesi = s.kode; ganti('hasil'); } }, 'Hasil'),
          isAdmin() ? el('button', { class: 'tombol kecil garis', onclick: () => formSesi(s) }, 'Ubah') : null,
          isAdmin() ? el('button', { class: 'tombol kecil garis', onclick: () => ubahAktif(s) }, s.aktif ? 'Tutup sesi' : 'Buka sesi') : null,
          el('button', { class: 'tombol kecil garis', onclick: () => kirimUndangan(s) }, 'Kirim undangan'),
        ]),
      ]));
    });
    v.appendChild(kisi);
  }

  // Undangan email ke seluruh taruna sasaran sesi (email dari Database Taruna).
  async function kirimUndangan(s) {
    let info;
    try { info = await api('infoUndangan', { kodeSesi: s.kode, url: new URL('index.html', location.href).href, instansi: KONFIG.INSTANSI }, 'Memeriksa email taruna…'); } catch (e) { return gagal(e); }
    const f = el('div', { class: 'form' });
    const angka = (label, n, kelas) => el('div', { class: 'baris antara' }, [el('span', {}, label), el('b', { class: kelas || '' }, String(n))]);
    f.appendChild(el('div', { class: 'kartu kecil' }, [
      angka('Taruna sasaran sesi', info.sasaran),
      angka('Memiliki email di Database Taruna', info.adaEmail),
      angka('Tanpa email', info.tanpaEmail.length, info.tanpaEmail.length ? 'merah' : ''),
      angka('Sudah pernah diundang untuk sesi ini', info.sudahDiundang),
      angka('Sudah masuk ke sesi ini', info.sudahMasuk),
      angka('Sisa kuota email hari ini', info.kuota < 0 ? 'izin email belum diberikan' : info.kuota + ' penerima', info.kuota < 0 ? 'merah' : ''),
    ]));
    if (!s.aktif) f.appendChild(el('p', { class: 'merah kecil' }, 'Sesi ini sedang ditutup. Buka sesi terlebih dahulu agar undangan dapat dikirim.'));
    if (info.sasaran && !info.adaEmail) f.appendChild(el('p', { class: 'merah kecil' }, 'Tidak ada email yang terbaca. Pastikan lembar Database Taruna memiliki kolom berjudul "Email" yang terisi, lalu klik "Muat ulang dari Sheet" di Bank soal atau tunggu 10 menit.'));
    if (info.tanpaEmail.length) {
      const d = el('details', {}, [el('summary', { class: 'kecil' }, 'Lihat ' + info.tanpaEmail.length + ' taruna tanpa email (tidak akan dikirimi)')]);
      d.appendChild(el('div', { class: 'kecil', style: 'max-height:160px;overflow:auto' }, info.tanpaEmail.map(t => el('div', {}, t.nit + ' · ' + t.nama + (t.kelas ? ' · ' + t.kelas : '')))));
      f.appendChild(d);
    }
    const ulang = el('input', { type: 'checkbox' });
    const lewati = el('input', { type: 'checkbox', checked: 'checked' });
    const token = el('input', { type: 'checkbox' });
    const lokasi = el('input', { type: 'text', value: info.sesi.lokasi || '', maxlength: '200', placeholder: 'Contoh: Laboratorium Komputer Gedung B Lantai 2' });
    f.appendChild(el('label', { class: 'isian' }, [el('span', {}, 'Lokasi tes (wajib)'), lokasi]));
    if (!s.mulai) f.appendChild(el('p', { class: 'redup kecil' }, 'Jadwal mulai sesi belum diisi, sehingga email tidak memuat jam hadir. Isi jadwal lewat tombol Ubah bila diperlukan.'));
    f.appendChild(el('label', { class: 'centang' }, [lewati, ' Lewati taruna yang sudah masuk ke sesi']));
    f.appendChild(el('label', { class: 'centang' }, [ulang, ' Kirim ulang juga kepada taruna yang sudah pernah diundang']));
    f.appendChild(el('label', { class: 'centang' }, [token, ' Cantumkan token sesi di email (bila tidak dicentang, token dibacakan pengawas saat tes)']));
    const contoh = el('details', {}, [el('summary', { class: 'kecil' }, 'Contoh isi email: ' + info.contoh.subjek)]);
    const bingkai = el('iframe', { sandbox: '', style: 'width:100%;height:320px;border:1px solid #ddd;border-radius:6px;background:#fff' });
    bingkai.srcdoc = info.contoh.html;
    lokasi.addEventListener('change', async () => {
      try { const x = await api('infoUndangan', { kodeSesi: s.kode, lokasi: lokasi.value.trim(), url: new URL('index.html', location.href).href }, false); bingkai.srcdoc = x.contoh.html; } catch (e) { /* contoh tetap */ }
    });
    contoh.appendChild(bingkai);
    f.appendChild(contoh);
    f.appendChild(el('p', { class: 'redup kecil' }, 'Dikirim dari ' + (info.pengirim || 'akun pemilik Apps Script') + '. Setiap pengiriman dicatat di lembar "Undangan" pada Google Sheet.'));
    const ok = await Dialog.tampil({ judul: 'Kirim undangan: ' + s.nama, isi: f, kelas: 'lebar',
      tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Kirim undangan', kelas: 'utama', nilai: true }] });
    if (!ok) return;
    if (!lokasi.value.trim()) { await Dialog.pesan('Lokasi tes belum diisi', '<p>Tuliskan lokasi tes agar tercantum di email undangan.</p>'); return kirimUndangan(s); }
    if (token.checked && !(await Dialog.tanya('Cantumkan token?', '<p>Taruna dapat masuk sebelum tiba di ruang tes bila token tercantum di email. Lanjutkan?</p>', 'Ya, cantumkan'))) return;
    const muatan = {
      kodeSesi: s.kode, url: new URL('index.html', location.href).href, instansi: KONFIG.INSTANSI,
      lokasi: lokasi.value.trim(), sertakanToken: token.checked, ulang: ulang.checked, hanyaBelumMasuk: lewati.checked, mulaiKirim: Date.now(),
    };
    let terkirim = 0, tertunda = 0, habis = false, galat = null;
    const daftarGagal = [];
    try {
      for (let putaran = 0; putaran < 100; putaran++) {
        const r = await api('kirimUndangan', muatan, 'Mengirim undangan… ' + terkirim + ' terkirim');
        terkirim += r.terkirim; daftarGagal.push.apply(daftarGagal, r.gagal);
        if (r.habisKuota) { habis = true; tertunda = r.tertunda; break; }
        if (!r.sisa || (!r.terkirim && !r.gagal.length)) break;
      }
    } catch (e) { galat = e; }
    const isi = el('div', {}, [el('p', {}, terkirim + ' undangan terkirim.')]);
    if (habis) isi.appendChild(el('p', { class: 'merah' }, 'Kuota email harian Google habis. ' + tertunda + ' taruna belum dikirimi. Klik "Kirim undangan" lagi besok; taruna yang sudah diundang tidak akan dikirimi dua kali.'));
    if (daftarGagal.length) {
      isi.appendChild(el('p', { class: 'merah' }, daftarGagal.length + ' email gagal dikirim (periksa alamatnya di Database Taruna):'));
      isi.appendChild(el('div', { class: 'kecil', style: 'max-height:160px;overflow:auto' }, daftarGagal.map(g => el('div', {}, g.nit + ' · ' + g.nama + ' · ' + g.email + ' · ' + g.alasan))));
    }
    if (galat) isi.appendChild(el('p', { class: 'merah' }, 'Pengiriman berhenti: ' + galat.message));
    Dialog.tampil({ judul: 'Hasil pengiriman undangan', isi: isi });
  }

  const NAMA_AWAS = { standar: 'Layar penuh + deteksi pindah tab', layar: 'Wajib berbagi layar', seb: 'Wajib Safe Exam Browser' };
  function teksSasaran(s) {
    if (s.daftarNit && s.daftarNit.length) return s.daftarNit.length + ' taruna terpilih (NIT)';
    return (s.tingkat.length ? 'Tingkat ' + s.tingkat.join(', ') : 'semua tingkat') + (s.prodi && s.prodi.length ? ' · ' + s.prodi.join(', ') : '');
  }

  async function ubahAktif(s) {
    if (s.aktif && !(await Dialog.tanya('Tutup sesi?', '<p>Taruna yang sedang mengerjakan tidak dapat melanjutkan setelah sesi ditutup.</p>', 'Tutup sesi', 'Batal', true))) return;
    try {
      await api('simpanSesi', { sesi: Object.assign({}, s, { aktif: !s.aktif, mulai: s.mulai ? new Date(s.mulai).toISOString() : '', selesai: s.selesai ? new Date(s.selesai).toISOString() : '' }) }, 'Menyimpan…');
      await muatData();
      vSesi();
    } catch (e) { gagal(e); }
  }

  function keLokal(ms) {
    if (!ms) return '';
    const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  }

  async function formSesi(s) {
    s = s || { nama: '', token: '', baterai: [], tingkat: [], prodi: [], aktif: true, tujuan: '', daftarNit: [], pengawasan: 'standar', detikCuplikan: 15, pratinjau: false };
    const f = el('form', { autocomplete: 'off' });
    const nama = el('input', { type: 'text', value: s.nama, placeholder: 'Contoh: Asesmen Rutin 2026 — Tingkat 2' });
    const saran = el('datalist', { id: 'saran-tujuan' }, A.data.jenisAsesmen.filter(j => j !== 'Lainnya').map(j => el('option', { value: j })));
    const tujuan = el('input', { type: 'text', list: 'saran-tujuan', maxlength: '150', value: s.tujuan || s.jenis || '',
      placeholder: 'Contoh: Pemetaan potensi kepemimpinan calon Komandan Batalyon 2027' });
    f.appendChild(el('label', { class: 'isian' }, [el('span', {}, 'Tujuan asesmen'), tujuan, saran]));
    const token = el('input', { type: 'text', class: 'isian-besar', value: s.token, placeholder: 'Kosongkan = dibuat otomatis', maxlength: '10' });
    const mulai = el('input', { type: 'datetime-local', value: keLokal(s.mulai) });
    const selesai = el('input', { type: 'datetime-local', value: keLokal(s.selesai) });
    f.appendChild(el('label', { class: 'isian' }, [el('span', {}, 'Nama sesi'), nama]));
    const pilih = el('div', { class: 'pilih-tes' });
    A.data.kategori.forEach(kat => {
      const tes = A.data.tes.filter(t => t.kategori === kat);
      if (!tes.length) return;
      pilih.appendChild(el('div', { class: 'tebal kecil', style: 'margin-top:.4rem' }, kat));
      tes.forEach(t => {
        const dipakai = s.baterai.indexOf(t.kode) >= 0;
        const bisa = t.siap || dipakai;
        const alasan = !t.aktif ? 'Nonaktif di lembar Tes' : t.subtes.map(x => x.peringatan.join(', ')).filter(Boolean).join('; ');
        pilih.appendChild(el('label', { class: bisa ? '' : 'mati' }, [
          el('input', { type: 'checkbox', value: t.kode, checked: dipakai ? 'checked' : null, disabled: bisa ? null : 'disabled' }),
          el('div', {}, [
            el('div', { class: 'tebal' }, t.nama),
            el('div', { class: 'redup kecil' }, t.subtes.length + ' subtes · ' + formatMenit(t.subtes.reduce((a, x) => a + (x.durasi || 0), 0)) + (bisa ? '' : ' · Belum siap: ' + alasan)),
          ]),
        ]));
      });
    });
    f.appendChild(el('div', { class: 'isian' }, [el('span', { class: 'tebal kecil' }, 'Tes yang dikerjakan (berurutan sesuai pilihan di bawah)'), pilih]));
    f.appendChild(el('div', { class: 'dua-kolom' }, [
      el('label', { class: 'isian' }, [el('span', {}, 'Dibuka mulai'), mulai]),
      el('label', { class: 'isian' }, [el('span', {}, 'Ditutup pada'), selesai]),
    ]));
    const cek = (judul, nilai, terpilih) => {
      const w = el('div', { class: 'kelompok-cek' });
      nilai.forEach(n => w.appendChild(el('label', {}, [el('input', { type: 'checkbox', value: n, checked: terpilih.indexOf(n) >= 0 ? 'checked' : null }), judul === 'tingkat' ? 'Tingkat ' + n : n])));
      return w;
    };
    const cT = cek('tingkat', A.data.db.tingkat, s.tingkat);
    f.appendChild(el('div', { class: 'isian' }, [el('span', { class: 'tebal kecil' }, 'Sasaran tingkat (kosong = semua)'), cT]));
    const daftar = el('textarea', { rows: '3', placeholder: 'Opsional, untuk seleksi pengurus: tempel NIT kandidat, pisahkan dengan koma/baris baru. Bila diisi, hanya NIT ini yang boleh masuk (sasaran tingkat diabaikan).' }, (s.daftarNit || []).join(', '));
    const jmlNit = el('span', { class: 'redup kecil' });
    const hitungNit = () => { const n = daftar.value.split(/[\s,;]+/).filter(Boolean).length; jmlNit.textContent = n ? n + ' NIT' : ''; };
    daftar.addEventListener('input', hitungNit); hitungNit();
    f.appendChild(el('label', { class: 'isian' }, [el('span', {}, ['Daftar NIT peserta ', jmlNit]), daftar]));
    const awas = el('select', {}, Object.keys(NAMA_AWAS).map(k => el('option', { value: k, selected: k === s.pengawasan ? 'selected' : null }, NAMA_AWAS[k])));
    const detik = el('input', { type: 'number', min: '5', max: '120', value: String(s.detikCuplikan || 15) });
    const ketAwas = el('p', { class: 'redup kecil', style: 'margin:-.4rem 0 1rem' });
    const perbaruiAwas = () => {
      detik.closest('label').classList.toggle('tersembunyi', awas.value !== 'layar');
      ketAwas.textContent = {
        standar: 'Tes berjalan dalam layar penuh; pindah tab, keluar layar penuh, dan jendela lain yang menutupi tes dicatat beserta waktunya.',
        layar: 'Taruna wajib membagikan SELURUH layar (hanya laptop/PC dengan Chrome/Edge). Cuplikan layar tampil di Pemantauan → Layar. Tetap tidak mampu memblokir aplikasi lain: gunakan bersama pengawasan kamera Zoom.',
        seb: 'Taruna wajib membuka tes melalui aplikasi Safe Exam Browser (Windows/macOS/iPad) yang mengunci layar: aplikasi & tab lain tidak bisa dibuka. Bagikan berkas .seb kepada taruna (lihat panduan).',
      }[awas.value];
    };
    f.appendChild(el('div', { class: 'dua-kolom' }, [
      el('label', { class: 'isian' }, [el('span', {}, 'Pengawasan'), awas]),
      el('label', { class: 'isian' }, [el('span', {}, 'Cuplikan layar tiap (detik)'), detik]),
    ]));
    f.appendChild(ketAwas);
    awas.addEventListener('change', perbaruiAwas);
    setTimeout(perbaruiAwas, 0);
    f.appendChild(el('label', { class: 'isian' }, [el('span', {}, 'Token sesi'), token]));
    const pratinjau = el('input', { type: 'checkbox', checked: s.pratinjau ? 'checked' : null });
    f.appendChild(el('label', { class: 'baris', style: 'gap:.6rem;align-items:flex-start;margin-bottom:1rem' }, [pratinjau, el('div', {}, [
      el('div', { class: 'tebal' }, 'Mode pratinjau (untuk psikolog/admin mengecek soal)'),
      el('div', { class: 'redup kecil' }, 'Waktu tidak dibatasi, soal boleh dikosongkan, subtes & hafalan boleh dilewati, Kraepelin/Pauli dapat dihentikan. ' +
        'Masuk dengan NIT berawalan UJI (mis. UJI01) agar tidak tercampur dengan data taruna. Jangan dipakai untuk tes taruna sungguhan.'),
    ])]));
    const urutan = s.baterai.slice();
    $$('input[type=checkbox]', pilih).forEach(c => c.addEventListener('change', () => {
      const i = urutan.indexOf(c.value);
      if (c.checked && i < 0) urutan.push(c.value);
      if (!c.checked && i >= 0) urutan.splice(i, 1);
    }));
    const ok = await Dialog.tampil({ judul: s.kode ? 'Ubah sesi' : 'Sesi baru', isi: f, kelas: 'lebar',
      tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Simpan', kelas: 'utama', nilai: true }] });
    if (!ok) return;
    if (!tujuan.value.trim()) { await Dialog.pesan('Tujuan asesmen belum diisi', '<p>Tuliskan tujuan asesmen sesi ini, misalnya asesmen rutin tahunan atau seleksi pengurus tertentu.</p>'); return formSesi(Object.assign({}, s, { nama: nama.value })); }
    try {
      const r = await api('simpanSesi', { sesi: {
        kode: s.kode, nama: nama.value, token: token.value, baterai: urutan, aktif: s.aktif !== false,
        mulai: mulai.value ? new Date(mulai.value).toISOString() : '', selesai: selesai.value ? new Date(selesai.value).toISOString() : '',
        tingkat: $$('input:checked', cT).map(x => x.value), prodi: [],
        tujuan: tujuan.value.trim(), daftarNit: daftar.value, pengawasan: awas.value, detikCuplikan: Number(detik.value) || 15,
        pratinjau: pratinjau.checked,
      } }, 'Menyimpan…');
      toast('Sesi tersimpan. Token: ' + r.token, 'ok');
      A.pilihSesi = r.kode;
      await muatData();
      vSesi();
    } catch (e) { await gagal(e); }
  }

  // ================= PEMANTAUAN =================
  function vPantau() {
    const v = $('#v-pantau');
    v.innerHTML = '';
    v.appendChild(el('div', { class: 'judul-bagian' }, [el('h2', {}, 'Pemantauan')]));
    if (!A.data.sesi.length) return v.appendChild(kosong('Belum ada sesi.'));
    const otomatis = el('input', { type: 'checkbox', checked: 'checked' });
    $('.judul-bagian', v).appendChild(el('div', { class: 'kanan' }, [
      pilihanSesi(muatPantau),
      el('label', { class: 'baris kecil' }, [otomatis, 'Segarkan tiap 20 detik']),
      el('button', { class: 'tombol garis', onclick: () => muatPantau() }, 'Segarkan'),
    ]));
    const tab = el('div', { class: 'tab-kecil' }, [
      el('button', { class: A.modePantau !== 'layar' ? 'aktif' : '', onclick: () => { A.modePantau = 'tabel'; vPantau(); } }, 'Daftar peserta'),
      el('button', { class: A.modePantau === 'layar' ? 'aktif' : '', onclick: () => { A.modePantau = 'layar'; vPantau(); } }, 'Layar peserta'),
    ]);
    v.appendChild(tab);
    v.appendChild(el('div', { id: 'p-isi' }));
    const muat = A.modePantau === 'layar' ? muatLayar : muatPantau;
    const sesi = A.data.sesi.find(x => x.kode === A.pilihSesi) || {};
    const jeda = A.modePantau === 'layar' ? Math.max(10, sesi.detikCuplikan || 15) * 1000 : 20000;
    $('label.baris.kecil', v).lastChild.textContent = 'Segarkan tiap ' + jeda / 1000 + ' detik';
    otomatis.addEventListener('change', () => { clearInterval(A.pantauTik); if (otomatis.checked) A.pantauTik = setInterval(() => muat(true), jeda); });
    A.pantauTik = setInterval(() => muat(true), jeda);
    muat();
  }

  // Kisi cuplikan layar (mode pengawasan "layar").
  async function muatLayar(diam) {
    let d;
    try { d = await api('layarSesi', { kodeSesi: A.pilihSesi, hal: A.halLayar || 0, per: 24 }, diam ? false : 'Memuat layar…'); } catch (e) { if (!diam) gagal(e); return; }
    const w = $('#p-isi');
    if (!w || A.modePantau !== 'layar') return;
    w.innerHTML = '';
    if (d.pengawasan !== 'layar') w.appendChild(el('div', { class: 'kartu kecil', style: 'border-left:4px solid var(--kuning)' }, 'Sesi ini tidak mewajibkan berbagi layar (pengawasan: ' + (NAMA_AWAS[d.pengawasan] || d.pengawasan) + '). Ubah sesi → Pengawasan → "Wajib berbagi layar" untuk memakai tampilan ini.'));
    const hal = Math.ceil(d.total / d.per);
    w.appendChild(el('div', { class: 'baris antara', style: 'margin:.6rem 0' }, [
      el('span', { class: 'redup kecil' }, d.total + ' peserta sedang mengerjakan · diperbarui ' + new Date(d.waktu).toLocaleTimeString('id-ID')),
      hal > 1 ? el('div', { class: 'baris' }, Array.from({ length: hal }, (_, i) => el('button', { class: 'tombol kecil ' + (i === d.hal ? 'utama' : 'garis'), onclick: () => { A.halLayar = i; muatLayar(); } }, String(i + 1)))) : null,
    ]));
    const kisi = el('div', { class: 'kisi-layar' });
    d.peserta.forEach(x => {
      const usang = !x.waktuGambar || d.waktu - x.waktuGambar > d.detik * 3000;
      const masalah = d.pengawasan !== 'layar' ? '' : x.berbagi === false ? 'Berbagi layar BERHENTI' : !x.gambar ? 'Belum berbagi layar' : usang ? 'Cuplikan tertunda' : '';
      kisi.appendChild(el('div', { class: 'ubin-layar' + (masalah ? ' bermasalah' : ''), onclick: () => detailLayar(x) }, [
        x.gambar ? el('img', { src: x.gambar, alt: 'Layar ' + x.nama }) : el('div', { class: 'kosong-layar' }, masalah || (d.pengawasan !== 'layar' ? 'Berbagi layar tidak diwajibkan di sesi ini' : 'Tidak ada gambar')),
        el('div', { class: 'ket-layar' }, [
          el('div', { class: 'baris antara' }, [el('b', {}, x.nama), x.pelanggaran ? el('span', { class: 'lencana merah' }, x.pelanggaran + '×') : null]),
          el('div', { class: 'kecil' }, (x.subtes || 'jeda') + ' · ' + (x.waktuGambar ? Math.round((d.waktu - x.waktuGambar) / 1000) + ' dtk lalu' : '-')),
          masalah ? el('div', { class: 'kecil merah' }, masalah) : null,
        ]),
      ]));
    });
    if (!d.peserta.length) kisi.appendChild(kosong('Belum ada peserta yang sedang mengerjakan.'));
    w.appendChild(kisi);
  }

  async function detailLayar(x) {
    let d;
    try { d = await api('layarPeserta', { kodeSesi: A.pilihSesi, nit: x.nit }, 'Memuat…'); } catch (e) { return gagal(e); }
    const isi = el('div', {}, [
      d.gambar ? el('img', { src: d.gambar, alt: '', style: 'width:100%;border:1px solid var(--garis);border-radius:8px' }) : el('p', { class: 'redup' }, 'Belum ada cuplikan.'),
      el('p', { class: 'redup kecil' }, d.waktu ? 'Cuplikan ' + new Date(d.waktu).toLocaleTimeString('id-ID') : ''),
      tabelLog(d.log),
    ]);
    Dialog.tampil({ judul: d.nama + ' (' + d.nit + ')', isi: isi, kelas: 'lebar' });
  }

  const NAMA_KEJADIAN = { 'masuk': 'Masuk', 'pindah-tab': 'Pindah tab/aplikasi', 'keluar-layar-penuh': 'Keluar layar penuh', 'fokus-hilang': 'Jendela lain di atas tes',
    'berbagi-mulai': 'Mulai berbagi layar', 'berbagi-berhenti': 'Berbagi layar dihentikan', 'berbagi-ditolak': 'Menolak berbagi layar', 'berbagi-selesai': 'Selesai berbagi layar',
    'layar-tak-terverifikasi': 'Jenis layar tak terverifikasi' };
  function tabelLog(log) {
    const tb = el('table', { class: 'tabel kecil', style: 'margin-top:.6rem' });
    tb.appendChild(el('tr', {}, ['Waktu', 'Kejadian', 'Keterangan'].map(h => el('th', {}, h))));
    (log || []).forEach(e => tb.appendChild(el('tr', { class: /masuk|mulai|selesai/.test(e.j) ? '' : 'baris-peringatan' }, [
      el('td', {}, new Date(e.w).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })),
      el('td', {}, NAMA_KEJADIAN[e.j] || e.j), el('td', { class: 'redup' }, e.k || ''),
    ])));
    if (!log || !log.length) tb.appendChild(el('tr', {}, el('td', { colspan: 3, class: 'redup' }, 'Tidak ada catatan kejadian.')));
    return el('div', { class: 'gulir-x' }, [el('div', { class: 'tebal kecil', style: 'margin-top:.8rem' }, 'Catatan pengawasan'), tb]);
  }

  async function muatPantau(diam) {
    let d;
    try { d = await api('pantau', { kodeSesi: A.pilihSesi }, diam ? false : 'Memuat peserta…'); } catch (e) { if (!diam) gagal(e); return; }
    const w = $('#p-isi');
    if (!w) return;
    w.innerHTML = '';
    const p = d.peserta;
    const jalan = p.filter(x => x.status !== 'Selesai' && x.subtes).length;
    const angka = (n, l) => el('div', { class: 'kotak' }, [el('div', { class: 'angka' }, String(n)), el('div', { class: 'label' }, l)]);
    w.appendChild(el('div', { class: 'ringkas' }, [
      angka(p.length, 'Sudah masuk'), angka(jalan, 'Sedang mengerjakan'), angka(p.filter(x => x.status === 'Selesai').length, 'Selesai'),
      angka(d.belumMasuk.length, 'Belum masuk (sasaran)'), angka(p.filter(x => x.pelanggaran > 0).length, 'Ada pelanggaran'),
    ]));
    w.appendChild(el('p', { class: 'redup kecil' }, 'Diperbarui ' + new Date(d.waktu).toLocaleTimeString('id-ID') + ' · Token: ' + d.sesi.token));
    const tb = el('table', { class: 'tabel' });
    tb.appendChild(el('tr', {}, ['Nama', 'Prodi', 'Progres', 'Sedang dikerjakan', 'Pelanggaran', 'Aktif terakhir', ''].map(h => el('th', {}, h))));
    const sesiIni = A.data.sesi.find(x => x.kode === A.pilihSesi) || {};
    p.forEach(x => {
      const titik = el('div', { class: 'titik-progres', title: x.selesai + ' dari ' + x.total + ' subtes' });
      x.progres.forEach(g => titik.appendChild(el('i', { class: g.status })));
      const diam = x.terakhir ? Math.round((d.waktu - x.terakhir) / 60000) : null;
      tb.appendChild(el('tr', {}, [
        el('td', {}, [el('div', { class: 'tebal' }, x.nama), el('div', { class: 'redup kecil' }, x.nit + (x.kelas ? ' · ' + x.kelas : ''))]),
        el('td', { class: 'kecil' }, x.prodi + (x.tingkat ? ' · T' + x.tingkat : '')),
        el('td', {}, [titik, el('div', { class: 'redup kecil' }, x.selesai + '/' + x.total)]),
        el('td', { class: 'kecil' }, x.status === 'Selesai' ? el('span', { class: 'lencana hijau' }, 'Selesai') : x.subtes ? [x.subtes, el('div', { class: 'redup' }, 'sisa ' + formatDurasi(x.sisaMs / 1000))] : el('span', { class: 'redup' }, 'Belum mulai / jeda')),
        el('td', {}, [x.pelanggaran ? el('span', { class: 'lencana merah', style: 'cursor:pointer', onclick: () => detailLayar(x) }, x.pelanggaran + '×') : el('span', { class: 'redup' }, '0'),
          sesiIni.pengawasan === 'layar' && x.status !== 'Selesai' ? el('div', { class: 'kecil ' + (x.berbagi ? 'hijau' : 'merah') }, x.berbagi ? 'layar terbagi' : x.berbagi === false ? 'layar BERHENTI' : 'belum berbagi') : null,
          x.kejadian && !/masuk|mulai|selesai/.test(x.kejadian.j) ? el('div', { class: 'redup kecil' }, (NAMA_KEJADIAN[x.kejadian.j] || x.kejadian.j) + ' ' + new Date(x.kejadian.w).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })) : null]),
        el('td', { class: 'kecil' }, diam === null ? '-' : diam < 1 ? 'baru saja' : diam + ' mnt lalu'),
        el('td', {}, el('div', { class: 'baris', style: 'flex-wrap:nowrap' }, [
          el('button', { class: 'tombol kecil garis', title: 'Izinkan masuk dari perangkat lain', onclick: () => bukaKunci(x) }, 'Buka kunci'),
          isAdmin() ? el('button', { class: 'tombol kecil garis', onclick: () => resetSubtes(x, d.subtes) }, 'Ulang subtes') : null,
        ])),
      ]));
    });
    if (!p.length) tb.appendChild(el('tr', {}, el('td', { colspan: 7, class: 'redup tengah' }, 'Belum ada taruna yang masuk.')));
    w.appendChild(el('div', { class: 'gulir-x' }, tb));
    if (d.belumMasuk.length) {
      const det = el('details', { style: 'margin-top:1rem' }, el('summary', { class: 'tebal' }, 'Taruna sasaran yang belum masuk (' + d.belumMasuk.length + ')'));
      const t2 = el('table', { class: 'tabel' });
      t2.appendChild(el('tr', {}, ['NIT', 'Nama', 'Prodi', 'Kelas'].map(h => el('th', {}, h))));
      d.belumMasuk.forEach(x => t2.appendChild(el('tr', {}, [x.nit, x.nama, x.prodi, x.kelas || '-'].map(c => el('td', {}, c)))));
      det.appendChild(el('div', { class: 'gulir-x', style: 'margin-top:.5rem' }, t2));
      w.appendChild(det);
    }
  }

  async function bukaKunci(x) {
    if (!(await Dialog.tanya('Buka kunci perangkat?', '<p><b>' + esc(x.nama) + '</b> dapat masuk dari perangkat lain. Login di perangkat lama otomatis tidak berlaku. Waktu subtes yang sedang berjalan tetap berjalan.</p>', 'Buka kunci'))) return;
    try { await api('bukaKunci', { kodeSesi: A.pilihSesi, nit: x.nit }, 'Memproses…'); toast('Kunci dibuka.', 'ok'); muatPantau(true); } catch (e) { gagal(e); }
  }

  async function resetSubtes(x, subtes) {
    const s = el('select');
    subtes.forEach((u, i) => {
      const st = (x.progres[i] || {}).status;
      if (st !== 'belum') s.appendChild(el('option', { value: u.kode }, u.namaTes + ' — ' + u.nama + ' (' + st + ')'));
    });
    if (!s.options.length) return Dialog.pesan('Ulang subtes', '<p>Peserta ini belum memulai subtes apa pun.</p>');
    const isi = el('div', {}, [el('p', {}, 'Jawaban dan skor subtes terpilih untuk ' + x.nama + ' akan dihapus, dan subtes dapat dikerjakan ulang dari awal. Gunakan hanya untuk gangguan teknis.'), s]);
    if (!(await Dialog.tampil({ judul: 'Ulang subtes', isi: isi, tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Hapus & ulang', kelas: 'bahaya', nilai: true }] }))) return;
    try { await api('resetSubtes', { kodeSesi: A.pilihSesi, nit: x.nit, kodeSubtes: s.value }, 'Memproses…'); toast('Subtes dapat dikerjakan ulang.', 'ok'); muatPantau(true); } catch (e) { gagal(e); }
  }

  // ================= HASIL =================
  function vHasil() {
    const v = $('#v-hasil');
    v.innerHTML = '';
    v.appendChild(el('div', { class: 'judul-bagian' }, [el('h2', {}, 'Hasil')]));
    if (!A.data.sesi.length) return v.appendChild(kosong('Belum ada sesi.'));
    $('.judul-bagian', v).appendChild(el('div', { class: 'kanan' }, [
      pilihanSesi(muatHasil),
      el('button', { class: 'tombol garis', onclick: unduhCsv }, 'Unduh CSV'),
      el('button', { class: 'tombol garis', onclick: eksporSheet }, 'Ekspor ke Google Sheet'),
      isAdmin() ? el('button', { class: 'tombol garis', onclick: hitungUlang }, 'Hitung ulang') : null,
    ]));
    const rinci = el('input', { type: 'checkbox', checked: A.hasilRinci ? 'checked' : null });
    rinci.addEventListener('change', () => { A.hasilRinci = rinci.checked; gambarHasil(); });
    v.appendChild(el('div', { class: 'baris antara', style: 'gap:1rem;flex-wrap:wrap' }, [
      el('p', { class: 'redup kecil', style: 'margin:0' }, 'Tiap kolom berisi ringkasan tafsiran tes: IQ dan kategorinya, tipe kepribadian/kepemimpinan, atau skala yang menonjol. Klik baris untuk membuka detail skor per subtes dan skala.'),
      el('label', { class: 'kecil', style: 'white-space:nowrap' }, [rinci, ' Tampilkan skor per skala']),
    ]));
    v.appendChild(el('div', { id: 'h-isi' }));
    muatHasil();
  }

  async function muatHasil() {
    try { A.hasil = await api('hasilSesi', { kodeSesi: A.pilihSesi }, 'Memuat hasil…'); } catch (e) { return gagal(e); }
    gambarHasil();
  }

  function gambarHasil() {
    const h = A.hasil, w = $('#h-isi');
    if (!h || !w) return;
    w.innerHTML = '';
    if (!h.baris.length) return w.appendChild(kosong('Belum ada peserta pada sesi ini.'));
    if (!A.hasilRinci) {
      const tes = h.tes || [];
      const tb = el('table', { class: 'tabel tabel-ringkas' });
      tb.appendChild(el('tr', {}, [el('th', {}, 'Nama'), el('th', {}, 'Prodi'), el('th', {}, 'Status'), el('th', { class: 'angka' }, 'Plg.')]
        .concat(tes.map(t => el('th', { title: t.nama + ' (' + t.kategori + ')' }, t.kode)))));
      h.baris.forEach(r => {
        tb.appendChild(el('tr', { class: 'klik', onclick: () => profil(r.nit) }, [
          el('td', {}, [el('div', { class: 'tebal' }, r.nama), el('div', { class: 'redup kecil' }, r.nit)]),
          el('td', { class: 'kecil' }, r.prodi),
          el('td', {}, el('span', { class: 'lencana ' + (r.status === 'Selesai' ? 'hijau' : 'kuning') }, r.status)),
          el('td', { class: 'angka' }, r.pelanggaran ? el('span', { class: 'lencana merah' }, String(r.pelanggaran)) : '0'),
        ].concat(tes.map(t => {
          const x = (r.ringkas || {})[t.kode];
          return el('td', { class: 'kecil' + (x && x.tanda ? ' tanda-' + x.tanda : '') }, x ? x.teks : el('span', { class: 'redup' }, '–'));
        }))));
      });
      return w.appendChild(el('div', { class: 'gulir-x' }, tb));
    }
    const tb = el('table', { class: 'tabel' });
    const grup = [];
    h.kolom.forEach(k => { const g = grup[grup.length - 1]; if (g && g.tes === k.tes) g.n++; else grup.push({ tes: k.tes, nama: k.namaTes, n: 1 }); });
    tb.appendChild(el('tr', {}, [el('th', { rowspan: 2 }, 'Nama'), el('th', { rowspan: 2 }, 'Prodi'), el('th', { rowspan: 2 }, 'Status'), el('th', { rowspan: 2, class: 'angka' }, 'Plg.')]
      .concat(grup.map(g => el('th', { colspan: g.n, style: 'text-align:center;border-left:2px solid var(--garis)' }, g.nama)))));
    tb.appendChild(el('tr', {}, h.kolom.map((k, i) => el('th', { class: 'angka', style: (i === 0 || h.kolom[i - 1].tes !== k.tes) ? 'border-left:2px solid var(--garis)' : '' }, k.skala))));
    h.baris.forEach(r => {
      tb.appendChild(el('tr', { class: 'klik', onclick: () => profil(r.nit) }, [
        el('td', {}, [el('div', { class: 'tebal' }, r.nama), el('div', { class: 'redup kecil' }, r.nit)]),
        el('td', { class: 'kecil' }, r.prodi),
        el('td', {}, el('span', { class: 'lencana ' + (r.status === 'Selesai' ? 'hijau' : 'kuning') }, r.status)),
        el('td', { class: 'angka' }, r.pelanggaran ? el('span', { class: 'lencana merah' }, String(r.pelanggaran)) : '0'),
      ].concat(h.kolom.map((k, i) => {
        const x = r.nilai[k.kunci];
        const teks = x ? (x.n !== '' && x.n !== undefined ? String(x.n) : String(x.m)) : '–';
        return el('td', { class: 'angka', title: x ? 'Mentah: ' + x.m + (x.k ? ' · ' + x.k : '') : '', style: (i === 0 || h.kolom[i - 1].tes !== k.tes) ? 'border-left:2px solid var(--garis)' : '' }, teks);
      }))));
    });
    w.appendChild(el('div', { class: 'gulir-x' }, tb));
  }

  function unduhCsv() {
    const h = A.hasil;
    if (!h) return;
    const q = s => '"' + String(s === undefined || s === null ? '' : s).replace(/"/g, '""') + '"';
    const kepala = ['NIT', 'Nama', 'Prodi', 'Tingkat', 'Kelas', 'Status', 'Pelanggaran'];
    (h.tes || []).forEach(t => kepala.push(t.nama + ' - ringkasan'));
    h.kolom.forEach(k => { kepala.push(k.namaTes + ' - ' + k.skala + ' (mentah)', k.namaTes + ' - ' + k.skala + ' (nilai)', k.namaTes + ' - ' + k.skala + ' (kategori)'); });
    const baris = [kepala.map(q).join(';')];
    h.baris.forEach(r => {
      const b = [r.nit, r.nama, r.prodi, r.tingkat, r.kelas, r.status, r.pelanggaran];
      (h.tes || []).forEach(t => b.push(((r.ringkas || {})[t.kode] || {}).teks || ''));
      h.kolom.forEach(k => { const x = r.nilai[k.kunci] || {}; b.push(x.m === undefined ? '' : String(x.m).replace('.', ','), x.n === undefined ? '' : String(x.n).replace('.', ','), x.k || ''); });
      baris.push(b.map(q).join(';'));
    });
    const blob = new Blob(['﻿' + baris.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'hasil-psikotes-' + h.sesi.kode + '.csv' });
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function eksporSheet() {
    try {
      const r = await api('eksporSheet', { kodeSesi: A.pilihSesi }, 'Membuat Google Sheet…');
      Dialog.pesan('Ekspor selesai', '<p>Google Sheet hasil sudah dibuat di Drive akun pemilik skrip.</p><p><a href="' + esc(r.url) + '" target="_blank" rel="noopener">Buka Google Sheet</a></p>');
    } catch (e) { gagal(e); }
  }

  async function hitungUlang() {
    if (!(await Dialog.tanya('Hitung ulang skor?', '<p>Semua skor sesi ini dihitung ulang dari jawaban tersimpan memakai kunci, pemetaan skala, dan norma terbaru di Google Sheet.</p>', 'Hitung ulang'))) return;
    try { const r = await api('hitungUlang', { kodeSesi: A.pilihSesi }, 'Menghitung ulang…'); toast(r.subtesDihitung + ' subtes dihitung ulang.', 'ok'); muatHasil(); } catch (e) { gagal(e); }
  }

  async function profil(nit) {
    let d;
    try { d = await api('detailPeserta', { kodeSesi: A.pilihSesi, nit: nit }, 'Memuat profil…'); } catch (e) { return gagal(e); }
    const p = d.peserta;
    const w = el('div');
    w.appendChild(el('div', { class: 'kop-laporan' }, [el('img', { src: KONFIG.LOGO, alt: '' }), el('div', {}, [
      el('div', { class: 'tebal' }, KONFIG.INSTANSI), el('div', {}, KONFIG.UNIT), el('div', { class: 'kecil' }, 'Laporan Hasil Psikotes — RAHASIA')])]));
    const id = el('dl', { class: 'identitas', style: 'margin-bottom:1rem' });
    [['Nama', p.nama], ['NIT', p.nit], ['Program studi', p.prodi], ['Tingkat / kelas', (p.tingkat || '-') + ' / ' + (p.kelas || '-')],
      ['Jenis kelamin', p.jk || '-'], ['Sesi', d.sesi.nama], ['Tanggal tes', formatWaktu(p.masuk)], ['Pelanggaran tercatat', String(p.pelanggaran)]]
      .forEach(x => { id.appendChild(el('dt', {}, x[0])); id.appendChild(el('dd', {}, x[1])); });
    w.appendChild(id);

    d.tes.forEach(t => {
      const blok = el('div', { class: 'profil-kategori' }, el('h4', {}, t.kategori + ' — ' + t.nama));
      const sk = t.skala;
      if (!sk.length) {
        blok.appendChild(el('p', { class: 'redup' }, t.subtes.every(s => !s.selesai) ? 'Belum dikerjakan.' : 'Belum lengkap (' + t.subtes.filter(s => s.selesai).length + '/' + t.subtes.length + ' subtes).'));
        return w.appendChild(blok);
      }
      const angka = x => (x.nilai !== '' && x.nilai !== undefined && !isNaN(Number(x.nilai)) ? Number(x.nilai) : Number(x.mentah));
      if (t.ringkas && t.ringkas.teks) {
        blok.appendChild(el('div', { class: 'ringkasan-tes' + (t.ringkas.tanda ? ' tanda-' + t.ringkas.tanda : '') }, [el('b', {}, t.ringkas.teks)]
          .concat(t.ringkas.poin.length ? [el('ul', {}, t.ringkas.poin.map(x => el('li', {}, x)))] : [])));
      }
      const kraep = t.subtes.find(s => s.lajur);
      if (kraep && kraep.pauli) {
        const ind = {};
        sk.forEach(x => { ind[x.skala] = x; });
        const m = k => (ind[k] ? ind[k].mentah : '-');
        blok.appendChild(el('div', { class: 'ringkas' }, [['JUMLAH', 'Jumlah jawaban'], ['RATA', 'Rata-rata per garis'], ['SALAH', 'Salah (kolom 13–20)'], ['SIMPANGAN', 'Simpangan antargaris'], ['ARAH', 'Arah grafik']]
          .map(k => el('div', { class: 'kotak' }, [el('div', { class: 'angka' }, String(m(k[0]))),
            el('div', { class: 'label' }, k[1] + (ind[k[0]] && ind[k[0]].kategori ? ' · ' + ind[k[0]].kategori : ''))]))));
        const g = el('div');
        g.innerHTML = Grafik.garis(kraep.lajur, { judul: 'Jumlah jawaban per garis', tren: true, titik2: kraep.salah });
        blok.appendChild(g);
        blok.appendChild(el('p', { class: 'redup kecil' }, 'Satu titik = satu periode antarperintah GARIS. Kesalahan dikoreksi pada kolom 13–20: ' + m('SALAH') + ' salah dari ' + m('DIKOREKSI') + ' jawaban (' + m('PERSEN_SALAH') + '%). Tertinggi ' + m('TERTINGGI') + ', terendah ' + m('TERENDAH') +
          '. Garis yang tidak dibuat taruna: ' + m('GARIS_TERLEWAT') + ' (diganti catatan waktu sistem).'));
      } else if (kraep) {
        const ind = {};
        sk.forEach(x => { ind[x.skala] = x; });
        blok.appendChild(el('div', { class: 'ringkas' }, [['PANKER', 'Kecepatan (rata-rata/lajur)'], ['TIANKER', 'Ketelitian (jumlah salah)'], ['JANKER', 'Keajegan (rentang)'], ['HANKER', 'Ketahanan (arah grafik)']]
          .map(k => el('div', { class: 'kotak' }, [el('div', { class: 'angka' }, String(ind[k[0]] ? ind[k[0]].mentah : '-')),
            el('div', { class: 'label' }, k[1] + (ind[k[0]] && ind[k[0]].kategori ? ' · ' + ind[k[0]].kategori : ''))]))));
        const g = el('div');
        g.innerHTML = Grafik.garis(kraep.lajur, { judul: 'Jumlah jawaban per lajur', tren: true, titik2: kraep.salah });
        blok.appendChild(g);
        blok.appendChild(el('p', { class: 'redup kecil' }, 'Garis biru: jumlah jawaban per lajur. Garis putus-putus: kecenderungan. Titik merah: lajur yang memuat kesalahan. Total jawab ' +
          (ind.TOTAL_JAWAB || {}).mentah + ', salah ' + (ind.TOTAL_SALAH || {}).mentah + ' (' + (ind.PERSEN_BENAR || {}).mentah + '% benar).'));
      } else if (sk.some(x => /^C_/.test(x.skala))) {
        const dims = sk.filter(x => /^C_/.test(x.skala)).map(x => x.skala.slice(2));
        const cari = k => (sk.find(x => x.skala === k) || {}).mentah;
        const tb = el('table', { class: 'tabel', style: 'margin-bottom:.8rem' });
        tb.appendChild(el('tr', {}, [el('th', {}, '')].concat(dims.map(x => el('th', { class: 'angka' }, x)))));
        [['M_', 'Paling sesuai'], ['L_', 'Paling tidak sesuai'], ['C_', 'Selisih (M − L)']].forEach(r =>
          tb.appendChild(el('tr', {}, [el('td', { class: 'tebal' }, r[1])].concat(dims.map(x => el('td', { class: 'angka' }, String(cari(r[0] + x))))))));
        blok.appendChild(tb);
        const g = el('div');
        g.innerHTML = Grafik.batang(dims.map(x => ({ label: x, nilai: Number(cari('C_' + x)) || 0 })), { judul: 'Grafik selisih' });
        blok.appendChild(g);
      } else {
        const tampil = sk.filter(x => x.skala !== 'TOTAL');
        const g = el('div');
        const label = x => (x.nama && x.nama !== x.skala ? x.skala + ' ' + x.nama : x.skala);
        g.innerHTML = Grafik.batang(tampil.map(x => ({ label: label(x).slice(0, 26), nilai: angka(x), teks: angka(x) + (x.kategori ? ' ' + x.kategori : '') })), { judul: t.nama, kiri: 190, lebar: 700 });
        blok.appendChild(g);
        const adaTafsir = sk.some(x => x.keterangan);
        const tb = el('table', { class: 'tabel', style: 'margin-top:.6rem' });
        tb.appendChild(el('tr', {}, ['Skala', 'Skor mentah', 'Nilai norma', 'Kategori'].concat(adaTafsir ? ['Tafsiran'] : []).map((h, i) => el('th', { class: i && i < 4 ? 'angka' : '' }, h))));
        sk.forEach(x => tb.appendChild(el('tr', {}, [el('td', { class: x.skala === 'TOTAL' ? 'tebal' : '' }, label(x)), el('td', { class: 'angka' }, String(x.mentah)), el('td', { class: 'angka' }, String(x.nilai === '' ? '–' : x.nilai)), el('td', { class: 'angka' }, x.kategori || '–')]
          .concat(adaTafsir ? [el('td', { class: 'kecil' }, x.keterangan || '')] : []))));
        blok.appendChild(tb);
      }
      const rinci = t.subtes.map(s => s.nama + ': ' + (!s.selesai ? 'belum dikerjakan'
        : (s.lajur ? s.dijawab + ' jawaban pada ' + s.jumlah + (s.pauli ? ' periode garis' : ' lajur') : s.dijawab + ' dari ' + s.jumlah + ' butir dijawab') +
          ', waktu ' + formatDurasi(s.durasiDetik))).join(' · ');
      blok.appendChild(el('p', { class: 'redup kecil', style: 'margin-top:.5rem' }, rinci));
      w.appendChild(blok);
    });
    w.appendChild(el('p', { class: 'redup kecil' }, 'Ringkasan dan tafsiran di atas dihasilkan otomatis dari skor dan norma. Interpretasi dan kesimpulan akhir ditetapkan oleh psikolog yang berwenang.'));
    if (d.log && d.log.length) { const lg = tabelLog(d.log); lg.classList.add('tak-cetak'); w.appendChild(lg); }
    document.body.classList.add('cetak-laporan');
    const r = await Dialog.tampil({ judul: 'Profil hasil — ' + p.nama, isi: w, kelas: 'lebar',
      tombol: [{ teks: 'Riwayat taruna', kelas: 'garis', nilai: 'riwayat' }, { teks: 'Isi psikogram', kelas: 'garis', nilai: 'psiko' }, { teks: 'Cetak / simpan PDF', kelas: 'garis', nilai: 'cetak' }, { teks: 'Tutup', kelas: 'utama', nilai: false }] });
    if (r === 'psiko' || r === 'riwayat') {
      document.body.classList.remove('cetak-laporan');
      return r === 'psiko' ? Psikogram.editor(p.nit, A.pilihSesi) : Psikogram.riwayat(p.nit);
    }
    if (r === 'cetak') {
      // Dialog sudah tertutup: tampilkan ulang khusus untuk dicetak.
      const lapis = el('div', { class: 'lapis-dialog' }, el('div', { class: 'dialog lebar' }, [el('h3', {}, 'Profil hasil — ' + p.nama), w]));
      document.body.appendChild(lapis);
      setTimeout(() => { window.print(); lapis.remove(); document.body.classList.remove('cetak-laporan'); }, 200);
    } else document.body.classList.remove('cetak-laporan');
  }

  // ================= BANK SOAL =================
  // Membuka berkas .zip (tanpa pustaka): mengambil gambar di dalamnya sebagai File.
  async function bukaZip(zip) {
    const buf = new Uint8Array(await zip.arrayBuffer()), dv = new DataView(buf.buffer);
    let e = buf.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error(zip.name + ' bukan berkas zip yang valid.');
    const n = dv.getUint16(e + 10, true);
    let p = dv.getUint32(e + 16, true);
    const hasil = [], tipe = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
    for (let i = 0; i < n; i++) {
      const metode = dv.getUint16(p + 10, true), ukuran = dv.getUint32(p + 20, true);
      const pn = dv.getUint16(p + 28, true), pe = dv.getUint16(p + 30, true), pk = dv.getUint16(p + 32, true), lokal = dv.getUint32(p + 42, true);
      const nama = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + pn)).split('/').pop();
      p += 46 + pn + pe + pk;
      const ext = (nama.split('.').pop() || '').toLowerCase();
      if (!tipe[ext] || /^\./.test(nama)) continue;
      const awal = lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true);
      let data = buf.slice(awal, awal + ukuran);
      if (metode === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (metode !== 0) throw new Error(nama + ': metode kompresi zip tidak didukung.');
      hasil.push(new File([data], nama, { type: tipe[ext] }));
    }
    return hasil;
  }

  async function unggahGambar(daftar) {
    const baca = f => new Promise((ok, gagalBaca) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = gagalBaca; r.readAsDataURL(f); });
    try {
      const isi = [];
      for (const f of daftar) { if (/\.zip$/i.test(f.name)) isi.push(...await bukaZip(f)); else isi.push(f); }
      daftar = isi;
      if (!daftar.length) throw new Error('Tidak ada gambar (png/jpg/gif/webp) di berkas yang dipilih.');
    } catch (e) { return gagal(e); }
    let kelompok = [], ukuran = 0, total = 0;
    const kirim = async () => {
      if (!kelompok.length) return;
      const r = await api('unggahGambar', { berkas: kelompok }, 'Mengunggah gambar ' + (total + 1) + '–' + (total + kelompok.length) + ' dari ' + daftar.length + '…');
      total += r.tersimpan; kelompok = []; ukuran = 0;
    };
    try {
      for (const f of daftar) {
        if (f.size > 4 * 1024 * 1024) throw new Error(f.name + ' lebih dari 4 MB.');
        const data = await baca(f);
        if (kelompok.length >= 25 || ukuran + data.length > 6 * 1024 * 1024) await kirim();
        kelompok.push({ nama: f.name, tipe: f.type || 'image/png', data: data });
        ukuran += data.length;
      }
      await kirim();
      toast(total + ' gambar tersimpan di folder privat.', 'ok');
    } catch (e) { gagal(e); }
  }

  function vBank() {
    const v = $('#v-bank');
    v.innerHTML = '';
    v.appendChild(el('div', { class: 'judul-bagian' }, [el('h2', {}, 'Bank soal'), el('div', { class: 'kanan' }, [
      el('a', { class: 'tombol garis', href: A.data.urlSheet, target: '_blank', rel: 'noopener' }, 'Buka Google Sheet'),
      el('button', { class: 'tombol utama', onclick: async () => { try { await api('bersihkanCache', {}, 'Memuat ulang…'); await muatData(); vBank(); toast('Bank soal dimuat ulang.', 'ok'); } catch (e) { gagal(e); } } }, 'Muat ulang dari Sheet'),
    ])]));
    v.appendChild(el('p', { class: 'redup' }, 'Soal, kunci, dan norma diedit di Google Sheet (lembar Tes, Subtes, Soal, Norma). Setelah mengedit, klik "Muat ulang dari Sheet". Tes hanya bisa dipilih di sesi bila Aktif = Ya dan tidak ada peringatan.'));
    const berkas = el('input', { type: 'file', accept: '.xlsx', class: 'tersembunyi' });
    berkas.addEventListener('change', () => { if (berkas.files[0]) Psikogram.imporBank(berkas.files[0], vBank); berkas.value = ''; });
    v.appendChild(el('div', { class: 'kartu baris antara' }, [
      el('div', {}, [el('b', {}, 'Impor bank soal dari Excel'), el('div', { class: 'redup kecil' }, 'Berkas .xlsx berisi lembar Tes, Subtes, Soal, (Norma) — hasil konverter bahan tes. Tes dengan kode yang sama diganti seluruhnya.')]),
      el('button', { class: 'tombol garis', onclick: () => berkas.click() }, 'Pilih berkas…'), berkas,
    ]));
    const gbr = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp,.zip', multiple: 'multiple', class: 'tersembunyi' });
    gbr.addEventListener('change', () => { const f = Array.from(gbr.files || []); gbr.value = ''; if (f.length) unggahGambar(f); });
    v.appendChild(el('div', { class: 'kartu baris antara' }, [
      el('div', {}, [el('b', {}, 'Unggah gambar soal'), el('div', { class: 'redup kecil' }, 'Pilih banyak gambar sekaligus (mis. SPM-1.png … SPM-60.png) atau satu berkas .zip berisi gambar. Disimpan di folder Drive privat "Psikotes Online - Gambar Soal"; nama yang sama diganti. Di lembar Soal, rujuk dengan file:NAMA.png.')]),
      el('button', { class: 'tombol garis', onclick: () => gbr.click() }, 'Pilih gambar…'), gbr,
    ]));
    A.data.kategori.forEach(kat => {
      const tes = A.data.tes.filter(t => t.kategori === kat);
      if (!tes.length) return;
      v.appendChild(el('h3', { style: 'margin-top:1.4rem' }, kat));
      tes.forEach(t => {
        const k = el('div', { class: 'kartu', style: 'margin-bottom:.8rem' });
        k.appendChild(el('div', { class: 'baris antara' }, [
          el('div', {}, [el('b', {}, t.nama), el('span', { class: 'redup kecil' }, '  ' + t.kode)]),
          el('div', { class: 'baris' }, [
            el('span', { class: 'lencana ' + (t.siap ? 'hijau' : t.aktif ? 'kuning' : 'abu') }, t.siap ? 'Siap dipakai' : t.aktif ? 'Perlu dilengkapi' : 'Nonaktif'),
            el('button', { class: 'tombol kecil garis', title: 'Hapus tes ini dari bank soal', onclick: () => hapusTes(t) }, 'Hapus'),
          ]),
        ]));
        if (t.keterangan) k.appendChild(el('p', { class: 'redup kecil', style: 'margin:.3rem 0 .6rem' }, t.keterangan));
        const tb = el('table', { class: 'tabel' });
        tb.appendChild(el('tr', {}, ['Kode', 'Subtes', 'Jenis', 'Waktu', 'Soal', 'Contoh', 'Catatan'].map(h => el('th', {}, h))));
        t.subtes.forEach(s => tb.appendChild(el('tr', {}, [
          el('td', { class: 'kecil' }, s.kode), el('td', {}, s.nama), el('td', {}, el('span', { class: 'lencana' }, s.jenis)),
          el('td', { class: 'kecil' }, formatMenit(s.durasi)), el('td', { class: 'angka' }, s.jenis === 'KRAEPELIN' || s.jenis === 'PAULI' ? 'otomatis' : String(s.jumlahSoal)),
          el('td', { class: 'angka' }, String(s.jumlahContoh)),
          el('td', { class: 'kecil' }, s.peringatan.length ? el('span', { style: 'color:var(--merah)' }, s.peringatan.join('; ')) : el('span', { style: 'color:var(--hijau)' }, 'OK')),
        ])));
        k.appendChild(el('div', { class: 'gulir-x' }, tb));
        v.appendChild(k);
      });
    });
    const pandu = el('details', { class: 'kartu', style: 'margin-top:1.4rem' }, el('summary', { class: 'tebal' }, 'Panduan format lembar Soal'));
    pandu.appendChild(el('div', { class: 'kecil', style: 'margin-top:.8rem' }));
    pandu.lastChild.innerHTML = `
      <table class="tabel">
        <tr><th>Jenis</th><th>Kolom yang diisi</th><th>Kunci</th><th>Skala</th></tr>
        <tr><td>PG</td><td>Teks, Gambar (opsional), A–E (teks, atau ID/URL gambar Drive)</td><td><code>C</code> · berbobot <code>A=1|C=0.5</code> · pilih dua <code>B,D</code> (+ Pengaturan <code>pilih=2</code>)</td><td>Opsional: subskala</td></tr>
        <tr><td>ISIAN</td><td>Teks, Gambar</td><td><code>150</code> · berbobot <code>bunga=2|tanaman=1</code></td><td>Opsional</td></tr>
        <tr><td>PASANGAN</td><td>Teks (opsional), A, B</td><td>–</td><td><code>A=Ach|B=Def</code></td></tr>
        <tr><td>LIKERT</td><td>Teks; Pengaturan subtes <code>skala=5;label=…|…</code></td><td><code>+</code> atau <code>-</code> (dibalik)</td><td><code>EKS</code></td></tr>
        <tr><td>MOSTLEAST</td><td>A–D</td><td>–</td><td>Skala (paling) <code>A=D|B=I|C=S|D=C</code>, SkalaKurang (bila beda); <code>*</code> = tidak dihitung</td></tr>
        <tr><td>KRAEPELIN</td><td>Tidak perlu soal. Pengaturan <code>lajur=45;baris=60;detik=15;jeda=1.5</code> (jeda = detik masukan dikunci setelah PINDAH)</td><td>otomatis</td><td>PANKER, TIANKER, JANKER, HANKER</td></tr>
        <tr><td>PAULI</td><td>Tidak perlu soal. DurasiDetik (mis. 3600) dan Pengaturan <code>baris=51;kolom=150;interval=180;koreksi=13-20;jeda=1.5</code> (51 angka = 50 penjumlahan per kolom; interval = detik antarperintah GARIS; koreksi = kolom yang diperiksa kesalahannya)</td><td>otomatis</td><td>JUMLAH, RATA, SALAH, DIKOREKSI, PERSEN_SALAH, SIMPANGAN, ARAH, TERTINGGI, TERENDAH, GARIS_TERLEWAT</td></tr>
      </table>
      <p style="margin-top:.8rem">Baris dengan <b>Contoh = Ya</b> tampil sebagai latihan sebelum waktu berjalan (tidak dinilai). Gambar: unggah ke Google Drive, bagikan "Siapa saja yang memiliki link", lalu tempel ID atau link-nya. <b>Jangan</b> menaruh soal di repositori GitHub.</p>
      <p><b>Norma</b>: satu baris per rentang skor: KodeTes, Skala (mis. <code>IST-SE</code>, <code>TOTAL</code>, <code>PANKER</code>), Kelompok (kosong, <code>Tingkat 1</code>, nama prodi, atau <code>Laki-laki</code>/<code>Perempuan</code>), Min, Max, Nilai, Kategori.</p>`;
    v.appendChild(pandu);
  }

  // ================= AKUN =================
  async function hapusTes(t) {
    const ok = await Dialog.tanya('Hapus tes ' + t.nama + '?', '<p>Tes <b>' + esc(t.kode) + '</b> beserta ' + t.subtes.length + ' subtes, semua soal, dan normanya dihapus dari bank soal. ' +
      'Hasil taruna yang sudah tersimpan tidak ikut terhapus.</p><p>Tindakan ini tidak dapat dibatalkan dari dasbor (soal perlu diimpor ulang bila ingin dipakai lagi).</p>', 'Hapus tes', 'Batal', true);
    if (!ok) return;
    try { const r = await api('hapusTes', { kodeTes: t.kode }, 'Menghapus…'); toast('Tes ' + t.kode + ' dihapus (' + r.soal + ' butir).', 'ok'); await muatData(); vBank(); } catch (e) { gagal(e); }
  }

  // ================= AKUN =================
  async function kelolaAkun(wadah) {
    wadah.innerHTML = '';
    let daftar;
    try { daftar = await api('daftarAkun', {}, false); } catch (e) { wadah.appendChild(el('p', { class: 'galat' }, e.message)); return; }
    const tb = el('table', { class: 'tabel' });
    tb.appendChild(el('tr', {}, ['Kode', 'Nama', 'Peran', 'Status', ''].map(h => el('th', {}, h))));
    daftar.forEach(x => tb.appendChild(el('tr', {}, [
      el('td', { class: 'tebal' }, x.kode), el('td', {}, x.nama),
      el('td', {}, el('span', { class: 'lencana ' + (x.peran === 'Admin' ? 'kuning' : '') }, x.peran)),
      el('td', { class: 'kecil' }, [x.aktif ? 'Aktif' : el('span', { class: 'redup' }, 'Nonaktif'), x.pinBawaan ? el('div', { style: 'color:var(--merah)' }, 'PIN masih 123456') : null]),
      el('td', {}, el('button', { class: 'tombol kecil garis', onclick: () => formAkun(x, wadah) }, 'Ubah')),
    ])));
    wadah.appendChild(el('div', { class: 'gulir-x' }, tb));
    wadah.appendChild(el('button', { class: 'tombol utama', style: 'margin-top:.8rem', onclick: () => formAkun(null, wadah) }, '+ Akun baru'));
  }
  async function formAkun(x, wadah) {
    const baru = !x;
    x = x || { kode: '', nama: '', peran: 'Psikolog', aktif: true };
    const kode = el('input', { type: 'text', value: x.kode, disabled: baru ? null : 'disabled', placeholder: 'Mis. PSI01 atau inisial' });
    const nama = el('input', { type: 'text', value: x.nama, placeholder: 'Nama lengkap dan gelar' });
    const peran = el('select', {}, [['Psikolog', 'Psikolog — memantau, mengisi psikogram, mengambil hasil'], ['Admin', 'Admin — seluruh pengaturan aplikasi']]
      .map(p => el('option', { value: p[0], selected: p[0] === x.peran ? 'selected' : null }, p[1])));
    const aktif = el('input', { type: 'checkbox', checked: x.aktif ? 'checked' : null });
    const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'new-password', placeholder: baru ? 'PIN awal, min. 6 angka' : 'Kosongkan bila tidak diganti' });
    const f = el('div', {}, [
      el('label', { class: 'isian' }, [el('span', {}, 'Kode akun (untuk masuk)'), kode]),
      el('label', { class: 'isian' }, [el('span', {}, 'Nama'), nama]),
      el('label', { class: 'isian' }, [el('span', {}, 'Peran'), peran]),
      el('label', { class: 'isian' }, [el('span', {}, baru ? 'PIN awal' : 'PIN baru (reset)'), pin]),
      el('label', { class: 'baris' }, [aktif, 'Akun aktif (dapat masuk)']),
      el('p', { class: 'redup kecil' }, 'Sampaikan PIN awal secara langsung kepada pemilik akun dan minta ia menggantinya di menu Akun.'),
    ]);
    const ok = await Dialog.tampil({ judul: baru ? 'Akun baru' : 'Ubah akun ' + x.kode, isi: f, tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Simpan', kelas: 'utama', nilai: true }] });
    if (!ok) return;
    try {
      await api('simpanAkun', { akun: { kode: kode.value, nama: nama.value, peran: peran.value, aktif: aktif.checked, pin: pin.value } }, 'Menyimpan…');
      toast('Akun tersimpan.', 'ok');
      kelolaAkun(wadah);
    } catch (e) { gagal(e); }
  }

  function vAkun() {
    const v = $('#v-akun');
    v.innerHTML = '';
    v.appendChild(el('div', { class: 'judul-bagian' }, el('h2', {}, isAdmin() ? 'Akun & data' : 'Akun')));
    const db = A.data.db;
    if (isAdmin()) {
      const wAkun = el('div');
      v.appendChild(el('div', { class: 'kartu' }, [el('h3', {}, 'Akun dasbor'),
        el('p', { class: 'redup kecil' }, 'Admin mengatur seluruh aplikasi (sesi, bank soal, akun, impor). Psikolog hanya memantau pelaksanaan, mengisi psikogram, serta mengecek dan mengambil hasil.'), wAkun]));
      kelolaAkun(wAkun);
    }
    if (isAdmin()) v.appendChild(el('div', { class: 'kartu' }, [
      el('h3', {}, 'Database Taruna'),
      el('p', {}, db.jumlah ? db.jumlah + ' taruna aktif terbaca dari ' + db.sumber + '.' : 'Database Taruna belum terbaca. Isi properti skrip DB_SHEET_ID dengan ID spreadsheet Reservasi Konseling.'),
      el('p', { class: 'redup kecil' }, 'Tingkat: ' + (db.tingkat.join(', ') || '-') + ' · Prodi: ' + (db.prodi.join(', ') || '-')),
      el('p', { class: 'redup kecil' }, 'Untuk uji coba tanpa data taruna, gunakan NIT berawalan UJI (mis. UJI01) — dapat dimatikan lewat properti IZINKAN_PESERTA_UJI = tidak.'),
    ]));
    const lama = el('input', { type: 'password', inputmode: 'numeric' }), baru = el('input', { type: 'password', inputmode: 'numeric' });
    v.appendChild(el('div', { class: 'kartu' }, [
      el('h3', {}, 'Ganti PIN'),
      el('div', { class: 'dua-kolom' }, [el('label', { class: 'isian' }, [el('span', {}, 'PIN lama'), lama]), el('label', { class: 'isian' }, [el('span', {}, 'PIN baru (min. 6 angka)'), baru])]),
      el('button', { class: 'tombol utama', onclick: async () => {
        try { await api('gantiPin', { pinLama: lama.value, pinBaru: baru.value }, 'Menyimpan…'); lama.value = baru.value = ''; toast('PIN diganti.', 'ok'); } catch (e) { gagal(e); }
      } }, 'Simpan PIN'),
    ]));
    v.appendChild(el('p', { class: 'redup kecil' }, 'Versi server ' + A.data.versi + '.'));
  }

  // ================= MULAI =================
  window.Dasbor = { api: (a, d, t) => api(a, d, t), gagal: e => gagal(e), data: () => A.data, muatData: () => muatData() };

  async function siap() {
    $('#layar-masuk').classList.add('tersembunyi');
    $('#layar-dasbor').classList.remove('tersembunyi');
    $('#d-nama').textContent = A.nama;
    try { await muatData(); } catch (e) { return gagal(e); }
    terapkanPeran();
    ganti('sesi');
  }

  document.addEventListener('DOMContentLoaded', () => {
    pasangKop();
    $('#form-masuk').addEventListener('submit', async e => {
      e.preventDefault();
      $('#a-galat').classList.add('tersembunyi');
      memuat(true, 'Masuk…');
      try {
        const r = await Api.panggil('adminMasuk', { kode: $('#a-kode').value, pin: $('#a-pin').value });
        A.token = r.token; A.nama = r.nama;
        sessionStorage.setItem('psikotes:admin', JSON.stringify({ token: r.token, nama: r.nama }));
        memuat(false);
        await siap();
        if (r.pinBawaan) Dialog.pesan('Ganti PIN bawaan', '<p>Anda masih memakai PIN bawaan <b>123456</b>. Segera ganti di menu <b>Akun &amp; data</b>.</p>');
      } catch (err) {
        memuat(false);
        $('#a-galat').textContent = err.message;
        $('#a-galat').classList.remove('tersembunyi');
      }
    });
    $$('#menu button').forEach(b => b.addEventListener('click', () => ganti(b.dataset.v)));
    $('#d-keluar').addEventListener('click', e => { e.preventDefault(); keluar(); });
    const s = JSON.parse(sessionStorage.getItem('psikotes:admin') || 'null');
    if (s && s.token) { A.token = s.token; A.nama = s.nama; siap(); }
  });
})();
