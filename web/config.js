// Pengaturan frontend. Setelah men-deploy Apps Script sebagai Aplikasi Web, tempel URL /exec-nya di API_URL.
window.KONFIG = {
  API_URL: /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? '/api' // server uji lokal (uji-lokal/server.js)
    : 'https://script.google.com/macros/s/AKfycbzeJ8dVZU9eyAJ8J543h9F2jgE8Tfq9JkbHsf7Jw0Y0jj17Ei3iH7NI-VscmcX360TsKQ/exec',
  NAMA_APLIKASI: 'Psikotes Online Taruna',
  INSTANSI: 'Politeknik Perkeretaapian Indonesia Madiun',
  UNIT: 'Layanan Psikologi & Konseling Taruna',
  LOGO: 'https://ppi.ac.id/wp-content/uploads/2021/02/new-logo-api.png',
  SIMPAN_OTOMATIS_DETIK: 40, // jeda simpan otomatis ke server selama mengerjakan
};
