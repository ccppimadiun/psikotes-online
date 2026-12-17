// Pengawasan (proctoring) di sisi taruna:
//  - catatan kejadian bertanda waktu (pindah tab, keluar layar penuh, berbagi layar berhenti, dll.);
//  - mode "layar": wajib berbagi SELURUH layar (bukan tab/jendela); cuplikan kecil dikirim berkala ke dasbor;
//  - mode "seb": deteksi Safe Exam Browser (aplikasi pengunci yang menutup akses ke aplikasi & tab lain).
// Catatan: peramban biasa tidak bisa memblokir aplikasi lain; yang bisa hanyalah mendeteksi & merekam.
const Pengawas = (function () {
  const P = { mode: 'standar', detik: 15, aliran: null, video: null, kanvas: null, tik: null, antre: [],
    token: null, kodeAktif: () => '', pel: () => 0, buktiBerikut: false, sedangMinta: false, padaBerhenti: null };

  function catat(jenis, ket) {
    P.antre.push({ w: Date.now(), j: jenis, k: ket || '' });
    if (P.antre.length > 80) P.antre.shift();
    if (/berhenti|keluar|pindah|tab/i.test(jenis)) P.buktiBerikut = true;
  }
  // Diambil saat mengirim ke server; dikembalikan bila gagal.
  function ambilAntre() { const a = P.antre; P.antre = []; return a; }
  function kembalikan(a) { P.antre = a.concat(P.antre); }

  function infoSeb() {
    const seb = window.SafeExamBrowser;
    const ua = /SEB\//.test(navigator.userAgent);
    return {
      ada: !!seb || ua,
      url: location.href.split('#')[0],
      configKey: seb && seb.security ? seb.security.configKey || '' : '',
      versi: seb && seb.version ? String(seb.version) : '',
    };
  }
  // SEB 3.x mengisi configKey secara asinkron; tunggu sebentar bila tersedia.
  function siapkanSeb() {
    const seb = window.SafeExamBrowser;
    if (!seb || !seb.security || typeof seb.security.updateKeys !== 'function') return Promise.resolve(infoSeb());
    return new Promise(res => {
      let beres = false;
      const akhir = () => { if (!beres) { beres = true; res(infoSeb()); } };
      try { seb.security.updateKeys(akhir); } catch (e) { akhir(); }
      setTimeout(akhir, 1500);
    });
  }

  function berbagiAktif() {
    return !!(P.aliran && P.aliran.getVideoTracks().some(t => t.readyState === 'live'));
  }
  function dukungBerbagi() { return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia); }

  async function minta() {
    const aliran = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'monitor', frameRate: 5, width: { max: 1920 } }, audio: false,
      monitorTypeSurfaces: 'include', selfBrowserSurface: 'include', surfaceSwitching: 'exclude',
    });
    const trek = aliran.getVideoTracks()[0];
    const set = trek.getSettings ? trek.getSettings() : {};
    // Firefox/Safari lama tidak melaporkan displaySurface: diterima, tetapi dicatat.
    if (set.displaySurface && set.displaySurface !== 'monitor') {
      aliran.getTracks().forEach(t => t.stop());
      const e = new Error('Yang dibagikan adalah ' + (set.displaySurface === 'browser' ? 'satu tab' : 'satu jendela') +
        '. Pilih <b>Seluruh layar</b> (Entire screen).');
      e.salahPilih = true;
      throw e;
    }
    if (!set.displaySurface) catat('layar-tak-terverifikasi', 'Peramban tidak melaporkan jenis layar');
    pasang(aliran);
    catat('berbagi-mulai', set.displaySurface || '');
  }

  function pasang(aliran) {
    lepas(true);
    P.aliran = aliran;
    P.video = P.video || Object.assign(document.createElement('video'), { muted: true, playsInline: true });
    P.video.srcObject = aliran;
    P.video.play().catch(() => {});
    aliran.getVideoTracks()[0].addEventListener('ended', () => {
      catat('berbagi-berhenti', 'Berbagi layar dihentikan');
      kirim(true);
      if (P.padaBerhenti) P.padaBerhenti();
    });
    clearInterval(P.tik);
    P.tik = setInterval(() => kirim(false), P.detik * 1000);
    setTimeout(() => kirim(false), 1500);
  }
  function lepas(diam) {
    clearInterval(P.tik);
    P.tik = null;
    if (P.aliran) P.aliran.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* */ } });
    P.aliran = null;
    if (!diam) catat('berbagi-selesai', 'Tes selesai');
  }

  function cuplik() {
    const v = P.video;
    if (!v || !v.videoWidth) return '';
    const lebar = 640, tinggi = Math.round(v.videoHeight * lebar / v.videoWidth);
    P.kanvas = P.kanvas || document.createElement('canvas');
    P.kanvas.width = lebar; P.kanvas.height = tinggi;
    P.kanvas.getContext('2d').drawImage(v, 0, 0, lebar, tinggi);
    let q = 0.5, g = P.kanvas.toDataURL('image/jpeg', q);
    while (g.length > 90000 && q > 0.2) { q -= 0.1; g = P.kanvas.toDataURL('image/jpeg', q); }
    return g;
  }

  async function kirim(paksa) {
    if (!P.token || P.mode !== 'layar') return;
    if (document.hidden && !paksa && !berbagiAktif()) return;
    const aktif = berbagiAktif();
    const kejadian = ambilAntre();
    const bukti = P.buktiBerikut;
    P.buktiBerikut = false;
    let surface = '';
    try { surface = aktif ? (P.aliran.getVideoTracks()[0].getSettings().displaySurface || '') : ''; } catch (e) { /* */ }
    try {
      await Api.panggil('layar', { t: P.token, gambar: aktif ? cuplik() : '', berbagi: aktif, surface: surface, bukti: bukti && aktif,
        kode: P.kodeAktif(), pelanggaran: P.pel(), kejadian: kejadian }, { ulang: 0 });
    } catch (e) { kembalikan(kejadian); }
  }

  // Dipanggil sebelum mulai/lanjut tes. Mengembalikan true bila boleh lanjut.
  async function pastikan() {
    if (P.mode !== 'layar' || berbagiAktif()) return true;
    if (!dukungBerbagi()) {
      await Dialog.pesan('Perangkat tidak didukung',
        '<p>Sesi ini mewajibkan <b>berbagi seluruh layar</b> kepada pengawas. Perangkat/peramban ini tidak mendukungnya.</p>' +
        '<p>Gunakan <b>laptop/komputer</b> dengan Google Chrome atau Microsoft Edge terbaru.</p>');
      return false;
    }
    if (P.sedangMinta) return false;
    P.sedangMinta = true;
    let pesan = '';
    try {
      for (;;) {
        const ok = await Dialog.tampil({
          judul: 'Bagikan seluruh layar Anda',
          isi: (pesan ? '<p class="galat">' + pesan + '</p>' : '') +
            '<p>Sesi ini diawasi psikolog melalui <b>tampilan layar Anda</b>. Pada jendela berikutnya:</p>' +
            '<ol><li>Pilih tab <b>Seluruh layar / Entire screen</b>.</li><li>Klik gambar layar Anda.</li><li>Klik <b>Bagikan / Share</b>.</li></ol>' +
            '<p class="redup kecil">Jangan menghentikan berbagi layar sampai seluruh tes selesai. Menghentikannya tercatat sebagai pelanggaran.</p>',
          tombol: [{ teks: 'Bagikan layar', kelas: 'aksen', nilai: true }],
        });
        if (!ok) return false;
        try { await minta(); return true; } catch (e) {
          pesan = e.salahPilih ? e.message : 'Berbagi layar dibatalkan atau ditolak. Tes tidak dapat dilanjutkan tanpa berbagi layar.';
          catat('berbagi-ditolak', e.salahPilih ? 'bukan seluruh layar' : String(e.name || e.message).slice(0, 60));
        }
      }
    } finally { P.sedangMinta = false; }
  }

  function atur(o) {
    Object.assign(P, o);
    if (P.mode === 'layar' && P.token) { clearInterval(P.denyut); P.denyut = setInterval(() => { if (!berbagiAktif()) kirim(true); }, 30000); }
  }
  function berhenti() { clearInterval(P.denyut); kirim(true); lepas(false); P.token = null; }

  return { atur: atur, catat: catat, ambilAntre: ambilAntre, kembalikan: kembalikan, infoSeb: infoSeb, siapkanSeb: siapkanSeb,
    pastikan: pastikan, berbagiAktif: berbagiAktif, berhenti: berhenti, kirim: kirim, get mode() { return P.mode; } };
})();
