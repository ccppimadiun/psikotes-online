/**
 * Undangan email kepada taruna sasaran sesi.
 *
 * Email taruna dibaca dari kolom email di lembar Database Taruna (mis. "Email", "Alamat Email", "Email Taruna").
 * Email dikirim dari akun pemilik skrip lewat MailApp (gratis, dengan kuota harian Google:
 * sekitar 100 penerima/hari untuk akun Gmail biasa dan 1.500 penerima/hari untuk Google Workspace).
 * Setiap pengiriman dicatat di lembar "Undangan" sehingga taruna yang sudah diundang tidak dikirimi dua kali.
 *
 * Saat pertama kali dipasang, jalankan izinkanEmail() sekali dari editor Apps Script untuk memberi izin
 * "Mengirim email atas nama Anda".
 */

const KOLOM_UNDANGAN = ['Waktu', 'KodeSesi', 'NIT', 'Nama', 'Email', 'Status', 'Oleh'];
const UNDANGAN_PER_PANGGILAN = 60;      // penerima per panggilan API (dasbor mengulang sampai habis)
const UNDANGAN_BATAS_MS = 150 * 1000;   // berhenti sebelum batas waktu eksekusi Apps Script
const PENGIRIM_UNDANGAN = 'Tim Psikologi PPI Madiun';
const HADIR_SEBELUM_MENIT = 15;         // taruna diminta hadir 15 menit sebelum tes dimulai

// Dijalankan sekali dari editor setelah pembaruan ini, agar skrip mendapat izin mengirim email.
function izinkanEmail() {
  console.log('Izin email aktif. Sisa kuota email hari ini: ' + MailApp.getRemainingDailyQuota() + ' penerima.');
}

function lembarUndangan_() {
  const ss = ss_();
  if (!ss.getSheetByName('Undangan')) {
    const s = ss.insertSheet('Undangan');
    s.getRange(1, 1, 1, KOLOM_UNDANGAN.length).setValues([KOLOM_UNDANGAN]).setFontWeight('bold');
    s.setFrozenRows(1);
  }
  return 'Undangan';
}

// Catatan pengiriman per NIT untuk satu sesi: { NIT: { waktu, status } } (catatan terakhir yang menang).
function catatanUndangan_(kodeSesi) {
  const out = {};
  baca_(lembarUndangan_()).filter(r => String(r.KodeSesi) === kodeSesi).forEach(r => {
    const w = r.Waktu ? new Date(r.Waktu).getTime() : 0;
    const k = samaNit_(r.NIT);
    if (!out[k] || w >= out[k].waktu) out[k] = { waktu: w, status: String(r.Status || '') };
  });
  return out;
}

function sisaKuotaEmail_() {
  try { return MailApp.getRemainingDailyQuota(); } catch (e) { return -1; } // -1: izin email belum diberikan
}

// Ringkasan sebelum mengirim: jumlah sasaran, yang punya email, yang sudah diundang, kuota, dan contoh isi.
function infoUndangan(d) {
  admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const sasaran = sasaranSesi_(sesi);
  const catatan = catatanUndangan_(sesi.kode);
  const masuk = {};
  baca_('Peserta').filter(p => p.KodeSesi === sesi.kode).forEach(p => { masuk[samaNit_(p.NIT)] = 1; });
  const punya = sasaran.filter(t => t.email);
  const sudah = punya.filter(t => /^terkirim/i.test((catatan[samaNit_(t.nit)] || {}).status));
  const contoh = punya[0] || sasaran[0] || { nit: '0000000', nama: 'Nama Taruna' };
  return {
    sesi: { kode: sesi.kode, nama: sesi.nama, lokasi: sesi.lokasi || '' },
    sasaran: sasaran.length,
    adaEmail: punya.length,
    sudahDiundang: sudah.length,
    sudahMasuk: punya.filter(t => masuk[samaNit_(t.nit)]).length,
    tanpaEmail: sasaran.filter(t => !t.email).map(t => ({ nit: t.nit, nama: t.nama, prodi: t.prodi, kelas: t.kelas }))
      .sort((x, y) => x.nama.localeCompare(y.nama, 'id')),
    kuota: sisaKuotaEmail_(),
    pengirim: emailPengirim_(),
    contoh: (function () { const x = isiUndangan_(sesi, contoh, Object.assign({ lokasi: sesi.lokasi }, d)); return { subjek: x.subjek, html: x.pratinjau }; })(),
  };
}

// Mengirim satu gelombang undangan. Dasbor memanggil berulang sampai sisa = 0.
// d: kodeSesi, url (alamat halaman tes), instansi, lokasi, sertakanToken, ulang, hanyaBelumMasuk, mulaiKirim (ms).
// Admin dan psikolog sama-sama dapat mengirim undangan.
function kirimUndangan(d) {
  const a = admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  if (!sesi.aktif) throw new Error('Sesi ini sedang ditutup. Buka sesi terlebih dahulu sebelum mengirim undangan.');
  if (!/^https?:\/\//i.test(String(d.url || ''))) throw new Error('Alamat halaman tes tidak valid.');
  d.lokasi = String(d.lokasi || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!d.lokasi) throw new Error('Lokasi tes wajib diisi.');
  if (d.lokasi !== sesi.lokasi) kunci_(() => { perbarui_('Sesi', sesi._row, { Lokasi: d.lokasi }); bersihkanSesiCache_(); });
  const kuota = sisaKuotaEmail_();
  if (kuota < 0) throw new Error('Skrip belum diizinkan mengirim email. Buka editor Apps Script, pilih fungsi izinkanEmail, klik Jalankan, lalu izinkan aksesnya.');

  const kunciKirim = 'UND:' + sesi.kode;
  if (cache_().get(kunciKirim)) throw new Error('Undangan sesi ini sedang dikirim dari jendela lain. Tunggu sampai selesai.');
  cache_().put(kunciKirim, '1', 200);

  const awal = Date.now();
  const mulaiKirim = Number(d.mulaiKirim) || awal;
  const catatan = catatanUndangan_(sesi.kode);
  const masuk = {};
  if (d.hanyaBelumMasuk) baca_('Peserta').filter(p => p.KodeSesi === sesi.kode).forEach(p => { masuk[samaNit_(p.NIT)] = 1; });
  const sudahDikirim = t => {
    const c = catatan[samaNit_(t.nit)];
    if (!c || !/^terkirim/i.test(c.status)) return false;
    return d.ulang ? c.waktu >= mulaiKirim : true; // kirim ulang: lewati hanya yang terkirim pada putaran ini
  };
  const gagalPutaranIni = t => { const c = catatan[samaNit_(t.nit)]; return c && /^gagal/i.test(c.status) && c.waktu >= mulaiKirim; };
  const antre = sasaranSesi_(sesi).filter(t => t.email && !masuk[samaNit_(t.nit)] && !sudahDikirim(t) && !gagalPutaranIni(t))
    .sort((x, y) => x.nama.localeCompare(y.nama, 'id'));

  const log = [], gagal = [];
  let terkirim = 0, habisKuota = false;
  try {
    for (let i = 0; i < antre.length && i < UNDANGAN_PER_PANGGILAN; i++) {
      if (Date.now() - awal > UNDANGAN_BATAS_MS) break;
      if (kuota - terkirim <= 0) { habisKuota = true; break; }
      const t = antre[i];
      const isi = isiUndangan_(sesi, t, d);
      let status = 'Terkirim';
      try {
        MailApp.sendEmail({ to: t.email, subject: isi.subjek, body: isi.teks, htmlBody: isi.html, inlineImages: logoBlob_(), name: PENGIRIM_UNDANGAN });
        terkirim++;
      } catch (e) {
        status = 'Gagal: ' + String(e.message || e).slice(0, 150);
        gagal.push({ nit: t.nit, nama: t.nama, email: t.email, alasan: status.slice(7) });
        if (/quota|kuota|too many|limit/i.test(status)) { habisKuota = true; log.push([new Date(), sesi.kode, t.nit, t.nama, t.email, status, a.k]); break; }
      }
      log.push([new Date(), sesi.kode, t.nit, t.nama, t.email, status, a.k]);
    }
  } finally {
    if (log.length) {
      const s = sh_(lembarUndangan_());
      s.getRange(s.getLastRow() + 1, 1, log.length, KOLOM_UNDANGAN.length).setValues(log);
    }
    cache_().remove(kunciKirim);
  }
  const sisa = antre.length - log.length;
  return { terkirim: terkirim, gagal: gagal, sisa: habisKuota ? 0 : sisa, tertunda: habisKuota ? sisa : 0, habisKuota: habisKuota, kuota: sisaKuotaEmail_() };
}

function isiUndangan_(sesi, t, d) {
  const instansi = String(d.instansi || 'Politeknik Perkeretaapian Indonesia Madiun');
  const unit = PENGIRIM_UNDANGAN;
  const lokasi = String(d.lokasi || '').trim() || 'akan diinformasikan';
  const url = String(d.url || '');
  const tes = sesi.baterai.map(k => { const x = bank_().tes.find(y => y.kode === k); return x ? x.nama : k; });
  const tanggal = sesi.mulai ? jadwalIndonesia_(sesi.mulai, sesi.selesai) : 'akan diinformasikan oleh pengawas';
  const masukDengan = d.sertakanToken
    ? 'Masuk dengan NIT Anda dan token sesi: ' + sesi.token + '.'
    : 'Masuk dengan NIT Anda dan token sesi yang akan dibacakan pengawas saat tes dimulai.';
  const persiapan = ['Gunakan laptop atau komputer dengan peramban Google Chrome atau Microsoft Edge versi terbaru.',
    'Pastikan baterai perangkat terisi penuh dan koneksi internet stabil.',
    'Kerjakan secara mandiri. Selama tes, layar dibuat penuh dan perpindahan tab tercatat.'];
  if (sesi.pengawasan === 'layar') persiapan.push('Sesi ini mewajibkan berbagi seluruh layar. Izinkan permintaan berbagi layar saat diminta.');
  if (sesi.pengawasan === 'seb') persiapan.push('Sesi ini wajib memakai Safe Exam Browser (Windows, macOS, atau iPad). Pasang aplikasinya sebelum hari tes.');
  if (sesi.mulai) persiapan.push('Hadir di lokasi tes paling lambat pukul ' + jamWib_(sesi.mulai - HADIR_SEBELUM_MENIT * 60000) + '.');

  const subjek = 'Undangan Psikotes: ' + sesi.nama;
  const teks = [
    'Yth. ' + t.nama + ' (NIT ' + t.nit + '),', '',
    'Anda diundang mengikuti psikotes daring dengan rincian berikut.', '',
    'Nama sesi    : ' + sesi.nama,
    'Tujuan       : ' + (sesi.tujuan || '-'),
    'Waktu        : ' + tanggal,
    'Lokasi       : ' + lokasi,
    'Rangkaian tes: ' + tes.join(', '),
    'Alamat tes   : ' + url, '',
    masukDengan, '',
    'Persiapan:', persiapan.map((x, i) => (i + 1) + '. ' + x).join('\n'), '',
    'Email ini dikirim otomatis. Bila ada pertanyaan, silakan menghubungi ' + unit + '.', '',
    'Hormat kami,', unit,
  ].join('\n');

  const e = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const baris = (k, v) => '<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top;white-space:nowrap">' + k + '</td><td style="padding:4px 0">' + v + '</td></tr>';
  const kop = sumber => '<table role="presentation" style="border-collapse:collapse;margin:0 0 6px"><tr>' +
    URUTAN_LOGO.map(k => '<td style="padding:0 14px 0 0;vertical-align:middle"><img src="' + sumber(k) + '" alt="Logo ' + NAMA_LOGO[k] + '" height="56" width="' +
      Math.round(LOGO_EMAIL[k].lebar * 56 / LOGO_EMAIL[k].tinggi) + '" style="display:block;height:56px;border:0"></td>').join('') +
    '</tr></table><div style="font-size:12px;color:#555;margin:0 0 14px;padding-bottom:10px;border-bottom:2px solid #1f4e8c">' + e(unit) + '<br>' + e(instansi) + '</div>';
  const badan = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#222;max-width:600px">' + '{{KOP}}' +
    '<p>Yth. <b>' + e(t.nama) + '</b> (NIT ' + e(t.nit) + '),</p>' +
    '<p>Anda diundang mengikuti psikotes daring dengan rincian berikut.</p>' +
    '<table style="border-collapse:collapse;margin:8px 0 14px">' +
    baris('Nama sesi', e(sesi.nama)) + baris('Tujuan', e(sesi.tujuan || '-')) + baris('Waktu', e(tanggal)) + baris('Lokasi', e(lokasi)) +
    baris('Rangkaian tes', e(tes.join(', '))) + '</table>' +
    '<p><a href="' + e(url) + '" style="display:inline-block;background:#1f4e8c;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px">Buka halaman psikotes</a></p>' +
    '<p style="color:#555;font-size:12px">Bila tombol tidak dapat diklik, salin alamat berikut: ' + e(url) + '</p>' +
    '<p>' + (d.sertakanToken ? e(masukDengan).replace(sesi.token, '<b style="font-size:16px;letter-spacing:2px">' + e(sesi.token) + '</b>') : e(masukDengan)) + '</p>' +
    '<p style="margin-bottom:4px"><b>Persiapan</b></p><ol style="margin-top:0">' + persiapan.map(x => '<li>' + e(x) + '</li>').join('') + '</ol>' +
    '<p style="color:#555">Email ini dikirim otomatis. Bila ada pertanyaan, silakan menghubungi ' + e(unit) + '.</p>' +
    '<p>Hormat kami,<br>' + e(unit) + '</p></div>';
  return {
    subjek: subjek, teks: teks,
    html: badan.replace('{{KOP}}', kop(k => 'cid:logo' + k)),
    pratinjau: badan.replace('{{KOP}}', kop(k => 'data:image/png;base64,' + LOGO_EMAIL[k].data)),
  };
}

const URUTAN_LOGO = ['PPI', 'BPSDMP', 'KEMENHUB'];
const NAMA_LOGO = { PPI: 'PPI Madiun', BPSDMP: 'BPSDM Perhubungan', KEMENHUB: 'Kementerian Perhubungan' };
function logoBlob_() {
  const o = {};
  URUTAN_LOGO.forEach(k => { o['logo' + k] = Utilities.newBlob(Utilities.base64Decode(LOGO_EMAIL[k].data), 'image/png', 'logo-' + k.toLowerCase() + '.png'); });
  return o;
}
function jamWib_(ms) {
  const p = Utilities.formatDate(new Date(ms), TZ, 'HH-mm').split('-');
  return p[0] + '.' + p[1] + ' WIB';
}

// "Senin, 5 Januari 2027, 08.00 WIB sampai 10.30 WIB" (tanggal akhir ditulis bila berbeda hari).
function jadwalIndonesia_(mulai, selesai) {
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const pecah = ms => {
    const p = Utilities.formatDate(new Date(ms), TZ, 'yyyy-MM-dd-HH-mm').split('-').map(Number);
    const hari = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
    return { tgl: HARI[hari] + ', ' + p[2] + ' ' + BULAN[p[1] - 1] + ' ' + p[0], jam: ('0' + p[3]).slice(-2) + '.' + ('0' + p[4]).slice(-2) + ' WIB' };
  };
  const a = pecah(mulai);
  if (!selesai) return a.tgl + ', mulai ' + a.jam;
  const b = pecah(selesai);
  return a.tgl + ', ' + a.jam + ' sampai ' + (b.tgl === a.tgl ? '' : b.tgl + ', ') + b.jam;
}

// Alamat akun pengirim hanya untuk ditampilkan; Session.getEffectiveUser butuh izin userinfo.email
// yang tidak selalu diberikan, jadi kosongkan saja bila tidak diizinkan (dasbor menulis "akun pemilik Apps Script").
function emailPengirim_() {
  try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; }
}
