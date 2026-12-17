#!/usr/bin/env bash
# Sinkronisasi otomatis psikotes-online setelah Claude Code selesai bekerja (dipanggil hook "Stop").
#   1. Bila ada perubahan: commit lalu push ke GitHub (ccppimadiun) → GitHub Pages terbit otomatis.
#   2. Bila apps-script/ berubah sejak deploy terakhir: uji simulator, lalu clasp push + perbarui deployment
#      Aplikasi Web (URL /exec tetap) memakai akun Google yang disimpan clasp untuk proyek ini.
# Pengaturan lokal (tidak ikut repositori): alat/sinkron.conf → DEPLOYMENT_ID=..., CLASP_USER=...
# Mematikan sementara: buat berkas alat/.jeda
set -u
AKAR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$AKAR" || exit 0
pesan() { printf '{"systemMessage": %s}\n' "$(printf '%s' "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.stringify(s)))')"; }

[ -f alat/.jeda ] && exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
[ -f alat/sinkron.conf ] && . alat/sinkron.conf
LOG="$(git rev-parse --git-dir)/sinkron.log"
laporan=()

# ---------- 1. GitHub ----------
if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -q -m "Pembaruan otomatis dari Claude Code ($(date '+%Y-%m-%d %H:%M'))" >>"$LOG" 2>&1
fi
if git remote get-url origin >/dev/null 2>&1; then
  if [ -n "$(git log origin/main..main --oneline 2>/dev/null)" ] || ! git rev-parse -q --verify origin/main >/dev/null; then
    if git push -q origin main >>"$LOG" 2>&1; then laporan+=("GitHub: terkirim ($(git rev-parse --short HEAD))")
    else laporan+=("GitHub: GAGAL push — lihat $LOG"); fi
  fi
fi

# ---------- 2. Apps Script ----------
PENANDA="$(git rev-parse --git-dir)/apps-script-terakhir"
terakhir="$(cat "$PENANDA" 2>/dev/null || echo '')"
sekarang="$(git log -1 --format=%H -- apps-script)"
if [ -n "${DEPLOYMENT_ID:-}" ] && [ -f .clasp.json ] && [ -n "$sekarang" ] && [ "$sekarang" != "$terakhir" ]; then
  DATA_UJI="$(git rev-parse --git-dir)/data-uji.json"; rm -f "$DATA_UJI"
  DATA_UJI="$DATA_UJI" PORT=8797 node uji-lokal/server.js >"$LOG.server" 2>&1 &
  SRV=$!
  sleep 3
  if PORT=8797 node uji-lokal/uji-api.js >>"$LOG" 2>&1 && PORT=8797 node uji-lokal/uji-fitur.js >>"$LOG" 2>&1; then
    kill "$SRV" 2>/dev/null
    U=(); [ -n "${CLASP_USER:-}" ] && U=(--user "$CLASP_USER")
    if clasp "${U[@]}" push --force >>"$LOG" 2>&1 &&
       clasp "${U[@]}" deploy --deploymentId "$DEPLOYMENT_ID" --description "Claude $(git rev-parse --short HEAD)" >>"$LOG" 2>&1; then
      echo "$sekarang" >"$PENANDA"
      laporan+=("Apps Script: diperbarui (URL /exec tetap)")
    else laporan+=("Apps Script: GAGAL clasp — lihat $LOG"); fi
  else
    kill "$SRV" 2>/dev/null
    laporan+=("Apps Script: TIDAK dikirim, uji simulator gagal — lihat $LOG")
  fi
  rm -f "$DATA_UJI"
fi

if [ ${#laporan[@]} -gt 0 ]; then gabung="${laporan[0]}"; for x in "${laporan[@]:1}"; do gabung="$gabung · $x"; done; pesan "Sinkron psikotes-online → $gabung"; fi
exit 0
