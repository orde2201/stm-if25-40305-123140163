// Fungsi pemrosesan sinyal generik. Pilihan & urutannya ditentukan config.
(function (root) {
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };

  // Interpolasi linear sampel berstempel waktu (detik) ke grid seragam.
  function resample(samples, hz) {
    if (samples.length < 2) return { t: [], x: [] };
    const t = [], x = [], t0 = samples[0].t, t1 = samples[samples.length - 1].t;
    for (let i = 0, j = 0; t0 + i / hz <= t1 + 1e-9; i++) {
      const u = t0 + i / hz;
      while (j < samples.length - 2 && samples[j + 1].t < u) j++;
      const a = samples[j], b = samples[j + 1];
      t.push(u); x.push(a.v + (b.v - a.v) * Math.min(1, Math.max(0, (u - a.t) / (b.t - a.t || 1))));
    }
    return { t, x };
  }
  // Kurangi tren linear lokal pada jendela selebar `sec` (terpusat).
  function detrend(x, hz, sec) {
    const h = Math.max(1, Math.round(sec * hz / 2));
    return x.map((v, i) => {
      const lo = Math.max(0, i - h), hi = Math.min(x.length - 1, i + h);
      let n = 0, si = 0, sy = 0, sii = 0, siy = 0;
      for (let k = lo; k <= hi; k++) { const d = k - i; n++; si += d; sy += x[k]; sii += d * d; siy += d * x[k]; }
      const den = n * sii - si * si, m = den ? (n * siy - si * sy) / den : 0;
      return v - (sy - m * si) / n;
    });
  }
  function movavg(x, hz, sec) {
    const h = Math.max(0, Math.floor(sec * hz / 2));
    return x.map((_, i) => mean(x.slice(Math.max(0, i - h), i + h + 1)));
  }
  // Butterworth orde-2 (high-pass lalu low-pass), maju-mundur agar tanpa geser fase.
  function biquad(x, hz, fc, type) {
    const w = 2 * Math.PI * fc / hz, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
    const b = type === 'low' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
    const [b0, b1, b2] = b.map(v => v / a0), a1 = -2 * c / a0, a2 = (1 - al) / a0;
    let x1 = x[0], x2 = x[0], y1 = type === 'low' ? x[0] : 0, y2 = y1;
    return x.map(v => { const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y; return y; });
  }
  function bandpass(x, hz, lo, hi) {
    if (x.length < 4 || !(lo > 0) || !(hi > lo) || hi >= hz / 2) return x.slice();
    const n = Math.min(x.length - 1, Math.round(hz / lo)), L = x.length;
    // padding refleksi ganjil untuk mengurangi efek tepi
    let y = [];
    for (let i = n; i > 0; i--) y.push(2 * x[0] - x[i]);
    y = y.concat(x);
    for (let i = 1; i <= n; i++) y.push(2 * x[L - 1] - x[L - 1 - i]);
    const f = s => biquad(biquad(s, hz, lo, 'high'), hz, hi, 'low');
    y = f(f(y).reverse()).reverse();
    return y.slice(n, n + L);
  }
  function applySteps(x, hz, steps) {
    return steps.reduce((s, p) =>
      p.type === 'detrend' ? detrend(s, hz, p.sec) :
      p.type === 'movavg' ? movavg(s, hz, p.sec) :
      p.type === 'bandpass' ? bandpass(s, hz, p.lo, p.hi) : s, x.slice());
  }
  // Puncak spektrum (DFT dengan jendela Hann) di dalam [lo, hi] Hz.
  function rateFFT(x, hz, lo, hi) {
    const N = x.length, m = mean(x), df = 0.005, f = [], p = [];
    const w = x.map((v, i) => (v - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1))));
    for (let k = 0; lo + k * df <= hi + 1e-9; k++) {
      const q = lo + k * df; let re = 0, im = 0;
      for (let i = 0; i < N; i++) { const a = 2 * Math.PI * q * i / hz; re += w[i] * Math.cos(a); im -= w[i] * Math.sin(a); }
      f.push(q); p.push(re * re + im * im);
    }
    const best = p.indexOf(Math.max(...p));
    return p[best] > 1e-20 ? f[best] * 60 : null;
  }
  // Laju dari selang antar puncak.
  function ratePeaks(x, hz, lo, hi, prom) {
    const s = std(x); if (!(s > 1e-12)) return null;
    const gap = hz / hi, peaks = [];
    for (let i = 1; i < x.length - 1; i++) {
      if (!(x[i] > x[i - 1] && x[i] >= x[i + 1])) continue;
      const side = d => { let min = x[i]; for (let k = i + d; k >= 0 && k < x.length && x[k] <= x[i]; k += d) min = Math.min(min, x[k]); return min; };
      if (x[i] - Math.max(side(-1), side(1)) < prom * s) continue;
      const last = peaks[peaks.length - 1];
      if (last !== undefined && i - last < gap) { if (x[i] > x[last]) peaks[peaks.length - 1] = i; }
      else peaks.push(i);
    }
    const iv = peaks.slice(1).map((v, i) => (v - peaks[i]) / hz).filter(d => d <= 1 / lo);
    return iv.length ? 60 / median(iv) : null;
  }
  const api = { mean, median, std, resample, detrend, movavg, bandpass, applySteps, rateFFT, ratePeaks };
  if (typeof module !== 'undefined') module.exports = api; else root.DSP = api;
})(this);
