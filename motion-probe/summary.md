# Laporan Motion Probe

Verdict: **PASS**, p95 11.6 ms, 0 frame jatuh, budget 16.7 ms.

Perangkat: vivo vivo 1808 · Android 8.1.0

| transisi | target | durasi | p95 | jatuh | verdict |
|---|---|---|---|---|---|
| kartu:buka | 420 | 446.1 | 15.8 | 0 | PASS |
| kartu:tutup | 300 | 321.9 | 10.4 | 0 | PASS |
| laci:buka | — | 331.3 | 10.3 | 0 | PASS |
| laci:tutup | — | 321.9 | 10.0 | 0 | PASS |
| tab:geser | 320 | 342.8 | 11.6 | 0 | PASS |

## Temuan

1. Semua 5 transisi dinilai PASS. Tidak ada yang melewati ambang durasi 15 persen, tidak ada frame jatuh, dan p95 di bawah 1,25x budget.
2. p95 seluruh run 11.6 ms, sekitar 31 persen headroom di bawah budget 16.7 ms per frame. Rata-rata frame masih di dalam anggaran.
3. Nol frame jatuh. Artinya tidak ada satu frame pun yang lewat 1,5x budget, jadi gerakan tidak punya titik patah yang terukur di perangkat ini.
4. Frame terburuk 22.0 ms di kartu:buka, 1.3x budget. Masih di bawah ambang 1,5x, tapi ini frame pertama setelah gerak mulai, jadi biaya awalnya paling mahal.
5. Transisi paling berat menurut p95 adalah kartu:buka (15.8 ms, — frame). Kalau nanti ada regresi, mulai periksa dari sini.
6. kartu:buka: durasi 446.1 ms terhadap target 420 ms (+6.2 persen), masih di dalam toleransi 15 persen.
7. kartu:tutup: durasi 321.9 ms terhadap target 300 ms (+7.3 persen), masih di dalam toleransi 15 persen.
8. tab:geser: durasi 342.8 ms terhadap target 320 ms (+7.1 persen), masih di dalam toleransi 15 persen.
