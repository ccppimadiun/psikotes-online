/**
 * TAFSIRAN OTOMATIS: ringkasan hasil per tes (IQ, kategori, tipe kepribadian/kepemimpinan) dan saran psikogram.
 * Semua dihitung dari skor + Norma yang tersimpan di Google Sheet, tanpa layanan luar (gratis, data tidak keluar).
 * Saran hanyalah titik awal; psikolog yang menetapkan nilai akhir.
 */

const NAMA_SKALA = {
  EPPS: { ach: 'Berprestasi', def: 'Patuh/hormat', ord: 'Keteraturan', exh: 'Pamer diri', aut: 'Otonomi', aff: 'Afiliasi',
    int: 'Intrasepsi', suc: 'Butuh dukungan', dom: 'Dominasi', aba: 'Merendah', nur: 'Mengasuh', chg: 'Perubahan',
    end: 'Ketekunan', het: 'Heteroseksual', agg: 'Agresi', KONS: 'Konsistensi' },
  PAPI: { G: 'Pekerja keras', L: 'Peran pemimpin', I: 'Mengambil keputusan', T: 'Tempo kerja', V: 'Aktif fisik',
    S: 'Hubungan sosial', R: 'Berpikir teoretis', D: 'Kerja detail', C: 'Keteraturan', E: 'Kendali emosi',
    N: 'Menuntaskan tugas', A: 'Berprestasi', P: 'Mengendalikan orang', X: 'Ingin diperhatikan', B: 'Diterima kelompok',
    O: 'Kedekatan', Z: 'Perubahan', K: 'Tegas/agresif', F: 'Mendukung atasan', W: 'Butuh aturan' },
  '16PF': { A: 'Kehangatan', B: 'Penalaran', C: 'Stabilitas emosi', E: 'Dominansi', F: 'Keriangan', G: 'Taat aturan',
    H: 'Berani tampil', I: 'Kepekaan', L: 'Kewaspadaan', M: 'Abstraksi', N: 'Ketertutupan', O: 'Kecemasan',
    Q1: 'Terbuka pada perubahan', Q2: 'Kemandirian', Q3: 'Perfeksionis', Q4: 'Ketegangan', MD: 'Distorsi motivasi' },
  BIG5: { EKS: 'Ekstraversi', KER: 'Keramahan', KES: 'Kesungguhan', STE: 'Stabilitas emosi', INT: 'Intelek' },
  CBI: { Dp: 'Keandalan', Ag: 'Agresi', Sa: 'Penyalahgunaan zat', Hn: 'Kejujuran', Ca: 'Penyalahgunaan komputer',
    Sh: 'Pelecehan', Gi: 'Kesan baik', ALL: 'Indeks total' },
  MMPI: { '?': 'Tidak dijawab', L: 'Lie', F: 'Infrequency', K: 'Correction', Hs: 'Hipokondriasis', D: 'Depresi',
    Hy: 'Histeria', Pd: 'Psikopatik', MfL: 'Maskulin-feminin', MfP: 'Maskulin-feminin', Pa: 'Paranoia',
    Pt: 'Psikastenia', Sc: 'Skizofrenia', Ma: 'Hipomania', Si: 'Introversi sosial' },
  MSDT: { Ds: 'Deserter', Mi: 'Missionary', Au: 'Autocrat', Co: 'Compromiser', Bu: 'Bureaucrat', Dv: 'Developer',
    Ba: 'Benevolent Autocrat', E: 'Executive', TO: 'Orientasi tugas', RO: 'Orientasi hubungan', EF: 'Efektivitas' },
  KRAEPELIN: { PANKER: 'Kecepatan', TIANKER: 'Ketelitian', JANKER: 'Keajegan', HANKER: 'Ketahanan' },
};
const GAYA_MSDT = { Ds: 'Deserter (kurang efektif)', Mi: 'Missionary (kurang efektif)', Au: 'Autocrat (kurang efektif)',
  Co: 'Compromiser (kurang efektif)', Bu: 'Bureaucrat (efektif)', Dv: 'Developer (efektif)',
  Ba: 'Benevolent Autocrat (efektif)', E: 'Executive (efektif)' };
const NAMA_DISC = { D: 'Dominance', I: 'Influence', S: 'Steadiness', C: 'Compliance' };
const KLINIS_MMPI = ['Hs', 'D', 'Hy', 'Pd', 'Pa', 'Pt', 'Sc', 'Ma', 'Si'];

function namaSkala_(tes, s) { return (NAMA_SKALA[tes] || {})[s] || s; }

// Kategori norma → nilai 1–5 (dipakai untuk saran psikogram). Kategori lain → null (tidak dipakai).
const LIMA_ = {
  'sangat rendah': 1, 'kurang sekali': 1, 'sangat kurang': 1, 'mentally defective': 1,
  'rendah': 2, 'kurang': 2, 'borderline': 2, 'borderline defective': 2, 'low average': 2, 'di bawah rata-rata': 2,
  'sedang': 3, 'cukup': 3, 'average': 3, 'normal': 3, 'rata-rata': 3,
  'tinggi': 4, 'baik': 4, 'high average': 4, 'di atas rata-rata': 4,
  'sangat tinggi': 5, 'baik sekali': 5, 'sangat baik': 5, 'superior': 5, 'very superior': 5, 'genius': 5,
};
function nilaiLima_(kategori) {
  const v = LIMA_[String(kategori || '').trim().toLowerCase()];
  return v === undefined ? null : v;
}
function tingkat_(kategori) { const v = nilaiLima_(kategori); return v === null ? 0 : v - 3; } // −2…+2

function angkaHasil_(x) {
  return x.nilai !== '' && x.nilai !== undefined && x.nilai !== null && !isNaN(Number(x.nilai)) ? Number(x.nilai) : Number(x.mentah);
}
function fmt_(v) { const n = Number(v); return isNaN(n) ? String(v) : String(Math.round(n * 100) / 100).replace('.', ','); }

/**
 * Ringkasan satu tes dari baris hasilnya: [{skala, mentah, nilai, kategori}].
 * → { teks: ringkasan satu baris, poin: [rincian], tanda: 'merah' | 'kuning' | '' }
 */
function ringkasTes_(kodeTes, rows, kategoriTes) {
  const r = {};
  rows.forEach(x => { r[x.skala] = x; });
  const out = { teks: '', poin: [], tanda: '' };
  if (!rows.length) return out;

  if (r.IQ) {
    out.teks = 'IQ ' + fmt_(angkaHasil_(r.IQ)) + (r.IQ.kategori ? ' · ' + r.IQ.kategori : '');
    if (tingkat_(r.IQ.kategori) < 0) out.tanda = 'kuning';
    return out;
  }
  if (kodeTes === 'MMPI' || (r.Hs && r.Sc && r.F)) {
    const valid = !(r['?'] && /diragukan|tidak valid/i.test(r['?'].kategori)) && !(r.F && /sangat tinggi/i.test(r.F.kategori));
    const naik = KLINIS_MMPI.filter(s => r[s] && tingkat_(r[s].kategori) > 0)
      .sort((a, b) => angkaHasil_(r[b]) - angkaHasil_(r[a]));
    out.teks = (valid ? '' : 'Validitas diragukan · ') + (naik.length
      ? 'Menonjol: ' + naik.slice(0, 3).map(s => s + ' (T ' + fmt_(angkaHasil_(r[s])) + ')').join(', ')
      : 'Skala klinis dalam batas normal');
    naik.forEach(s => out.poin.push(namaSkala_('MMPI', s) + ' (' + s + ') T ' + fmt_(angkaHasil_(r[s])) + ': ' + (r[s].keterangan || r[s].kategori)));
    if (!valid) out.poin.unshift('Validitas profil diragukan (skala ?, F). Tafsirkan dengan hati-hati atau lakukan tes ulang.');
    out.tanda = !valid || naik.length ? 'merah' : '';
    return out;
  }
  const gaya = Object.keys(GAYA_MSDT).filter(k => r[k]);
  if (gaya.length >= 4) {
    const dom = gaya.slice().sort((a, b) => Number(r[b].mentah) - Number(r[a].mentah))[0];
    out.teks = 'Gaya kepemimpinan: ' + GAYA_MSDT[dom];
    ['TO', 'RO', 'EF'].filter(k => r[k] && r[k].kategori).forEach(k => out.poin.push(namaSkala_('MSDT', k) + ': ' + r[k].kategori));
    if (out.poin.length) out.teks += ' · ' + out.poin.join(', ');
    return out;
  }
  const disc = ['D', 'I', 'S', 'C'].filter(k => r['C_' + k]);
  if (disc.length === 4) {
    const urut = disc.map(k => ({ k: k, v: angkaHasil_(r['C_' + k]) })).sort((a, b) => b.v - a.v);
    const tinggi = urut.filter(x => x.v > 0).slice(0, 2);
    const pilih = tinggi.length ? tinggi : urut.slice(0, 1);
    out.teks = 'Tipe DISC: ' + pilih.map(x => x.k).join('–') + ' (' + pilih.map(x => NAMA_DISC[x.k]).join(', ') + ')';
    return out;
  }
  if (r.PANKER) {
    out.teks = ['PANKER', 'TIANKER', 'JANKER', 'HANKER'].filter(k => r[k])
      .map(k => namaSkala_('KRAEPELIN', k) + ' ' + (r[k].kategori || fmt_(r[k].mentah))).join(' · ');
    return out;
  }
  if (r.JUMLAH && r.RATA) {
    out.teks = 'Jumlah ' + fmt_(r.JUMLAH.mentah) + ' · rata-rata ' + fmt_(r.RATA.mentah) + '/garis' +
      (r.PERSEN_SALAH ? ' · salah ' + fmt_(r.PERSEN_SALAH.mentah) + '%' : '') + (r.ARAH ? ' · arah ' + fmt_(r.ARAH.mentah) : '');
    return out;
  }
  if (kodeTes === 'CBI' && r.ALL) {
    out.teks = 'Risiko perilaku kontraproduktif: ' + (r.ALL.kategori || fmt_(r.ALL.mentah));
    if (tingkat_(r.ALL.kategori) > 0) out.tanda = 'merah';
    const tinggi = Object.keys(r).filter(k => k !== 'ALL' && k !== 'Gi' && tingkat_(r[k].kategori) > 0);
    if (tinggi.length) out.teks += ' · menonjol: ' + tinggi.map(k => namaSkala_('CBI', k)).join(', ');
    return out;
  }
  // Umum (EPPS, PAPI, 16PF, Big Five, …): skala yang kategorinya tinggi/rendah.
  const ada = rows.filter(x => x.skala !== 'TOTAL' && x.skala !== 'KONS' && x.skala !== 'MD');
  const bertingkat = ada.filter(x => nilaiLima_(x.kategori) !== null);
  if (bertingkat.length) {
    const tinggi = bertingkat.filter(x => tingkat_(x.kategori) > 0).sort((a, b) => tingkat_(b.kategori) - tingkat_(a.kategori) || angkaHasil_(b) - angkaHasil_(a));
    const rendah = bertingkat.filter(x => tingkat_(x.kategori) < 0).sort((a, b) => tingkat_(a.kategori) - tingkat_(b.kategori) || angkaHasil_(a) - angkaHasil_(b));
    const nm = x => namaSkala_(kodeTes, x.skala);
    const bag = [];
    if (kodeTes === 'BIG5') {
      const dom = bertingkat.slice().sort((a, b) => angkaHasil_(b) - angkaHasil_(a))[0];
      bag.push('Dominan: ' + nm(dom));
    }
    if (tinggi.length) bag.push('Tinggi: ' + tinggi.slice(0, 3).map(nm).join(', '));
    if (rendah.length) bag.push('Rendah: ' + rendah.slice(0, 3).map(nm).join(', '));
    out.teks = bag.length ? bag.join(' · ') : 'Semua skala dalam kategori sedang';
    if (r.KONS && r.KONS.kategori) out.poin.push('Konsistensi: ' + r.KONS.kategori);
    return out;
  }
  out.teks = ada.slice(0, 4).map(x => namaSkala_(kodeTes, x.skala) + ' ' + fmt_(angkaHasil_(x))).join(' · ') + (ada.length > 4 ? ' …' : '');
  out.poin.push('Belum ada kategori norma untuk tes ini; ringkasan memakai skor.');
  return out;
}

// ===================== SARAN PSIKOGRAM =====================
// Indikator bawaan tiap aspek. "TES:SKALA" = makin tinggi kategorinya makin baik; "-TES:SKALA" = sebaliknya.
// Aspek yang punya baris Norma ASPEK (A01–A06) tetap memakai cara lama: rata-rata skor → Norma ASPEK.
const RUMUS_ASPEK_V2 = {
  A01: 'IST:IQ, CFIT3:IQ, WPT:IQ, SPM:IQ',
  A07: 'KRAEPELIN:PANKER, PAPI:T, PAPI:V',
  A08: 'KRAEPELIN:TIANKER, PAPI:D, PAPI:C, 16PF:Q3',
  A09: 'KRAEPELIN:HANKER, PAPI:N, PAPI:G, EPPS:end',
  A10: '16PF:A, 16PF:H, BIG5:KER, BIG5:EKS, PAPI:S, EPPS:aff, -MMPI:Si, -MMPI:Pd, -MMPI:Sc',
  A11: '16PF:C, -16PF:O, -16PF:Q4, BIG5:STE, PAPI:E, -MMPI:D, -MMPI:Hy, -MMPI:Pt',
  A12: 'PAPI:I, PAPI:L, 16PF:E, EPPS:dom, MSDT:EF',
  A13: 'PAPI:B, PAPI:O, EPPS:aff, EPPS:nur, BIG5:KER, -16PF:Q2, MSDT:RO',
  A14: 'EPPS:ach, EPPS:end, PAPI:A, PAPI:N, BIG5:KES',
  A15: '16PF:C, -16PF:Q4, -16PF:O, BIG5:STE, PAPI:E, -MMPI:Pt, -MMPI:Hs, -MMPI:D',
  A16: '16PF:G, 16PF:Q3, PAPI:F, PAPI:W, -CBI:ALL, -MMPI:Pd, BIG5:KES',
};
const RUMUS_ASPEK_V1 = {
  A01: 'IST:IQ, CFIT3:IQ', A07: 'KRAEPELIN:PANKER', A08: 'KRAEPELIN:TIANKER', A09: 'KRAEPELIN:HANKER',
  A10: '', A11: '', A12: '', A13: '', A14: '', A15: '', A16: '',
};
// Norma kriteria Big Five (IPIP-50, 10 butir × 1–5 per domain): bukan norma populasi, tetapi rata-rata jawaban butir.
const NORMA_BIG5_ = [[10, 23, 'Rendah'], [24, 36, 'Sedang'], [37, 50, 'Tinggi']];

// Sekali per versi: isi Rumus aspek yang masih kosong/bawaan lama, dan Norma kriteria Big Five bila belum ada.
function migrasiTafsir_() {
  if (prop_('TAFSIR_V') === '2') return;
  kunci_(() => {
    if (prop_('TAFSIR_V') === '2') return;
    const sh = sh_('Aspek'), h = header_(sh);
    const iR = h.indexOf('Rumus'), iK = h.indexOf('Kode'), iT = h.indexOf('Keterangan');
    if (sh.getLastRow() > 1 && iR >= 0 && iK >= 0) {
      const v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues();
      v.forEach((r, i) => {
        const k = String(r[iK]).trim();
        if (!(k in RUMUS_ASPEK_V2)) return;
        const lama = String(r[iR] || '').replace(/\s/g, '');
        if (lama && lama !== String(RUMUS_ASPEK_V1[k] || '').replace(/\s/g, '')) return; // sudah diubah psikolog
        sh.getRange(i + 2, iR + 1).setValue(RUMUS_ASPEK_V2[k]);
        if (iT >= 0 && k !== 'A01') sh.getRange(i + 2, iT + 1).setValue('Saran = rata-rata kategori indikator (1–5). Awalan "-" = indikator terbalik. Boleh diubah.');
      });
    }
    if (!norma_().some(r => r.tes === 'BIG5')) {
      ['EKS', 'KER', 'KES', 'STE', 'INT'].forEach(s => NORMA_BIG5_.forEach(n => tulisBaris_('Norma', {
        KodeTes: 'BIG5', Skala: s, Kelompok: '', Min: n[0], Max: n[1], Nilai: '', Kategori: n[2],
        Keterangan: 'Kategori kriteria (rata-rata jawaban butir), bukan norma populasi.',
      })));
    }
    setProp_('TAFSIR_V', '2');
    setProp_('VERSI_BANK', String(Date.now()));
  });
}

// Saran psikogram: nilai tiap aspek, rekomendasi, dan draf catatan.
function saranPsikogram_(kodeSesi, nit) {
  const id = idPeserta_(kodeSesi, nit);
  const peta = {}, perTes = {};
  let iq = '';
  baca_('Hasil').filter(r => r.Id === id).forEach(r => {
    const x = { skala: String(r.Skala), mentah: r.Mentah, nilai: r.Nilai, kategori: String(r.Kategori || '') };
    peta[r.KodeTes + ':' + r.Skala] = x;
    (perTes[r.KodeTes] = perTes[r.KodeTes] || []).push(x);
    if (r.Skala === 'IQ' && r.Nilai !== '' && iq === '') iq = Number(r.Nilai);
  });
  const p = peserta_(kodeSesi, nit, true) || {};
  const nrm = norma_();
  // Tafsiran MMPI (Keterangan norma) perlu dicari ulang karena lembar Hasil tidak menyimpannya.
  Object.keys(perTes).forEach(kt => perTes[kt].forEach(x => {
    const n = terapkanNorma_(kt, x.skala, Number(x.mentah), p);
    x.keterangan = n ? n.keterangan : '';
  }));
  const aspek = {};
  aspek_().forEach(a => {
    if (nrm.some(r => r.tes === 'ASPEK' && r.skala === a.kode)) {
      const sumber = a.rumus.filter(k => k[0] !== '-' && peta[k]);
      const v = sumber.map(k => angkaHasil_(peta[k])).filter(x => !isNaN(x));
      if (!v.length) return;
      const dasar = Math.round(v.reduce((x, y) => x + y, 0) / v.length * 100) / 100;
      const n = terapkanNorma_('ASPEK', a.kode, dasar, p);
      aspek[a.kode] = { dasar: dasar, saran: n && n.nilai !== '' ? Number(n.nilai) : null, sumber: sumber,
        rinci: sumber.map(k => k + ' ' + fmt_(angkaHasil_(peta[k])) + (peta[k].kategori ? ' (' + peta[k].kategori + ')' : '')) };
      return;
    }
    const rinci = [], nilai = [];
    a.rumus.forEach(ref => {
      const balik = ref[0] === '-';
      const k = balik ? ref.slice(1).trim() : ref;
      const x = peta[k];
      if (!x) return;
      const v = nilaiLima_(x.kategori);
      if (v === null) return;
      const akhir = balik ? 6 - v : v;
      nilai.push(akhir);
      rinci.push((balik ? '−' : '') + k + ' ' + x.kategori + ' → ' + akhir);
    });
    if (!nilai.length) return;
    const dasar = Math.round(nilai.reduce((x, y) => x + y, 0) / nilai.length * 100) / 100;
    aspek[a.kode] = { dasar: dasar, saran: Math.max(1, Math.min(5, Math.round(dasar))), sumber: rinci.map(x => x.split(' ')[0]), rinci: rinci };
  });

  // ---- Rekomendasi dan draf catatan ----
  const nama = {};
  aspek_().forEach(a => { nama[a.kode] = a.nama; });
  const kode = Object.keys(aspek).filter(k => aspek[k].saran);
  const alasan = [], catatan = [];
  let rek = '';
  if (kode.length >= 3) {
    const v = kode.map(k => aspek[k].saran);
    const rata = v.reduce((x, y) => x + y, 0) / v.length, min = Math.min.apply(null, v);
    let tingkat = rata >= 4 && min >= 3 ? 0 : rata >= 3.4 && min >= 2 ? 1 : rata >= 2.8 ? 2 : rata >= 2.2 ? 3 : 4;
    alasan.push('Rata-rata ' + kode.length + ' aspek ' + fmt_(Math.round(rata * 100) / 100) + ', terendah ' + min + '.');
    const batasi = (t, sebab) => { if (tingkat < t) tingkat = t; alasan.push(sebab); };
    if (iq !== '' && iq < 90) batasi(2, 'IQ ' + iq + ' di bawah rata-rata.');
    const mmpi = perTes.MMPI || [];
    const naik = mmpi.filter(x => KLINIS_MMPI.indexOf(x.skala) >= 0 && tingkat_(x.kategori) > 0);
    const rgM = mmpi.length ? ringkasTes_('MMPI', mmpi, 'Kepribadian') : null;
    if (rgM && /^Validitas diragukan/.test(rgM.teks)) alasan.push('Validitas profil MMPI diragukan: pertimbangkan tes ulang.');
    if (naik.length) batasi(2, 'Skala klinis MMPI menonjol (' + naik.map(x => x.skala).join(', ') + '): perlu wawancara klinis.');
    const cbi = (perTes.CBI || []).find(x => x.skala === 'ALL');
    if (cbi && tingkat_(cbi.kategori) > 0) batasi(3, 'Indeks perilaku kontraproduktif (CBI) tinggi.');
    rek = REKOMENDASI[tingkat];
  } else alasan.push('Aspek yang dapat dihitung kurang dari 3; rekomendasi belum disarankan.');

  const kuat = kode.filter(k => aspek[k].saran >= 4).map(k => nama[k]);
  const lemah = kode.filter(k => aspek[k].saran <= 2).map(k => nama[k]);
  if (iq !== '') catatan.push('Taraf kecerdasan: IQ ' + iq + ((peta['IST:IQ'] || peta['CFIT3:IQ'] || peta['WPT:IQ'] || peta['SPM:IQ'] || {}).kategori ? ' (' + (peta['IST:IQ'] || peta['CFIT3:IQ'] || peta['WPT:IQ'] || peta['SPM:IQ']).kategori + ')' : '') + '.');
  if (kuat.length) catatan.push('Kekuatan: ' + kuat.join(', ') + '.');
  if (lemah.length) catatan.push('Perlu pengembangan: ' + lemah.join(', ') + '.');
  Object.keys(perTes).forEach(kt => {
    if (kt === 'MMPI' || /^(IST|CFIT3|WPT|SPM)$/.test(kt)) return;
    const t = (bank_().tes.find(x => x.kode === kt) || {});
    const rg = ringkasTes_(kt, perTes[kt], t.kategori);
    if (rg.teks && /Gaya kepemimpinan|Tipe DISC|Dominan|Risiko/.test(rg.teks)) catatan.push((t.nama || kt) + ': ' + rg.teks + '.');
  });
  if (perTes.MMPI) {
    const rg = ringkasTes_('MMPI', perTes.MMPI, 'Kepribadian');
    catatan.push('MMPI: ' + rg.teks + '.' + (rg.poin.length ? ' ' + rg.poin.join(' ') : ''));
  }
  return { iq: iq, aspek: aspek, rekomendasi: rek, alasan: alasan, catatan: catatan.join('\n') };
}
