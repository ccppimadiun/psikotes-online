// Grafik SVG sederhana tanpa pustaka luar (batang & garis), aman dicetak.
const Grafik = {
  batang(data, opsi) {
    opsi = opsi || {};
    const lebar = opsi.lebar || 640, tinggiBatang = 26, jarak = 8, kiri = opsi.kiri || 150, kanan = 56;
    const tinggi = data.length * (tinggiBatang + jarak) + 10;
    const nilai = data.map(d => Number(d.nilai) || 0);
    const maks = opsi.maks || Math.max.apply(null, nilai.concat([1]));
    const min = Math.min(0, Math.min.apply(null, nilai.concat([0])));
    const rentang = (maks - min) || 1;
    const sx = v => kiri + ((v - min) / rentang) * (lebar - kiri - kanan);
    let s = '<svg class="grafik" viewBox="0 0 ' + lebar + ' ' + tinggi + '" role="img" aria-label="' + esc(opsi.judul || 'Grafik batang') + '">';
    if (min < 0) s += '<line x1="' + sx(0) + '" x2="' + sx(0) + '" y1="0" y2="' + tinggi + '" stroke="#9aa6b4" stroke-width="1"/>';
    data.forEach((d, i) => {
      const y = 5 + i * (tinggiBatang + jarak), v = Number(d.nilai) || 0;
      const x0 = sx(Math.min(0, v)), x1 = sx(Math.max(0, v));
      s += '<text x="' + (kiri - 8) + '" y="' + (y + tinggiBatang / 2 + 4) + '" text-anchor="end" font-size="12" fill="#1c2733">' + esc(d.label) + '</text>';
      s += '<rect x="' + (kiri) + '" y="' + y + '" width="' + (lebar - kiri - kanan) + '" height="' + tinggiBatang + '" fill="#f1f4f8" rx="4"/>';
      s += '<rect x="' + x0 + '" y="' + y + '" width="' + Math.max(1, x1 - x0) + '" height="' + tinggiBatang + '" fill="' + (v < 0 ? '#c62f2f' : (d.warna || '#0b3d6e')) + '" rx="4"/>';
      s += '<text x="' + (lebar - kanan + 6) + '" y="' + (y + tinggiBatang / 2 + 4) + '" font-size="12" font-weight="600" fill="#1c2733">' + esc(d.teks !== undefined ? d.teks : v) + '</text>';
    });
    return s + '</svg>';
  },

  // Profil psikogram: sumbu-x aspek, sumbu-y 1–5, satu garis per sumber (seleksi, asesmen rutin, …).
  profil(aspek, seri) {
    const WARNA = ['#0b3d6e', '#e8891d', '#1f8a4c', '#8e44ad', '#c62f2f', '#16a2b8'];
    const lebar = 760, tinggi = 300, ki = 34, ka = 14, at = 14, ba = 66;
    const n = aspek.length;
    const sx = i => ki + (n <= 1 ? 0 : (i / (n - 1)) * (lebar - ki - ka));
    const sy = v => at + (1 - (v - 1) / 4) * (tinggi - at - ba);
    let s = '<svg class="grafik" viewBox="0 0 ' + lebar + ' ' + (tinggi + seri.length * 16) + '" role="img" aria-label="Profil psikogram">';
    for (let v = 1; v <= 5; v++) {
      s += '<line x1="' + ki + '" x2="' + (lebar - ka) + '" y1="' + sy(v) + '" y2="' + sy(v) + '" stroke="' + (v === 3 ? '#c9d2dd' : '#eef1f5') + '"/>';
      s += '<text x="' + (ki - 8) + '" y="' + (sy(v) + 4) + '" text-anchor="end" font-size="11" fill="#5b6878">' + v + '</text>';
    }
    aspek.forEach((a, i) => {
      s += '<text transform="translate(' + (sx(i) + 3) + ',' + (tinggi - ba + 10) + ') rotate(40)" font-size="10" fill="#1c2733">' + esc(a.urutan + '. ' + a.nama.replace(/^Kemampuan /, 'K. ').slice(0, 22)) + '</text>';
    });
    seri.forEach((r, k) => {
      const w = WARNA[k % WARNA.length];
      let jalur = '', mulai = true;
      aspek.forEach((a, i) => {
        const v = Number(r.nilai[a.kode]);
        if (!v) { mulai = true; return; }
        jalur += (mulai ? 'M' : 'L') + sx(i) + ' ' + sy(v) + ' ';
        mulai = false;
        s += '<circle cx="' + sx(i) + '" cy="' + sy(v) + '" r="3.5" fill="' + w + '"/>';
      });
      s += '<path d="' + jalur + '" fill="none" stroke="' + w + '" stroke-width="2"' + (k < seri.length - 1 ? ' stroke-opacity=".75"' : '') + '/>';
      s += '<rect x="' + ki + '" y="' + (tinggi + k * 16 - 2) + '" width="12" height="4" fill="' + w + '"/><text x="' + (ki + 18) + '" y="' + (tinggi + k * 16 + 3) + '" font-size="11" fill="#1c2733">' + esc(r.label) + '</text>';
    });
    return s + '</svg>';
  },

  garis(nilai, opsi) {
    opsi = opsi || {};
    const lebar = opsi.lebar || 680, tinggi = opsi.tinggi || 220, ki = 36, ka = 12, at = 12, ba = 28;
    const maks = Math.max.apply(null, nilai.concat([1])), min = Math.min(0, Math.min.apply(null, nilai));
    const n = nilai.length;
    const sx = i => ki + (n <= 1 ? 0 : (i / (n - 1)) * (lebar - ki - ka));
    const sy = v => at + (1 - (v - min) / ((maks - min) || 1)) * (tinggi - at - ba);
    let s = '<svg class="grafik" viewBox="0 0 ' + lebar + ' ' + tinggi + '" role="img" aria-label="' + esc(opsi.judul || 'Grafik garis') + '">';
    for (let k = 0; k <= 4; k++) {
      const v = min + (maks - min) * k / 4, y = sy(v);
      s += '<line x1="' + ki + '" x2="' + (lebar - ka) + '" y1="' + y + '" y2="' + y + '" stroke="#e5eaf0"/>';
      s += '<text x="' + (ki - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#5b6878">' + Math.round(v) + '</text>';
    }
    const langkah = Math.max(1, Math.ceil(n / 15));
    for (let i = 0; i < n; i += langkah) s += '<text x="' + sx(i) + '" y="' + (tinggi - 10) + '" text-anchor="middle" font-size="10" fill="#5b6878">' + (i + 1) + '</text>';
    if (opsi.tren && n > 1) {
      const rata = nilai.reduce((a, b) => a + b, 0) / n, xm = (n - 1) / 2;
      let sxy = 0, sxx = 0;
      nilai.forEach((v, i) => { sxy += (i - xm) * (v - rata); sxx += (i - xm) * (i - xm); });
      const b = sxx ? sxy / sxx : 0;
      s += '<line x1="' + sx(0) + '" y1="' + sy(rata - b * xm) + '" x2="' + sx(n - 1) + '" y2="' + sy(rata + b * xm) + '" stroke="#e8891d" stroke-width="2" stroke-dasharray="6 4"/>';
    }
    s += '<polyline fill="none" stroke="#0b3d6e" stroke-width="2" points="' + nilai.map((v, i) => sx(i) + ',' + sy(v)).join(' ') + '"/>';
    if (opsi.titik2) opsi.titik2.forEach((v, i) => { if (v) s += '<circle cx="' + sx(i) + '" cy="' + sy(nilai[i]) + '" r="3" fill="#c62f2f"/>'; });
    return s + '</svg>';
  },
};
