const $ = s => document.querySelector(s);
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const CV_URL = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js';
const clone = o => JSON.parse(JSON.stringify(o));
const cfg = clone(window.PIPELINE_CONFIG);

const video = document.createElement('video'); video.muted = true; video.playsInline = true;
const view = $('#view'), ctx = view.getContext('2d', { willReadFrequently: true });
const frame = document.createElement('canvas'), fctx = frame.getContext('2d', { willReadFrequently: true });
let running = false, samples = [], processed = { t: [], x: [] }, lastUpdate = 0, lastVideoTime = -1;
let landmarker, poseLoading, cvLoading, roi = null, drag = null, prevGray = null, pts = null, acc = 0, times = [];
const status = m => { $('#status').textContent = m; };

function reset() {
  samples = []; processed = { t: [], x: [] }; acc = 0; lastUpdate = 0;
  prevGray?.delete(); pts?.delete(); prevGray = pts = null;
  $('#bpm').textContent = '--'; $('#bpmNote').textContent = '';
}

/* ---------- pemuatan library ---------- */
function loadPose() {
  return poseLoading ||= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(MP + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
    const make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1 });
    landmarker = await make('GPU').catch(() => make('CPU'));
  })().catch(e => { poseLoading = null; throw e; });
}
function loadCV() {
  return cvLoading ||= new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = CV_URL; s.async = true;
    s.onerror = () => fail(new Error('OpenCV.js gagal diunduh'));
    s.onload = () => {
      const t0 = Date.now();
      (function wait() {
        if (window.cv?.Mat) return ok();
        if (window.cv instanceof Promise) return window.cv.then(m => { window.cv = m; ok(); }, fail);
        if (Date.now() - t0 > 60000) return fail(new Error('OpenCV.js tidak siap'));
        setTimeout(wait, 100);
      })();
    };
    document.head.append(s);
  }).catch(e => { cvLoading = null; throw e; });
}

/* ---------- ROI manual (metode A) ---------- */
const pos = e => { const r = view.getBoundingClientRect(); return [
  Math.min(view.width, Math.max(0, (e.clientX - r.left) * view.width / r.width)),
  Math.min(view.height, Math.max(0, (e.clientY - r.top) * view.height / r.height))]; };
view.onpointerdown = e => { if (cfg.method !== 'A') return; view.setPointerCapture(e.pointerId); const p = pos(e); drag = [p, p]; };
view.onpointermove = e => { if (drag) drag[1] = pos(e); };
view.onpointerup = () => {
  if (!drag) return;
  const [[a, b], [c, d]] = drag; drag = null;
  const r = { x: Math.round(Math.min(a, c)), y: Math.round(Math.min(b, d)), w: Math.floor(Math.abs(c - a)), h: Math.floor(Math.abs(d - b)) };
  if (r.w > 20 && r.h > 20) { roi = r; reset(); }
};

/* ---------- metode A ---------- */
function grayROI() {
  const src = cv.matFromImageData(fctx.getImageData(roi.x, roi.y, roi.w, roi.h)), g = new cv.Mat();
  cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); src.delete();
  if (cfg.image.clahe) { const c = new cv.CLAHE(2, new cv.Size(8, 8)); c.apply(g, g); c.delete(); }
  if (cfg.image.blur) cv.GaussianBlur(g, g, new cv.Size(5, 5), 0);
  return g;
}
const reduce = a => DSP[cfg.a.reduce](a);
function methodA() {
  if (!window.cv?.Mat) return null;
  if (!cfg.a.tracker || !cfg.a.reduce) { status('Pilih tracker dan cara meringkas di config.js.'); return null; }
  if (!roi) { status('Tarik kotak di video pada area yang ingin dilacak.'); return null; }
  const gray = grayROI(); let dy = null;
  if (!prevGray) { prevGray = gray; return null; }
  if (cfg.a.tracker === 'farneback') {
    const flow = new cv.Mat();
    cv.calcOpticalFlowFarneback(prevGray, gray, flow, 0.5, 3, 15, 3, 5, 1.2, 0);
    const v = [], d = flow.data32F;
    for (let y = 0; y < flow.rows; y += 4) for (let x = 0; x < flow.cols; x += 4) v.push(d[(y * flow.cols + x) * 2 + 1]);
    dy = reduce(v); flow.delete();
  } else {
    if (!pts || pts.rows < 8) {
      pts?.delete(); pts = new cv.Mat(); const mask = new cv.Mat();
      cv.goodFeaturesToTrack(prevGray, pts, 60, 0.01, 5, mask, 7); mask.delete();
    }
    if (pts.rows) {
      const next = new cv.Mat(), st = new cv.Mat(), err = new cv.Mat();
      cv.calcOpticalFlowPyrLK(prevGray, gray, pts, next, st, err, new cv.Size(21, 21), 3);
      const v = [], keep = [];
      for (let i = 0; i < st.rows; i++) if (st.data[i]) {
        const x = next.data32F[2 * i], y = next.data32F[2 * i + 1];
        if (x < 0 || y < 0 || x >= roi.w || y >= roi.h) continue;
        v.push(y - pts.data32F[2 * i + 1]); keep.push(x, y);
      }
      if (v.length) dy = reduce(v);
      pts.delete(); pts = keep.length ? cv.matFromArray(keep.length / 2, 1, cv.CV_32FC2, keep) : null;
      next.delete(); st.delete(); err.delete();
    }
  }
  prevGray.delete(); prevGray = gray;
  ctx.strokeStyle = '#ffd54a'; ctx.lineWidth = 2; ctx.strokeRect(roi.x, roi.y, roi.w, roi.h);
  if (pts) { ctx.fillStyle = '#5ee08a'; for (let i = 0; i < pts.rows; i++) ctx.fillRect(roi.x + pts.data32F[2 * i] - 2, roi.y + pts.data32F[2 * i + 1] - 2, 4, 4); }
  if (dy === null) { status('Titik tidak ditemukan. Pilih ulang ROI pada area bertekstur.'); return null; }
  status('Metode A melacak ROI.');
  acc -= dy; // positif = bergerak ke atas
  return acc;
}

/* ---------- metode B ---------- */
function methodB(now) {
  if (!landmarker) return null;
  const lm = landmarker.detectForVideo(frame, now).landmarks[0];
  const L = lm?.[11], R = lm?.[12];
  const ok = p => p && p.visibility > 0.5 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
  if (!ok(L) || !ok(R)) { status('Kedua bahu belum terlihat jelas.'); return null; }
  ctx.fillStyle = ctx.strokeStyle = '#5ee08a'; ctx.lineWidth = 2; ctx.beginPath();
  for (const p of [L, R]) ctx.lineTo(p.x * view.width, p.y * view.height);
  ctx.stroke();
  for (const p of [L, R]) { ctx.beginPath(); ctx.arc(p.x * view.width, p.y * view.height, 7, 0, 7); ctx.fill(); }
  if (!cfg.b.points) { status('Pilih titik bahu yang dipakai di config.js.'); return null; }
  status('Metode B melacak bahu.');
  const y = (cfg.b.points === 'left' ? L.y : cfg.b.points === 'right' ? R.y : (L.y + R.y) / 2) * view.height;
  const width = Math.hypot((L.x - R.x) * view.width, (L.y - R.y) * view.height);
  return cfg.b.normalize ? -y / width : -y;
}

/* ---------- estimasi & grafik ---------- */
function missing() {
  const m = [];
  if (!cfg.resampleHz) m.push('frekuensi resampling');
  if (!cfg.estimator) m.push('estimator');
  if (!cfg.windowSec) m.push('jendela');
  if (!cfg.minSec) m.push('data minimum');
  if (!(cfg.band.lo > 0 && cfg.band.hi > cfg.band.lo)) m.push('rentang frekuensi');
  if (cfg.estimator === 'peaks' && cfg.peaks.minProminence == null) m.push('prominence puncak');
  return m;
}
function estimate(now) {
  const note = $('#bpmNote'), m = missing();
  const show = (v, t) => { $('#bpm').textContent = v; note.textContent = t; };
  if (m.length) { processed = { t: [], x: [] }; return show('--', 'Belum diatur: ' + m.join(', ')); }
  const win = samples.filter(s => s.t >= now - Math.max(30, cfg.windowSec));
  if (win.length < 2) return show('--', 'Mengumpulkan data…');
  const r = DSP.resample(win, cfg.resampleHz);
  processed = { t: r.t, x: DSP.applySteps(r.x, cfg.resampleHz, cfg.steps) };
  const have = r.t[r.t.length - 1] - r.t[0];
  if (have < cfg.minSec) return show('--', `Data belum cukup (${have.toFixed(0)}/${cfg.minSec} dtk)`);
  const x = processed.x.slice(-Math.round(cfg.windowSec * cfg.resampleHz));
  const v = cfg.estimator === 'fft' ? DSP.rateFFT(x, cfg.resampleHz, cfg.band.lo, cfg.band.hi)
    : DSP.ratePeaks(x, cfg.resampleHz, cfg.band.lo, cfg.band.hi, cfg.peaks.minProminence);
  v === null ? show('--', 'Pola napas belum terdeteksi') : show(v.toFixed(1), '');
}
function plot(id, t, x, now) {
  const c = $(id), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const i = t.findIndex(u => u >= now - 30); if (i < 0) return;
  const xs = x.slice(i), lo = Math.min(...xs), span = Math.max(...xs) - lo || 1;
  g.strokeStyle = '#5ab0ff'; g.lineWidth = 2; g.beginPath();
  xs.forEach((v, k) => g.lineTo((t[i + k] - now + 30) / 30 * c.width, c.height - 8 - (v - lo) / span * (c.height - 16)));
  g.stroke();
}

/* ---------- loop ---------- */
function loop() {
  requestAnimationFrame(loop);
  if (!running || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const ms = performance.now(), now = ms / 1000;
  fctx.drawImage(video, 0, 0, frame.width, frame.height); ctx.drawImage(frame, 0, 0);
  let v = null;
  try {
    if (cfg.method === 'A') v = methodA(); else if (cfg.method === 'B') v = methodB(ms); else status('Pilih metode A atau B.');
  } catch (e) { console.error(e); status('Galat: ' + (e.message || e)); }
  if (drag) { const [[a, b], [c, d]] = drag; ctx.strokeStyle = '#fff'; ctx.strokeRect(a, b, c - a, d - b); }
  if (v !== null && Number.isFinite(v)) {
    if (samples.length && now - samples[samples.length - 1].t > 2) reset(); // jeda panjang: mulai ulang
    else samples.push({ t: now, v });
  }
  const keep = now - Math.max(90, cfg.windowSec || 0);
  while (samples.length && samples[0].t < keep) samples.shift();
  times.push(now); while (times[0] < now - 2) times.shift();
  if (now - lastUpdate >= (cfg.updateSec || 1)) { lastUpdate = now; estimate(now); $('#fps').textContent = `${(times.length / 2).toFixed(0)} FPS`; }
  plot('#raw', samples.map(s => s.t), samples.map(s => s.v), now);
  plot('#proc', processed.t, processed.x, now);
}

async function prepare() {
  if (!cfg.method) return;
  status('Memuat library metode ' + cfg.method + '…');
  try { await (cfg.method === 'A' ? loadCV() : loadPose()); status('Siap.' + (running ? '' : ' Tekan "Mulai kamera".')); }
  catch (e) { console.error(e); status('Gagal memuat: ' + (e.message || e)); }
}
$('#start').onclick = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream; await video.play();
    view.width = frame.width = 640; view.height = frame.height = Math.round(640 * video.videoHeight / video.videoWidth) || 480;
    roi = null; reset(); running = true; $('#start').disabled = true; status('Kamera aktif.'); prepare();
  } catch (e) { status('Kamera tidak bisa dibuka: ' + e.message + '. Izinkan akses kamera lalu coba lagi.'); }
};
$('#reset').onclick = reset;
$('#csv').onclick = () => {
  const a = document.createElement('a');
  const rows = ['jenis,t,nilai', ...samples.map(s => `mentah,${s.t.toFixed(3)},${s.v}`), ...processed.t.map((t, i) => `proses,${t.toFixed(3)},${processed.x[i]}`)];
  a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = `sinyal_${cfg.method || 'x'}.csv`; a.click();
};

/* ---------- pilihan metode ---------- */
const mark = () => document.querySelectorAll('[data-method]').forEach(b => b.classList.toggle('on', b.dataset.method === cfg.method));
document.querySelectorAll('[data-method]').forEach(b => b.onclick = () => { cfg.method = b.dataset.method; reset(); mark(); prepare(); });
mark(); prepare(); loop();
