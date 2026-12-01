/* ==========================================================================
   千问大小姐 · Cinematic Intro Engine  (introEngine.js)
   --------------------------------------------------------------------------
   纯 Canvas 2D「代码绘人 + 实时粒子聚像」三幕式开场：
     ACT I   能量起势 · 沿 Sobel 真实边缘多笔头实时描线
     ACT II  从立绘真实像素采样的 3.5k–5.5k 粒子按主题风场汇聚、弹性锁定
     ACT III 主题光波绽放 · 全彩立绘呼吸 / 流光 · 主题词 · 转场融入主界面
   所有素材同源加载，离屏 canvas 读 getImageData 做像素采样与轮廓提取。
   ========================================================================== */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const E = {
    outCubic: t => 1 - Math.pow(1 - t, 3),
    outQuart: t => 1 - Math.pow(1 - t, 4),
    outExpo: t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inCubic: t => t * t * t,
    inQuad: t => t * t,
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: t => { const c1 = 1.55, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function hexRgb(hex) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     Sprites (pre-rendered once, drawn thousands of times)
     ------------------------------------------------------------------------ */
  const sprites = new Map();
  function sprite(key, size, paint) {
    if (sprites.has(key)) return sprites.get(key);
    const c = makeCanvas(size, size);
    paint(c.getContext('2d'), size);
    sprites.set(key, c);
    return c;
  }
  const glowSprite = hex => sprite('glow' + hex, 64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, rgba(hex, 0.95));
    gr.addColorStop(0.42, rgba(hex, 0.26));
    gr.addColorStop(1, rgba(hex, 0));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const softSprite = hex => sprite('soft' + hex, 64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, rgba(hex, 0.9));
    gr.addColorStop(0.5, rgba(hex, 0.35));
    gr.addColorStop(1, rgba(hex, 0));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const starSprite = hex => sprite('star' + hex, 64, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, rgba(hex, 0));
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'lighter';
    const ray = (w, h) => {
      const lg = g.createLinearGradient(c - w / 2, 0, c + w / 2, 0);
      lg.addColorStop(0, rgba(hex, 0)); lg.addColorStop(0.5, 'rgba(255,255,255,0.95)'); lg.addColorStop(1, rgba(hex, 0));
      g.fillStyle = lg; g.fillRect(c - w / 2, c - h / 2, w, h);
    };
    ray(s, 2.2);
    g.save(); g.translate(c, c); g.rotate(Math.PI / 2); g.translate(-c, -c); ray(s * 0.8, 2.2); g.restore();
  });
  const petalSprite = hex => sprite('petal' + hex, 40, (g, s) => {
    g.translate(s / 2, s / 2);
    const gr = g.createLinearGradient(0, -15, 0, 15);
    gr.addColorStop(0, '#fff3f7'); gr.addColorStop(0.55, hex); gr.addColorStop(1, rgba(hex, 0.75));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 15);
    g.bezierCurveTo(12, 6, 10, -10, 3.2, -15);
    g.lineTo(0, -11.5);
    g.lineTo(-3.2, -15);
    g.bezierCurveTo(-10, -10, -12, 6, 0, 15);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -8); g.stroke();
  });
  const PETAL_ROT = 16;
  const petalRotCache = {};
  const petalRot = (hex, ang) => {
    const k = ((Math.round(ang / (Math.PI * 2) * PETAL_ROT) % PETAL_ROT) + PETAL_ROT) % PETAL_ROT;
    const arr = petalRotCache[hex] || (petalRotCache[hex] = []);
    return arr[k] || (arr[k] = sprite('petalR' + hex + k, 40, (g, s) => {
      g.translate(s / 2, s / 2); g.rotate(k / PETAL_ROT * Math.PI * 2); g.scale(1, 0.72);
      g.drawImage(petalSprite(hex), -s / 2, -s / 2, s, s);
    }));
  };
  const pearlSprite = hex => sprite('pearl' + hex, 40, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c - 5, c - 6, 1, c, c, c * 0.8);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, rgba(hex, 0.95)); gr.addColorStop(1, rgba(hex, 0.0));
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, c * 0.8, 0, TAU); g.fill();
  });
  const inkSprite = () => sprite('ink', 48, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(22,28,44,0.9)'); gr.addColorStop(0.45, 'rgba(30,40,66,0.45)'); gr.addColorStop(1, 'rgba(30,40,66,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });

  /* ------------------------------------------------------------------------
     Image loading + pixel analysis (cached per size)
     ------------------------------------------------------------------------ */
  const imgCache = new Map();
  function loadImage(src) {
    if (!imgCache.has(src)) {
      imgCache.set(src, new Promise((res, rej) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.decoding = 'async';
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = src;
      }));
    }
    return imgCache.get(src);
  }

  const analysisCache = new Map();
  /**
   * Samples the transparent cutout: particle targets (true pixel colours) +
   * Sobel / NMS / hysteresis edge map traced into pen strokes.
   */
  function analyze(img, w, h, targetCount) {
    const key = `${img.src}|${w}x${h}|${targetCount}`;
    if (analysisCache.has(key)) return analysisCache.get(key);

    const c = makeCanvas(w, h);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;

    let opaque = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 100) opaque++;
    const step = Math.max(2.4, Math.sqrt(opaque / targetCount));

    // --- particle targets from real pixels
    const r = rng(20261201);
    const px = [], py = [], pc = [];
    for (let y = step * 0.5; y < h; y += step) {
      for (let x = step * 0.5; x < w; x += step) {
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + (r() - 0.5) * step * 0.6)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + (r() - 0.5) * step * 0.6)));
        const i = (sy * w + sx) * 4;
        if (d[i + 3] < 120) continue;
        px.push(sx); py.push(sy);
        pc.push(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
      }
    }

    // --- edge map on a 2px grid (luma × alpha blended with alpha silhouette)
    const cell = 2, gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
    const V = new Float32Array(gw * gh), A = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sv = 0, sa = 0, n = 0;
        for (let oy = 0; oy < cell; oy++) {
          const yy = gy * cell + oy; if (yy >= h) continue;
          for (let ox = 0; ox < cell; ox++) {
            const xx = gx * cell + ox; if (xx >= w) continue;
            const i = (yy * w + xx) * 4;
            const a = d[i + 3] / 255;
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            sv += lum * a * 0.62 + a * 255 * 0.38; sa += a; n++;
          }
        }
        V[gy * gw + gx] = n ? sv / n : 0;
        A[gy * gw + gx] = n ? sa / n : 0;
      }
    }
    const M = new Float32Array(gw * gh), Q = new Uint8Array(gw * gh);
    const samples = [];
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const tl = V[i - gw - 1], t = V[i - gw], tr = V[i - gw + 1];
        const l = V[i - 1], rr = V[i + 1];
        const bl = V[i + gw - 1], b = V[i + gw], br = V[i + gw + 1];
        const gxv = (tr + 2 * rr + br) - (tl + 2 * l + bl);
        const gyv = (bl + 2 * b + br) - (tl + 2 * t + tr);
        const m = Math.sqrt(gxv * gxv + gyv * gyv);
        M[i] = m;
        let q = Math.round(Math.atan2(gyv, gxv) / (Math.PI / 4));
        Q[i] = ((q % 4) + 4) % 4;
        if (A[i] > 0.15 && (i & 3) === 0) samples.push(m);
      }
    }
    samples.sort((a, b) => a - b);
    const hi = samples[Math.floor(samples.length * 0.7)] || 60;
    const lo = hi * 0.45;
    const OFF = [[1, 0], [1, 1], [0, 1], [-1, 1]];
    const EM = new Uint8Array(gw * gh);
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x, m = M[i];
        if (m < lo) continue;
        const [dx, dy] = OFF[Q[i]];
        if (m < M[i + dy * gw + dx] || m < M[i - dy * gw - dx]) continue;
        EM[i] = m >= hi ? 2 : 1;
      }
    }

    // --- trace edges into strokes (prefer direction continuity)
    const NB = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const vis = new Uint8Array(gw * gh);
    const strokes = [];
    const edgePts = [];
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i0 = y * gw + x;
        if (EM[i0]) edgePts.push(x * cell + 1, y * cell + 1);
        if (EM[i0] !== 2 || vis[i0]) continue;
        const pts = [x, y];
        vis[i0] = 1;
        let cx = x, cy = y, pd = -1;
        for (let guard = 0; guard < 900; guard++) {
          let best = -1, bs = -1e9, bj = -1;
          for (let k = 0; k < 8; k++) {
            const nx = cx + NB[k][0], ny = cy + NB[k][1];
            if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
            const j = ny * gw + nx;
            if (!EM[j] || vis[j]) continue;
            let dd = pd < 0 ? 0 : Math.abs(k - pd) % 8; dd = Math.min(dd, 8 - dd);
            const sc = -dd + (EM[j] === 2 ? 0.4 : 0);
            if (sc > bs) { bs = sc; best = k; bj = j; }
          }
          if (best < 0) break;
          cx += NB[best][0]; cy += NB[best][1];
          vis[bj] = 1; pts.push(cx, cy); pd = best;
        }
        if (pts.length >= 10) {
          // smooth the 8-neighbour staircase into a flowing pen line (moving average, r=2)
          const n = pts.length / 2, sm = new Float32Array(pts.length);
          for (let k = 0; k < n; k++) {
            let ax = 0, ay = 0, c = 0;
            for (let o = -2; o <= 2; o++) {
              const j = Math.min(n - 1, Math.max(0, k + o));
              ax += pts[j * 2]; ay += pts[j * 2 + 1]; c++;
            }
            sm[k * 2] = ax / c; sm[k * 2 + 1] = ay / c;
          }
          // keep every 2nd point (≈4px segments) — lighter + smoother
          const out = [];
          for (let k = 0; k < sm.length; k += 4) out.push(sm[k] * cell + 1, sm[k + 1] * cell + 1);
          out.push(sm[sm.length - 2] * cell + 1, sm[sm.length - 1] * cell + 1);
          strokes.push(new Float32Array(out));
        }
      }
    }

    // pre-render the crisp cutout once at this size (for silhouette masks)
    const res = {
      w, h, step, opaque,
      px: Float32Array.from(px), py: Float32Array.from(py), pc: Uint16Array.from(pc),
      strokes, edgePts: Float32Array.from(edgePts)
    };
    analysisCache.set(key, res);
    return res;
  }

  /* ------------------------------------------------------------------------
     Art direction per skin (each one gets its own soul)
     ------------------------------------------------------------------------ */
  const STYLES = {
    porcelain: {
      ground: 'dark', T: { a1: 1.12, a2: 2.32, a3: 3.08, end: 3.72 }, letterbox: false,
      pens: 9, penMode: 'pen', line: 'rgba(255,214,146,0.95)', lineW: 1.1, head: '#ffd58a',
      sparks: ['#ffe2a8', '#f0bd62', '#bcd2ff'], sparkKind: 'star',
      flight: 'glow', flightColors: ['#ffd58a', '#9fbfff', '#ffffff'], flightEvery: 4,
      order: 'vortex', ease: 'outCubic', exit: 'radial', bloom: 0.55, rim: 0.2,
      exitColor: '#ffd58a', sheen: 'rgba(255,236,190,0.75)', count: 5200
    },
    milktea: {
      ground: 'light', T: { a1: 1.05, a2: 2.28, a3: 3.05, end: 3.7 }, letterbox: false,
      pens: 7, penMode: 'pen', line: 'rgba(110,92,214,0.88)', lineW: 1.15, head: '#a99bff',
      sparks: ['#c8bfff', '#ffd2b8', '#ffffff'], sparkKind: 'pearl',
      flight: 'pearl', flightColors: ['#b9adff', '#ffc9a8', '#e9e2ff'], flightEvery: 5,
      order: 'spiral', ease: 'outBack', exit: 'bubbles', bloom: 0, rim: 0,
      exitColor: '#a99bff', sheen: 'rgba(255,255,255,0.9)', count: 4600
    },
    neon: {
      ground: 'dark', T: { a1: 1.0, a2: 2.18, a3: 2.98, end: 3.5 }, letterbox: false,
      pens: 0, penMode: 'scan', line: 'rgba(80,255,240,0.95)', lineW: 1, head: '#2ef2e2',
      sparks: ['#2ef2e2', '#b366ff', '#7fd4ff'], sparkKind: 'line',
      flight: 'streak', flightColors: ['#2ef2e2', '#b366ff', '#6cb4ff'], flightEvery: 4,
      order: 'rain', ease: 'outExpo', exit: 'blade', bloom: 0.7, rim: 0,
      exitColor: '#2ef2e2', sheen: 'rgba(160,255,250,0.8)', count: 4600
    },
    sakura: {
      ground: 'dark', T: { a1: 1.1, a2: 2.34, a3: 3.1, end: 3.78 }, letterbox: false,
      pens: 7, penMode: 'pen', line: 'rgba(255,196,212,0.95)', lineW: 1.05, head: '#ff9eb8',
      sparks: ['#ffd1df', '#ff9eb8', '#ffe9c9'], sparkKind: 'petal',
      flight: 'petal', flightColors: ['#ff9eb8', '#ffc4d6', '#f7b0c8'], flightEvery: 5,
      order: 'wind', ease: 'outCubic', exit: 'wipe', bloom: 0.45, rim: 0.22,
      exitColor: '#ffb3c7', sheen: 'rgba(255,214,190,0.8)', count: 4300
    },
    ink: {
      ground: 'light', T: { a1: 1.18, a2: 2.36, a3: 3.16, end: 3.82 }, letterbox: false,
      pens: 6, penMode: 'brush', line: 'rgba(24,30,48,0.9)', lineW: 1.5, head: '#2e478c',
      sparks: ['#1d2433', '#2e478c'], sparkKind: 'ink',
      flight: 'ink', flightColors: ['#1d2433'], flightEvery: 3,
      order: 'ink', ease: 'outQuart', exit: 'scroll', bloom: 0, rim: 0,
      exitColor: '#c84b31', sheen: 'rgba(255,255,255,0.7)', count: 4400
    },
    amber: {
      ground: 'dark', T: { a1: 1.2, a2: 2.42, a3: 3.16, end: 3.82 }, letterbox: false,
      pens: 6, penMode: 'pen', line: 'rgba(255,198,112,0.92)', lineW: 1.1, head: '#ffb85c',
      sparks: ['#ffcf7a', '#ff9f43', '#fff1cf'], sparkKind: 'ember',
      flight: 'glow', flightColors: ['#ffb85c', '#ffd88f', '#ff9f43'], flightEvery: 4,
      order: 'firefly', ease: 'inOutSine', exit: 'iris', bloom: 0.6, rim: 0.24,
      exitColor: '#ffb85c', sheen: 'rgba(255,220,160,0.8)', count: 4800
    }
  };

  /* ------------------------------------------------------------------------
     Static stage backdrops
     ------------------------------------------------------------------------ */
  function paintBackdrop(style, g, W, H, S) {
    const r = rng(77);
    const rad = (x, y, rr, stops) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      stops.forEach(([o, c]) => gr.addColorStop(o, c));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    };
    if (style === 'porcelain') {
      rad(W * 0.62, H * 0.38, Math.max(W, H) * 0.9, [[0, '#1c2758'], [0.45, '#0c1230'], [1, '#04060f']]);
      g.globalCompositeOperation = 'lighter';
      rad(W * 0.25, H * 0.7, W * 0.45, [[0, 'rgba(40,90,140,0.22)'], [1, 'rgba(0,0,0,0)']]);
      rad(W * 0.8, H * 0.15, W * 0.4, [[0, 'rgba(90,80,190,0.2)'], [1, 'rgba(0,0,0,0)']]);
      for (let i = 0; i < 380; i++) {
        const x = r() * W, y = r() * H, s = r() < 0.94 ? 0.3 + r() * 0.9 : 1.2 + r() * 1.1;
        g.fillStyle = `rgba(${200 + r() * 55 | 0},${210 + r() * 45 | 0},255,${0.2 + r() * 0.7})`;
        g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    } else if (style === 'milktea') {
      const lg = g.createLinearGradient(0, 0, W * 0.4, H);
      lg.addColorStop(0, '#fcfbff'); lg.addColorStop(1, '#f1ecfa');
      g.fillStyle = lg; g.fillRect(0, 0, W, H);
      rad(W * 0.85, H * 0.1, W * 0.5, [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]);
      rad(W * 0.15, H * 0.85, W * 0.45, [[0, 'rgba(255,224,204,0.55)'], [1, 'rgba(255,224,204,0)']]);
    } else if (style === 'neon') {
      rad(W * 0.6, H * 0.45, Math.max(W, H) * 0.8, [[0, '#0d1230'], [0.55, '#060818'], [1, '#020308']]);
      g.globalCompositeOperation = 'lighter';
      rad(W * 0.5, H * 1.05, W * 0.6, [[0, 'rgba(179,102,255,0.35)'], [1, 'rgba(0,0,0,0)']]);
      rad(W * 0.15, H * 0.9, W * 0.35, [[0, 'rgba(46,242,226,0.18)'], [1, 'rgba(0,0,0,0)']]);
      g.globalCompositeOperation = 'source-over';
      // city bokeh
      for (let i = 0; i < 26; i++) {
        const x = r() * W, y = H * (0.55 + r() * 0.4), s = 8 + r() * 26;
        const col = r() < 0.5 ? '46,242,226' : (r() < 0.5 ? '179,102,255' : '108,180,255');
        const gr = g.createRadialGradient(x, y, 0, x, y, s);
        gr.addColorStop(0, `rgba(${col},0.22)`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
      }
    } else if (style === 'sakura') {
      const lg = g.createLinearGradient(0, 0, 0, H);
      lg.addColorStop(0, '#160e26'); lg.addColorStop(0.45, '#3a1d42'); lg.addColorStop(0.78, '#8e3d63'); lg.addColorStop(1, '#e48a7a');
      g.fillStyle = lg; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      rad(W * 0.12, H * 0.95, W * 0.55, [[0, 'rgba(255,170,120,0.45)'], [1, 'rgba(0,0,0,0)']]);
      g.globalCompositeOperation = 'source-over';
      // distant eaves silhouette
      g.fillStyle = 'rgba(20,10,26,0.55)';
      g.beginPath(); g.moveTo(0, H * 0.84);
      for (let x = 0; x <= W; x += 24) g.lineTo(x, H * (0.83 + Math.sin(x * 0.011) * 0.02 + Math.sin(x * 0.037) * 0.01));
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
    } else if (style === 'ink') {
      g.fillStyle = '#f4f1e7'; g.fillRect(0, 0, W, H);
      // paper grain + fibres
      const nc = makeCanvas(256, 256), ng = nc.getContext('2d');
      const id = ng.createImageData(256, 256);
      for (let i = 0; i < id.data.length; i += 4) {
        const v = 200 + r() * 55;
        id.data[i] = v; id.data[i + 1] = v - 4; id.data[i + 2] = v - 14; id.data[i + 3] = 22;
      }
      ng.putImageData(id, 0, 0);
      g.fillStyle = g.createPattern(nc, 'repeat'); g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(150,135,100,0.07)'; g.lineWidth = 0.6;
      for (let i = 0; i < 140; i++) {
        const x = r() * W, y = r() * H, l = 10 + r() * 40, a = r() * TAU;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      // distant mountains in pale wash
      [[0.86, 'rgba(120,140,160,0.10)', 0.007], [0.9, 'rgba(90,110,135,0.12)', 0.011], [0.95, 'rgba(70,90,115,0.10)', 0.017]].forEach(([base, col, f], k) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) {
          const y = H * base - (Math.sin(x * f + k * 2) * 0.5 + 0.5) * H * 0.07 - Math.sin(x * f * 3.1 + k) * H * 0.012;
          g.lineTo(x, y);
        }
        g.lineTo(W, H); g.fill();
      });
    } else if (style === 'amber') {
      rad(W * 0.86, H * 0.42, Math.max(W, H) * 0.85, [[0, '#3d2412'], [0.35, '#1d120c'], [1, '#080505']]);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const x = r() * W, y = r() * H * 0.9, s = 14 + r() * 46;
        const gr = g.createRadialGradient(x, y, 0, x, y, s);
        gr.addColorStop(0, `rgba(255,${150 + r() * 60 | 0},80,${0.05 + r() * 0.08})`);
        gr.addColorStop(0.7, `rgba(255,150,70,${0.03})`); gr.addColorStop(1, 'rgba(255,150,70,0)');
        g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
      }
      g.globalCompositeOperation = 'source-over';
    }
    // universal vignette
    const vg = g.createRadialGradient(W * 0.55, H * 0.5, Math.min(W, H) * 0.35, W * 0.55, H * 0.5, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, S.ground === 'dark' ? 'rgba(0,0,0,0.55)' : 'rgba(120,100,80,0.10)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  /* ------------------------------------------------------------------------
     The Director
     ------------------------------------------------------------------------ */
  let current = null;

  function ensureRoot(container) {
    let root = container.querySelector(':scope > .intro-root');
    if (!root) {
      root = document.createElement('div');
      root.className = 'intro-root';
      container.appendChild(root);
    }
    if (!root.querySelector('.intro-canvas')) {
      root.innerHTML = `
        <canvas class="intro-canvas"></canvas>
        <div class="intro-bars" aria-hidden="true"></div>
        <div class="intro-type"><div class="intro-kicker"></div><h2 class="intro-title"></h2><p class="intro-line"></p></div>
        <div class="intro-hud" aria-hidden="true"><span class="intro-hud-act"></span><span class="intro-hud-tc"></span></div>
        <button type="button" class="intro-skip">跳过开场 <kbd>Esc</kbd></button>`;
    }
    return root;
  }

  function setType(root, cfg) {
    root.querySelector('.intro-kicker').textContent = cfg.kicker || '';
    const title = root.querySelector('.intro-title');
    title.innerHTML = '';
    [...(cfg.title || '')].forEach((ch, i) => {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? '\u00a0' : ch;
      s.style.setProperty('--i', i);
      title.appendChild(s);
    });
    root.querySelector('.intro-line').textContent = cfg.line || '';
  }

  const ACT_NAMES = {
    porcelain: ['青花星轨 · 鎏金描线', '星云漩涡 · 聚像', '扇光绽放 · 启卷'],
    milktea: ['水墨柔光 · 轻描', '珍珠花瓣 · 螺旋聚像', '波纹弹跳 · 入场'],
    neon: ['矩阵光雨 · 激光扫描', '色差故障 · 粒子重构', '全息光刃 · 斜切'],
    sakura: ['逆光暮色 · 绯线', '落樱风场 · 聚像', '绯霞柔焦 · 绽放'],
    ink: ['青墨滴落 · 毛笔勾勒', '墨点晕散 · 聚像', '朱砂落印 · 舒卷'],
    amber: ['琥珀萤火 · 暖线', '光尘聚拢 · 点亮', '暗角褪去 · 入座']
  };

  function play(container, cfg, opts = {}) {
    if (current) current.abort();
    const __QW_STYLE_ALIAS__ = { 'porcelain-starlight': 'porcelain', 'cloud-milktea': 'milktea', 'neon-cyber': 'neon', 'sakura-twilight': 'sakura', 'ink-jade': 'ink', 'amber-atelier': 'amber' };
    const requestedStyle = __QW_STYLE_ALIAS__[cfg.style] || cfg.style;
    const styleKey = STYLES[requestedStyle] ? requestedStyle : 'porcelain';
    const S = STYLES[styleKey];
    const root = ensureRoot(container);
    const canvas = root.querySelector('.intro-canvas');
    root.dataset.style = styleKey;
    root.dataset.ground = S.ground;
    root.dataset.act = '0';
    root.classList.toggle('has-letterbox', !!S.letterbox);
    root.classList.add('is-on');
    setType(root, cfg);

    const rect = container.getBoundingClientRect();
    const W = Math.max(320, rect.width), H = Math.max(240, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const out = canvas.getContext('2d');

    // static backdrop — paint immediately so there is never a flash of UI
    const bg = makeCanvas(W * dpr, H * dpr);
    const bgx = bg.getContext('2d'); bgx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackdrop(styleKey, bgx, W, H, S);
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.drawImage(bg, 0, 0);
    root.classList.remove('is-booting');

    let aborted = false, raf = 0, skipAt = -1, resolveFn;
    const done = new Promise(res => { resolveFn = res; });

    const finish = () => {
      if (aborted) return;
      aborted = true;
      cancelAnimationFrame(raf);
      root.classList.remove('is-on');
      root.dataset.act = 'done';
      cleanupListeners();
      current = null;
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.clearRect(0, 0, canvas.width, canvas.height);
      opts.onDone && opts.onDone();
      resolveFn();
    };
    let startedAt = -1;
    const skip = () => {
      if (aborted) return;
      if (startedAt < 0) { finish(); return; }
      if (skipAt < 0) skipAt = (performance.now() - startedAt) / 1000;
    };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); skip(); } };
    const onClick = () => skip();
    root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey, true);
    function cleanupListeners() {
      root.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey, true);
    }

    const ctrl = {
      skip, done,
      abort() { if (!aborted) { aborted = true; cancelAnimationFrame(raf); cleanupListeners(); current = null; } }
    };
    current = ctrl;

    // ---------- reduced motion: a calm static card, then fade
    const T = S.T;
    Promise.race([
      loadImage(cfg.character),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))
    ]).then(img => {
      if (aborted) return;
      const reduced = reduceMotion() || opts.reduced;
      run(img, reduced);
    }).catch(() => finish());

    function run(img, reduced) {
      /* ---- layout ------------------------------------------------------- */
      const aspect = img.naturalWidth / img.naturalHeight;
      const chH = Math.round(H * (aspect > 0.65 ? 0.74 : 0.8));
      const chW = Math.round(chH * aspect);
      const chCX = W * (W > 900 ? 0.68 : 0.64);
      const chX = Math.round(chCX - chW / 2);
      const chY = Math.round(H * (aspect > 0.65 ? 0.13 : 0.1));
      const chCY = chY + chH * 0.42;
      const focusX = opts.focus ? opts.focus.x : W * 0.55;
      const focusY = opts.focus ? opts.focus.y : H * 0.5;
      const maxR = Math.hypot(Math.max(focusX, W - focusX), Math.max(focusY, H - focusY));

      // crisp character at device resolution
      const ch = makeCanvas(chW * dpr, chH * dpr);
      const chg = ch.getContext('2d');
      chg.imageSmoothingQuality = 'high';
      chg.drawImage(img, 0, 0, ch.width, ch.height);

      if (reduced) { runReduced(ch, chX, chY, chW, chH); return; }

      const an = analyze(img, chW, chH, S.count);

      // offscreen layers
      const frame = makeCanvas(W * dpr, H * dpr), fg = frame.getContext('2d');
      const fx = makeCanvas(W * dpr, H * dpr), fxg = fx.getContext('2d');
      const line = makeCanvas(W * dpr, H * dpr), lg = line.getContext('2d');
      const b1 = makeCanvas(W / 4, H / 4), b1g = b1.getContext('2d');
      const b2 = makeCanvas(W / 10, H / 10), b2g = b2.getContext('2d');
      const sheen = makeCanvas(ch.width, ch.height), shg = sheen.getContext('2d');
      [fg, fxg, lg].forEach(c => c.setTransform(dpr, 0, 0, dpr, 0, 0));
      const useFx = S.bloom > 0;
      lg.lineCap = 'round'; lg.lineJoin = 'round';

      // silhouette tints (neon chroma ghosts / mesh)
      const tint = (col) => {
        const c = makeCanvas(ch.width, ch.height), g = c.getContext('2d');
        g.drawImage(ch, 0, 0); g.globalCompositeOperation = 'source-in';
        g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c;
      };
      let ghostA = null, ghostB = null, mesh = null;
      if (styleKey === 'neon') {
        ghostA = tint('rgba(46,242,226,1)'); ghostB = tint('rgba(255,60,200,1)');
        mesh = makeCanvas(ch.width, ch.height);
        const mg = mesh.getContext('2d');
        mg.strokeStyle = 'rgba(80,255,240,0.55)'; mg.lineWidth = dpr * 0.8;
        const step = 14 * dpr;
        for (let x = 0; x < mesh.width; x += step) { mg.beginPath(); mg.moveTo(x, 0); mg.lineTo(x, mesh.height); mg.stroke(); }
        for (let y = 0; y < mesh.height; y += step) { mg.beginPath(); mg.moveTo(0, y); mg.lineTo(mesh.width, y); mg.stroke(); }
        mg.globalCompositeOperation = 'destination-in'; mg.drawImage(ch, 0, 0);
      }
      // ink seal
      let seal = null;
      if (styleKey === 'ink') seal = makeSeal(dpr);

      /* ---- particles ---------------------------------------------------- */
      const N = an.px.length;
      const tx = new Float32Array(N), ty = new Float32Array(N), sx = new Float32Array(N), sy = new Float32Array(N);
      const dl = new Float32Array(N), du = new Float32Array(N), sd = new Float32Array(N), spin = new Float32Array(N);
      const X = new Float32Array(N), Y = new Float32Array(N), EE = new Float32Array(N);
      const rr = rng(4242 + styleKey.length * 97);
      const inkX = chCX, inkY = chY + chH * 0.36;
      const maxD = Math.hypot(chW, chH);
      for (let i = 0; i < N; i++) {
        const x = chX + an.px[i], y = chY + an.py[i];
        tx[i] = x; ty[i] = y; sd[i] = rr();
        const yn = (y - chY) / chH, xn = (x - chX) / chW;
        let a, r;
        switch (S.order) {
          case 'vortex':
            a = rr() * TAU; r = (0.5 + rr() * 0.7) * Math.max(W, H) * 0.62;
            sx[i] = chCX + Math.cos(a) * r; sy[i] = chCY + Math.sin(a) * r * 0.72;
            dl[i] = rr() * 0.32 + yn * 0.12; spin[i] = 2.4 + rr() * 1.8; break;
          case 'spiral':
            sx[i] = chCX + (rr() - 0.5) * W * 0.25; sy[i] = H + 30 + rr() * H * 0.35;
            dl[i] = (1 - yn) * 0.32 + rr() * 0.12; spin[i] = (rr() < 0.5 ? -1 : 1) * (3 + rr() * 2.2); break;
          case 'rain':
            sx[i] = x + (rr() - 0.5) * 4; sy[i] = y - (H * 0.45 + rr() * H * 0.9);
            dl[i] = yn * 0.3 + rr() * 0.14; spin[i] = 0; break;
          case 'wind':
            sx[i] = -80 - rr() * W * 0.45; sy[i] = y + (rr() - 0.5) * H * 0.7;
            dl[i] = xn * 0.24 + rr() * 0.2; spin[i] = 0; break;
          case 'ink':
            a = rr() * TAU; r = rr() * 26;
            sx[i] = inkX + Math.cos(a) * r; sy[i] = inkY + Math.sin(a) * r;
            dl[i] = (Math.hypot(x - inkX, y - inkY) / maxD) * 0.36 + rr() * 0.1; spin[i] = (rr() - 0.5) * 1.6; break;
          default: // firefly
            sx[i] = rr() * W; sy[i] = rr() * H;
            dl[i] = rr() * 0.42; spin[i] = 0;
        }
        du[i] = 0.5 + rr() * 0.08;
      }
      // colour buckets → one fillStyle per bucket per frame
      const bucketMap = new Map();
      for (let i = 0; i < N; i++) {
        const k = an.pc[i];
        if (!bucketMap.has(k)) bucketMap.set(k, []);
        bucketMap.get(k).push(i);
      }
      const buckets = [...bucketMap.entries()].map(([k, list]) => ({
        color: `rgb(${((k >> 8) & 15) * 16 + 8},${((k >> 4) & 15) * 16 + 8},${(k & 15) * 16 + 8})`,
        list: Int32Array.from(list)
      }));
      const easeFn = E[S.ease] || E.outCubic;
      const pStart = T.a1 - 0.32, pEnd = T.a2 - 0.1, pSpan = pEnd - pStart;

      // exit dispersal vectors (光粒消散 — each skin dissolves its own way)
      const dvx = new Float32Array(N), dvy = new Float32Array(N), dst = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const a = rr(), b = rr();
        const yn = (ty[i] - chY) / chH, xn = (tx[i] - chX) / chW;
        let ang, d;
        switch (styleKey) {
          case 'porcelain': ang = -Math.PI / 2 + (a - 0.5) * 1.9; d = 90 + b * 260; dst[i] = (1 - yn) * 0.35 + b * 0.2; break;
          case 'milktea': ang = -Math.PI / 2 + (a - 0.5) * 1.4; d = 60 + b * 200; dst[i] = yn * 0.3 + b * 0.25; break;
          case 'neon': ang = a < 0.5 ? Math.PI : 0; d = 120 + b * 420; dst[i] = Math.floor(yn * 18) / 18 * 0.5 + b * 0.08; break;
          case 'sakura': ang = -0.25 + (a - 0.5) * 0.9; d = 260 + b * 520; dst[i] = xn * 0.4 + b * 0.15; break;
          case 'ink': ang = Math.atan2(ty[i] - chCY, tx[i] - chCX) + (a - 0.5) * 0.8; d = 20 + b * 90; dst[i] = b * 0.4; break;
          default: ang = -Math.PI / 2 + (a - 0.5) * 1.2; d = 50 + b * 170; dst[i] = b * 0.45;
        }
        dvx[i] = Math.cos(ang) * d; dvy[i] = Math.sin(ang) * d;
      }
      function drawDispersal(xp) {
        if (xp <= 0.02) return;
        const o = out, dark = S.ground === 'dark';
        o.save();
        o.globalCompositeOperation = 'source-over';
        const base = an.step;
        for (const b of buckets) {
          o.fillStyle = b.color;
          const L = b.list;
          for (let j = 0; j < L.length; j++) {
            const i = L[j];
            const p = clamp((xp - dst[i] * 0.6) / 0.6);
            const a = (1 - Math.pow(p, 0.8)) * clamp(xp * 6);
            if (a <= 0.02) continue;
            const e = 1 - (1 - p) * (1 - p);
            let x = tx[i] + dvx[i] * e, y = ty[i] + dvy[i] * e;
            if (styleKey === 'porcelain' || styleKey === 'amber') x += Math.sin(p * 6 + sd[i] * 20) * 14 * p;
            if (styleKey === 'neon' && p > 0 && p < 0.25) x += (sd[i] - 0.5) * 30;
            const s = base * (styleKey === 'ink' ? 1.1 + p * 1.6 : 1.05 - p * 0.5);
            o.globalAlpha = a * (styleKey === 'ink' ? 0.7 : 1);
            if (styleKey === 'neon' && p > 0) o.fillRect(x - s * (1 + p * 6) / 2, y - s / 4, s * (1 + p * 6), s / 2);
            else o.fillRect(x - s / 2, y - s / 2, s, s);
          }
        }
        if (dark) {
          o.globalCompositeOperation = 'lighter';
          const fc = S.flightColors;
          for (let i = 0; i < N; i += 7) {
            const p = clamp((xp - dst[i] * 0.6) / 0.6);
            if (p <= 0 || p >= 1) continue;
            const e = 1 - (1 - p) * (1 - p);
            const s = 8 + (1 - p) * 8;
            o.globalAlpha = (1 - p) * 0.8;
            o.drawImage(styleKey === 'neon' ? glowSprite(fc[i % fc.length]) : starSprite(fc[i % fc.length]), tx[i] + dvx[i] * e - s / 2, ty[i] + dvy[i] * e - s / 2, s, s);
          }
        } else if (styleKey === 'milktea') {
          for (let i = 0; i < N; i += 9) {
            const p = clamp((xp - dst[i] * 0.6) / 0.6);
            if (p <= 0 || p >= 1) continue;
            const e = 1 - (1 - p) * (1 - p), s = 7 + (i % 3) * 3;
            o.globalAlpha = (1 - p) * 0.9;
            o.drawImage(pearlSprite(S.flightColors[i % 3]), tx[i] + dvx[i] * e - s / 2, ty[i] + dvy[i] * e - s / 2, s, s);
          }
        }
        o.restore();
      }

      /* ---- pens --------------------------------------------------------- */
      const penStart = 0.14, penEnd = T.a1 - 0.04;
      const pens = [];
      if (S.penMode !== 'scan') {
        for (let p = 0; p < S.pens; p++) pens.push({ strokes: [], total: 0, si: 0, pi: 0, drawn: 0, hx: 0, hy: 0, active: false });
        const sorted = an.strokes.slice().sort((a, b) => a[1] - b[1]);
        for (const s of sorted) {
          let mx = 0; for (let k = 0; k < s.length; k += 2) mx += s[k]; mx /= (s.length / 2);
          const lane = Math.min(S.pens - 1, Math.max(0, Math.floor(mx / chW * S.pens)));
          const pen = pens[lane];
          let len = 0; for (let k = 2; k < s.length; k += 2) len += Math.hypot(s[k] - s[k - 2], s[k + 1] - s[k - 1]);
          pen.strokes.push({ pts: s, len, w: 0.55 + rr() * 1.7 }); pen.total += len;
        }
      }
      let scanDrawn = 0; // neon
      const edgeOrder = (() => {
        if (S.penMode !== 'scan') return null;
        const n = an.edgePts.length / 2, idx = new Int32Array(n);
        for (let i = 0; i < n; i++) idx[i] = i;
        idx.sort((a, b) => an.edgePts[a * 2 + 1] - an.edgePts[b * 2 + 1]);
        return idx;
      })();

      function advancePens(tt) {
        const p = clamp((tt - penStart) / (penEnd - penStart));
        if (S.penMode === 'scan') {
          const scanY = chY - 10 + (chH + 20) * E.inOutSine(p);
          lg.fillStyle = S.line;
          const n = edgeOrder.length;
          while (scanDrawn < n) {
            const i = edgeOrder[scanDrawn];
            const y = chY + an.edgePts[i * 2 + 1];
            if (y > scanY) break;
            lg.fillRect(chX + an.edgePts[i * 2] - 0.7, y - 0.7, 1.4, 1.4);
            scanDrawn++;
          }
          return { scanY, p };
        }
        for (const pen of pens) {
          if (!pen.strokes.length) continue;
          const target = pen.total * p;
          pen.active = p > 0 && p < 1;
          let segs = 0;
          lg.strokeStyle = S.line;
          lg.lineWidth = S.lineW;
          while (pen.drawn < target && pen.si < pen.strokes.length) {
            const st = pen.strokes[pen.si], pts = st.pts;
            if (pen.pi === 0) pen.pi = 1;
            const k = pen.pi * 2;
            if (k >= pts.length) { pen.si++; pen.pi = 0; continue; }
            const x0 = chX + pts[k - 2], y0 = chY + pts[k - 1], x1 = chX + pts[k], y1 = chY + pts[k + 1];
            if (S.penMode === 'brush') {
              const u = pen.pi / (pts.length / 2);
              const w = st.w * S.lineW * (0.32 + 0.9 * Math.pow(Math.sin(Math.PI * u), 0.6));
              lg.lineWidth = w;
              lg.strokeStyle = `rgba(24,30,48,${0.55 + 0.4 * Math.sin(Math.PI * u)})`;
              lg.beginPath(); lg.moveTo(x0, y0); lg.lineTo(x1, y1); lg.stroke();
              if (st.w > 1.6 && (pen.pi & 3) === 0) {
                lg.lineWidth = w * 0.4; lg.strokeStyle = 'rgba(24,30,48,0.25)';
                lg.beginPath(); lg.moveTo(x0 + 1.4, y0 + 1); lg.lineTo(x1 + 1.4, y1 + 1); lg.stroke();
              }
            } else {
              lg.beginPath(); lg.moveTo(x0, y0); lg.lineTo(x1, y1); lg.stroke();
            }
            pen.drawn += Math.hypot(x1 - x0, y1 - y0);
            pen.hx = x1; pen.hy = y1; pen.pi++;
            if (++segs > 4000) break;
          }
          if (pen.si >= pen.strokes.length) pen.active = false;
        }
        return { p };
      }

      /* ---- sparks ------------------------------------------------------- */
      const SP = 900;
      const spx = new Float32Array(SP), spy = new Float32Array(SP), svx = new Float32Array(SP), svy = new Float32Array(SP);
      const sl = new Float32Array(SP), sm = new Float32Array(SP), sc = new Uint8Array(SP), sr = new Float32Array(SP);
      let spHead = 0;
      function emit(x, y, n, speed = 120, up = 0, life = 0.5) {
        for (let k = 0; k < n; k++) {
          const i = spHead; spHead = (spHead + 1) % SP;
          const a = rr() * TAU, v = speed * (0.3 + rr() * 0.9);
          spx[i] = x; spy[i] = y; svx[i] = Math.cos(a) * v; svy[i] = Math.sin(a) * v - up;
          sm[i] = life * (0.6 + rr() * 0.8); sl[i] = sm[i]; sc[i] = (rr() * S.sparks.length) | 0; sr[i] = rr() * TAU;
        }
      }
      function drawSparks(g, dt) {
        const kind = S.sparkKind;
        const dark = S.ground === 'dark';
        g.save();
        g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
        for (let i = 0; i < SP; i++) {
          if (sl[i] <= 0) continue;
          sl[i] -= dt;
          const drag = kind === 'petal' ? 0.96 : 0.92;
          svx[i] *= drag; svy[i] = svy[i] * drag + (kind === 'ember' ? -30 : kind === 'ink' ? 120 : 40) * dt;
          spx[i] += svx[i] * dt; spy[i] += svy[i] * dt; sr[i] += dt * 4;
          const a = clamp(sl[i] / sm[i]);
          const col = S.sparks[sc[i]];
          g.globalAlpha = a;
          if (kind === 'line') {
            g.strokeStyle = col; g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(spx[i], spy[i]); g.lineTo(spx[i] - svx[i] * 0.06, spy[i] - svy[i] * 0.06); g.stroke();
          } else if (kind === 'petal') {
            const s = 9 * (0.5 + a * 0.5);
            g.drawImage(petalRot(col, sr[i]), spx[i] - s / 2, spy[i] - s / 2, s, s);
          } else if (kind === 'pearl') {
            const s = 7 + (i % 3) * 3;
            g.drawImage(pearlSprite(col), spx[i] - s / 2, spy[i] - s / 2, s, s);
          } else if (kind === 'ink') {
            const s = 3 + (i % 4) * 2;
            g.globalAlpha = a * 0.7;
            g.drawImage(inkSprite(), spx[i] - s / 2, spy[i] - s / 2, s, s);
          } else if (kind === 'star') {
            const s = (i % 5 === 0 ? 16 : 8) * (0.4 + a * 0.6);
            g.drawImage(starSprite(col), spx[i] - s / 2, spy[i] - s / 2, s, s);
          } else {
            const s = 7 * (0.4 + a);
            g.drawImage(glowSprite(col), spx[i] - s / 2, spy[i] - s / 2, s, s);
          }
        }
        g.restore();
      }

      /* ---- per-style animated stage ------------------------------------ */
      const rain = styleKey === 'neon' ? makeCanvas(W, H) : null;
      const rainG = rain ? rain.getContext('2d') : null;
      if (rainG) rainG.font = '600 13px "SF Mono", ui-monospace, Menlo, monospace';
      const rainCols = rain ? Array.from({ length: Math.ceil(W / 20) }, () => ({ y: -rr() * H, v: 260 + rr() * 520 })) : null;
      const GLYPHS = '千问01QWEN<>/{}#∴≡万象智';
      const stars = Array.from({ length: 50 }, () => ({ x: rr() * W, y: rr() * H, s: 6 + rr() * 12, ph: rr() * TAU, sp: 1 + rr() * 2.5 }));
      const bgPetals = Array.from({ length: 34 }, () => ({ x: rr() * W, y: rr() * H, s: 7 + rr() * 9, r: rr() * TAU, vr: (rr() - 0.5) * 2, vx: 30 + rr() * 50, vy: 18 + rr() * 30, ph: rr() * TAU }));
      const bokeh = Array.from({ length: 22 }, () => ({ x: rr() * W, y: rr() * H, s: 10 + rr() * 40, ph: rr() * TAU, vx: (rr() - 0.5) * 8, vy: -4 - rr() * 10 }));
      const bubbles = Array.from({ length: 7 }, (_, k) => k === 0
        ? { x: focusX, y: focusY, d: 0, r: maxR * 1.1 }
        : { x: rr() * W, y: rr() * H, d: rr() * 0.3, r: 120 + rr() * 260 });

      function stage(g, tt, dt) {
        const dark = S.ground === 'dark';
        if (styleKey === 'porcelain') {
          // twinkling stars
          g.save(); g.globalCompositeOperation = 'lighter';
          for (const s of stars) {
            const a = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(tt * s.sp + s.ph), 3);
            g.globalAlpha = a * 0.8; g.drawImage(starSprite('#bcd2ff'), s.x - s.s / 2, s.y - s.s / 2, s.s, s.s);
          }
          // astrolabe rings (青花星轨阵纹)
          const ox = chCX, oy = chY + chH * 0.3;
          const aAll = tt < T.a1 ? 0.6 : tt < T.a2 ? lerp(0.6, 0.3, (tt - T.a1) / (T.a2 - T.a1)) : 0.3;
          const radii = [0.22, 0.34, 0.5, 0.68, 0.9];
          radii.forEach((rk, i) => {
            const R = rk * chH;
            const p = E.outCubic(clamp((tt - i * 0.07) / 0.8));
            const rot = (i % 2 ? -1 : 1) * tt * (0.12 + i * 0.03) + i;
            g.globalAlpha = aAll * (i === 2 ? 1 : 0.65);
            g.strokeStyle = i === 2 ? 'rgba(240,200,120,0.9)' : 'rgba(150,180,255,0.6)';
            g.lineWidth = i === 2 ? 1.1 : 0.7;
            g.setLineDash(i === 3 ? [2, 7] : i === 1 ? [14, 6, 2, 6] : []);
            g.beginPath(); g.ellipse(ox, oy, R, R * 0.92, 0, rot, rot + TAU * p); g.stroke();
            if (i === 2 && p > 0.2) {
              g.setLineDash([]);
              for (let k = 0; k < 72; k++) {
                const ang = rot + (k / 72) * TAU; if (k / 72 > p) break;
                const l = k % 6 === 0 ? 9 : 4;
                g.beginPath(); g.moveTo(ox + Math.cos(ang) * R, oy + Math.sin(ang) * R * 0.92);
                g.lineTo(ox + Math.cos(ang) * (R - l), oy + Math.sin(ang) * (R - l) * 0.92); g.stroke();
              }
              // orbiting jewels
              for (let k = 0; k < 3; k++) {
                const ang = rot * 2.2 + k * TAU / 3;
                g.globalAlpha = aAll * p;
                g.drawImage(glowSprite('#ffd58a'), ox + Math.cos(ang) * R - 9, oy + Math.sin(ang) * R * 0.92 - 9, 18, 18);
              }
            }
          });
          g.setLineDash([]);
          g.restore();
        } else if (styleKey === 'milktea') {
          // watercolor lavender bloom spreading (淡紫水墨柔光漫开)
          const blobs = [[chCX, chCY, '#cbbfff', 0], [chCX - chW * 0.6, chY + chH * 0.75, '#ffd9c4', 0.15], [chCX + chW * 0.5, chY + chH * 0.15, '#d9ecff', 0.25], [W * 0.25, H * 0.3, '#ece6ff', 0.35]];
          for (const [x, y, c, d] of blobs) {
            const p = E.outCubic(clamp((tt - d) / 1.2));
            const R = (0.2 + 0.8 * p) * chH * 0.75;
            const gr = g.createRadialGradient(x, y, 0, x, y, R);
            gr.addColorStop(0, rgba(c, 0.55 * p)); gr.addColorStop(0.6, rgba(c, 0.22 * p)); gr.addColorStop(1, rgba(c, 0));
            g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2);
          }
          g.save();
          for (const s of stars) {
            const a = 0.5 + 0.5 * Math.sin(tt * s.sp + s.ph);
            g.globalAlpha = a * 0.55; g.drawImage(pearlSprite('#c9bcff'), s.x - s.s / 3, s.y - s.s / 3, s.s / 1.5, s.s / 1.5);
          }
          g.restore();
        } else if (styleKey === 'neon') {
          // matrix rain on a persistent trail buffer
          rainG.globalCompositeOperation = 'destination-out';
          rainG.fillStyle = `rgba(0,0,0,${clamp(dt * 9, 0.05, 0.5)})`; rainG.fillRect(0, 0, W, H);
          rainG.globalCompositeOperation = 'source-over';
          rainCols.forEach((c, k) => {
            c.y += c.v * dt;
            if (c.y > H + 40) { c.y = -rr() * 200; c.v = 260 + rr() * 520; }
            rainG.fillStyle = k % 7 === 0 ? 'rgba(220,170,255,0.9)' : 'rgba(110,255,240,0.85)';
            rainG.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], k * 20 + 2, c.y);
          });
          const ra = tt < T.a2 ? 0.55 : lerp(0.55, 0.2, clamp((tt - T.a2) / 0.6));
          g.save(); g.globalAlpha = ra; g.globalCompositeOperation = 'lighter'; g.drawImage(rain, 0, 0, W, H); g.restore();
          // perspective grid floor
          g.save();
          g.strokeStyle = 'rgba(46,242,226,0.18)'; g.lineWidth = 1;
          const hz = H * 0.72, vx = W * 0.6;
          for (let k = -14; k <= 14; k++) { g.beginPath(); g.moveTo(vx, hz); g.lineTo(vx + k * W * 0.11, H); g.stroke(); }
          const off = (tt * 0.6) % 1;
          for (let k = 0; k < 10; k++) {
            const z = (k + off) / 10, y = hz + (H - hz) * z * z;
            g.globalAlpha = z; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
          }
          g.restore();
        } else if (styleKey === 'sakura') {
          // slanted god rays from the setting sun
          g.save(); g.globalCompositeOperation = 'lighter';
          const sxr = W * 1.02, syr = -H * 0.1;
          for (let k = 0; k < 6; k++) {
            const ang = 2.05 + k * 0.11 + Math.sin(tt * 0.5 + k) * 0.015;
            const len = Math.hypot(W, H) * 1.2, wdt = 0.035 + (k % 3) * 0.015;
            const gr = g.createLinearGradient(sxr, syr, sxr + Math.cos(ang) * len, syr + Math.sin(ang) * len);
            gr.addColorStop(0, 'rgba(255,190,160,0.16)'); gr.addColorStop(1, 'rgba(255,150,170,0)');
            g.fillStyle = gr; g.beginPath(); g.moveTo(sxr, syr);
            g.lineTo(sxr + Math.cos(ang - wdt) * len, syr + Math.sin(ang - wdt) * len);
            g.lineTo(sxr + Math.cos(ang + wdt) * len, syr + Math.sin(ang + wdt) * len); g.fill();
          }
          g.restore();
          g.save();
          for (const p of bgPetals) {
            p.x += p.vx * dt; p.y += p.vy * dt + Math.sin(tt * 2 + p.ph) * 0.3; p.r += p.vr * dt;
            if (p.x > W + 20) p.x = -20; if (p.y > H + 20) p.y = -20;
            g.globalAlpha = 0.55;
            g.drawImage(petalRot('#ffb3c7', p.r), p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
          }
          g.restore();
        } else if (styleKey === 'ink') {
          // one drop of indigo ink blooming on rice paper
          const p = clamp(tt / 0.75);
          if (p > 0) {
            const R = 8 + E.outQuart(p) * chH * 0.34;
            const fade = tt < 0.9 ? 1 : lerp(1, 0.32, clamp((tt - 0.9) / 1.1));
            g.save();
            g.globalAlpha = 0.5 * fade;
            g.fillStyle = 'rgba(32,46,82,1)';
            g.beginPath();
            for (let k = 0; k <= 72; k++) {
              const a = (k / 72) * TAU;
              const n = 1 + 0.12 * Math.sin(a * 5 + 1.3) + 0.07 * Math.sin(a * 11 + tt) + 0.05 * Math.sin(a * 23);
              const x = inkX + Math.cos(a) * R * n, y = inkY + Math.sin(a) * R * n * 0.92;
              k ? g.lineTo(x, y) : g.moveTo(x, y);
            }
            g.closePath();
            const gr = g.createRadialGradient(inkX, inkY, 0, inkX, inkY, R * 1.1);
            gr.addColorStop(0, 'rgba(26,34,60,0.85)'); gr.addColorStop(0.7, 'rgba(46,71,140,0.35)'); gr.addColorStop(1, 'rgba(46,71,140,0.05)');
            g.fillStyle = gr; g.fill();
            g.restore();
          }
        } else if (styleKey === 'amber') {
          g.save(); g.globalCompositeOperation = 'lighter';
          // lamp glow breathing (右侧琥珀灯)
          const lamp = 0.5 + 0.5 * clamp(tt / 1.6);
          const flick = 0.92 + 0.08 * Math.sin(tt * 13) * Math.sin(tt * 7.3);
          const gr = g.createRadialGradient(W * 0.93, H * 0.46, 0, W * 0.93, H * 0.46, H * 0.7);
          gr.addColorStop(0, `rgba(255,190,100,${0.35 * lamp * flick})`); gr.addColorStop(1, 'rgba(255,140,60,0)');
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
          for (const b of bokeh) {
            b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -50) b.y = H + 50;
            g.globalAlpha = (0.2 + 0.2 * Math.sin(tt * 1.3 + b.ph)) * lamp;
            g.drawImage(softSprite('#ffb066'), b.x - b.s, b.y - b.s, b.s * 2, b.s * 2);
          }
          g.restore();
        }
      }

      /* ---- character draw with 2.5D breathing --------------------------- */
      function drawChar(g, tt, alpha, extraScale = 1, ox = 0, oy = 0) {
        if (alpha <= 0) return;
        const k = clamp((tt - T.a2) / 0.6);
        const br = Math.sin((tt - T.a2) * TAU / 2.8) * k;
        const s = (1 + 0.007 * br) * extraScale;
        const w = chW * s, h = chH * (1 + 0.011 * br) * extraScale;
        const x = chCX - w / 2 + ox, y = chY + chH - h - 1.5 * br + oy;
        g.globalAlpha = alpha;
        g.drawImage(ch, x, y, w, h);
        g.globalAlpha = 1;
        return { x, y, w, h };
      }
      function drawSheen(g, box, p, strength) {
        if (!box || p <= 0 || p >= 1) return;
        const cw = sheen.width, chh = sheen.height;
        shg.setTransform(1, 0, 0, 1, 0, 0);
        shg.globalCompositeOperation = 'source-over';
        shg.clearRect(0, 0, cw, chh);
        const cx = lerp(-0.4, 1.4, p) * cw;
        const gr = shg.createLinearGradient(cx - cw * 0.22, 0, cx + cw * 0.22, chh * 0.35);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, S.sheen); gr.addColorStop(1, 'rgba(255,255,255,0)');
        shg.fillStyle = gr; shg.fillRect(0, 0, cw, chh);
        shg.globalCompositeOperation = 'destination-in';
        shg.drawImage(ch, 0, 0);
        g.save();
        g.globalCompositeOperation = S.ground === 'dark' ? 'lighter' : 'screen';
        g.globalAlpha = strength * Math.sin(Math.PI * p);
        g.drawImage(sheen, box.x, box.y, box.w, box.h);
        g.restore();
      }

      /* ---- act III signature effects ------------------------------------ */
      function act3(g, tt, box) {
        const t3 = tt - T.a2;
        if (styleKey === 'porcelain') {
          const p = clamp((t3 + 0.05) / 0.78);
          if (p > 0 && p < 1) {
            const px0 = chCX, py0 = chY + chH * 0.92, R = chH * 1.05;
            const ang = lerp(-Math.PI * 0.97, -Math.PI * 0.03, E.inOutCubic(p));
            g.save(); g.globalCompositeOperation = 'lighter';
            const fade = Math.sin(Math.PI * p);
            g.strokeStyle = `rgba(255,214,140,${0.22 * fade})`; g.lineWidth = 1;
            for (let k = 0; k <= 16; k++) {
              const a = -Math.PI * 0.97 + (k / 16) * Math.PI * 0.94;
              if (a > ang) break;
              g.beginPath(); g.moveTo(px0, py0); g.lineTo(px0 + Math.cos(a) * R, py0 + Math.sin(a) * R); g.stroke();
            }
            const gr = g.createRadialGradient(px0, py0, R * 0.1, px0, py0, R);
            gr.addColorStop(0, `rgba(255,220,150,${0.0})`); gr.addColorStop(0.55, `rgba(255,210,130,${0.32 * fade})`); gr.addColorStop(1, 'rgba(255,200,120,0)');
            g.fillStyle = gr; g.beginPath(); g.moveTo(px0, py0); g.arc(px0, py0, R, ang - 0.16, ang + 0.025); g.closePath(); g.fill();
            g.restore();
            if (rr() < 0.9) emit(px0 + Math.cos(ang) * R * (0.3 + rr() * 0.7), py0 + Math.sin(ang) * R * (0.3 + rr() * 0.7), 3, 60, 20, 0.7);
            drawFlash(g, box, 0.07 * fade);
          }
        } else if (styleKey === 'milktea') {
          g.save();
          for (let k = 0; k < 3; k++) {
            const p = clamp((t3 - k * 0.14) / 0.9);
            if (p <= 0 || p >= 1) continue;
            g.globalAlpha = (1 - p) * 0.55;
            g.strokeStyle = k === 1 ? '#ffc4a3' : '#a99bff'; g.lineWidth = 2 * (1 - p) + 0.6;
            g.beginPath(); g.ellipse(chCX, chY + chH * 0.92, chW * (0.3 + p * 1.1), chW * (0.08 + p * 0.3), 0, 0, TAU); g.stroke();
          }
          g.restore();
          if (t3 > 0 && t3 < 0.1) emit(chCX, chY + chH * 0.4, 14, 260, 40, 0.9);
        } else if (styleKey === 'neon') {
          const p = clamp((t3 + 0.05) / 0.55);
          if (p > 0 && p < 1 && box) {
            // RGB chromatic split
            const sp = 6 * Math.sin(Math.PI * p);
            g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 * Math.sin(Math.PI * p);
            g.drawImage(ghostA, box.x - sp, box.y, box.w, box.h);
            g.drawImage(ghostB, box.x + sp, box.y + 1, box.w, box.h);
            g.restore();
            // glitch slices
            if (p < 0.5) {
              for (let k = 0; k < 6; k++) {
                const yy = rr() * box.h, hh = 4 + rr() * 22, off = (rr() - 0.5) * 34;
                g.drawImage(ch, 0, (yy / box.h) * ch.height, ch.width, (hh / box.h) * ch.height, box.x + off, box.y + yy, box.w, hh);
              }
            }
          }
          // holographic blade sweep
          const q = clamp((t3 - 0.1) / 0.55);
          if (q > 0 && q < 1) {
            const pos = lerp(-0.2, 1.2, E.inOutCubic(q));
            const x0 = chX + chW * pos;
            g.save(); g.globalCompositeOperation = 'lighter';
            g.translate(x0, chCY); g.rotate(0.42);
            const gr = g.createLinearGradient(-26, 0, 26, 0);
            gr.addColorStop(0, 'rgba(46,242,226,0)'); gr.addColorStop(0.5, `rgba(200,255,252,${0.75 * Math.sin(Math.PI * q)})`); gr.addColorStop(1, 'rgba(179,102,255,0)');
            g.fillStyle = gr; g.fillRect(-26, -H, 52, H * 2);
            g.restore();
          }
          // hologram mesh lingering
          if (box) {
            g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.16 * (0.6 + 0.4 * Math.sin(tt * 6));
            g.drawImage(mesh, box.x, box.y, box.w, box.h); g.restore();
          }
        } else if (styleKey === 'sakura') {
          if (t3 > 0 && t3 < 0.08) emit(chCX - chW * 0.2, chCY, 24, 300, 40, 1.4);
          // foreground petals sweeping past
          g.save();
          for (let k = 0; k < 10; k++) {
            const p = (t3 * 0.55 + k / 10) % 1;
            const x = lerp(-60, W + 60, p), y = H * (0.15 + ((k * 37) % 70) / 100) + Math.sin(p * 9 + k) * 30;
            const s = 18 + (k % 3) * 8, rot = p * 8 + k;
            g.globalAlpha = 0.7 * clamp(t3 / 0.3);
            g.drawImage(petalRot('#ffa8c0', rot), x - s / 2, y - s / 2, s, s);
          }
          g.restore();
        } else if (styleKey === 'ink') {
          // vermilion seal stamp + paper shake handled by caller
          const st = 0.12;
          const p = clamp((t3 - st) / 0.16);
          if (p > 0) {
            const sz = 66, s = lerp(2.4, 1, E.inCubic(p));
            const x = Math.max(36, chX - 24), y = chY + chH * 0.66;
            g.save();
            g.globalAlpha = clamp(p * 1.6) * 0.95;
            g.translate(x, y); g.rotate(-0.06); g.scale(s, s);
            g.drawImage(seal, -sz / 2, -sz / 2, sz, sz);
            g.restore();
            if (t3 > st + 0.16 && t3 < st + 0.24) emit(x, y, 18, 160, 0, 0.6);
          }
          // soft color wash ring around her (晕染)
          const q = clamp(t3 / 1.0);
          if (q > 0 && q < 1) {
            g.save(); g.globalAlpha = 0.18 * (1 - q);
            const gr = g.createRadialGradient(chCX, chCY, chW * 0.2, chCX, chCY, chW * (0.6 + q));
            gr.addColorStop(0, 'rgba(46,71,140,0)'); gr.addColorStop(0.8, 'rgba(46,71,140,0.5)'); gr.addColorStop(1, 'rgba(46,71,140,0)');
            g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
          }
        } else if (styleKey === 'amber') {
          const p = clamp(t3 / 0.8);
          if (p > 0 && p < 1) drawFlash(g, box, 0.06 * Math.sin(Math.PI * p));
          if (t3 > 0 && t3 < 0.6 && rr() < 0.7) emit(chX + rr() * chW, chY + chH * (0.3 + rr() * 0.6), 1, 30, 30, 1.6);
        }
      }
      function drawFlash(g, box, a) {
        if (!box || a <= 0) return;
        g.save(); g.globalCompositeOperation = S.ground === 'dark' ? 'lighter' : 'screen';
        g.globalAlpha = a; g.drawImage(ch, box.x, box.y, box.w, box.h); g.restore();
      }
      function backlight(g, tt) {
        if (styleKey !== 'sakura' && styleKey !== 'amber' && styleKey !== 'porcelain') return;
        const p = E.outCubic(clamp((tt - T.a2 + 0.25) / 0.8));
        if (p <= 0) return;
        const conf = styleKey === 'sakura'
          ? ['rgba(255,170,150,', chCX + chW * 0.15, chY + chH * 0.28, chH * 0.75, 0.55]
          : styleKey === 'amber'
            ? ['rgba(255,180,90,', chCX + chW * 0.35, chY + chH * 0.4, chH * 0.7, 0.4]
            : ['rgba(150,180,255,', chCX, chY + chH * 0.3, chH * 0.6, 0.3];
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(conf[1], conf[2], 0, conf[1], conf[2], conf[3]);
        gr.addColorStop(0, conf[0] + (conf[4] * p) + ')'); gr.addColorStop(1, conf[0] + '0)');
        g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
      }

      /* ---- exit transitions --------------------------------------------- */
      function present(xp) {
        if (xp <= 0) return; // frame was rendered straight into the output canvas
        out.setTransform(dpr, 0, 0, dpr, 0, 0);
        out.globalCompositeOperation = 'source-over';
        out.globalAlpha = 1;
        out.clearRect(0, 0, W, H);
        const e = E.inOutCubic(xp);
        switch (S.exit) {
          case 'radial':
          case 'iris': {
            out.drawImage(frame, 0, 0, W, H);
            const fe = S.exit === 'iris' ? 220 : 140;
            const R = lerp(fe * 0.5, maxR * 1.1 + fe, E.inOutSine(xp));
            out.globalCompositeOperation = 'destination-out';
            const gr = out.createRadialGradient(focusX, focusY, Math.max(0, R - fe), focusX, focusY, Math.max(1, R));
            gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
            out.fillStyle = gr; out.fillRect(0, 0, W, H);
            out.globalCompositeOperation = 'lighter';
            out.globalAlpha = (1 - xp) * 0.9;
            for (let k = 0; k < 70; k++) {
              const a = (k / 70) * TAU + xp * 1.3, rr2 = R - fe * 0.5 + Math.sin(k * 7.1) * 18;
              const s = 6 + (k % 4) * 4;
              out.drawImage(S.exit === 'iris' ? softSprite(S.exitColor) : starSprite(S.exitColor), focusX + Math.cos(a) * rr2 - s / 2, focusY + Math.sin(a) * rr2 - s / 2, s, s);
            }
            break;
          }
          case 'bubbles': {
            out.drawImage(frame, 0, 0, W, H);
            out.globalCompositeOperation = 'destination-out';
            for (const b of bubbles) {
              const p = E.outCubic(clamp((xp - b.d) / (1 - b.d)));
              if (p <= 0) continue;
              const R = p * b.r;
              const gr = out.createRadialGradient(b.x, b.y, Math.max(0, R - 40), b.x, b.y, Math.max(1, R));
              gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
              out.fillStyle = gr; out.beginPath(); out.arc(b.x, b.y, R, 0, TAU); out.fill();
            }
            out.globalCompositeOperation = 'source-over';
            out.globalAlpha = (1 - xp) * 0.7;
            out.strokeStyle = '#b4a8ff'; out.lineWidth = 1.5;
            for (const b of bubbles) {
              const p = E.outCubic(clamp((xp - b.d) / (1 - b.d)));
              if (p <= 0 || p >= 1 || p * b.r < 24) continue;
              out.beginPath(); out.arc(b.x, b.y, p * b.r - 20, 0, TAU); out.stroke();
            }
            break;
          }
          case 'blade': {
            const th = -1.15, nx = Math.cos(th + Math.PI / 2), ny = Math.sin(th + Math.PI / 2);
            const dx = Math.cos(th), dy = Math.sin(th);
            const d = E.inCubic(xp) * maxR * 1.25;
            const L = maxR * 3;
            const half = (sgn) => {
              out.save();
              out.beginPath();
              out.moveTo(focusX - dx * L, focusY - dy * L);
              out.lineTo(focusX + dx * L, focusY + dy * L);
              out.lineTo(focusX + dx * L + nx * L * sgn, focusY + dy * L + ny * L * sgn);
              out.lineTo(focusX - dx * L + nx * L * sgn, focusY - dy * L + ny * L * sgn);
              out.closePath(); out.clip();
              out.globalAlpha = 1 - E.inQuad(xp) * 0.6;
              out.drawImage(frame, nx * d * sgn, ny * d * sgn, W, H);
              out.restore();
            };
            half(1); half(-1);
            out.globalCompositeOperation = 'lighter';
            out.globalAlpha = 1 - xp;
            out.lineCap = 'round';
            [[26 * (1 - xp) + 8, 'rgba(46,242,226,0.18)'], [8 * (1 - xp) + 3, 'rgba(46,242,226,0.5)'], [2, '#e6fffd']].forEach(([w, c]) => {
              out.strokeStyle = c; out.lineWidth = w;
              out.beginPath(); out.moveTo(focusX - dx * L, focusY - dy * L); out.lineTo(focusX + dx * L, focusY + dy * L); out.stroke();
            });
            break;
          }
          case 'wipe': {
            out.drawImage(frame, 0, 0, W, H);
            const X0 = lerp(-0.35 * W, 1.35 * W, E.inOutSine(xp)), band = W * 0.3;
            out.globalCompositeOperation = 'destination-out';
            const gr = out.createLinearGradient(X0 - band, H * 0.3, X0, 0);
            gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
            out.fillStyle = gr; out.fillRect(0, 0, W, H);
            out.globalCompositeOperation = 'source-over';
            out.globalAlpha = 0.85 * (1 - xp * 0.6);
            for (let k = 0; k < 46; k++) {
              const y = (k / 46) * H + Math.sin(k * 3.7 + xp * 6) * 20;
              const x = X0 - band * (0.2 + ((k * 13) % 10) / 14) - (y / H) * band * 0.35 + Math.sin(k + xp * 9) * 30;
              const s = 10 + (k % 4) * 5, rot = xp * 10 + k;
              out.drawImage(petalRot('#ffb3c7', rot), x - s / 2, y - s / 2, s, s);
            }
            break;
          }
          case 'scroll': {
            const d = E.inOutCubic(xp) * (Math.max(focusX, W - focusX) + 60);
            const roll = (x, dir) => {
              const gr = out.createLinearGradient(x - 14 * dir, 0, x + 6 * dir, 0);
              gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.55, 'rgba(120,96,60,0.28)'); gr.addColorStop(0.8, 'rgba(250,244,228,1)'); gr.addColorStop(1, 'rgba(90,70,40,0.6)');
              out.fillStyle = gr; out.fillRect(Math.min(x - 14 * dir, x + 6 * dir), 0, 20, H);
              out.fillStyle = '#5a3f2a'; out.fillRect(x - 3 + 3 * dir, -2, 6, 10); out.fillRect(x - 3 + 3 * dir, H - 8, 6, 10);
            };
            out.save(); out.beginPath(); out.rect(0, 0, focusX - d, H); out.clip();
            out.drawImage(frame, -d, 0, W, H); out.restore();
            out.save(); out.beginPath(); out.rect(focusX + d, 0, W, H); out.clip();
            out.drawImage(frame, d, 0, W, H); out.restore();
            roll(focusX - d, 1); roll(focusX + d, -1);
            break;
          }
          default:
            out.globalAlpha = 1 - e; out.drawImage(frame, 0, 0, W, H);
        }
        out.globalAlpha = 1; out.globalCompositeOperation = 'source-over';
        drawDispersal(xp);
      }

      /* ---- main loop ---------------------------------------------------- */
      const hudAct = root.querySelector('.intro-hud-act');
      const hudTc = root.querySelector('.intro-hud-tc');
      const actNames = ACT_NAMES[styleKey];
      let last = performance.now();
      startedAt = last;
      let lastAct = '', lastTc = -1;

      function tick(now) {
        if (aborted) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const t = opts.freezeAt != null ? opts.freezeAt : (now - startedAt) / 1000;
        let tt = t, xp = clamp((t - T.a3) / (T.end - T.a3));
        if (skipAt >= 0) {
          tt = Math.max(t, T.a2 + 0.08);
          xp = Math.max(xp, clamp((t - skipAt) / 0.42));
        }
        if (xp >= 1) { finish(); return; }

        // DOM act state
        const act = xp > 0 ? 'exit' : tt >= T.a2 - 0.16 ? '3' : tt >= T.a1 ? '2' : '1';
        if (act !== lastAct) {
          root.dataset.act = act; lastAct = act;
          if (act === 'exit' && opts.onExit) opts.onExit();
          hudAct.textContent = act === '1' ? `ACT I · ${actNames[0]}` : act === '2' ? `ACT II · ${actNames[1]}` : `ACT III · ${actNames[2]}`;
        }
        const tcv = Math.floor(tt * 10);
        if (tcv !== lastTc) { lastTc = tcv; hudTc.textContent = `${String(Math.floor(tt)).padStart(2, '0')}:${String(Math.floor((tt % 1) * 60)).padStart(2, '0')}`; }

        // ---- compose frame
        const g = xp > 0 ? fg : out;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, W, H);
        // seal shake
        let shx = 0, shy = 0;
        if (styleKey === 'ink') {
          const ts = tt - T.a2 - 0.28;
          if (ts > 0 && ts < 0.32) { const a = (1 - ts / 0.32) * 5; shx = Math.sin(ts * 90) * a; shy = Math.cos(ts * 77) * a * 0.6; }
        }
        g.translate(shx, shy);
        g.drawImage(bg, -4, -4, W + 8, H + 8);
        stage(g, tt, dt);

        // linework + particles on fx
        const pen = advancePens(tt);
        const fx2 = useFx ? fxg : g;
        if (useFx) {
          fxg.setTransform(dpr, 0, 0, dpr, 0, 0);
          fxg.globalAlpha = 1; fxg.globalCompositeOperation = 'source-over';
          fxg.clearRect(0, 0, W, H);
        }
        const la = tt < T.a1 ? 1 : tt < T.a2 ? lerp(1, S.ground === 'dark' ? 0.32 : 0.5, (tt - T.a1) / (T.a2 - T.a1)) : lerp(S.ground === 'dark' ? 0.32 : 0.5, 0, clamp((tt - T.a2) / 0.35));
        if (la > 0) { fx2.globalAlpha = la; fx2.drawImage(line, 0, 0, W, H); fx2.globalAlpha = 1; }
        if (styleKey === 'neon' && tt < T.a2) {
          // hologram mesh revealed above the scanline
          const sy0 = pen.scanY !== undefined ? pen.scanY : chY + chH;
          const vis = clamp((sy0 - chY) / chH);
          if (vis > 0) {
            fx2.save(); fx2.globalAlpha = 0.4 * (tt < T.a1 ? 1 : lerp(1, 0.2, (tt - T.a1) / (T.a2 - T.a1)));
            fx2.drawImage(mesh, 0, 0, mesh.width, mesh.height * vis, chX, chY, chW, chH * vis); fx2.restore();
          }
        }

        // particles
        const pa = 1 - clamp((tt - (T.a2 - 0.06)) / 0.32);
        if (tt > pStart && pa > 0) {
          const dark = S.ground === 'dark';
          for (let i = 0; i < N; i++) {
            const st = pStart + dl[i] * pSpan;
            const p = clamp((tt - st) / (du[i] * pSpan));
            const e = p <= 0 ? 0 : easeFn(p);
            const k = 1 - e;
            const ox = sx[i] - tx[i], oy = sy[i] - ty[i];
            let x, y;
            switch (S.order) {
              case 'vortex':
              case 'spiral': {
                const a = spin[i] * Math.pow(Math.max(0, k), 1.4);
                const c = Math.cos(a), s = Math.sin(a);
                x = tx[i] + (ox * c - oy * s) * k; y = ty[i] + (ox * s + oy * c) * k; break;
              }
              case 'rain':
                x = tx[i] + ox * k; y = ty[i] + oy * k;
                if (p > 0.82 && p < 0.97 && sd[i] < 0.18) x += (sd[i] < 0.09 ? -1 : 1) * 7;
                break;
              case 'wind':
                x = tx[i] + ox * k; y = ty[i] + oy * k + Math.sin(e * TAU * 1.2 + sd[i] * TAU) * 70 * k; break;
              case 'ink': {
                const wob = Math.sin(sd[i] * 40 + e * 8) * 16 * k * e * 3;
                x = tx[i] + ox * k + wob; y = ty[i] + oy * k + Math.cos(sd[i] * 30 + e * 7) * 10 * k * e * 3; break;
              }
              default:
                x = tx[i] + ox * k + Math.sin(tt * 2.3 + sd[i] * 30) * 36 * k;
                y = ty[i] + oy * k + Math.cos(tt * 1.9 + sd[i] * 20) * 36 * k;
            }
            X[i] = x; Y[i] = y; EE[i] = p <= 0 ? -1 : e;
          }
          // flight sprites (energy) first
          fx2.save();
          fx2.globalCompositeOperation = dark ? 'lighter' : 'source-over';
          const every = S.flightEvery, fc = S.flightColors;
          if (S.flight === 'streak') {
            for (let c = 0; c < fc.length; c++) {
              fx2.fillStyle = fc[c];
              for (let i = c * every; i < N; i += every * fc.length) {
                const e = EE[i]; if (e < 0 || e >= 0.995) continue;
                const a = Math.min(1, e * 5) * (1 - Math.min(1, e)) * pa;
                if (a <= 0.01) continue;
                const len = 4 + (1 - e) * 46;
                fx2.globalAlpha = a; fx2.fillRect(X[i] - 0.6, Y[i] - len, 1.2, len);
              }
            }
          }
          else for (let i = 0; i < N; i += every) {
            const e = EE[i]; if (e < 0 || e >= 0.995) continue;
            const a = Math.min(1, e * 5) * (1 - Math.min(1, e)) * pa;
            if (a <= 0.01) continue;
            const col = fc[i % fc.length];
            fx2.globalAlpha = a;
            if (S.flight === 'glow') {
              const s = 10 + (1 - e) * 10;
              fx2.drawImage(glowSprite(col), X[i] - s / 2, Y[i] - s / 2, s, s);
            } else if (S.flight === 'pearl') {
              const s = 6 + (i % 4) * 2.5;
              fx2.drawImage(pearlSprite(col), X[i] - s / 2, Y[i] - s / 2, s, s);
            } else if (S.flight === 'streak') {
              const len = 4 + (1 - e) * 46;
              fx2.fillStyle = col; fx2.fillRect(X[i] - 0.6, Y[i] - len, 1.2, len);
            } else if (S.flight === 'petal') {
              const s = 9 + (i % 3) * 3, rot = sd[i] * TAU + tt * 3;
              fx2.drawImage(petalRot(col, rot), X[i] - s / 2, Y[i] - s / 2, s, s);
            } else if (S.flight === 'ink') {
              const s = 5 + (i % 4) * 2.5;
              fx2.drawImage(inkSprite(), X[i] - s / 2, Y[i] - s / 2, s, s);
            }
          }
          fx2.restore();
          // true-colour core particles (bucketed)
          const base = an.step;
          for (const b of buckets) {
            fx2.fillStyle = b.color;
            const L = b.list;
            for (let j = 0; j < L.length; j++) {
              const i = L[j], e = EE[i];
              if (e < 0) continue;
              const a = Math.min(1, e * 2.2) * pa;
              if (a <= 0.02) continue;
              const s = base * (0.45 + 0.65 * Math.min(1, e));
              fx2.globalAlpha = a;
              fx2.fillRect(X[i] - s / 2, Y[i] - s / 2, s, s);
            }
          }
          fx2.globalAlpha = 1;
        }

        // pen heads + sparks
        if (S.penMode === 'scan') {
          if (pen.p > 0 && pen.p < 1) {
            const y = pen.scanY;
            fx2.save(); fx2.globalCompositeOperation = 'lighter';
            const gr = fx2.createLinearGradient(0, y - 18, 0, y + 2);
            gr.addColorStop(0, 'rgba(46,242,226,0)'); gr.addColorStop(1, 'rgba(46,242,226,0.35)');
            fx2.fillStyle = gr; fx2.fillRect(chX - 80, y - 18, chW + 160, 20);
            fx2.fillStyle = 'rgba(210,255,252,0.95)'; fx2.fillRect(chX - 80, y - 0.75, chW + 160, 1.5);
            fx2.restore();
            if (rr() < 0.9) emit(chX + rr() * chW, y, 3, 160, 0, 0.35);
          }
        } else {
          fx2.save(); fx2.globalCompositeOperation = S.ground === 'dark' ? 'lighter' : 'source-over';
          for (const p of pens) {
            if (!p.active) continue;
            const s = S.penMode === 'brush' ? 14 : 22;
            fx2.globalAlpha = S.penMode === 'brush' ? 0.5 : 1;
            fx2.drawImage(S.penMode === 'brush' ? inkSprite() : glowSprite(S.head), p.hx - s / 2, p.hy - s / 2, s, s);
            emit(p.hx, p.hy, S.penMode === 'brush' ? (rr() < 0.15 ? 1 : 0) : 2, S.penMode === 'brush' ? 40 : 110, 10, 0.45);
          }
          fx2.restore();
        }
        drawSparks(fx2, dt);

        // bloom
        if (S.bloom > 0) {
          b1g.globalCompositeOperation = 'copy'; b1g.drawImage(fx, 0, 0, b1.width, b1.height);
          b2g.globalCompositeOperation = 'copy'; b2g.drawImage(b1, 0, 0, b2.width, b2.height);
        }
        // backlight behind character, then fx, then character
        backlight(g, tt);
        if (S.bloom > 0) {
          g.save(); g.globalCompositeOperation = 'lighter';
          g.globalAlpha = S.bloom * 0.8; g.drawImage(b1, 0, 0, W, H);
          g.globalAlpha = S.bloom * 0.6; g.drawImage(b2, 0, 0, W, H);
          g.restore();
        }
        if (useFx) g.drawImage(fx, 0, 0, W, H);

        // crisp character fades in over the locked mosaic, and hands over to dispersal on exit
        const ia = E.inOutSine(clamp((tt - (T.a2 - 0.34)) / 0.44)) * (1 - clamp(xp * 3.2));
        let extra = 1;
        if (styleKey === 'milktea') {
          const b = clamp((tt - T.a2 + 0.05) / 0.7);
          if (b > 0 && b < 1) extra = 1 + Math.sin(b * Math.PI * 3) * 0.028 * (1 - b);
        }
        const box = drawChar(g, tt, ia, extra);
        // rim light (发丝流光) — brief, only as she settles
        if (S.rim > 0 && ia > 0) {
          const rk = 1 - clamp((tt - T.a2 - 0.1) / 0.55);
          if (rk > 0) {
            g.save(); g.globalCompositeOperation = 'lighter';
            g.globalAlpha = S.rim * 0.55 * ia * rk;
            g.drawImage(line, -0.8, -0.8, W, H); g.restore();
          }
        }
        if (ia > 0) {
          drawSheen(g, box, clamp((tt - T.a2 + 0.05) / 0.95), 0.38);
          act3(g, tt, box);
        }
        // overlay sparks again for act III bursts emitted after fx pass
        drawSparksOverlay(g);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);

        present(xp);
        raf = requestAnimationFrame(tick);
      }
      function drawSparksOverlay() { /* sparks already composited via fx */ }

      raf = requestAnimationFrame(tick);
    }

    function runReduced(ch, x, y, w, h) {
      root.dataset.act = '3';
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.drawImage(bg, 0, 0);
      out.setTransform(dpr, 0, 0, dpr, 0, 0);
      out.drawImage(ch, x, y, w, h);
      startedAt = performance.now();
      setTimeout(() => { root.dataset.act = 'exit'; root.classList.add('is-fading'); }, 900);
      setTimeout(() => { root.classList.remove('is-fading'); finish(); }, 1400);
    }

    return ctrl;
  }

  function makeSeal(dpr) {
    const s = 66, c = makeCanvas(s * dpr, s * dpr), g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = '#c23b26';
    const r = 7;
    g.beginPath();
    g.moveTo(r, 1); g.lineTo(s - r, 2); g.quadraticCurveTo(s - 1, 1, s - 2, r);
    g.lineTo(s - 1, s - r); g.quadraticCurveTo(s - 2, s - 1, s - r, s - 2);
    g.lineTo(r, s - 1); g.quadraticCurveTo(1, s - 2, 2, s - r);
    g.lineTo(1, r); g.quadraticCurveTo(2, 2, r, 1); g.fill();
    g.fillStyle = '#fbf3e6';
    g.font = '700 25px "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('千', s / 2, s * 0.3);
    g.fillText('问', s / 2, s * 0.71);
    g.strokeStyle = '#fbf3e6'; g.lineWidth = 1.4; g.strokeRect(5, 5, s - 10, s - 10);
    // weathered stone texture
    g.globalCompositeOperation = 'destination-out';
    const r2 = rng(9);
    for (let i = 0; i < 160; i++) {
      g.globalAlpha = 0.3 + r2() * 0.6;
      g.beginPath(); g.arc(r2() * s, r2() * s, r2() * 1.3, 0, TAU); g.fill();
    }
    return c;
  }

  window.IntroEngine = {
    styles: Object.keys(STYLES),
    preload(srcs) { srcs.filter(Boolean).forEach(s => loadImage(s).catch(() => {})); },
    evictUrls(urls) {
      if (!Array.isArray(urls) || !urls.length) return;
      for (const u of urls) {
        if (!u) continue;
        imgCache.delete(u);
        const prefix = `${u}|`;
        for (const k of analysisCache.keys()) {
          if (k.startsWith(prefix)) analysisCache.delete(k);
        }
      }
    },
    play,
    skip() { current && current.skip(); },
    get playing() { return !!current; }
  };
})();
