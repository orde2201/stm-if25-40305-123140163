// Konfigurasi pipeline pilihan mahasiswa.
window.PIPELINE_CONFIG = {
  method: null,          // dipilih lewat tombol: "A" (klasik) | "B" (pose)
  image: { clahe: true, blur: false },
  a: { tracker: "farneback", reduce: "mean" },
  b: { points: "both", normalize: true },
  resampleHz: 15,
  steps: [],
  estimator: "peaks",
  windowSec: 30,
  minSec: 15,
  band: { lo: 0.1, hi: 0.7 },
  peaks: { minProminence: 0.2 },
  updateSec: 1
};
