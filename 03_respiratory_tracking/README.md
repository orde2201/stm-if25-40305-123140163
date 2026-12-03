# Respiratory Tracking — IF25-40305 Tugas 3 (NIM 123140163)

**URL app:** _isi_
**Video demo:** _isi_

## Cara menjalankan
- Lokal: `python -m http.server 8000` di folder ini, lalu buka `http://localhost:8000`.
- Online: GitHub Pages (HTTPS).

## Cara pakai
1. Tekan **Mulai kamera** dan izinkan akses.
2. Pilih **Metode A** (tarik kotak ROI di video) atau **Metode B** (bahu dideteksi otomatis).
3. Tunggu sampai data cukup; angka napas/menit akan muncul.

## Rancangan pipeline
_Tulis sendiri: diagram, apa yang dilacak, cara menjadi sinyal, urutan preprocessing, cara menghitung laju, dan alasan tiap langkah._

## Parameter penting
| Parameter | Nilai | Alasan |
|---|---|---|
| Tracker metode A | Farneback | |
| Ringkasan gerak A | mean | |
| CLAHE / Gaussian blur (A) | ya / tidak | |
| Titik bahu (B) | keduanya | |
| Normalisasi lebar bahu (B) | ya | |
| Resampling | 15 Hz | |
| Preprocessing sinyal tambahan | tidak ada | |
| Estimator | puncak | |
| Jendela / data minimum | 30 dtk / 15 dtk | |
| Rentang frekuensi | 0,1–0,7 Hz | |
| Prominence puncak | 0,2 × simpangan baku | |

## Sinyal sebelum dan sesudah preprocessing
_Tambahkan tangkapan layar di `img/` dan jelaskan pengaruhnya pada angka napas._

## Uji mandiri (hitung manual 1 menit)
| Kecepatan | Metode | Manual (napas/menit) | App | Galat absolut |
|---|---|---|---|---|
| pelan | A | | | |
| pelan | B | | | |
| normal | A | | | |
| normal | B | | | |
| cepat | A | | | |
| cepat | B | | | |

## Kesimpulan
_Metode dan preprocessing terbaik menurut hasil uji._

## Keterbatasan
_Isi dari pengamatanmu._

## Privasi
Video diproses sepenuhnya di browser dan tidak disimpan atau diunggah. Library dan model diunduh dari jsDelivr dan Google Storage.

## Bagian yang dibantu AI
Kode UI, akses kamera, grafik, integrasi MediaPipe/OpenCV.js, implementasi fungsi pemrosesan sinyal, panel pengaturan, dan kerangka README ini dibuat dengan bantuan AI (Claude).
