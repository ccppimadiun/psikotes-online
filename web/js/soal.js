// Penampil soal untuk semua jenis subtes: PG, ISIAN, PASANGAN, LIKERT, MOSTLEAST.
const Soal = {
  HURUF: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],

  terjawab(jenis, v) {
    if (jenis === 'MOSTLEAST') return !!(v && v.m && v.l);
    return v !== undefined && v !== null && v !== '';
  },

  isiOpsi(t) {
    if (/^img:/i.test(t)) return el('img', { src: t.slice(4), alt: 'Pilihan bergambar', draggable: 'false' });
    return el('span', {}, t);
  },

  // ubah(nilaiBaru) dipanggil setiap jawaban berubah.
  render(wadah, q, jenis, atur, nilai, ubah, opsi) {
    opsi = opsi || {};
    atur = atur || {};
    wadah.innerHTML = '';
    if (q.teks && jenis !== 'PASANGAN') wadah.appendChild(el('div', { class: 'teks-soal' }, q.teks));
    if (q.teks && jenis === 'PASANGAN') wadah.appendChild(el('div', { class: 'teks-soal redup' }, q.teks));
    if (q.gambar) wadah.appendChild(el('img', { class: 'gambar-soal', src: q.gambar, alt: 'Gambar soal', draggable: 'false' }));
    const f = Soal['r' + jenis];
    if (f) f.call(Soal, wadah, q, atur, nilai, ubah, opsi);
  },

  rPG(wadah, q, atur, nilai, ubah) {
    const maks = Number(atur.pilih || 1);
    const bergambar = q.opsi.some(o => /^img:/i.test(o.t));
    // Opsi tanpa teks (pilihan sudah tergambar di soal, mis. CFIT): tampilkan tombol huruf dalam satu baris.
    // "huruf=angka" (mis. SPM): pilihan ditampilkan sebagai nomor 1, 2, 3, … sesuai nomor pada gambar soal.
    const angka = atur.huruf === 'angka';
    const hurufSaja = angka || q.opsi.every(o => !String(o.t || '').trim());
    const kotak = el('div', { class: 'opsi' + (bergambar ? ' gambar' : '') + (hurufSaja ? ' huruf-saja' : ''), role: maks > 1 ? 'group' : 'radiogroup' });
    let pilih = String(nilai || '').split(',').filter(Boolean);
    const gambar = () => $$('.pilihan', kotak).forEach(b => {
      const on = pilih.indexOf(b.dataset.h) >= 0;
      b.classList.toggle('dipilih', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    q.opsi.forEach(o => {
      kotak.appendChild(el('button', {
        type: 'button', class: 'pilihan', 'data-h': o.h, role: maks > 1 ? 'checkbox' : 'radio',
        onclick: () => {
          if (maks > 1) {
            const i = pilih.indexOf(o.h);
            if (i >= 0) pilih.splice(i, 1);
            else { if (pilih.length >= maks) pilih.shift(); pilih.push(o.h); }
          } else pilih = [o.h];
          gambar();
          ubah(pilih.slice().sort().join(','));
        },
      }, angka ? [el('span', { class: 'huruf' }, String(Soal.HURUF.indexOf(o.h) + 1))] : [el('span', { class: 'huruf' }, o.h), Soal.isiOpsi(o.t)]));
    });
    if (maks > 1) wadah.appendChild(el('p', { class: 'redup kecil' }, 'Pilih ' + maks + ' jawaban.'));
    wadah.appendChild(kotak);
    gambar();
  },

  rISIAN(wadah, q, atur, nilai, ubah, opsi) {
    const angka = /^(ya|y|1)$/i.test(atur.angka || '');
    const inp = el('input', {
      type: 'text', class: 'isian-jawab', inputmode: angka ? 'decimal' : 'text', maxlength: '60', autocomplete: 'off',
      spellcheck: 'false', placeholder: angka ? 'Ketik angka jawaban' : 'Ketik jawaban', 'aria-label': 'Jawaban',
    });
    inp.value = nilai || '';
    inp.style.maxWidth = '360px';
    inp.style.fontSize = '1.15rem';
    inp.addEventListener('input', () => ubah(inp.value.trim()));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && opsi.enter) { e.preventDefault(); opsi.enter(); } });
    wadah.appendChild(inp);
    if (opsi.fokus !== false) setTimeout(() => inp.focus(), 30);
  },

  rPASANGAN(wadah, q, atur, nilai, ubah) {
    const kotak = el('div', { class: 'pasangan', role: 'radiogroup' });
    q.opsi.slice(0, 2).forEach(o => {
      const b = el('button', { type: 'button', class: 'pilihan' + (nilai === o.h ? ' dipilih' : ''), role: 'radio' },
        [el('span', { class: 'huruf' }, o.h), Soal.isiOpsi(o.t)]);
      b.onclick = () => { $$('.pilihan', kotak).forEach(x => x.classList.remove('dipilih')); b.classList.add('dipilih'); ubah(o.h); };
      kotak.appendChild(b);
    });
    wadah.appendChild(kotak);
  },

  rLIKERT(wadah, q, atur, nilai, ubah) {
    const n = Number(atur.skala || 5);
    const label = String(atur.label || '').split('|');
    const kotak = el('div', { class: 'likert', role: 'radiogroup', style: '--n:' + n });
    for (let i = 1; i <= n; i++) {
      const b = el('button', { type: 'button', class: 'pilihan' + (Number(nilai) === i ? ' dipilih' : ''), role: 'radio' },
        [el('span', { class: 'huruf' }, String(i)), el('span', {}, label[i - 1] || '')]);
      b.onclick = () => { $$('.pilihan', kotak).forEach(x => x.classList.remove('dipilih')); b.classList.add('dipilih'); ubah(i); };
      kotak.appendChild(b);
    }
    wadah.appendChild(kotak);
  },

  rMOSTLEAST(wadah, q, atur, nilai, ubah) {
    let v = Object.assign({}, nilai || {});
    const tb = el('table', { class: 'tabel-ml' });
    tb.appendChild(el('tr', {}, [el('th', {}, ''), el('th', { class: 'pk' }, 'Paling sesuai'), el('th', { class: 'pk' }, 'Paling tidak sesuai')]));
    const gambar = () => {
      $$('.bulat', tb).forEach(b => b.classList.toggle('dipilih', v[b.dataset.j] === b.dataset.h));
    };
    q.opsi.forEach(o => {
      const tP = el('button', { type: 'button', class: 'bulat p', 'data-j': 'm', 'data-h': o.h, 'aria-label': 'Paling sesuai: ' + o.t }, 'P');
      const tK = el('button', { type: 'button', class: 'bulat k', 'data-j': 'l', 'data-h': o.h, 'aria-label': 'Paling tidak sesuai: ' + o.t }, 'K');
      tP.onclick = () => { v.m = o.h; if (v.l === o.h) delete v.l; gambar(); ubah(Object.assign({}, v)); };
      tK.onclick = () => { v.l = o.h; if (v.m === o.h) delete v.m; gambar(); ubah(Object.assign({}, v)); };
      tb.appendChild(el('tr', {}, [el('td', {}, [Soal.isiOpsi(o.t)]), el('td', { class: 'pk' }, tP), el('td', { class: 'pk' }, tK)]));
    });
    wadah.appendChild(tb);
    gambar();
  },

  // Penilaian contoh soal (hanya untuk umpan balik latihan; penilaian sebenarnya di server).
  benarContoh(jenis, kunci, v) {
    if (!kunci) return null;
    if (jenis === 'PG') {
      const k = String(kunci).toUpperCase().replace(/\s/g, '');
      if (k.indexOf('=') >= 0) return k.split('|').some(x => x.split('=')[0] === String(v) && Number(x.split('=')[1]) > 0);
      return k.split(',').sort().join(',') === String(v || '').split(',').sort().join(',');
    }
    if (jenis === 'ISIAN') {
      const n = s => { const t = String(s || '').toLowerCase().trim(); return /^-?\d+([.,]\d+)?$/.test(t) ? String(Number(t.replace(',', '.'))) : t.replace(/[^a-z0-9]/g, ''); };
      return String(kunci).split('|').some(x => n(x.replace(/=\s*\d+([.,]\d+)?\s*$/, '')) === n(v));
    }
    return null;
  },

  teksKunci(jenis, kunci) {
    if (jenis === 'PG') return String(kunci).split('|')[0].split('=')[0];
    return String(kunci).split('|')[0].replace(/=\s*\d+([.,]\d+)?\s*$/, '');
  },
};
