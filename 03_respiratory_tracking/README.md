# Respiratory Tracking

IF25-40305 Sistem Teknologi Multimedia, Tugas 3 (individu). NIM 123140163.

- **URL app:** https://orde2201.github.io/stm-if25-40305-123140163/03_respiratory_tracking/
- **Video demo:** https://drive.google.com/file/d/1Gl8HW652Uof1eIQU7fcaC4rCvp7bgDi-/view?usp=sharing

Aplikasi webcam di browser yang melacak gerakan napas, menampilkan sinyal sekitar 30 detik terakhir, dan memperkirakan laju napas per menit.

## Cara pakai
1. Buka URL app, tekan **Mulai kamera**, lalu izinkan akses kamera.
2. Duduk tegak dan diam, jarak sekitar 50–100 cm, kedua bahu terlihat utuh, cahaya dari depan.
3. Pilih metode:
   - **Metode A (klasik):** tarik kotak ROI pada video.
   - **Metode B (pose):** bahu dideteksi otomatis.
4. Tunggu minimal 15 detik sampai angka napas/menit muncul. Tekan **Reset sinyal** untuk mengulang.
5. **Unduh sinyal (CSV)** menyimpan sinyal mentah dan hasil proses.

## Cara menjalankan lokal
```bash
cd 03_respiratory_tracking
python -m http.server 8000
```
Buka `http://localhost:8000`. Perlu internet untuk mengunduh library dan model.

## Isi folder
| File | Fungsi |
|---|---|
| `index.html`, `style.css` | Tampilan |
| `app.js` | Kamera, metode A (OpenCV.js) dan B (MediaPipe Pose Landmarker lite), grafik |
| `dsp.js` | Fungsi pemrosesan sinyal dan estimasi laju |
| `config.js` | Parameter pipeline |
| `img/` | Grafik dan tangkapan layar |

## Rancangan pipeline
<!-- TULIS SENDIRI: diagram dan alasan tiap langkah. -->

### Diagram
Metode A: [Webcam Frame] -> [ROI Manual] -> [CLAHE / Gaussian Blur (opsional)] -> [Farneback Optical Flow] -> [Mean Gerak] -> [Resampling 15 Hz] -> [Jendela 30 dtk (min 15 dtk)] -> [Deteksi Puncak (0,1-0,7 Hz, prom. 0,2*std)] -> [Laju Napas/Menit (update 1 dtk)] -> [Grafik UI & CSV]

Metode B: [Webcam Frame] -> [MediaPipe Pose Lite] -> [Landmark Bahu Kiri & Kanan] -> [Normalisasi Lebar Bahu] -> [Sinyal Vertikal Bahu] -> [Resampling 15 Hz] -> [Jendela 30 dtk (min 15 dtk)] -> [Deteksi Puncak (0,1-0,7 Hz, prom. 0,2*std)] -> [Laju Napas/Menit (update 1 dtk)] -> [Grafik UI & CSV]

### Alasan tiap langkah

## Parameter penting
## Parameter penting
| Parameter | Nilai | Alasan |
|---|---|---|
| Tracker metode A | Farneback | Menghitung aliran optik padat pada seluruh piksel di dalam kotak ROI agar gerakan halus dada/bahu tetap tertangkap meski tidak ada sudut tajam yang menonjol. |
| Ringkasan gerak (A) | mean | Merata-ratakan vektor gerak di area ROI untuk meredam variasi lokal acak pada piksel individual. |
| CLAHE / Gaussian blur (A) | ya / tidak | Menyesuaikan kontras lokal atau menghaluskan derau piksel sebelum aliran optik dihitung agar perubahan cahaya tidak memicu gerak semu. |
| Titik bahu (B) | keduanya | Menggabungkan landmark bahu kiri dan kanan agar estimasi naik-turun bahu lebih stabil dibanding satu titik saja. |
| Normalisasi lebar bahu (B) | ya | Menjadikan pergeseran posisi relatif terhadap jarak antar-bahu sehingga perubahan jarak duduk ke kamera tidak mengubah skala sinyal. |
| Resampling | 15 Hz | Menyeragamkan interval waktu sampel dari frame rate webcam yang tidak selalu konstan, sekaligus jauh di atas batas frekuensi napas tertinggi. |
| Preprocessing sinyal tambahan | tidak ada | Menjaga bentuk gelombang dan fase puncak tetap utuh tanpa distorsi filter tambahan, dengan derau frekuensi tinggi ditekan lewat deteksi puncak/rentang frekuensi. |
| Estimator | puncak | Menghitung interval antar-puncak siklus napas secara langsung pada domain waktu agar mudah dipantau pada jendela 30 detik. |
| Jendela / data minimum | 30 dtk / 15 dtk | Jendela 30 detik memberi cukup siklus napas agar rata-rata stabil, sedangkan batas minimum 15 detik mempercepat munculnya estimasi awal setelah mulai atau reset. |
| Rentang frekuensi | 0,1–0,7 Hz | Menyeleksi laju napas wajar (6–42 napas/menit) dan menyaring osilasi terlalu lambat (drift) maupun fluktuasi terlalu cepat. |
| Prominence puncak | 0,2 × simpangan baku | Menyaring riak kecil di sekitar puncak utama agar tidak terhitung sebagai napas terpisah, sambil tetap adaptif terhadap amplitudo sinyal pengguna. |
| Selang pembaruan angka | 1 dtk | Memberikan pembaruan tampilan yang responsif tanpa membuat angka berkedip terlalu cepat setiap frame. |

## Sinyal sebelum dan sesudah preprocessing
<!-- Simpan tangkapan layar di img/ dengan nama di bawah, lalu tulis pengaruhnya pada angka napas. -->
metode A
![Metode A](img/methodA.png)

metode B
![Metode B](img/methodB.png)

## Uji mandiri (hitung manual 1 menit)
Galat = |app − manual|.

| Kecepatan | Metode | Manual (napas/menit) | App | Galat |
|---|---|---|---|---|
| pelan | A | 10 | 10,4 | 0,4 |
| pelan | B | 10 | 19,2 | 9,2 |
| normal | A | 14 | 14,1 | 0,1 |
| normal | B | 14 | 22,3 | 8,3 |
| cepat | A | 27 | 27,3 | 0,3 |
| cepat | B | 27 | 30,4 | 3,4 |

**Rata-rata galat:** A = 0,27 napas/menit, B = 6,97 napas/menit

## Kesimpulan
Pada uji ini, Metode A memiliki rata-rata galat lebih kecil (0,27) daripada Metode B (6,97). Metode B menghasilkan angka lebih tinggi dari hitungan manual pada ketiga kecepatan.

<!-- Tambahkan pendapatmu: preprocessing terbaik dan penyebab selisihnya. -->

## Keterbatasan
- Metode B meleset 3,4 sampai 9,2 napas/menit pada uji mandiri, terbesar saat napas pelan.
- Metode A memerlukan kotak ROI yang ditarik manual.
- Angka baru muncul setelah minimal 15 detik data.
- Rentang jarak antarpuncak yang diterima dibatasi 0,1–0,7 Hz (6–42 napas/menit).
- Uji hanya mencakup satu orang dan satu hasil per kondisi.

## Privasi
Video diproses sepenuhnya di browser, tidak disimpan dan tidak diunggah ke server. Library dan model diunduh dari jsDelivr dan Google Storage.

## Bagian yang dibantu AI
AI (Claude) membantu menulis kode UI, akses kamera, grafik, integrasi MediaPipe dan OpenCV.js, fungsi pemrosesan sinyal, panel pengaturan untuk eksperimen (dihapus pada versi akhir), debugging, panduan deploy, dan kerangka README serta bagian faktualnya. AI juga menjelaskan opsi pengaturan dan menunjukkan risiko teknis. Nilai parameter di `config.js` dipilih oleh mahasiswa.