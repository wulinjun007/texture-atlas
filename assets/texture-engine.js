/* Texture Atlas — procedural Canvas texture engine.
   Renders a deterministic, animated 640×400 swatch for every entry.
   Works in the browser and inside the Playwright thumbnail renderer. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const W = 640, H = 400;
  const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  const SERIF = 'Didot, "Bodoni 72", "Times New Roman", Georgia, serif';
  const GEORGIA = 'Georgia, "Times New Roman", serif';
  const MONO = '"SFMono-Regular", Menlo, Consolas, "Courier New", monospace';
  const BLACK = '"Arial Black", "Helvetica Neue", Impact, sans-serif';
  const CJK = '"Songti SC", "Hiragino Mincho ProN", "PingFang SC", serif';

  /* ───────────────────────── utilities ───────────────────────── */

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class RNG {
    constructor(seed) { this.f = mulberry32(seed || 1); }
    next() { return this.f(); }
    range(a, b) { return a + (b - a) * this.f(); }
    int(a, b) { return Math.floor(this.range(a, b + 1)); }
    pick(arr) { return arr[Math.floor(this.f() * arr.length) % arr.length]; }
    chance(p) { return this.f() < p; }
    sign() { return this.f() < 0.5 ? -1 : 1; }
  }

  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const pad3 = (n) => String(n).padStart(3, '0');
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const mod = (n, m) => ((n % m) + m) % m;

  const rgbCache = {};
  function hexRGB(hex) {
    let c = rgbCache[hex];
    if (c) return c;
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    rgbCache[hex] = c;
    return c;
  }
  function rgba(hex, a) {
    const c = hexRGB(hex);
    return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }
  function mix(hexA, hexB, t) {
    const a = hexRGB(hexA), b = hexRGB(hexB);
    const to = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
    return '#' + to(lerp(a[0], b[0], t)) + to(lerp(a[1], b[1], t)) + to(lerp(a[2], b[2], t));
  }
  const lighten = (hex, amt) => mix(hex, '#ffffff', amt);
  const darken = (hex, amt) => mix(hex, '#000000', amt);
  function lum(hex) {
    const c = hexRGB(hex);
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    h = mod(h, 360) / 360;
    const hue2 = (p, q, t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    let r, g, b;
    if (s === 0) r = g = b = l;
    else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2(p, q, h + 1 / 3); g = hue2(p, q, h); b = hue2(p, q, h - 1 / 3);
    }
    const to = (v) => Math.round(clamp(v * 255, 0, 255)).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
  }
  /* Same recipe, subtly different batch: gently rotate hues per entry seed. */
  function paletteFor(theme, seed) {
    const base = theme.palette || [];
    const calm = theme.renderer === 'type' || theme.renderer === 'print' || theme.renderer === 'paper';
    const spread = calm ? 13 : 24;
    const deg = (((seed >>> 8) % (spread * 2 + 1)) - spread) * 0.82;
    const satK = 1 + (((seed >>> 4) & 7) - 3) * 0.022;
    const litK = (((seed >>> 2) & 3) - 1.5) * 0.012;
    return base.map((hex) => {
      const c = hexRGB(hex);
      const [h, s, l] = rgbToHsl(c[0], c[1], c[2]);
      if (s < 0.075) return hex;
      return hslToHex(h + deg, clamp(s * satK, 0, 1), clamp(l + litK, 0.04, 0.96));
    });
  }

  /* deterministic value noise / fbm */
  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => {
      let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed | 0, 1442695041);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  }
  function fbm(x, y, seed, oct = 4) {
    let amp = 0.5, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += vnoise(x * freq, y * freq, seed + i * 131) * amp;
      norm += amp; amp *= 0.5; freq *= 2.03;
    }
    return sum / norm;
  }

  /* grain tiles (cached) */
  const grainCache = new Map();
  function grainTile(seed) {
    const key = seed % 12;
    if (grainCache.has(key)) return grainCache.get(key);
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const cx = c.getContext('2d');
    const img = cx.createImageData(160, 160);
    const d = img.data;
    const r = mulberry32(key * 7919 + 33);
    for (let i = 0; i < d.length; i += 4) {
      const v = 128 + (r() - 0.5) * 255;
      d[i] = d[i + 1] = d[i + 2] = clamp(v, 0, 255);
      d[i + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    grainCache.set(key, c);
    return c;
  }
  function addGrain(ctx, seed, alpha = 0.16, mode = 'overlay', offset = 0) {
    const tile = grainTile(seed);
    const pat = ctx.createPattern(tile, 'repeat');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = mode;
    ctx.translate(0, mod(offset, 160));
    ctx.fillStyle = pat;
    ctx.fillRect(0, -160, W, H + 320);
    ctx.restore();
  }
  function fiberGrain(ctx, e, alpha = 0.1) {
    addGrain(ctx, e.seed, alpha, 'multiply');
    addGrain(ctx, e.seed + 3, alpha * 0.8, 'screen');
  }

  /* path helpers */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fillAll(ctx, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
  }
  function lin(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }
  function rad(ctx, cx, cy, r0, r1, stops) {
    const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }
  function softBlob(ctx, cx, cy, r, color, alpha = 1, mode = 'source-over') {
    ctx.save();
    ctx.globalCompositeOperation = mode;
    ctx.fillStyle = rad(ctx, cx, cy, 0, r, [[0, rgba(color, alpha)], [0.45, rgba(color, alpha * 0.55)], [1, rgba(color, 0)]]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  function blobPath(ctx, cx, cy, r, rng, jitter = 0.22, n = 8, rot = 0) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU;
      const rr2 = r * (1 + rng.range(-jitter, jitter));
      pts.push([cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2]);
    }
    smoothClosed(ctx, pts);
  }
  function smoothClosed(ctx, pts) {
    ctx.beginPath();
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m = mid(pts[n - 1], pts[0]);
    ctx.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const mm = mid(p, q);
      ctx.quadraticCurveTo(p[0], p[1], mm[0], mm[1]);
    }
    ctx.closePath();
  }
  function polygon(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }
  function line(ctx, x0, y0, x1, y1, color, width = 1) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  }
  function circle(ctx, x, y, r, fill, stroke, lw = 1) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function text(ctx, str, x, y, font, color, opts = {}) {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = opts.baseline || 'alphabetic';
    if (opts.ls && 'letterSpacing' in ctx) ctx.letterSpacing = opts.ls + 'px';
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    if (opts.maxWidth) ctx.fillText(str, x, y, opts.maxWidth);
    else ctx.fillText(str, x, y);
    ctx.restore();
  }
  /* Micro-labels can be hidden by the host UI (hero / modal) via opts.labels=false. */
  let drawLabels = true;
  function stamp(ctx, str, x, y, color, size = 9, alpha = 0.55, align = 'left') {
    if (!drawLabels) return;
    text(ctx, str, x, y, `600 ${size}px ${MONO}`, color, { alpha, ls: 1.6, align });
  }
  function vignette(ctx, strength = 0.35, color = '#000000') {
    ctx.save();
    ctx.fillStyle = rad(ctx, W / 2, H / 2, 120, 430, [[0, rgba(color, 0)], [0.65, rgba(color, strength * 0.35)], [1, rgba(color, strength)]]);
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function scanlines(ctx, gap = 4, alpha = 0.16, color = '#000000', t = 0) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    const off = mod(t * 8, gap * 2);
    for (let y = -gap * 2 + off; y < H; y += gap) ctx.fillRect(0, y, W, gap * 0.5);
    ctx.restore();
  }
  function cornerMarks(ctx, color, inset = 16, len = 12) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    [[inset, inset, 1, 1], [W - inset, inset, -1, 1], [inset, H - inset, 1, -1], [W - inset, H - inset, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath(); ctx.moveTo(x + sx * len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * len); ctx.stroke();
    });
    ctx.restore();
  }
  function regMark(ctx, x, y, color, r = 7) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.moveTo(x - r - 4, y); ctx.lineTo(x + r + 4, y); ctx.moveTo(x, y - r - 4); ctx.lineTo(x, y + r + 4); ctx.stroke();
    ctx.restore();
  }
  function hatch(ctx, x, y, w, h, color, gap = 6, angle = 45) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 1;
    const len = w + h + 40;
    for (let i = -h; i < len; i += gap) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + Math.tan((angle * Math.PI) / 180) * h, y + h);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* low-res pixel field, smoothly upscaled */
  let fieldCanvas = null;
  const fieldPixel = [0, 0, 0];
  function pixelField(ctx, cols, rows, fn, smoothScale = true) {
    if (!fieldCanvas) fieldCanvas = document.createElement('canvas');
    fieldCanvas.width = cols; fieldCanvas.height = rows;
    const fx = fieldCanvas.getContext('2d');
    const img = fx.createImageData(cols, rows);
    const d = img.data;
    let o = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        fn(x, y, fieldPixel);
        d[o++] = fieldPixel[0]; d[o++] = fieldPixel[1]; d[o++] = fieldPixel[2]; d[o++] = 255;
      }
    }
    fx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = smoothScale;
    if (smoothScale) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(fieldCanvas, 0, 0, cols, rows, 0, 0, W, H);
    ctx.restore();
  }

  function paletteRGB(pal) { return pal.map(hexRGB); }
  function putRGB(out, rgb, k = 1) {
    out[0] = clamp(rgb[0] * k, 0, 255);
    out[1] = clamp(rgb[1] * k, 0, 255);
    out[2] = clamp(rgb[2] * k, 0, 255);
  }
  function rampRGB(palRGB, t) {
    t = clamp(t, 0, 1) * (palRGB.length - 1);
    const i = Math.min(palRGB.length - 2, Math.floor(t));
    const f = t - i;
    const a = palRGB[i], b = palRGB[i + 1];
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  }

  /* scratch canvas for sliced/glitch effects */
  let scratch = null;
  function getScratch() {
    if (!scratch) {
      scratch = document.createElement('canvas');
      scratch.width = W; scratch.height = H;
    }
    return scratch;
  }

  /* ───────────────────────── 01 · PAPER ───────────────────────── */

  const paperFibers = (ctx, e, count, colors, alpha = 0.2) => {
    const r = new RNG(e.seed ^ 0x51a7);
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = r.range(-20, W + 20), y = r.range(-20, H + 20);
      const len = r.range(4, 26), ang = r.range(-0.45, 0.45) + (r.chance(0.25) ? Math.PI / 2 : 0);
      ctx.strokeStyle = rgba(r.pick(colors), r.range(alpha * 0.3, alpha));
      ctx.lineWidth = r.range(0.4, 1.1);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + r.range(-4, 4), y + Math.sin(ang) * len * 0.5 + r.range(-3, 3), x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();
  };

  const RENDERERS = {};

  RENDERERS.paper = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng;
    const v = e.variant;

    if (v === 'grain') {
      fillAll(ctx, bg);
      softBlob(ctx, 90, 60, 260, '#ffffff', 0.35);
      softBlob(ctx, 560, 360, 300, c4, 0.22);
      paperFibers(ctx, e, 180, [c4, c1, '#ffffff'], 0.28);
      // main sheet
      ctx.save();
      ctx.translate(320, 200); ctx.rotate(-0.025 + r.range(-0.012, 0.012));
      ctx.shadowColor = 'rgba(40,30,10,.28)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 14;
      rr(ctx, -230, -140, 460, 280, 3); ctx.fillStyle = lighten(bg, 0.32); ctx.fill();
      ctx.shadowColor = 'transparent';
      // deckle edge
      ctx.strokeStyle = rgba(c4, 0.5); ctx.lineWidth = 1; ctx.stroke();
      // subtle embossed frame + letter
      ctx.strokeStyle = rgba(c2, 0.2); ctx.lineWidth = 1;
      rr(ctx, -212, -122, 424, 244, 2); ctx.stroke();
      const glyph = r.pick(['A', 'T', 'G', '&']);
      ctx.font = `${r.pick([700, 400])} 210px ${SERIF}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(c2, 0.07); ctx.fillText(glyph, 2, 14);
      ctx.fillStyle = rgba('#ffffff', 0.75); ctx.fillText(glyph, -1, 11);
      ctx.strokeStyle = rgba(c2, 0.3); ctx.lineWidth = 1; ctx.strokeText(glyph, 0, 12);
      // lime seal
      circle(ctx, 164, 92, 26, c3, null);
      text(ctx, '240', 164, 90, `700 13px ${MONO}`, '#1c2410', { align: 'center' });
      text(ctx, 'GSM', 164, 103, `600 7px ${MONO}`, '#1c2410', { align: 'center', ls: 1 });
      stamp(ctx, 'PAPER GRAIN / SWATCH ' + String(e.entry.id).padStart(3, '0'), -196, 102, c2, 8.5, 0.55);
      // micro lines
      for (let i = 0; i < 3; i++) line(ctx, -196, -102 + i * 6, -196 + r.range(30, 70), -102 + i * 6, rgba(c2, 0.28), 1);
      ctx.restore();
      fiberGrain(ctx, e, 0.2);
      vignette(ctx, 0.16, '#2a1f0c');

    } else if (v === 'recycled') {
      fillAll(ctx, bg);
      softBlob(ctx, 500, 80, 300, lighten(bg, 0.35), 0.4);
      softBlob(ctx, 80, 380, 280, c1, 0.5);
      // flecks
      for (let i = 0; i < 420; i++) {
        const x = r.range(0, W), y = r.range(0, H), s = r.range(0.6, 2.6);
        ctx.fillStyle = rgba(r.pick([c2, c1, c2, lighten(bg, 0.4), '#ffffff']), r.range(0.16, 0.5));
        ctx.save(); ctx.translate(x, y); ctx.rotate(r.range(0, 3)); ctx.fillRect(-s * 1.6, -s * 0.5, s * 3.2, s); ctx.restore();
      }
      // torn kraft sheet
      ctx.save();
      ctx.translate(300, 200); ctx.rotate(0.04);
      ctx.shadowColor = 'rgba(30,20,8,.4)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 12;
      const torn = [];
      const tw = 200, th = 128;
      for (let x = -tw; x <= tw; x += 16) torn.push([x, -th + r.range(-5, 5)]);
      for (let y = -th; y <= th; y += 14) torn.push([tw + r.range(-5, 5), y]);
      for (let x = tw; x >= -tw; x -= 16) torn.push([x, th + r.range(-5, 5)]);
      for (let y = th; y >= -th; y -= 14) torn.push([-tw + r.range(-5, 5), y]);
      polygon(ctx, torn);
      ctx.fillStyle = lin(ctx, -tw, -th, tw, th, [[0, lighten(bg, 0.26)], [1, darken(bg, 0.08)]]);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      // stamp circle
      ctx.strokeStyle = rgba(c2, 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(72, -18, 62, 0, TAU); ctx.stroke();
      text(ctx, '100%', 72, -26, `800 34px ${SANS}`, rgba(c2, 0.78), { align: 'center' });
      text(ctx, 'RECYCLED', 72, 28, `700 13px ${MONO}`, rgba(c2, 0.78), { align: 'center', ls: 2 });
      text(ctx, 'FIBRE', 72, 44, `600 9px ${MONO}`, rgba(c2, 0.6), { align: 'center', ls: 3 });
      for (let i = 0; i < 4; i++) line(ctx, -150, 60 + i * 9, -30 - i * 14, 60 + i * 9, rgba(c2, 0.3), 1.5);
      ctx.restore();
      // green tape
      ctx.save(); ctx.translate(486, 82); ctx.rotate(0.32);
      ctx.fillStyle = rgba(c4, 0.85); ctx.fillRect(-56, -14, 112, 28);
      ctx.fillStyle = rgba('#ffffff', 0.18); ctx.fillRect(-56, -14, 112, 6);
      ctx.restore();
      paperFibers(ctx, e, 120, [c2, c1, '#fff'], 0.25);
      fiberGrain(ctx, e, 0.24);
    } else if (v === 'news') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 200, 420, '#ffffff', 0.22);
      // masthead
      line(ctx, 28, 26, 612, 26, c2, 3);
      line(ctx, 28, 32, 612, 32, c2, 1);
      text(ctx, 'THE ATLAS TIMES', 320, 68, `700 34px ${GEORGIA}`, c2, { align: 'center', ls: 2 });
      line(ctx, 28, 80, 612, 80, c2, 1);
      text(ctx, 'VOL. 01  ·  VISUAL RESEARCH EDITION  ·  2026', 32, 94, `600 8px ${MONO}`, c2, { alpha: 0.7, ls: 1.2 });
      text(ctx, 'PRICE: ONE GLANCE', 608, 94, `600 8px ${MONO}`, c2, { alpha: 0.7, align: 'right', ls: 1.2 });
      line(ctx, 28, 100, 612, 100, c2, 2.5);
      // headline
      const hs = r.pick([['INK ON', 'PAPER'], ['PRINT', 'STILL WINS'], ['DAILY', 'TEXTURE']]);
      text(ctx, hs[0], 30, 168, `700 70px ${GEORGIA}`, c2);
      text(ctx, hs[1], 30, 232, `700 70px ${GEORGIA}`, c2);
      line(ctx, 30, 244, 338, 244, c3, 2);
      text(ctx, 'A study of grain, rule and column', 30, 262, `italic 400 15px ${GEORGIA}`, c2, { alpha: 0.85 });
      // image block
      ctx.save();
      ctx.translate(470, 138);
      ctx.fillStyle = c2; ctx.fillRect(-120, -72, 240, 144);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = rgba(bg, 0.18 + (i % 4) * 0.08);
        ctx.beginPath(); ctx.arc(-120 + i * 11, 60, 34 + (i % 3) * 8, Math.PI, 0); ctx.fill();
      }
      circle(ctx, 44, -26, 24, c3, null);
      ctx.strokeStyle = rgba(bg, 0.65); ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-120, -40 + i * 22); ctx.lineTo(120, -56 + i * 22); ctx.stroke(); }
      ctx.restore();
      text(ctx, 'FIG. 1 — HALFTONE MEMORY, 2026', 350, 226, `600 7.5px ${MONO}`, c2, { alpha: 0.65, ls: 0.8 });
      // columns
      const colTop = 286, colBottom = 374;
      [30, 225, 420].forEach((cx, ci) => {
        line(ctx, cx - 10, 258, cx - 10, 378, rgba(c2, 0.35), 0.8);
        for (let i = 0; i < 7; i++) {
          const yy = colTop + i * 12;
          const full = cx + (ci === 2 ? 180 : 176) - r.range(0, i === 6 ? 90 : 24);
          line(ctx, cx, yy, full, yy, rgba(c2, i === 0 ? 0.7 : 0.32), i === 0 ? 2.2 : 1.6);
        }
      });
      // fold line
      line(ctx, 320, 0, 320, 400, rgba(c2, 0.1), 1);
      line(ctx, 321, 0, 321, 400, rgba('#ffffff', 0.25), 1);
      fiberGrain(ctx, e, 0.24);
      vignette(ctx, 0.22, '#3b3222');
    } else if (v === 'vellum') {
      fillAll(ctx, c1);
      softBlob(ctx, 140, 100, 290, c3, 0.95);
      softBlob(ctx, 530, 320, 310, c4, 0.95);
      softBlob(ctx, 480, 80, 210, '#ffd86b', 0.6);
      // three translucent sheets
      const sheets = [
        [-32, 170, 380, 250, -0.14, c3, 0.58],
        [0, 110, 420, 270, 0.08, c4, 0.56],
        [24, 84, 424, 266, -0.02, c1, 0.38]
      ];
      sheets.forEach(([x, y, w, h, a, col, al], i) => {
        ctx.save();
        ctx.translate(320, 200); ctx.rotate(a); ctx.translate(-w / 2, -h / 2);
        ctx.shadowColor = 'rgba(40,35,20,.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 9;
        rr(ctx, x + 0, y + 0, w, h, 4);
        ctx.fillStyle = rgba(col, al); ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = rgba('#ffffff', 0.9); ctx.lineWidth = 1.4; ctx.stroke();
        ctx.strokeStyle = rgba(c2, 0.55); ctx.lineWidth = 1;
        rr(ctx, x + 12, y + 12, w - 24, h - 24, 2); ctx.stroke();
        ctx.restore();
      });
      // diagram on top sheet
      const vInk = darken(c2, 0.45);
      circle(ctx, 332, 190, 58, null, rgba(vInk, 0.85), 1.6);
      circle(ctx, 332, 190, 28, null, rgba(vInk, 0.7), 1.2);
      line(ctx, 250, 190, 414, 190, rgba(vInk, 0.7), 1.2);
      line(ctx, 332, 110, 332, 270, rgba(vInk, 0.7), 1.2);
      circle(ctx, 332, 190, 5, c3, rgba(vInk, 0.8), 1);
      ctx.save(); ctx.fillStyle = rgba('#ffffff', 0.55); ctx.fillRect(284, 300, 94, 30); ctx.restore();
      text(ctx, 'TRANSLUCENT', 330, 320, `700 10px ${MONO}`, rgba(vInk, 0.95), { align: 'center', ls: 4 });
      paperFibers(ctx, e, 130, [c2, '#fff'], 0.35);
      fiberGrain(ctx, e, 0.16);
    } else if (v === 'washi') {
      fillAll(ctx, bg);
      softBlob(ctx, 160, 80, 280, '#ffffff', 0.4);
      // long fibers
      const fr = new RNG(e.seed ^ 0x99);
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        const x = fr.range(-30, W + 30), y = fr.range(-30, H + 30), len = fr.range(30, 150), a = fr.range(-0.5, 0.5);
        ctx.strokeStyle = rgba(fr.chance(0.5) ? c4 : '#ffffff', fr.range(0.12, 0.45));
        ctx.lineWidth = fr.range(0.5, 1.5);
        ctx.beginPath(); ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + fr.range(-16, 16), y + Math.sin(a) * len * 0.5 + fr.range(-16, 16), x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();
      // red sun
      circle(ctx, 468, 126, 88, c2, null);
      softBlob(ctx, 468, 126, 130, c2, 0.8, 'multiply');
      // mountain wash
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0, 400);
      ctx.lineTo(0, 310); ctx.quadraticCurveTo(90, 250, 170, 300); ctx.quadraticCurveTo(250, 210, 340, 304); ctx.quadraticCurveTo(420, 260, 520, 326); ctx.quadraticCurveTo(590, 292, 640, 318); ctx.lineTo(640, 400); ctx.closePath();
      ctx.fillStyle = rgba(c4, 0.4); ctx.fill();
      ctx.restore();
      // big ink kanji
      ctx.save();
      ctx.globalAlpha = 0.92;
      text(ctx, '和', 84, 228, `600 168px ${CJK}`, c1);
      text(ctx, '紙', 214, 334, `600 128px ${CJK}`, c1);
      ctx.restore();
      // vermilion seal
      rr(ctx, 358, 314, 46, 46, 4); ctx.fillStyle = c2; ctx.fill();
      text(ctx, '紋', 381, 347, `700 26px ${CJK}`, bg, { align: 'center' });
      // vertical caption
      ctx.save(); ctx.translate(606, 220); ctx.rotate(Math.PI / 2);
      text(ctx, 'JAPANESE WASHI — 01', 0, 0, `600 9px ${MONO}`, rgba(c1, 0.65), { align: 'center', ls: 3 });
      ctx.restore();
      paperFibers(ctx, e, 150, [c4, '#fff'], 0.3);
      fiberGrain(ctx, e, 0.2);
      vignette(ctx, 0.14, '#2a2216');
    } else if (v === 'minimal') {
      fillAll(ctx, bg);
      softBlob(ctx, 470, 110, 330, '#ffffff', 0.5);
      const word = r.pick(['Aa', 'Serein', 'Form', 'Quiet', 'Mora', 'Edit']);
      const useWord = word.length <= 2;
      // hairline rules
      line(ctx, 56, 54, 584, 54, rgba(c1, 0.75), 1);
      line(ctx, 56, 346, 584, 346, rgba(c1, 0.75), 1);
      stamp(ctx, 'ISSUE 04 / EDITORIAL', 56, 78, c1, 8, 0.6);
      stamp(ctx, 'LESS, BUT BETTER', 584, 78, c1, 8, 0.6, 'right');
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      if (useWord) {
        text(ctx, word, 64, 292, `italic 400 220px ${SERIF}`, c1);
      } else {
        text(ctx, word.slice(0, 3), 54, 228, `400 128px ${SERIF}`, c1);
        text(ctx, word.slice(3), 196, 322, `italic 400 128px ${SERIF}`, c2);
      }
      ctx.restore();
      // orange dot + index column
      circle(ctx, 530, 138, 30, c2, null);
      for (let i = 0; i < 5; i++) {
        line(ctx, 470, 204 + i * 17, 584 - (i === 4 ? 34 : 0), 204 + i * 17, rgba(c1, i === 0 ? 0.65 : 0.24), i === 0 ? 3 : 1);
      }
      text(ctx, '12', 56, 376, `600 11px ${MONO}`, c1, { alpha: 0.75 });
      text(ctx, 'WARM PAPER / SOFT INK', 584, 376, `600 8px ${MONO}`, c1, { alpha: 0.6, align: 'right', ls: 2 });
      fiberGrain(ctx, e, 0.18);
    } else if (v === 'archive') {
      fillAll(ctx, bg);
      softBlob(ctx, 520, 330, 320, c1, 0.45);
      softBlob(ctx, 80, 60, 260, c3, 0.5);
      vignette(ctx, 0.34, '#5b4426');
      const am = (e.seed >>> 6) % 3;
      const stampBlock = (x, y, rot, label, size = 25) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
        ctx.strokeStyle = rgba(c2, 0.7); ctx.lineWidth = 3; ctx.strokeRect(-86, -24, 172, 48);
        ctx.strokeStyle = rgba(c2, 0.55); ctx.lineWidth = 1; ctx.strokeRect(-80, -18, 160, 36);
        text(ctx, label, 0, 8, `800 ${size}px ${SANS}`, rgba(c2, 0.78), { align: 'center', ls: 3 });
        ctx.restore();
      };
      const scanBar = () => {
        const sy = 40 + mod(e.t * 22, 330);
        ctx.fillStyle = lin(ctx, 0, sy - 18, 0, sy + 2, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.24)']]);
        ctx.fillRect(0, sy - 18, W, 20);
      };
      const clip = (x) => {
        ctx.save(); ctx.strokeStyle = rgba(c4, 0.9); ctx.lineWidth = 3;
        rr(ctx, x, -6, 26, 86, 13); ctx.stroke(); rr(ctx, x + 8, 2, 12, 62, 6); ctx.stroke(); ctx.restore();
      };
      const barcode = (x, y, n = 26) => {
        let bx = x;
        for (let i = 0; i < n; i++) { const bw = r.range(1, 4); ctx.fillStyle = c1; ctx.fillRect(bx, y, bw, 18); bx += bw + 2; }
      };

      if (am === 0) {
        // Layout A — catalog card on ledger
        for (let y = 64; y < H; y += 26) line(ctx, 30, y, 610, y, rgba(c1, 0.14), 1);
        for (let x = 30; x <= 610; x += 58) line(ctx, x, 44, x, 380, rgba(c1, 0.12), 1);
        line(ctx, 30, 44, 610, 44, rgba(c1, 0.55), 2);
        line(ctx, 30, 380, 610, 380, rgba(c1, 0.55), 2);
        stamp(ctx, 'ARCHIVE DEPARTMENT / BOX 0' + r.int(1, 9), 42, 34, c1, 8.5, 0.75);
        stamp(ctx, 'SCAN ' + pad3(e.entry.id) + ' — 600 DPI', 598, 34, c1, 8, 0.65, 'right');
        clip(486);
        ctx.save();
        ctx.translate(300, 208); ctx.rotate(-0.04);
        ctx.shadowColor = 'rgba(40,28,12,.32)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10;
        ctx.fillStyle = c3; ctx.fillRect(-160, -124, 320, 248);
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = rgba(c1, 0.45); ctx.lineWidth = 1.2; ctx.strokeRect(-150, -114, 300, 228);
        ctx.strokeStyle = rgba(c1, 0.25); ctx.lineWidth = 1; ctx.strokeRect(-142, -106, 168, 150);
        ctx.save(); ctx.beginPath(); ctx.rect(-142, -106, 168, 150); ctx.clip();
        ctx.fillStyle = c4; ctx.fillRect(-142, -106, 168, 150);
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle = rgba(i % 2 ? c2 : c3, 0.35);
          ctx.beginPath(); ctx.ellipse(-120 + (i % 6) * 30, -78 + Math.floor(i / 6) * 42, 28, 16, i * 0.5, 0, TAU); ctx.fill();
        }
        addGrain(ctx, e.seed, 0.25, 'multiply');
        ctx.restore();
        for (let i = 0; i < 5; i++) line(ctx, 44, -86 + i * 26, 138 - (i === 4 ? 26 : 0), -86 + i * 26, rgba(c1, 0.55), i === 0 ? 5 : 1.6);
        stamp(ctx, 'REF. ' + pad3(e.entry.id), 44, 36, c1, 7, 0.7);
        text(ctx, 'SURFACE STUDY', 44, 76, `700 17px ${GEORGIA}`, c1);
        text(ctx, 'No. ' + r.int(100, 999) + ' — 1937', 44, 94, `italic 400 12px ${GEORGIA}`, c1, { alpha: 0.8 });
        barcode(44, 106);
        ctx.restore();
        stampBlock(492, 286, -0.19, 'ARCHIVED', 25);
        line(ctx, 0, 214, W, 214, rgba(c1, 0.1), 1.2);
        ctx.strokeStyle = rgba(c1, 0.16); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(578, 352, 38, 0.4, 5.6); ctx.stroke();
      } else if (am === 1) {
        // Layout B — full record sheet
        for (let y = 74; y < H; y += 24) line(ctx, 0, y, W, y, rgba(c1, 0.06), 1);
        stamp(ctx, 'ARCHIVE DEPARTMENT / RECORD', 34, 32, c1, 8.5, 0.72);
        stamp(ctx, 'SCAN ' + pad3(e.entry.id) + ' — 600 DPI', 606, 32, c1, 8, 0.62, 'right');
        clip(556);
        ctx.save();
        ctx.translate(320, 208); ctx.rotate(0.018);
        ctx.shadowColor = 'rgba(40,28,12,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 12;
        ctx.fillStyle = c3; ctx.fillRect(-244, -146, 488, 292);
        ctx.shadowColor = 'transparent';
        // punch holes
        [-90, 0, 90].forEach((dy) => circle(ctx, -224, dy, 7, darken(bg, 0.35), rgba(c1, 0.5), 1));
        ctx.strokeStyle = rgba(c1, 0.35); ctx.lineWidth = 1; ctx.strokeRect(-204, -130, 432, 260);
        // left text column
        stamp(ctx, 'FILE / SURFACE', -184, -104, c1, 7.5, 0.75);
        text(ctx, 'Surface', -186, -62, `700 38px ${GEORGIA}`, c1);
        text(ctx, 'Record', -186, -26, `italic 400 38px ${GEORGIA}`, c2);
        line(ctx, -186, -12, -40, -12, c1, 2);
        text(ctx, 'No. ' + r.int(100, 999) + ' / 1937', -184, 10, `italic 400 12px ${GEORGIA}`, c1, { alpha: 0.85 });
        for (let i = 0; i < 6; i++) line(ctx, -184, 28 + i * 11, -28 - (i === 5 ? 50 : r.range(0, 30)), 28 + i * 11, rgba(c1, 0.4), 1.4);
        // mounted plate
        ctx.fillStyle = c4; ctx.fillRect(28, -108, 172, 144);
        ctx.save(); ctx.beginPath(); ctx.rect(28, -108, 172, 144); ctx.clip();
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = rgba(i % 2 ? c3 : c1, 0.32);
          ctx.beginPath(); ctx.arc(50 + (i % 5) * 34, -86 + Math.floor(i / 5) * 46, 24, 0, TAU); ctx.fill();
        }
        addGrain(ctx, e.seed, 0.3, 'multiply'); ctx.restore();
        ctx.strokeStyle = rgba(c1, 0.55); ctx.lineWidth = 1.4; ctx.strokeRect(28, -108, 172, 144);
        stamp(ctx, 'PLATE 07 / SURFACE SAMPLE', 30, 52, c1, 6.5, 0.7);
        for (let i = 0; i < 3; i++) line(ctx, 28, 68 + i * 8, 200 - i * 26, 68 + i * 8, rgba(c1, 0.35), 1.2);
        // signature + barcode
        ctx.strokeStyle = rgba(c1, 0.65); ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(28, 100); ctx.bezierCurveTo(52, 86, 62, 112, 84, 98); ctx.bezierCurveTo(102, 86, 110, 108, 134, 96); ctx.stroke();
        ctx.restore();
        stampBlock(534, 318, -0.16, 'ARCHIVED', 19);
        ctx.save(); ctx.translate(124, 346); ctx.rotate(-0.02); barcode(0, 0, 30); ctx.restore();
        ctx.strokeStyle = rgba(c1, 0.16); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(64, 364, 30, 0.4, 5.6); ctx.stroke();
      } else {
        // Layout C — manila folder & label
        for (let y = 90; y < H; y += 28) line(ctx, 0, y, W, y, rgba(c1, 0.06), 1);
        stamp(ctx, 'ARCHIVE DEPARTMENT / BOX 0' + r.int(1, 9), 34, 32, c1, 8.5, 0.72);
        clip(486);
        ctx.save();
        ctx.translate(318, 210); ctx.rotate(-0.025);
        ctx.shadowColor = 'rgba(40,28,12,.4)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 14;
        // tab
        rr(ctx, -228, -162, 180, 48, 10); ctx.fillStyle = darken(c3, 0.12); ctx.fill();
        ctx.fillStyle = darken(c3, 0.12); ctx.fillRect(-228, -128, 180, 24);
        // folder body
        rr(ctx, -260, -130, 520, 272, 10); ctx.fillStyle = c3; ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = rgba(c1, 0.06); ctx.fillRect(-260, -130, 520, 10);
        ctx.strokeStyle = rgba(c1, 0.4); ctx.lineWidth = 1.2; ctx.strokeRect(-244, -114, 488, 240);
        text(ctx, 'ATLAS ARCHIVE', -224, -166 + 42, `700 13px ${MONO}`, rgba(c1, 0.78), { ls: 3 });
        // label area
        stamp(ctx, 'BOX / 0' + (1 + e.seed % 9) + ' · 1937', -222, -88, c1, 8, 0.7);
        text(ctx, pad3(e.entry.id), -226, 4, `800 112px ${SANS}`, c1);
        line(ctx, -222, 24, 58, 24, c1, 2.5);
        text(ctx, 'Surface Study', -222, 52, `italic 400 24px ${GEORGIA}`, c1);
        text(ctx, 'Grain · Print · Material', -222, 76, `italic 400 13px ${GEORGIA}`, c1, { alpha: 0.75 });
        for (let i = 0; i < 3; i++) line(ctx, -222, 96 + i * 9, 20 - i * 34, 96 + i * 9, rgba(c1, 0.4), 1.4);
        // sample card clipped on the right
        ctx.save(); ctx.translate(126, -22); ctx.rotate(0.07);
        ctx.shadowColor = 'rgba(30,20,8,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
        ctx.fillStyle = lighten(c3, 0.3); ctx.fillRect(-98, -104, 196, 214);
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = c4; ctx.fillRect(-84, -90, 168, 128);
        ctx.save(); ctx.beginPath(); ctx.rect(-84, -90, 168, 128); ctx.clip();
        for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
          circle(ctx, -72 + i * 24, -78 + j * 26, 10, rgba(i % 2 ? c2 : c3, 0.45));
        }
        addGrain(ctx, e.seed, 0.25, 'multiply'); ctx.restore();
        stamp(ctx, 'SAMPLE / 0' + (1 + e.seed % 9), -82, 56, c1, 6.5, 0.75);
        barcode(-82, 68, 18);
        ctx.restore();
        ctx.restore();
        stampBlock(524, 322, -0.12, 'ARCHIVED', 19);
        ctx.strokeStyle = rgba(c1, 0.16); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(600, 360, 32, 0.2, 5.5); ctx.stroke();
      }
      scanBar();
      fiberGrain(ctx, e, 0.22);
    } else if (v === 'fold') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 210, 360, '#ffffff', 0.55);
      // geometric folded planes
      ctx.save();
      ctx.translate(320, 200); ctx.rotate(r.range(-0.12, 0.12));
      const planes = [
        [[-190, -112], [-20, -160], [36, -20], [-136, 24], c2],
        [[-20, -160], [170, -96], [86, 12], [36, -20], lighten(c2, 0.22)],
        [[36, -20], [86, 12], [160, 132], [-16, 112], c3],
        [[-136, 24], [36, -20], [-16, 112], [-172, 120], darken(c2, 0.16)],
        [[86, 12], [170, -96], [196, 46], [160, 132], c1],
        [[-172, 120], [-16, 112], [-44, 152], [-200, 154], darken(c3, 0.1)]
      ];
      planes.forEach((p, i) => {
        const col = p[4], pts = p.slice(0, 4);
        ctx.save();
        ctx.shadowColor = 'rgba(40,30,20,.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 6;
        polygon(ctx, pts);
        const c0 = pts[0], c2p = pts[2];
        ctx.fillStyle = lin(ctx, c0[0], c0[1], c2p[0], c2p[1], [[0, lighten(col, 0.18)], [1, darken(col, 0.1)]]);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.stroke();
        ctx.strokeStyle = rgba('#000000', 0.12);
        ctx.beginPath(); ctx.moveTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[3][0], pts[3][1]); ctx.stroke();
      });
      // dashed fold lines
      ctx.setLineDash([6, 5]); ctx.strokeStyle = rgba('#1b1b1b', 0.35); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-190, -112); ctx.lineTo(170, -96); ctx.lineTo(196, 46); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // small corner square
      ctx.save(); ctx.translate(84, 84); ctx.rotate(0.2);
      ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
      ctx.fillStyle = c3; ctx.fillRect(-28, -28, 56, 56);
      ctx.restore();
      ctx.save(); ctx.translate(556, 312); ctx.rotate(-0.14);
      ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
      ctx.fillStyle = c1; ctx.fillRect(-34, -24, 68, 48);
      ctx.restore();
      stamp(ctx, 'ORIGAMI / FOLD STUDY 04', 44, 372, c4, 8.5, 0.6);
      addGrain(ctx, e.seed, 0.2, 'overlay');
    }
  };

  /* ───────────────────────── 02 · GRAIN ───────────────────────── */

  RENDERERS.grain = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'film') {
      fillAll(ctx, bg);
      // light leaks
      const lx = 480 + Math.sin(t * 0.25 + e.seed) * 14;
      softBlob(ctx, lx, 96, 300, c1, 0.62, 'screen');
      softBlob(ctx, 110, 330, 250, c4, 0.4, 'screen');
      softBlob(ctx, 370, 230, 210, c2, 0.25, 'screen');
      // horizon bands
      ctx.save();
      ctx.fillStyle = lin(ctx, 0, 230, 0, 400, [[0, 'rgba(0,0,0,0)'], [0.5, rgba(c2, 0.32)], [1, rgba('#000000', 0.55)]]);
      ctx.beginPath(); ctx.moveTo(0, 252); ctx.bezierCurveTo(180, 220, 300, 262, 640, 234); ctx.lineTo(640, 400); ctx.lineTo(0, 400); ctx.closePath(); ctx.fill();
      ctx.restore();
      // sun / moon
      circle(ctx, 430, 138, 56, rgba(c1, 0.85), null);
      softBlob(ctx, 430, 138, 120, c1, 0.45, 'screen');
      // silhouette figure / mast abstract
      ctx.save();
      ctx.fillStyle = rgba('#090806', 0.9);
      ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(0, 330); ctx.lineTo(70, 306); ctx.lineTo(128, 326); ctx.lineTo(182, 296); ctx.lineTo(246, 330); ctx.lineTo(280, 322); ctx.lineTo(286, 400); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba('#090806', 0.9); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(228, 318); ctx.lineTo(228, 256); ctx.moveTo(214, 270); ctx.lineTo(242, 270); ctx.stroke();
      ctx.restore();
      // frame borders + text
      ctx.strokeStyle = rgba(c3, 0.25); ctx.lineWidth = 1; ctx.strokeRect(18, 18, 604, 364);
      stamp(ctx, 'KODAK PORTRA 400', 32, 40, c3, 9, 0.75);
      stamp(ctx, '▸ 24A', 608, 40, c3, 9, 0.75, 'right');
      stamp(ctx, 'f/1.8   1/250   ISO 400', 32, 376, c3, 8, 0.65);
      stamp(ctx, 'FRAME ' + String(12 + (e.seed % 24)).padStart(2, '0'), 608, 376, c3, 8, 0.65, 'right');
      // scratches & dust
      const dr = new RNG(e.seed ^ 0x77);
      ctx.save(); ctx.strokeStyle = rgba(c3, 0.22); ctx.lineWidth = 0.8;
      for (let i = 0; i < 10; i++) { const x = dr.range(26, 614), y = dr.range(20, 300); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dr.range(-2, 2), y + dr.range(20, 90)); ctx.stroke(); }
      for (let i = 0; i < 40; i++) { ctx.fillStyle = rgba(dr.chance(0.5) ? '#fff' : '#000', dr.range(0.1, 0.5)); ctx.beginPath(); ctx.arc(dr.range(0, W), dr.range(0, H), dr.range(0.4, 1.8), 0, TAU); ctx.fill(); }
      ctx.restore();
      addGrain(ctx, e.seed, 0.42, 'overlay', t * 40);
      addGrain(ctx, e.seed + 5, 0.16, 'screen', t * 40 + 30);
      vignette(ctx, 0.55, '#000000');

    } else if (v === 'noise') {
      fillAll(ctx, bg);
      softBlob(ctx, 140, 100, 260, c2, 0.24, 'screen');
      softBlob(ctx, 520, 320, 270, c3, 0.22, 'screen');
      softBlob(ctx, 320, 210, 200, c1, 0.12, 'screen');
      // soft moving bands beneath the noise
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const y = 70 + i * 64 + Math.sin(t * 0.4 + i) * 10;
        ctx.fillStyle = lin(ctx, 0, y - 26, 0, y + 26, [[0, 'rgba(0,0,0,0)'], [0.5, rgba(i === 2 ? c2 : c1, i === 2 ? 0.48 : 0.24)], [1, 'rgba(0,0,0,0)']]);
        ctx.fillRect(0, y - 26, W, 52);
      }
      ctx.restore();
      // giant ghost glyph
      text(ctx, 'NSE', 320 + Math.sin(t * 0.3) * 6, 270, `900 216px ${SANS}`, rgba(c4, 0.12), { align: 'center' });
      text(ctx, 'NOISE', 44, 60, `800 30px ${SANS}`, rgba(c4, 0.9), { ls: 3 });
      // scanning bar
      const bx = mod(t * 70, W + 160) - 80;
      ctx.fillStyle = lin(ctx, bx - 80, 0, bx + 80, 0, [[0, rgba(c2, 0)], [0.9, rgba(c2, 0.3)], [1, rgba(c2, 0)]]);
      ctx.fillRect(bx - 80, 0, 160, H);
      addGrain(ctx, e.seed, 0.78, 'overlay', t * 90);
      addGrain(ctx, e.seed + 1, 0.34, 'screen', -t * 60);
      stamp(ctx, 'NOISE / 08-BIT', 46, 78, c2, 8.5, 0.8);
      stamp(ctx, 'OVERLAY', 610, 370, c4, 8.5, 0.8, 'right');
      vignette(ctx, 0.36, '#000');

    } else if (v === 'gradient') {
      fillAll(ctx, bg);
      const blobs = [
        [150 + Math.sin(t * 0.32) * 28, 120 + Math.cos(t * 0.27) * 18, 270, c1, 0.95],
        [520 + Math.cos(t * 0.24) * 24, 110 + Math.sin(t * 0.3) * 20, 250, c2, 0.92],
        [350 + Math.sin(t * 0.21 + 1) * 30, 320 + Math.cos(t * 0.25) * 16, 290, c3, 0.85],
        [590, 320, 170, c4, 0.5]
      ];
      blobs.forEach(([x, y, rad2, col, al]) => softBlob(ctx, x, y, rad2, col, al, 'screen'));
      softBlob(ctx, 320, 200, 200, '#ffffff', 0.08, 'screen');
      addGrain(ctx, e.seed, 0.5, 'overlay', t * 50);
      addGrain(ctx, e.seed + 2, 0.14, 'screen', 20);
      // framed edge
      ctx.strokeStyle = rgba('#ffffff', 0.14); ctx.lineWidth = 1; ctx.strokeRect(16, 16, 608, 368);
      stamp(ctx, 'GRAINY GRADIENT', 32, 42, '#ffffff', 8.5, 0.7);
      stamp(ctx, 'RGB / 3 BLOBS', 608, 370, '#ffffff', 8, 0.55, 'right');
      vignette(ctx, 0.35, '#000');

    } else if (v === 'cinema') {
      fillAll(ctx, bg);
      // haze + light beam
      softBlob(ctx, 440, 160, 260, c3, 0.4, 'screen');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sway = Math.sin(t * 0.22) * 16;
      ctx.fillStyle = lin(ctx, 180, 0, 560 + sway, 400, [[0, rgba(c1, 0.34)], [0.5, rgba(c1, 0.12)], [1, rgba(c1, 0)]]);
      polygon(ctx, [[300, -10], [470, -10], [660 + sway, 410], [300 + sway, 410]]);
      ctx.fill();
      ctx.restore();
      softBlob(ctx, 130, 270, 190, c2, 0.45, 'screen');
      // silhouette horizon
      ctx.fillStyle = rgba('#000000', 0.72);
      ctx.beginPath(); ctx.moveTo(0, 330);
      for (let x = 0; x <= W; x += 32) ctx.lineTo(x, 316 + Math.sin(x * 0.021 + e.seed) * 10 + (x > 280 && x < 380 ? -22 : 0));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      // title card
      text(ctx, 'A STUDY IN SHADOW', 56, 284, `600 10px ${MONO}`, rgba(c1, 0.7), { ls: 5 });
      text(ctx, 'Nocturne', 52, 338, `italic 400 58px ${GEORGIA}`, c1);
      text(ctx, 'LIGHT · DUST · SILENCE', 588, 360, `600 9px ${MONO}`, rgba(c1, 0.55), { align: 'right', ls: 3 });
      // letterbox
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 28); ctx.fillRect(0, H - 28, W, 28);
      stamp(ctx, 'REEL 02 / 24 FPS', 24, 18, c1, 7.5, 0.55);
      stamp(ctx, '01:47:22', 616, H - 12, c1, 7.5, 0.55, 'right');
      addGrain(ctx, e.seed, 0.36, 'overlay', t * 35);
      vignette(ctx, 0.6, '#000');

    } else if (v === 'mono') {
      fillAll(ctx, bg);
      softBlob(ctx, 490, 80, 260, '#ffffff', 0.5);
      const mode = e.seed % 3;
      ctx.save();
      if (mode === 0) {
        // giant black arch + dot
        ctx.fillStyle = c1;
        ctx.beginPath(); ctx.arc(330, 330, 170, Math.PI, 0); ctx.lineTo(500, 330); ctx.lineTo(500, 400); ctx.lineTo(160, 400); ctx.lineTo(160, 330); ctx.closePath(); ctx.fill();
        circle(ctx, 470, 112, 42, c4, null);
      } else if (mode === 1) {
        ctx.fillStyle = c1; ctx.fillRect(80, 70, 300, 280);
        circle(ctx, 460, 226, 108, null, c1, 26);
        ctx.fillStyle = c2; ctx.fillRect(380, 314, 190, 40);
      } else {
        ctx.fillStyle = c1;
        ctx.beginPath(); ctx.moveTo(84, 340); ctx.quadraticCurveTo(120, 40, 330, 70); ctx.quadraticCurveTo(520, 96, 556, 340); ctx.closePath(); ctx.fill();
        circle(ctx, 486, 140, 34, c2, null);
      }
      ctx.restore();
      // typographic captions
      stamp(ctx, ['FORM / 01', 'SHAPE / 02', 'MASS / 03'][mode], 34, 40, c1, 8.5, 0.7);
      text(ctx, ['Solid', 'Square', 'Weight'][mode], 32, 374, `700 21px ${SANS}`, c1);
      stamp(ctx, 'MONOCHROME TEXTURE', 606, 372, c1, 8, 0.55, 'right');
      addGrain(ctx, e.seed, 0.45, 'overlay', t * 40);
      addGrain(ctx, e.seed + 1, 0.1, 'screen', 0);
      vignette(ctx, 0.25, '#000');
    }
  };

  /* ───────────────────────── 03 · PRINT ───────────────────────── */

  function halftoneCircle(ctx, cx, cy, rad2, color, spacing = 9, maxR = 4.1, phase = 0) {
    ctx.save();
    ctx.fillStyle = color;
    for (let gy = -rad2; gy <= rad2; gy += spacing) {
      for (let gx = -rad2; gx <= rad2; gx += spacing) {
        const x = gx + (Math.round(gy / spacing) % 2 ? spacing / 2 : 0);
        const d = Math.hypot(x, gy) / rad2;
        if (d > 1) continue;
        const size = maxR * clamp(1.08 - d * 1.05, 0, 1) * (0.82 + 0.18 * Math.sin(phase + d * 10));
        ctx.beginPath(); ctx.arc(cx + x, cy + gy, Math.max(0.3, size), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function tornRect(ctx, x, y, w, h, rng, amp = 3) {
    const pts = [];
    const stepsX = Math.max(4, Math.round(w / 14)), stepsY = Math.max(3, Math.round(h / 14));
    for (let i = 0; i <= stepsX; i++) pts.push([x + (w * i) / stepsX, y + rng.range(-amp, amp)]);
    for (let i = 1; i <= stepsY; i++) pts.push([x + w + rng.range(-amp, amp), y + (h * i) / stepsY]);
    for (let i = stepsX - 1; i >= 0; i--) pts.push([x + (w * i) / stepsX, y + h + rng.range(-amp, amp)]);
    for (let i = stepsY - 1; i >= 0; i--) pts.push([x + rng.range(-amp, amp), y + (h * i) / stepsY]);
    smoothClosed(ctx, pts);
  }

  RENDERERS.print = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'riso') {
      fillAll(ctx, bg);
      softBlob(ctx, 500, 80, 280, '#ffffff', 0.35);
      const wob = Math.sin(t * 0.8) * 3;
      ctx.save();
      // pink shape
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = c1;
      circle(ctx, 250, 196, 118, c1, null);
      // blue organic double shape, offset
      ctx.save(); ctx.translate(wob, -wob * 0.5);
      blobPath(ctx, 402, 214, 122, new RNG(e.seed ^ 0x22), 0.18, 9, 0.4); ctx.fillStyle = c2; ctx.fill();
      ctx.restore();
      // yellow accent block
      ctx.save(); ctx.translate(46, 60); ctx.rotate(-0.08); ctx.fillStyle = c3; ctx.fillRect(0, 0, 250, 46); ctx.restore();
      // black type
      ctx.fillStyle = c4;
      ctx.font = `900 94px ${BLACK}`; ctx.textBaseline = 'alphabetic';
      ctx.fillText('RISO', 44, 356);
      ctx.font = `700 20px ${MONO}`; ctx.fillText('GRAPH', 448, 356);
      // black stripes
      for (let i = 0; i < 4; i++) ctx.fillRect(448, 284 + i * 12, 120 - i * 18, 5);
      ctx.restore();
      // crop marks + grain
      regMark(ctx, 598, 46, c4, 8);
      regMark(ctx, 42, 372, c4, 8);
      // sandpaper grain inside ink
      addGrain(ctx, e.seed, 0.3, 'overlay', 20);
      addGrain(ctx, e.seed + 4, 0.16, 'multiply', 0);
      stamp(ctx, 'FLUORESCENT PINK × BLUE / 2 LAYERS', 44, 38, c4, 7.5, 0.72);
      stamp(ctx, 'MISREGISTER +' + (2 + (e.seed % 3)) + 'PX', 602, 380, c4, 7.5, 0.6, 'right');
      vignette(ctx, 0.14, '#3a2d1d');

    } else if (v === 'halftone') {
      fillAll(ctx, bg);
      // ghost headline
      text(ctx, 'HALF', 24, 168, `900 132px ${BLACK}`, rgba(c1, 0.92));
      text(ctx, 'TONE', 24, 286, `900 132px ${BLACK}`, rgba(c1, 0.92));
      // big orange plate
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      halftoneCircle(ctx, 446, 152, 132, c2, 9.5, 4.8, e.seed * 0.1);
      halftoneCircle(ctx, 446, 152, 88, c1, 9.5, 3.6, e.seed * 0.1 + 2);
      ctx.restore();
      // blue plate offset
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      halftoneCircle(ctx, 348, 286, 88, c3, 10, 3.8, 1.4);
      ctx.restore();
      // rules + captions
      line(ctx, 24, 306, 250, 306, c1, 2.5);
      line(ctx, 24, 314, 250, 314, c1, 1);
      stamp(ctx, 'DOT GAIN / 40 LPI', 26, 334, c1, 8.5, 0.75);
      stamp(ctx, 'PLATES: K + 185U + 300C', 616, 384, c1, 7.5, 0.6, 'right');
      regMark(ctx, 596, 42, c1, 8);
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      addGrain(ctx, e.seed + 1, 0.12, 'multiply', 0);

    } else if (v === 'screen') {
      fillAll(ctx, bg);
      const s = r.range(-0.06, 0.06);
      ctx.save();
      ctx.translate(320, 200); ctx.rotate(s);
      // big blocks
      ctx.fillStyle = c1; ctx.fillRect(-310, -170, 240, 360);
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(70, -24, 128, 0, TAU); ctx.fill();
      ctx.fillStyle = c3; ctx.fillRect(-120, 82, 430, 54);
      ctx.fillStyle = c4; ctx.beginPath(); ctx.arc(190, 50, 78, 0, Math.PI); ctx.fill();
      // black outline ring
      circle(ctx, -20, -60, 90, null, c3, 12);
      ctx.fillStyle = bg;
      ctx.fillRect(-12, 82, 44, 54);
      ctx.fillStyle = c3;
      ctx.fillRect(100, 82, 24, 54);
      // bold title
      ctx.fillStyle = c3;
      ctx.textAlign = 'right';
      ctx.font = `900 62px ${BLACK}`;
      ctx.fillText('SCREEN', 292, 170);
      ctx.font = `700 20px ${MONO}`;
      ctx.fillText('PRINT / 04', 292, 198);
      ctx.restore();
      regMark(ctx, 590, 48, c3, 8);
      regMark(ctx, 52, 356, c3, 8);
      stamp(ctx, 'SPOT COLOR · 3 PASSES', 40, 34, c3, 8, 0.7);
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      addGrain(ctx, e.seed + 2, 0.12, 'multiply', 0);
      vignette(ctx, 0.14, '#33291c');

    } else if (v === 'xerox') {
      fillAll(ctx, bg);
      // streaks
      const xr = new RNG(e.seed ^ 0xab);
      for (let i = 0; i < 60; i++) {
        const y = xr.range(0, H), h = xr.range(0.5, 3);
        ctx.fillStyle = rgba(c1, xr.range(0.04, 0.22)); ctx.fillRect(0, y, W, h);
      }
      // giant word
      ctx.save();
      ctx.translate(320, 238); ctx.rotate(r.range(-0.05, 0.05) - 0.04);
      const word = r.pick(['COPY', 'XEROX', 'FAX', 'RAW']);
      ctx.font = `900 168px ${BLACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(c1, 0.32); ctx.fillText(word, 7, 7);
      ctx.fillStyle = c1; ctx.fillText(word, 0, 0);
      // white slice wipe
      ctx.fillStyle = bg; ctx.fillRect(-270, -10, 540, 9);
      ctx.fillStyle = rgba(c1, 0.85); ctx.fillRect(-250, 22, 500, 4);
      ctx.restore();
      // black bar + inverted text
      ctx.save(); ctx.translate(54, 302); ctx.rotate(0.02);
      ctx.fillStyle = c1; ctx.fillRect(0, 0, 390, 46);
      text(ctx, 'TONER LOW — REPEAT UNTIL BEAUTIFUL', 14, 29, `700 15px ${MONO}`, bg, { ls: 1.4 });
      ctx.restore();
      // red stamp
      ctx.save(); ctx.translate(540, 86); ctx.rotate(0.16);
      ctx.strokeStyle = c4; ctx.lineWidth = 4; ctx.strokeRect(-52, -24, 104, 48);
      text(ctx, 'COPY', 0, 9, `900 27px ${SANS}`, c4, { align: 'center', ls: 3 });
      ctx.restore();
      // specks & roller marks
      for (let i = 0; i < 150; i++) {
        ctx.fillStyle = rgba(c1, xr.range(0.1, 0.5));
        ctx.fillRect(xr.range(0, W), xr.range(0, H), xr.range(0.6, 2.5), xr.range(0.6, 2.5));
      }
      line(ctx, 0, 60, W, 62, rgba(c1, 0.35), 2);
      line(ctx, 0, 364, W, 361, rgba(c1, 0.35), 2);
      stamp(ctx, 'DOCUMENT REFUSES TO DIE', 34, 372, c1, 8, 0.7);
      addGrain(ctx, e.seed, 0.5, 'overlay', 0);
      addGrain(ctx, e.seed + 2, 0.15, 'multiply', 0);
      vignette(ctx, 0.25, '#000');

    } else if (v === 'letterpress') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 190, 340, '#ffffff', 0.5);
      paperFibers(ctx, e, 150, [c2, '#ffffff'], 0.35);
      const ink = c1, lipTone = c2, red = c3, lime = c4;
      const lm = (e.seed >>> 6) % 3;
      const glyphs = ['A', 'R', '&', 'M', 'T', 'S', 'K', 'W'];
      const glyph = glyphs[(e.seed + e.entry.id) % glyphs.length];
      const deboss = (str, x, y, font, align = 'center', rot = 0) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
        ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle';
        ctx.fillStyle = rgba('#ffffff', 0.95); ctx.fillText(str, 4, 4);
        ctx.fillStyle = rgba(ink, 0.58); ctx.fillText(str, -2.5, -2.5);
        ctx.fillStyle = mix(darken(bg, 0.3), ink, 0.44); ctx.fillText(str, 0, 0);
        ctx.restore();
      };
      const lp = (x, y) => { circle(ctx, x, y, 26, lime, ink, 1.5); text(ctx, 'LP', x, y + 5, `800 14px ${MONO}`, '#1b1b1b', { align: 'center' }); };

      ctx.strokeStyle = rgba(lipTone, 0.5); ctx.lineWidth = 1.2; ctx.strokeRect(34, 34, 572, 332);
      ctx.strokeStyle = rgba(lipTone, 0.3); ctx.lineWidth = 1; ctx.strokeRect(40, 40, 560, 320);

      if (lm === 0) {
        // Layout A — centred glyph specimen
        deboss(glyph, 320, 208, `700 246px ${GEORGIA}`);
        ctx.save();
        const sc = getScratch(), sx = sc.getContext('2d');
        sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, W, H);
        sx.font = `700 246px ${GEORGIA}`; sx.textAlign = 'center'; sx.textBaseline = 'middle';
        sx.fillStyle = '#000'; sx.fillText(glyph, 320, 208);
        sx.globalCompositeOperation = 'source-in';
        sx.fillStyle = lin(sx, 180, 60, 470, 350, [[0, rgba('#000000', 0.42)], [0.42, rgba('#000000', 0.02)], [0.58, rgba('#ffffff', 0.06)], [1, rgba('#ffffff', 0.45)]]);
        sx.fillRect(0, 0, W, H);
        ctx.drawImage(sc, 0, 0, W, H, 0, 0, W, H);
        ctx.restore();
        line(ctx, 62, 98, 122, 98, red, 3);
        text(ctx, r.pick(['PRINTED', 'PRESSED', 'PRESS', 'IMPRINT']), 62, 86, `700 18px ${MONO}`, ink, { ls: 3 });
        text(ctx, r.pick(['MATTER', 'PAPER', 'SURFACE', 'TYPE']), 64, 356, `700 34px ${GEORGIA}`, ink);
        text(ctx, '300 GSM COTTON', 578, 350, `700 9px ${MONO}`, ink, { align: 'right', ls: 2.4 });
        regMark(ctx, 556, 86, ink, 8);
        lp(108, 292);
      } else if (lm === 1) {
        // Layout B — split specimen
        deboss(glyph, 196, 202, `700 210px ${GEORGIA}`);
        line(ctx, 352, 70, 352, 332, rgba(ink, 0.35), 1.2);
        line(ctx, 374, 88, 436, 88, red, 3);
        text(ctx, 'PRINTED MATTER', 374, 76, `700 11px ${MONO}`, ink, { ls: 2.4 });
        text(ctx, r.pick(['INK', 'TYPE', 'FORM', 'PRESS']), 370, 156, `700 50px ${GEORGIA}`, ink);
        text(ctx, r.pick(['& PAPER', '& PRESS', 'ON PAPER', 'IN RELIEF']), 370, 216, `italic 400 44px ${GEORGIA}`, ink);
        line(ctx, 374, 242, 566, 242, rgba(ink, 0.45), 1);
        for (let i = 0; i < 4; i++) line(ctx, 374, 258 + i * 11, 560 - (i === 3 ? 44 : r.range(0, 30)), 258 + i * 11, rgba(ink, 0.4), 1.4);
        lp(506, 322);
        text(ctx, 'DEBOSS / 300 GSM', 578, 350, `700 9px ${MONO}`, ink, { align: 'right', ls: 2 });
        regMark(ctx, 556, 76, ink, 7);
        text(ctx, 'No. ' + pad3(e.entry.id), 72, 82, `italic 400 18px ${GEORGIA}`, ink);
      } else {
        // Layout C — poster with cropped glyph
        ctx.save();
        ctx.translate(472, 244); ctx.rotate(-0.14);
        deboss(glyph, 0, 0, `700 300px ${GEORGIA}`);
        ctx.restore();
        line(ctx, 64, 96, 132, 96, red, 3.5);
        text(ctx, 'LETTERPRESS / 01', 64, 82, `700 11px ${MONO}`, ink, { ls: 2.4 });
        deboss(r.pick(['PRESS', 'TYPE', 'RELIEF', 'DEPTH']), 62, 172, `700 82px ${GEORGIA}`, 'left');
        text(ctx, 'ink pressed into cotton paper', 64, 216, `italic 400 16px ${GEORGIA}`, ink, { alpha: 0.85 });
        for (let i = 0; i < 3; i++) line(ctx, 64, 244 + i * 11, 278 - i * 34, 244 + i * 11, rgba(ink, 0.4), 1.4);
        lp(92, 322);
        text(ctx, '300 GSM COTTON', 128, 327, `700 9px ${MONO}`, ink, { ls: 2 });
        regMark(ctx, 556, 76, ink, 7);
        stamp(ctx, 'ARCHIVE PRESS — PLATE 0' + (1 + e.seed % 9), 64, 372, ink, 7.5, 0.6);
      }
      fiberGrain(ctx, e, 0.3);

    } else if (v === 'foil') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 200, 360, '#222a44', 0.85);
      const drift = Math.sin(t * 0.25) * 0.1;
      const holo = (x0, x1, y0, y1, a = 1) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        const s = mod(drift, 1);
        g.addColorStop(0, rgba(c1, a));
        g.addColorStop(clamp(0.18 + s * 0.1, 0, 1), rgba(c2, a));
        g.addColorStop(clamp(0.34 + s * 0.1, 0, 1), rgba(c3, a));
        g.addColorStop(clamp(0.46 + s * 0.1, 0, 1), rgba(c1, a));
        g.addColorStop(clamp(0.6 + s * 0.1, 0, 1), rgba(c4, a));
        g.addColorStop(clamp(0.72 + s * 0.1, 0, 1), rgba(c2, a));
        g.addColorStop(1, rgba(c1, a));
        return g;
      };
      // border + ornament
      ctx.strokeStyle = rgba(c1, 0.5); ctx.lineWidth = 1; ctx.strokeRect(26, 26, 588, 348);
      ctx.strokeStyle = rgba(c1, 0.22); ctx.strokeRect(32, 32, 576, 336);
      // ribbon
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 14;
      ctx.beginPath();
      ctx.moveTo(-20, 260);
      ctx.bezierCurveTo(150, 160, 250, 340, 390, 226);
      ctx.bezierCurveTo(490, 146, 560, 190, 670, 128);
      ctx.lineTo(670, 190);
      ctx.bezierCurveTo(560, 250, 490, 208, 390, 288);
      ctx.bezierCurveTo(250, 402, 150, 222, -20, 322);
      ctx.closePath();
      ctx.fillStyle = holo(0, 640, 140, 360);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba(c2, 0.75); ctx.lineWidth = 1.4; ctx.stroke();
      // ridge highlight
      ctx.beginPath(); ctx.moveTo(-20, 286); ctx.bezierCurveTo(150, 190, 250, 360, 390, 252); ctx.bezierCurveTo(490, 172, 560, 214, 670, 152);
      ctx.strokeStyle = rgba('#ffffff', 0.55); ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      // emblem ring
      ctx.save();
      ctx.translate(470, 136);
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
      ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.arc(0, 0, 38, 0, TAU, true);
      ctx.fillStyle = holo(-70, 70, -70, 70); ctx.fill('evenodd');
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba(c1, 0.6); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      // main type
      ctx.save();
      ctx.font = `800 80px ${SERIF}`;
      ctx.fillStyle = holo(44, 420, 100, 240);
      ctx.fillText('AURUM', 46, 124);
      ctx.restore();
      stamp(ctx, '24K FOIL STAMP / HOLOGRAPHIC', 46, 358, c1, 8.5, 0.72);
      stamp(ctx, 'No. ' + (e.seed % 90 + 10), 596, 66, c1, 9, 0.7, 'right');
      // sparkles
      const sr = new RNG(e.seed ^ 0xfe);
      for (let i = 0; i < 26; i++) {
        const x = sr.range(30, 610), y = sr.range(34, 366), s = sr.range(1, 3.4);
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i));
        ctx.fillStyle = rgba(i % 3 ? c2 : c4, 0.5 * tw);
        ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.5, y); ctx.closePath(); ctx.fill();
      }
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.4, '#000');
    }
  };

  /* ───────────────────────── 04 · GLASS ───────────────────────── */

  RENDERERS.glass = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'glass') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, bg], [0.55, mix(bg, c2, 0.22)], [1, mix(bg, c1, 0.16)]]));
      softBlob(ctx, 150 + Math.sin(t * 0.3) * 18, 120 + Math.cos(t * 0.24) * 12, 230, c1, 0.85, 'screen');
      softBlob(ctx, 520 + Math.cos(t * 0.22) * 16, 290 + Math.sin(t * 0.28) * 14, 240, c2, 0.8, 'screen');
      softBlob(ctx, 480, 70, 180, c3, 0.5, 'screen');
      const gm = (e.seed >>> 6) % 3;
      const pane = (x, y, w, h, rad2, alpha = 1) => {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 16;
        rr(ctx, x, y, w, h, rad2);
        ctx.fillStyle = lin(ctx, x, y, x + w, y + h, [[0, `rgba(255,255,255,${0.2 * alpha})`], [0.45, `rgba(255,255,255,${0.07 * alpha})`], [1, `rgba(255,255,255,${0.13 * alpha})`]]);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 1.4; ctx.stroke();
        rr(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(2, rad2 - 2)); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.save(); rr(ctx, x, y, w, h, rad2); ctx.clip();
        ctx.fillStyle = lin(ctx, x, y, x + w * 0.55, y + h * 0.5, [[0, 'rgba(255,255,255,.22)'], [0.55, 'rgba(255,255,255,.03)'], [1, 'rgba(255,255,255,0)']]);
        ctx.fillRect(x, y, w, h * 0.55);
        ctx.restore();
        ctx.restore();
      };

      if (gm === 0) {
        // Layout A — hero card + chip
        ctx.save();
        ctx.translate(322, 190); ctx.rotate(-0.035);
        pane(-188, -118, 376, 236, 28);
        rr(ctx, -150, -78, 112, 70, 14); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
        circle(ctx, -128, -42, 16, rgba(c1, 0.9), null);
        rr(ctx, -98, -58, 38, 7, 3.5); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
        rr(ctx, -98, -44, 26, 6, 3); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill();
        text(ctx, ['Frosted', 'Glass', 'Blurred', 'Aurora'][e.seed % 4], -148, 40, `600 54px ${SANS}`, 'rgba(255,255,255,.92)');
        rr(ctx, -150, 62, 176, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill();
        rr(ctx, -150, 78, 118, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
        rr(ctx, 62, 42, 106, 34, 17); ctx.fillStyle = rgba(c3, 0.85); ctx.fill();
        text(ctx, 'EXPLORE ↗', 115, 64, `700 11px ${MONO}`, '#0c1a16', { align: 'center', ls: 1.4 });
        circle(ctx, 132, -54, 34, 'rgba(255,255,255,.14)', 'rgba(255,255,255,.4)', 1.2);
        circle(ctx, 132, -54, 12, rgba(c1, 0.8), null);
        ctx.restore();
        ctx.save(); ctx.translate(112, 300); ctx.rotate(0.08);
        pane(-76, -30, 152, 60, 18);
        text(ctx, 'blur(18px)', 0, 5, `600 15px ${MONO}`, 'rgba(255,255,255,.9)', { align: 'center' });
        ctx.restore();
      } else if (gm === 1) {
        // Layout B — stacked notification panels
        ctx.save();
        ctx.translate(320, 198); ctx.rotate(-0.025);
        pane(-188, -126, 376, 132, 26);
        circle(ctx, -140, -60, 26, rgba(c1, 0.88), 'rgba(255,255,255,.5)', 1.5);
        circle(ctx, -140, -60, 10, 'rgba(255,255,255,.85)', null);
        text(ctx, 'Frosted Glass', -98, -66, `600 26px ${SANS}`, 'rgba(255,255,255,.94)');
        text(ctx, 'backdrop-filter · saturate(1.4)', -98, -42, `500 10px ${MONO}`, 'rgba(255,255,255,.62)', { ls: 1.2 });
        rr(ctx, 104, -84, 62, 28, 14); ctx.fillStyle = rgba(c3, 0.9); ctx.fill();
        text(ctx, 'NEW', 135, -66, `700 9px ${MONO}`, '#0c1a16', { align: 'center', ls: 1.4 });
        line(ctx, -158, -6, 158, -6, 'rgba(255,255,255,.16)', 1);
        rr(ctx, -158, 14, 132, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
        rr(ctx, -158, 30, 86, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
        rr(ctx, 30, 14, 128, 34, 17); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, 'VIEW  →', 94, 36, `700 11px ${MONO}`, 'rgba(255,255,255,.92)', { align: 'center', ls: 1.2 });
        ctx.restore();
        ctx.save();
        ctx.translate(300, 286); ctx.rotate(0.05);
        pane(-150, -48, 300, 96, 22);
        circle(ctx, -118, 0, 20, 'rgba(255,255,255,.18)', 'rgba(255,255,255,.45)', 1.2);
        circle(ctx, -118, 0, 7, rgba(c2, 0.9), null);
        rr(ctx, -82, -14, 112, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
        rr(ctx, -82, 4, 72, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
        rr(ctx, 42, -2, 84, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill();
        circle(ctx, 100, 2, 13, rgba(c3, 0.9), null);
        ctx.restore();
        ctx.save(); ctx.translate(104, 84); ctx.rotate(-0.08);
        pane(-56, -24, 112, 48, 16);
        text(ctx, 'layer 02', 0, 4, `600 11px ${MONO}`, 'rgba(255,255,255,.9)', { align: 'center' });
        ctx.restore();
      } else {
        // Layout C — frosted lens
        ctx.save();
        ctx.translate(414, 198 + Math.sin(t * 0.4) * 5); ctx.rotate(0.03);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 22;
        circle(ctx, 0, 0, 134, lin(ctx, -134, -134, 134, 134, [[0, 'rgba(255,255,255,.24)'], [0.5, 'rgba(255,255,255,.06)'], [1, 'rgba(255,255,255,.16)']]), null);
        ctx.restore();
        circle(ctx, 0, 0, 134, null, 'rgba(255,255,255,.55)', 2);
        circle(ctx, 0, 0, 120, null, 'rgba(255,255,255,.16)', 1);
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 132, 0, TAU); ctx.clip();
        softBlob(ctx, -44, -48, 70, '#ffffff', 0.5, 'screen');
        softBlob(ctx, 54, 40, 80, c1, 0.55, 'screen');
        softBlob(ctx, -20, 66, 64, c2, 0.5, 'screen');
        ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 100, -2.5, -1.55); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.beginPath(); ctx.ellipse(-36, -70, 48, 18, -0.5, 0, TAU); ctx.fill();
        ctx.restore();
        // accent badge
        circle(ctx, 92, -96, 28, rgba(c3, 0.92), 'rgba(255,255,255,.5)', 1.2);
        text(ctx, '18px', 92, -92, `700 11px ${MONO}`, '#0c1a16', { align: 'center' });
        ctx.restore();
        // left copy
        circle(ctx, 78, 78, 16, rgba(c3, 0.9), null);
        text(ctx, 'Glass', 48, 178, `600 46px ${SANS}`, 'rgba(255,255,255,.94)');
        rr(ctx, 50, 200, 150, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.24)'; ctx.fill();
        rr(ctx, 50, 218, 104, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
        rr(ctx, 50, 250, 132, 34, 17); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.38)'; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, 'backdrop blur', 116, 272, `600 11px ${MONO}`, 'rgba(255,255,255,.9)', { align: 'center', ls: 1 });
        ctx.save(); ctx.translate(90, 330); ctx.rotate(-0.05); pane(-64, -24, 128, 48, 16); text(ctx, 'opacity .08', 0, 4, `600 11px ${MONO}`, 'rgba(255,255,255,.9)', { align: 'center' }); ctx.restore();
      }
      stamp(ctx, 'GLASSMORPHISM / LAYER 0' + (1 + (e.seed % 9)), 36, 38, '#ffffff', 8.5, 0.7);
      addGrain(ctx, e.seed, 0.16, 'overlay', 0);
      vignette(ctx, 0.34, '#05030f');

    } else if (v === 'liquid') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, bg], [1, mix(bg, c2, 0.24)]]));
      softBlob(ctx, 170, 110, 230, c1, 0.55, 'screen');
      softBlob(ctx, 500, 290, 260, c2, 0.45, 'screen');
      softBlob(ctx, 470, 110, 190, c3, 0.4, 'screen');
      const rr2 = new RNG(e.seed ^ 0x33);
      // big liquid lens blob
      ctx.save();
      const cx = 330 + Math.sin(t * 0.4) * 8, cy = 206 + Math.cos(t * 0.33) * 6;
      blobPath(ctx, cx, cy, 132, rr2, 0.15, 9, 0.3);
      ctx.shadowColor = rgba(c1, 0.4); ctx.shadowBlur = 40;
      ctx.fillStyle = lin(ctx, cx - 130, cy - 120, cx + 120, cy + 130, [[0, 'rgba(255,255,255,.5)'], [0.25, rgba(c1, 0.34)], [0.6, 'rgba(255,255,255,.08)'], [1, rgba(c3, 0.35)]]);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.stroke();
      // inner refraction highlights
      ctx.save(); blobPath(ctx, cx, cy, 132, new RNG(e.seed ^ 0x33), 0.15, 9, 0.3); ctx.clip();
      softBlob(ctx, cx - 52, cy - 48, 68, '#ffffff', 0.55, 'screen');
      circle(ctx, cx + 46, cy + 38, 44, rgba(c2, 0.55), null);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 92, -2.4, -1.2); ctx.stroke();
      ctx.restore();
      ctx.restore();
      // smaller droplets
      [[150, 268, 48, c2], [512, 116, 36, c3], [520, 304, 22, c1]].forEach(([x, y, rad2, col], i) => {
        const yy = y + Math.sin(t * 0.6 + i) * 5;
        circle(ctx, x, yy, rad2, rgba('#ffffff', 0.1), 'rgba(255,255,255,.55)', 1.5);
        softBlob(ctx, x - rad2 * 0.3, yy - rad2 * 0.35, rad2 * 0.6, '#ffffff', 0.6, 'screen');
        softBlob(ctx, x + rad2 * 0.4, yy + rad2 * 0.45, rad2 * 0.7, col, 0.5, 'screen');
      });
      text(ctx, 'liquid', 46, 360, `600 42px ${SERIF}`, rgba('#ffffff', 0.8));
      stamp(ctx, 'REFRACT / BEND / FLOW', 598, 366, '#ffffff', 8, 0.55, 'right');
      addGrain(ctx, e.seed, 0.16, 'overlay', 0);
      vignette(ctx, 0.4, '#000');

    } else if (v === 'acrylic') {
      fillAll(ctx, bg);
      // backdrop dot grid
      for (let y = 30; y < H; y += 28) for (let x = 30; x < W; x += 28) circle(ctx, x, y, 1.1, rgba('#ffffff', 0.11));
      const panels = [
        [70, 78, 250, 250, -0.12, c1, 0.72],
        [214, 56, 230, 270, 0.07, c2, 0.68],
        [352, 104, 224, 230, -0.04, c3, 0.66]
      ];
      panels.forEach(([x, y, w, h, a, col, al], i) => {
        ctx.save();
        const bob = Math.sin(t * 0.5 + i * 1.7) * 4;
        ctx.translate(x + w / 2, y + h / 2 + bob); ctx.rotate(a);
        ctx.shadowColor = rgba(col, 0.45); ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
        rr(ctx, -w / 2, -h / 2, w, h, 26);
        ctx.fillStyle = lin(ctx, -w / 2, -h / 2, w / 2, h / 2, [[0, rgba(lighten(col, 0.3), al)], [0.55, rgba(col, al * 0.8)], [1, rgba(darken(col, 0.2), al)]]);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.clip();
        ctx.fillStyle = lin(ctx, -w / 2, -h / 2, -w / 2 + 80, -h / 2 + 190, [[0, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
        ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2 + 84, -h / 2); ctx.lineTo(-w / 2 + 10, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.restore();
      });
      // labels
      stamp(ctx, 'ACRYLIC / 8MM', 34, 36, '#ffffff', 8.5, 0.65);
      stamp(ctx, 'TRANSMISSION 92%', 606, 372, '#ffffff', 8, 0.55, 'right');
      circle(ctx, 570, 70, 20, rgba(c4, 0.9), null);
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.4, '#000');

    } else if (v === 'resin') {
      fillAll(ctx, rad(ctx, 400, 220, 40, 420, [[0, mix(bg, c1, 0.3)], [0.55, bg], [1, '#050807']]));
      softBlob(ctx, 180, 120, 200, c3, 0.4, 'screen');
      // amber pool
      const rr2 = new RNG(e.seed ^ 0x41);
      const cx = 360 + Math.sin(t * 0.3) * 5, cy = 212 + Math.cos(t * 0.27) * 4;
      ctx.save();
      blobPath(ctx, cx, cy, 142, rr2, 0.14, 9, 0.2);
      ctx.shadowColor = rgba(c1, 0.45); ctx.shadowBlur = 44; ctx.shadowOffsetY = 12;
      ctx.fillStyle = rad(ctx, cx - 40, cy - 50, 10, 190, [[0, c2], [0.3, c1], [0.68, darken(c1, 0.45)], [1, darken(c1, 0.72)]]);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba(c2, 0.6); ctx.lineWidth = 2; ctx.stroke();
      // inner glow & bubbles
      ctx.save(); blobPath(ctx, cx, cy, 142, new RNG(e.seed ^ 0x41), 0.14, 9, 0.2); ctx.clip();
      softBlob(ctx, cx - 42, cy - 50, 70, c2, 0.6, 'screen');
      for (let i = 0; i < 12; i++) {
        const bx = cx + rr2.range(-82, 82), by = cy + rr2.range(-70, 70), br = rr2.range(3, 11);
        circle(ctx, bx, by, br, rgba(c2, 0.25), rgba(c2, 0.55), 1);
        circle(ctx, bx - br * 0.3, by - br * 0.35, br * 0.28, rgba('#ffffff', 0.7));
      }
      // specular arc
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx - 12, cy - 8, 100, -2.55, -1.65); ctx.stroke();
      // dark swirl
      ctx.strokeStyle = rgba(darken(c1, 0.72), 0.55); ctx.lineWidth = 14;
      ctx.beginPath(); ctx.arc(cx + 18, cy + 14, 82, 0.2, 1.4); ctx.stroke();
      ctx.restore();
      ctx.restore();
      // small teal drop
      blobPath(ctx, 146, 286, 44, rr2, 0.16, 7, 1); ctx.fillStyle = rad(ctx, 134, 272, 4, 56, [[0, lighten(c3, 0.4)], [0.5, c3], [1, darken(c3, 0.6)]]); ctx.fill();
      circle(ctx, 132, 272, 5, rgba('#ffffff', 0.7));
      stamp(ctx, 'RESIN / BOTANICAL CAST', 34, 36, c4, 8.5, 0.7);
      stamp(ctx, 'AMBER 07', 598, 368, c2, 8.5, 0.8, 'right');
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.45, '#000');

    } else if (v === 'ceramic') {
      fillAll(ctx, bg);
      softBlob(ctx, 140, 90, 280, '#ffffff', 0.5);
      softBlob(ctx, 540, 330, 300, c2, 0.5);
      // shelf
      ctx.fillStyle = rgba(c1, 0.6); ctx.fillRect(0, 330, W, 70);
      ctx.fillStyle = rgba('#ffffff', 0.35); ctx.fillRect(0, 330, W, 2);
      // shadow
      ctx.save(); ctx.fillStyle = rgba(c3, 0.2); ctx.beginPath(); ctx.ellipse(330, 338, 140, 18, 0, 0, TAU); ctx.fill(); ctx.restore();
      // vase body
      ctx.save();
      ctx.shadowColor = rgba(c3, 0.22); ctx.shadowBlur = 26; ctx.shadowOffsetY = 14;
      ctx.beginPath();
      ctx.moveTo(286, 82); ctx.bezierCurveTo(300, 130, 206, 170, 214, 264); ctx.bezierCurveTo(220, 320, 268, 336, 330, 336); ctx.bezierCurveTo(392, 336, 440, 320, 446, 264); ctx.bezierCurveTo(454, 170, 360, 130, 374, 82); ctx.closePath();
      ctx.fillStyle = lin(ctx, 210, 90, 450, 330, [[0, lighten(bg, 0.4)], [0.35, bg], [0.72, c2], [1, darken(c2, 0.35)]]);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      // rim
      ctx.beginPath(); ctx.ellipse(330, 82, 46, 12, 0, 0, TAU); ctx.fillStyle = darken(c2, 0.25); ctx.fill();
      ctx.beginPath(); ctx.ellipse(330, 80, 40, 9, 0, 0, TAU); ctx.fillStyle = c3; ctx.fill();
      // glaze highlight
      ctx.strokeStyle = rgba('#ffffff', 0.75); ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(252, 190); ctx.quadraticCurveTo(238, 244, 254, 292); ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(268, 168); ctx.quadraticCurveTo(258, 198, 260, 220); ctx.stroke();
      // crackle lines
      const cr = new RNG(e.seed ^ 0x61);
      ctx.strokeStyle = rgba(c3, 0.22); ctx.lineWidth = 0.9;
      for (let i = 0; i < 10; i++) {
        let x = cr.range(240, 420), y = cr.range(150, 310);
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += cr.range(-16, 16); y += cr.range(4, 16); ctx.lineTo(x, y); }
        ctx.stroke();
      }
      // brush motif
      ctx.strokeStyle = rgba(c4, 0.7); ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(342, 240, 34, 0.4, 2.7); ctx.stroke();
      ctx.fillStyle = rgba(c4, 0.75); ctx.beginPath(); ctx.ellipse(372, 214, 14, 7, -0.6, 0, TAU); ctx.fill();
      ctx.restore();
      // branch sprig
      ctx.save(); ctx.strokeStyle = c3; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(352, 76); ctx.quadraticCurveTo(376, 40, 420, 44); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const px = 360 + i * 14, py = 76 - i * 7 - Math.sin(i) * 4;
        ctx.fillStyle = rgba(i % 2 ? c4 : c3, 0.85);
        ctx.beginPath(); ctx.ellipse(px + 6, py - 12, 13, 5, -0.65, 0, TAU); ctx.fill();
      }
      ctx.restore();
      stamp(ctx, 'GLAZE / ASH + COBALT', 34, 36, c3, 8.5, 0.65);
      stamp(ctx, 'STONEWARE 1240°C', 606, 372, c3, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.14, '#2b3c52');

    } else if (v === 'softui') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, lighten(bg, 0.3)], [1, bg]]));
      const sv = e.seed % 3;
      const sh = (draw, x, y, w, h, rad2 = 22, fill = bg) => {
        ctx.save();
        ctx.shadowColor = rgba(c2, 0.95); ctx.shadowBlur = 18; ctx.shadowOffsetX = 9; ctx.shadowOffsetY = 10;
        rr(ctx, x, y, w, h, rad2); ctx.fillStyle = fill; ctx.fill();
        ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 16; ctx.shadowOffsetX = -8; ctx.shadowOffsetY = -8;
        rr(ctx, x, y, w, h, rad2); ctx.fill();
        ctx.restore();
        draw && draw();
      };
      const shCircle = (cx, cy, rad2, fill = bg) => {
        ctx.save();
        ctx.shadowColor = rgba(c2, 0.95); ctx.shadowBlur = rad2 * 0.4; ctx.shadowOffsetX = rad2 * 0.2; ctx.shadowOffsetY = rad2 * 0.22;
        circle(ctx, cx, cy, rad2, fill, null);
        ctx.shadowColor = '#ffffff'; ctx.shadowBlur = rad2 * 0.34; ctx.shadowOffsetX = -rad2 * 0.17; ctx.shadowOffsetY = -rad2 * 0.17;
        circle(ctx, cx, cy, rad2, fill, null);
        ctx.restore();
      };
      if (sv === 0) {
        // Layout A — toggle card
        sh(null, 64, 66, 512, 268, 34, bg);
        ctx.save();
        rr(ctx, 64, 66, 512, 268, 34); ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
        const st = e.seed % 4;
        const kx = (st % 2 ? 228 : 134) + Math.sin(t * 0.8) * 7;
        sh(null, 108, 104, 150, 62, 31, darken(bg, 0.06));
        ctx.save();
        ctx.shadowColor = rgba(c2, 0.9); ctx.shadowBlur = 12; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 4;
        circle(ctx, kx, 135, 23, c4, null);
        ctx.shadowColor = '#fff'; ctx.shadowBlur = 8; ctx.shadowOffsetX = -3; ctx.shadowOffsetY = -3;
        circle(ctx, kx, 135, 22, c4, null);
        ctx.restore();
        const sw = r.pick(['Tactile', 'Soft', 'Press', 'Touch', 'Depth']);
        text(ctx, sw, 108, 218, `700 42px ${SANS}`, c3);
        text(ctx, r.pick(['soft UI / depth 02', 'neumorph / press 01', 'tactile / radius 44', 'shadow / soft 03']), 110, 244, `600 11px ${MONO}`, rgba(c3, 0.55), { ls: 2 });
        sh(null, 110, 270, 152, 44, 22, c4);
        text(ctx, r.pick(['PRESS ME', 'TAP HERE', 'PUSH IT', 'CLICK ME']), 186, 297, `700 11px ${MONO}`, '#ffffff', { align: 'center', ls: 2 });
        const dialY = 142 + (st >= 2 ? 6 : -4);
        shCircle(454, dialY, 44, bg);
        text(ctx, ['+', '◎', '→', '◇'][st], 454, dialY + 12, `300 40px ${SANS}`, c3, { align: 'center' });
        sh(null, 392, 278, 142, 10, 5, darken(bg, 0.08));
        circle(ctx, 414 + ((e.seed >>> 3) % 100) * 0.9, 283, 17, c4, '#ffffff', 2);
        circle(ctx, 112 + (st * 26), 360, 11, rgba(c4, 0.9), null);
        line(ctx, 138, 360, 220 - st * 14, 360, rgba(c3, 0.25), 2);
        stamp(ctx, 'NEUMORPHISM / SOFT SHADOW', 34, 34, c3, 8.5, 0.55);
      } else if (sv === 1) {
        // Layout B — control deck
        sh(null, 66, 52, 508, 296, 38, bg);
        ctx.save(); rr(ctx, 66, 52, 508, 296, 38); ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
        // knob with ticks
        const kx = 208, ky = 192;
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI * 1.25 + (i / 15) * Math.PI * 1.5;
          line(ctx, kx + Math.cos(a) * 102, ky + Math.sin(a) * 102, kx + Math.cos(a) * 112, ky + Math.sin(a) * 112, rgba(c4, i < 9 ? 0.6 : 0.22), 2.4);
        }
        shCircle(kx, ky, 78, bg);
        shCircle(kx, ky, 28, c4);
        const ang = -2.2 + ((e.seed >>> 4) % 12) * 0.16 + Math.sin(t * 0.6) * 0.06;
        line(ctx, kx + Math.cos(ang) * 16, ky + Math.sin(ang) * 16, kx + Math.cos(ang) * 62, ky + Math.sin(ang) * 62, c3, 5);
        circle(ctx, kx + Math.cos(ang) * 62, ky + Math.sin(ang) * 62, 6, c3);
        text(ctx, 'LEVEL', kx, ky + 138, `700 10px ${MONO}`, rgba(c4, 0.55), { align: 'center', ls: 3 });
        // right controls
        sh(null, 372, 86, 168, 46, 23, bg);
        text(ctx, 'ON', 412, 114, `700 11px ${MONO}`, c3, { align: 'center', ls: 1.5 });
        text(ctx, 'OFF', 500, 114, `600 11px ${MONO}`, rgba(c4, 0.4), { align: 'center', ls: 1.5 });
        shCircle(412, 109, 15, c4);
        text(ctx, r.pick(['output / 01', 'signal ok', 'input / live', 'depth 02']), 456, 160, `600 9px ${MONO}`, rgba(c4, 0.45), { align: 'center', ls: 1.6 });
        sh(null, 444, 184, 14, 124, 7, darken(bg, 0.07));
        const sy = 204 + ((e.seed >>> 7) % 76) + Math.sin(t * 0.8) * 5;
        shCircle(451, sy, 19, c4);
        text(ctx, 'MAX', 474, 202, `600 8px ${MONO}`, rgba(c4, 0.42), { ls: 1 });
        text(ctx, 'MIN', 474, 300, `600 8px ${MONO}`, rgba(c4, 0.42), { ls: 1 });
        // bottom keys
        const keys = [['−', bg, c4], ['+', bg, c4], ['OK', c3, '#ffffff']];
        keys.forEach(([lab, fill, col], i) => {
          const x = 104 + i * 136;
          sh(null, x, 282, 118, 42, 21, fill);
          text(ctx, lab, x + 59, 309, `700 13px ${MONO}`, col, { align: 'center', ls: 1.5 });
        });
        circle(ctx, 526, 62, 9, c3, null);
        stamp(ctx, 'SOFT UI / CONTROL DECK', 34, 34, c3, 8.5, 0.55);
      } else {
        // Layout C — soft keypad
        const cardX = 148, cardY = 38, cardW = 344, cardH = 324;
        sh(null, cardX, cardY, cardW, cardH, 36, bg);
        ctx.save(); rr(ctx, cardX, cardY, cardW, cardH, 36); ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
        // display
        sh(null, cardX + 28, cardY + 26, cardW - 56, 66, 18, darken(bg, 0.055));
        text(ctx, ['2.48', '500', '128', '0.77'][e.seed % 4], cardX + cardW - 48, cardY + 72, `700 36px ${MONO}`, c4, { align: 'right' });
        text(ctx, 'SOFT / CALC', cardX + 46, cardY + 60, `600 8px ${MONO}`, rgba(c4, 0.45), { ls: 2 });
        // keys
        const labels = ['7', '8', '9', '4', '5', '6', '1', '2', '+'];
        const accentIdx = 8;
        labels.forEach((lab, i) => {
          const col = i % 3, row = Math.floor(i / 3);
          const x = cardX + 28 + col * 100, y = cardY + 112 + row * 64;
          const acc = i === accentIdx;
          sh(null, x, y, 86, 48, 16, acc ? c3 : bg);
          text(ctx, lab, x + 43, y + 31, `700 19px ${MONO}`, acc ? '#ffffff' : c4, { align: 'center' });
        });
        circle(ctx, 82, 120, 22, c3, null);
        circle(ctx, 82, 170, 12, rgba(c4, 0.85), null);
        circle(ctx, 558, 286, 26, rgba(c4, 0.9), null);
        circle(ctx, 558, 286, 9, c3, null);
        stamp(ctx, 'NEUMORPHISM / KEYPAD 12', 34, 34, c3, 8.5, 0.55);
      }
      addGrain(ctx, e.seed, 0.1, 'overlay', 0);
    }
  };

  /* ───────────────────────── 05 · METAL ───────────────────────── */

  RENDERERS.metal = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'brushed') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, darken(bg, 0.15)], [0.45, mix(bg, c2, 0.35)], [1, darken(bg, 0.1)]]));
      // horizontal brushing
      for (let i = 0; i < 260; i++) {
        const y = r.range(0, H), x0 = r.chance(0.3) ? r.range(0, 200) : 0, x1 = r.chance(0.3) ? r.range(420, 640) : 640;
        ctx.strokeStyle = rgba(r.chance(0.55) ? c3 : '#000000', r.range(0.02, 0.12));
        ctx.lineWidth = r.range(0.4, 1.4);
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y + r.range(-0.5, 0.5)); ctx.stroke();
      }
      // sweeping sheen
      const sx = 260 + Math.sin(t * 0.35) * 110;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = lin(ctx, sx - 170, 0, sx + 170, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,.26)'], [1, 'rgba(255,255,255,0)']]);
      polygon(ctx, [[sx - 140, 0], [sx + 20, 0], [sx + 240, H], [sx + 80, H]]);
      ctx.fill();
      ctx.restore();
      // brushed disc
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
      circle(ctx, 428, 196, 112, lin(ctx, 330, 96, 526, 300, [[0, c3], [0.32, c1], [0.6, c2], [0.82, lighten(c2, 0.25)], [1, darken(c2, 0.3)]]), null);
      ctx.shadowColor = 'transparent';
      ctx.save();
      ctx.beginPath(); ctx.arc(428, 196, 112, 0, TAU); ctx.clip();
      for (let i = 0; i < 130; i++) {
        const y = 84 + r.range(0, 224);
        ctx.strokeStyle = rgba(r.chance(0.5) ? '#ffffff' : '#000000', r.range(0.03, 0.14));
        ctx.lineWidth = r.range(0.5, 1.5);
        ctx.beginPath(); ctx.moveTo(310, y); ctx.lineTo(550, y); ctx.stroke();
      }
      ctx.fillStyle = lin(ctx, 320, 90, 520, 300, [[0, 'rgba(255,255,255,.25)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.28)']]);
      ctx.fillRect(310, 80, 240, 240);
      ctx.restore();
      circle(ctx, 428, 196, 112, null, rgba(c1, 0.7), 2);
      circle(ctx, 428, 196, 94, null, rgba(bg, 0.35), 1);
      text(ctx, 'M', 428, 232, `900 98px ${BLACK}`, rgba(bg, 0.34), { align: 'center' });
      text(ctx, 'M', 427, 231, `900 98px ${BLACK}`, rgba(c3, 0.24), { align: 'center' });
      ctx.restore();
      // corner screws
      [[38, 38], [602, 38], [38, 362], [602, 362]].forEach(([x, y]) => {
        circle(ctx, x, y, 8, c2, rgba(bg, 0.6), 1.5);
        line(ctx, x - 5, y - 2, x + 5, y + 2, rgba(bg, 0.8), 1.6);
      });
      // accent plate
      ctx.save(); ctx.translate(76, 302); ctx.rotate(-0.05);
      rr(ctx, 0, 0, 128, 34, 4); ctx.fillStyle = c4; ctx.fill();
      text(ctx, 'SS / 304', 64, 22, `800 13px ${MONO}`, '#14200a', { align: 'center', ls: 2 });
      ctx.restore();
      stamp(ctx, 'BRUSHED METAL', 46, 86, c3, 9, 0.78);
      stamp(ctx, 'GRAIN 320 / ANISOTROPIC', 44, 100, c3, 7, 0.5);
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.42, '#000');

    } else if (v === 'chrome') {
      fillAll(ctx, rad(ctx, 380, 160, 40, 430, [[0, '#243040'], [0.5, bg], [1, '#05070a']]));
      softBlob(ctx, 460, 90, 240, c4, 0.22, 'screen');
      // ribbon
      const ph = t * 0.45 + (e.seed % 10);
      ctx.save();
      ctx.shadowColor = rgba(c4, 0.35); ctx.shadowBlur = 34; ctx.shadowOffsetY = 16;
      const ribbon = new Path2D();
      ribbon.moveTo(-20, 236);
      for (let x = -20; x <= 680; x += 20) ribbon.lineTo(x, 198 + Math.sin(x * 0.0105 + ph) * 46 + Math.sin(x * 0.021 + ph * 0.6) * 16);
      for (let x = 680; x >= -20; x -= 20) ribbon.lineTo(x, 286 + Math.sin(x * 0.009 + ph + 1.1) * 40 + Math.sin(x * 0.024 + ph) * 14);
      ribbon.closePath();
      const metal = lin(ctx, 0, 130, 0, 340, [
        [0, darken(bg, 0.2)], [0.12, c1], [0.24, c2], [0.35, c3], [0.44, c1], [0.52, darken(c2, 0.6)],
        [0.6, c1], [0.69, c3], [0.78, c4], [0.88, c2], [1, bg]
      ]);
      ctx.fillStyle = metal; ctx.fill(ribbon);
      ctx.shadowColor = 'transparent';
      ctx.save(); ctx.clip(ribbon);
      // reflected horizon bands
      ctx.fillStyle = lin(ctx, 0, 140, 0, 330, [[0, 'rgba(0,0,0,.5)'], [0.18, 'rgba(0,0,0,0)'], [0.42, 'rgba(255,255,255,.15)'], [0.55, 'rgba(0,0,0,.4)'], [0.72, 'rgba(255,255,255,.2)'], [1, 'rgba(0,0,0,.45)']]);
      ctx.fillRect(0, 120, W, 240);
      for (let i = 0; i < 8; i++) {
        const yy = 150 + i * 25 + Math.sin(ph + i) * 6;
        line(ctx, 0, yy, W, yy + 10, rgba(i % 2 ? '#ffffff' : '#000000', 0.12), 2);
      }
      ctx.restore();
      ctx.strokeStyle = rgba('#ffffff', 0.85); ctx.lineWidth = 1.8; ctx.stroke(ribbon);
      ctx.restore();
      // chrome orb
      ctx.save();
      ctx.translate(136, 136 + Math.sin(t * 0.5) * 6);
      ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 12;
      circle(ctx, 0, 0, 62, lin(ctx, -50, -60, 50, 64, [[0, c3], [0.25, c1], [0.48, c2], [0.62, darken(c2, 0.55)], [0.8, c4], [1, c1]]), null);
      ctx.shadowColor = 'transparent';
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.clip();
      softBlob(ctx, -18, -24, 38, '#ffffff', 0.85, 'screen');
      ctx.strokeStyle = rgba('#ffffff', 0.7); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 10, 50, 16, 0.2, 0, TAU); ctx.stroke();
      ctx.restore();
      ctx.restore();
      // specular droplets
      [[556, 92, 12], [586, 316, 7], [92, 322, 5]].forEach(([x, y, s]) => {
        circle(ctx, x, y + Math.sin(t + x) * 2, s, rgba(c3, 0.9), null);
        circle(ctx, x - s * 0.3, y - s * 0.3 + Math.sin(t + x) * 2, s * 0.3, rgba('#ffffff', 0.9));
      });
      stamp(ctx, 'LIQUID CHROME / 99.9%', 36, 38, c3, 8.5, 0.72);
      stamp(ctx, 'REFLECT · BEND · MELT', 604, 370, c3, 8, 0.55, 'right');
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.45, '#000');
    }
  };

  /* ───────────────────────── 06 · STONE & WOOD ───────────────────────── */

  RENDERERS.stone = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'concrete') {
      fillAll(ctx, bg);
      // mottled concrete field
      const palRGB = paletteRGB([bg, c1, c2]);
      pixelField(ctx, 96, 60, (x, y, out) => {
        const n = fbm(x * 0.085 + e.seed * 0.01, y * 0.09, e.seed, 4);
        const n2 = fbm(x * 0.42, y * 0.42, e.seed + 5, 2);
        putRGB(out, rampRGB(palRGB, clamp(n * 0.85 + n2 * 0.25, 0, 1)));
      });
      // pores
      for (let i = 0; i < 180; i++) {
        const x = r.range(0, W), y = r.range(0, H), s = r.range(0.5, 2.6);
        ctx.fillStyle = rgba(c3, r.range(0.1, 0.38)); ctx.beginPath(); ctx.ellipse(x, y, s, s * r.range(0.6, 1.3), r.range(0, 3), 0, TAU); ctx.fill();
      }
      // architectural slab
      ctx.save();
      ctx.translate(320, 206); ctx.rotate(-0.018);
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 14;
      ctx.fillStyle = darken(bg, 0.07); ctx.fillRect(-252, -128, 504, 256);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = rgba(c2, 0.08); ctx.fillRect(-252, -128, 504, 10);
      ctx.fillStyle = rgba('#000000', 0.18); ctx.fillRect(-252, 118, 504, 10);
      // board-form seams
      for (let i = 1; i < 4; i++) {
        const sy = -128 + i * 64;
        line(ctx, -252, sy, 252, sy, rgba(c3, 0.28), 1.4);
        line(ctx, -252, sy + 1.5, 252, sy + 1.5, rgba(c2, 0.2), 1);
      }
      for (let i = 0; i < 8; i++) {
        circle(ctx, -220 + (i % 4) * 146, -96 + Math.floor(i / 4) * 190, 5, rgba(bg, 0.9), rgba(c1, 0.7), 1.2);
      }
      // stencil type
      ctx.save();
      ctx.globalAlpha = 0.82;
      text(ctx, 'BÉTON', -214, 44, `900 94px ${SANS}`, c3);
      stamp(ctx, 'C30/37 — BOARD FORMED', -210, 72, c3, 8.5, 0.85);
      stamp(ctx, 'CAST 2026 / 28 DAYS', 212, 86, c3, 7.5, 0.65, 'right');
      ctx.restore();
      // cracks
      ctx.strokeStyle = rgba(c3, 0.45); ctx.lineWidth = 1.3;
      let cx0 = 70, cy0 = 30;
      ctx.beginPath(); ctx.moveTo(cx0, cy0);
      for (let i = 0; i < 6; i++) { cx0 += r.range(-14, 24); cy0 += r.range(8, 20); ctx.lineTo(cx0, cy0); }
      ctx.stroke();
      ctx.restore();
      // hazard accent
      ctx.save(); ctx.translate(486, 56); ctx.rotate(0.08);
      ctx.fillStyle = c4; ctx.fillRect(-36, -12, 72, 24);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = c3; ctx.beginPath(); ctx.moveTo(-30 + i * 18, -12); ctx.lineTo(-22 + i * 18, -12); ctx.lineTo(-32 + i * 18, 12); ctx.lineTo(-40 + i * 18, 12); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      stamp(ctx, 'CONCRETE / RAW STRUCTURE', 34, 34, c3, 8.5, 0.72);
      addGrain(ctx, e.seed, 0.34, 'overlay', 0);
      addGrain(ctx, e.seed + 2, 0.14, 'multiply', 0);
      vignette(ctx, 0.42, '#000');

    } else if (v === 'marble') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, lighten(bg, 0.25)], [0.45, bg], [1, mix(bg, c1, 0.55)]]));
      softBlob(ctx, 520, 90, 280, '#ffffff', 0.4);
      const vr = new RNG(e.seed ^ 0x7a);
      // broad soft veins
      for (let k = 0; k < 7; k++) {
        const base = vr.range(-30, H + 30), amp = vr.range(28, 100), freq = vr.range(0.006, 0.012), ph = vr.range(0, 6.28), slope = vr.range(-0.28, 0.28);
        const col = k % 3 === 0 ? c4 : k % 2 ? c2 : c3;
        const drawVein = (width, alpha, blur) => {
          ctx.save();
          if (blur && 'filter' in ctx) ctx.filter = `blur(${blur}px)`;
          ctx.strokeStyle = rgba(col, alpha); ctx.lineWidth = width; ctx.lineCap = 'round';
          ctx.beginPath();
          for (let x = -20; x <= 660; x += 14) {
            const y = base + slope * (x - 320) + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 2.8 + ph * 1.7) * amp * 0.28 + Math.sin(x * 0.07 + ph) * 4;
            if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke(); ctx.restore();
        };
        drawVein(vr.range(8, 20), 0.1, 6);
        drawVein(vr.range(2.5, 5.5), 0.35, 1.2);
        drawVein(vr.range(0.8, 1.6), 0.5, 0);
      }
      // fine hairline veins
      for (let k = 0; k < 26; k++) {
        const x0 = vr.range(0, W), y0 = vr.range(0, H), len = vr.range(40, 160), a = vr.range(-0.5, 0.7) + Math.PI * 0.08 * vr.range(-1, 1);
        ctx.strokeStyle = rgba(k % 4 === 0 ? c4 : c2, vr.range(0.14, 0.34)); ctx.lineWidth = vr.range(0.5, 1.2);
        ctx.beginPath(); ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5 + vr.range(-18, 18), y0 + Math.sin(a) * len * 0.5 + vr.range(-18, 18), x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
        ctx.stroke();
      }
      // slab seam
      ctx.save();
      ctx.fillStyle = lin(ctx, 470, 0, 500, 0, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,.22)'], [0.56, 'rgba(255,255,255,.45)'], [1, 'rgba(0,0,0,0)']]);
      ctx.fillRect(470, 0, 30, H);
      ctx.restore();
      // gold inlay
      const gy = 88 + Math.sin(t * 0.4) * 2;
      circle(ctx, 86, 316, 22, null, rgba(c4, 0.8), 1.4);
      circle(ctx, 86, 316, 14, null, rgba(c4, 0.5), 1);
      text(ctx, 'M', 86, 324, `italic 700 21px ${SERIF}`, rgba(c4, 0.85), { align: 'center' });
      text(ctx, 'Marmo', 44, 88, `italic 400 46px ${GEORGIA}`, rgba(c3, 0.9));
      stamp(ctx, 'POLISHED MARBLE / VEIN 07', 602, 372, c3, 8, 0.62, 'right');
      addGrain(ctx, e.seed, 0.12, 'overlay', 0);
      vignette(ctx, 0.22, '#222');

    } else if (v === 'wood') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, c2], [0.4, bg], [1, darken(c1, 0.35)]]));
      // planks
      const planks = [0, 214, 428, 640];
      planks.forEach((px, i) => {
        if (i > 0) {
          line(ctx, px, 0, px, H, rgba(c4, 0.65), 2);
          line(ctx, px + 2, 0, px + 2, H, rgba(c3, 0.25), 1);
        }
      });
      // continuous grain lines
      const gr = new RNG(e.seed ^ 0x13);
      for (let i = 0; i < 74; i++) {
        const y0 = (i / 74) * H + gr.range(-5, 5);
        const amp = gr.range(3, 13), freq = gr.range(0.006, 0.016), ph = gr.range(0, 6.28);
        const col = gr.chance(0.55) ? c1 : gr.chance(0.6) ? c4 : c3;
        ctx.strokeStyle = rgba(col, gr.range(0.12, 0.45)); ctx.lineWidth = gr.range(0.6, 2.2);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const y = y0 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3 + ph * 2) * amp * 0.3;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // knots
      const knots = [[150, 148, 1], [520, 292, 0.75]];
      knots.forEach(([kx, ky, sc]) => {
        for (let k = 1; k <= 8; k++) {
          ctx.strokeStyle = rgba(k % 2 ? c4 : c1, 0.5 - k * 0.035); ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(kx + Math.sin(k * 0.9) * 2, ky, k * 9 * sc, k * 6.5 * sc, 0.25 + Math.sin(t * 0.2) * 0.01, 0, TAU); ctx.stroke();
        }
        circle(ctx, kx, ky, 5 * sc, rgba(c4, 0.7));
      });
      // sheen
      ctx.save(); ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = lin(ctx, 0, 0, 340, 400, [[0, 'rgba(255,255,255,.28)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.35)']]);
      ctx.fillRect(0, 0, W, H); ctx.restore();
      // brass maker plate
      ctx.save(); ctx.translate(64, 314);
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
      rr(ctx, 0, 0, 148, 40, 3); ctx.fillStyle = c4; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba(c1, 0.8); ctx.lineWidth = 1.2; ctx.stroke();
      text(ctx, 'QUERCUS / OAK 01', 74, 20, `800 10px ${MONO}`, c1, { align: 'center', ls: 1.2 });
      stamp(ctx, 'FSC · KILN DRIED', 74, 33, c1, 6, 0.8, 'center');
      circle(ctx, 8, 20, 2, c1); circle(ctx, 140, 20, 2, c1);
      ctx.restore();
      addGrain(ctx, e.seed, 0.28, 'overlay', 0);
      vignette(ctx, 0.34, '#140c06');

    } else if (v === 'leather') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, c2], [0.4, bg], [1, darken(c1, 0.45)]]));
      // pebbled grain
      for (let gy = -8; gy < H + 12; gy += 13) {
        for (let gx = -8; gx < W + 12; gx += 13) {
          const x = gx + r.range(-2.5, 2.5) + (Math.round(gy / 13) % 2 ? 6.5 : 0);
          const y = gy + r.range(-2.5, 2.5), s = r.range(4.2, 7.2);
          ctx.fillStyle = rgba(r.chance(0.5) ? c1 : c2, r.range(0.2, 0.45));
          ctx.beginPath(); ctx.ellipse(x, y, s, s * r.range(0.65, 0.95), r.range(0, 3), 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(c4, r.range(0.08, 0.24)); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x - 0.6, y - 0.8, s * 0.8, Math.PI * 0.95, Math.PI * 1.75); ctx.stroke();
          ctx.strokeStyle = rgba(darken(c1, 0.7), r.range(0.1, 0.24)); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x + 0.6, y + 0.8, s * 0.82, 0.1, Math.PI * 0.75); ctx.stroke();
        }
      }
      // sheen
      ctx.save(); ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = lin(ctx, 0, 0, 520, 400, [[0, 'rgba(255,255,255,.35)'], [0.4, 'rgba(255,255,255,.02)'], [1, 'rgba(0,0,0,.5)']]);
      ctx.fillRect(0, 0, W, H); ctx.restore();
      // stitched border
      ctx.save();
      ctx.strokeStyle = rgba(c4, 0.6); ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.lineCap = 'round';
      rr(ctx, 26, 26, 588, 348, 22); ctx.stroke();
      ctx.restore();
      // embossed seal
      ctx.save();
      ctx.translate(320, 196);
      circle(ctx, 0, 0, 66, null, rgba(c4, 0.28), 2);
      circle(ctx, 0, 0, 56, null, rgba(c4, 0.2), 1);
      text(ctx, 'L', 0, 26, `700 78px ${SERIF}`, rgba(c4, 0.35), { align: 'center' });
      circle(ctx, 2, 2, 56, null, rgba(darken(c1, 0.6), 0.3), 1);
      ctx.restore();
      stamp(ctx, 'FULL-GRAIN LEATHER', 44, 60, c4, 8.5, 0.62);
      stamp(ctx, 'VEG-TAN / 2.2MM', 596, 350, c4, 8, 0.55, 'right');
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.42, '#0e0703');
    }
  };

  /* ───────────────────────── 07 · FABRIC ───────────────────────── */

  RENDERERS.fabric = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'linen') {
      fillAll(ctx, bg);
      softBlob(ctx, 160, 100, 280, '#ffffff', 0.35);
      softBlob(ctx, 520, 330, 300, c1, 0.3);
      // weave threads
      for (let x = 2; x < W; x += 6) {
        ctx.strokeStyle = rgba(x % 12 === 2 ? c2 : c1, 0.22 + 0.14 * vnoise(x * 0.2, 3, e.seed));
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x + Math.sin(x) * 0.6, 0); ctx.lineTo(x + Math.sin(x * 1.3) * 0.6, H); ctx.stroke();
      }
      for (let y = 2; y < H; y += 6) {
        ctx.strokeStyle = rgba(y % 12 === 2 ? c2 : lighten(c1, 0.2), 0.18 + 0.12 * vnoise(5, y * 0.2, e.seed + 2));
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      // slub yarns
      for (let i = 0; i < 26; i++) {
        const y = r.range(0, H), x0 = r.range(0, W - 120), len = r.range(30, 130);
        ctx.strokeStyle = rgba(c3, r.range(0.05, 0.14)); ctx.lineWidth = r.range(3, 5.5); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + len, y + r.range(-2, 2)); ctx.stroke();
      }
      // sewn label patch
      ctx.save();
      ctx.translate(322, 204); ctx.rotate(-0.045);
      ctx.shadowColor = 'rgba(40,30,15,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 9;
      rr(ctx, -132, -56, 264, 112, 4); ctx.fillStyle = lighten(bg, 0.16); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba(c4, 0.28); ctx.lineWidth = 1; ctx.stroke();
      ctx.setLineDash([5, 4]); ctx.strokeStyle = rgba(c4, 0.55); ctx.lineWidth = 1.5;
      rr(ctx, -122, -46, 244, 92, 2); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'LINEN', 0, 2, `600 38px ${SERIF}`, c4, { align: 'center', ls: 8 });
      stamp(ctx, '100% FLAX / WOVEN IN NATURE', 0, 26, c4, 7, 0.65, 'center');
      line(ctx, -30, -22, 30, -22, rgba(c4, 0.5), 1.5);
      ctx.restore();
      // corner fold
      ctx.fillStyle = rgba(c4, 0.1);
      polygon(ctx, [[0, 0], [150, 0], [0, 118]]); ctx.fill();
      stamp(ctx, 'TEXTILE / 260 GSM', 36, 372, c4, 8, 0.55);
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      vignette(ctx, 0.3, '#2b251a');

    } else if (v === 'canvas') {
      fillAll(ctx, bg);
      // coarse weave
      for (let x = 0; x < W; x += 5) {
        ctx.strokeStyle = rgba(x % 10 === 0 ? c1 : '#ffffff', 0.28); ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = 0; y < H; y += 5) {
        ctx.strokeStyle = rgba(y % 10 === 0 ? c1 : lighten(c1, 0.25), 0.25); ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      // painted strokes
      const stroke = (pts, width, col, off = 0) => {
        ctx.save();
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = rgba('#000000', 0.16); ctx.lineWidth = width + 2;
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0] + 6, p[1] + 9) : ctx.moveTo(p[0] + 6, p[1] + 9)); ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = width;
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', 0.32); ctx.lineWidth = Math.max(2, width * 0.24);
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0] - off, p[1] - width * 0.24) : ctx.moveTo(p[0] - off, p[1] - width * 0.24)); ctx.stroke();
        ctx.restore();
      };
      stroke([[74, 292], [154, 228], [230, 260], [320, 162], [420, 196], [502, 108], [578, 136]], 42, c2);
      stroke([[108, 160], [192, 124], [268, 170]], 30, c3);
      stroke([[380, 316], [458, 278], [556, 302]], 36, c4, 4);
      stroke([[466, 244], [494, 212]], 22, c1);
      // paint texture flecks
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = rgba(r.chance(0.5) ? c2 : c3, r.range(0.15, 0.45));
        circle(ctx, r.range(70, 580), r.range(100, 330), r.range(1, 3.4), ctx.fillStyle);
      }
      // frame shadow
      ctx.save();
      ctx.strokeStyle = rgba(c4, 0.95); ctx.lineWidth = 22; ctx.strokeRect(11, 11, W - 22, H - 22);
      ctx.strokeStyle = rgba('#000000', 0.22); ctx.lineWidth = 8; ctx.strokeRect(22, 22, W - 44, H - 44);
      ctx.restore();
      stamp(ctx, 'CANVAS / OIL PRIMER', 44, 36, c4, 8.5, 0.7);
      addGrain(ctx, e.seed, 0.3, 'overlay', 0);
      addGrain(ctx, e.seed + 1, 0.14, 'multiply', 0);
      vignette(ctx, 0.18, '#2a2418');

    } else if (v === 'woven') {
      fillAll(ctx, bg);
      const pal = [c1, c2, c3, c4, c1, c2];
      const sw = 45;
      // shadow base
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      // horizontal strips
      for (let row = 0, y = -4; y < H; y += sw, row++) {
        const col = pal[row % pal.length];
        ctx.fillStyle = lin(ctx, 0, y, 0, y + sw, [[0, darken(col, 0.35)], [0.16, col], [0.5, lighten(col, 0.16)], [0.84, col], [1, darken(col, 0.4)]]);
        ctx.fillRect(0, y, W, sw - 1.5);
        line(ctx, 0, y + sw - 1, W, y + sw - 1, 'rgba(0,0,0,.55)', 2);
      }
      // vertical strips interlaced
      for (let colI = 0, x = -22; x < W; x += sw, colI++) {
        const col = pal[(colI + 2) % pal.length];
        for (let row = 0, y = -4; y < H; y += sw, row++) {
          if ((row + colI) % 2 !== 0) continue;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 5;
          ctx.fillStyle = lin(ctx, x, 0, x + sw, 0, [[0, darken(col, 0.4)], [0.18, col], [0.5, lighten(col, 0.2)], [0.82, col], [1, darken(col, 0.42)]]);
          ctx.fillRect(x, y, sw - 1.5, sw - 1.5);
          ctx.restore();
          // thread texture
          ctx.save(); ctx.beginPath(); ctx.rect(x, y, sw - 1.5, sw - 1.5); ctx.clip();
          for (let k = 0; k < 6; k++) {
            line(ctx, x + 4 + k * 7, y, x + 4 + k * 7, y + sw, rgba(k % 2 ? '#ffffff' : '#000000', 0.09), 1.2);
          }
          ctx.restore();
          line(ctx, x + 1, y, x + sw - 2, y, rgba('#ffffff', 0.25), 1.2);
        }
      }
      // corner vignette + tag
      ctx.fillStyle = rgba(bg, 0.88); ctx.fillRect(24, 334, 170, 34);
      text(ctx, 'WOVEN / 04', 109, 356, `800 13px ${MONO}`, c3, { align: 'center', ls: 3 });
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.5, '#000');

    } else if (v === 'velvet') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, lighten(c1, 0.05)], [0.5, bg], [1, darken(bg, 0.3)]]));
      // draped folds
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(7px)';
      for (let i = 0; i < 9; i++) {
        const x0 = i * 78 - 30;
        const topX = x0 + Math.sin(t * 0.25 + i) * 10;
        const botX = x0 + 30 + Math.sin(t * 0.2 + i * 1.3) * 24;
        const g = ctx.createLinearGradient(x0 - 40, 0, x0 + 100, 0);
        const hot = i % 3 === 0;
        g.addColorStop(0, rgba(c1, 0.1));
        g.addColorStop(0.35, rgba(hot ? c2 : c1, hot ? 0.95 : 0.6));
        g.addColorStop(0.55, rgba(c3, hot ? 0.85 : 0.32));
        g.addColorStop(0.78, rgba(c2, 0.5));
        g.addColorStop(1, rgba(bg, 0.1));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(topX - 46, -20);
        ctx.bezierCurveTo(topX - 10, 130, botX - 66, 280, botX - 40, 420);
        ctx.lineTo(botX + 82, 420);
        ctx.bezierCurveTo(botX + 40, 270, topX + 66, 120, topX + 42, -20);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // crisp satin highlights
      for (let i = 0; i < 5; i++) {
        const x0 = i * 146 + 40;
        const g = ctx.createLinearGradient(x0 - 30, 0, x0 + 30, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, rgba(c3, 0.3));
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 12; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0 + 20, -10);
        ctx.bezierCurveTo(x0 - 10, 130, x0 + 46, 270, x0 + 30, 410);
        ctx.stroke();
      }
      // fine fibers
      for (let i = 0; i < 160; i++) {
        const x = r.range(0, W), y = r.range(0, H);
        line(ctx, x, y, x + r.range(-2, 2), y + r.range(8, 22), rgba('#ffffff', r.range(0.02, 0.08)), 0.8);
      }
      // star dust
      for (let i = 0; i < 18; i++) {
        const x = r.range(30, 610), y = r.range(30, 360), s = r.range(0.8, 2.2);
        circle(ctx, x, y, s, rgba(c3, 0.3 + 0.3 * Math.abs(Math.sin(t * 1.2 + i))));
      }
      text(ctx, 'Velvet', 44, 360, `italic 400 44px ${GEORGIA}`, rgba(c3, 0.85));
      stamp(ctx, 'SILK / DEEP FOLD', 598, 52, c3, 8, 0.55, 'right');
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      vignette(ctx, 0.5, '#07030f');

    } else if (v === 'rubber') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, darken(bg, 0.1)], [0.5, bg], [1, '#050607']]));
      // raised bumps
      for (let gy = 8; gy < H + 12; gy += 16) {
        for (let gx = 8; gx < W + 16; gx += 16) {
          const x = gx + (Math.round(gy / 16) % 2 ? 8 : 0);
          ctx.fillStyle = rgba('#000000', 0.45); ctx.beginPath(); ctx.arc(x + 1.5, gy + 2, 5.2, 0, TAU); ctx.fill();
          ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(x, gy, 4.8, 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(c4, 0.22); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x, gy, 4.2, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
        }
      }
      // large recessed ring
      ctx.save();
      ctx.strokeStyle = rgba('#000000', 0.55); ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(320, 200, 118, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba(c4, 0.22); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(320, 200, 126, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', 0.14); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(320, 200, 110, 0, TAU); ctx.stroke();
      text(ctx, 'GRIP', 320, 220, `900 86px ${BLACK}`, rgba(c4, 0.2), { align: 'center', ls: 10 });
      ctx.restore();
      // lime accent strip
      ctx.save(); ctx.translate(64, 332); ctx.rotate(-0.03);
      rr(ctx, 0, 0, 128, 30, 15); ctx.fillStyle = c2; ctx.fill();
      text(ctx, '60A / MATTE', 64, 20, `800 10px ${MONO}`, '#15200a', { align: 'center', ls: 2 });
      ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = lin(ctx, 0, 0, 400, 300, [[0, 'rgba(255,255,255,.16)'], [0.5, 'rgba(255,255,255,0)']]);
      ctx.fillRect(0, 0, W, H); ctx.restore();
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      vignette(ctx, 0.5, '#000');
    }
  };

  /* ───────────────────────── 08 · WATER & LIGHT ───────────────────────── */

  RENDERERS.water = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'water') {
      fillAll(ctx, lin(ctx, 0, 0, 0, H, [[0, darken(c1, 0.25)], [0.24, c1], [0.62, mix(c1, bg, 0.55)], [1, darken(bg, 0.1)]]));
      // sky glow
      softBlob(ctx, 470, 60, 190, c4, 0.55, 'screen');
      softBlob(ctx, 460, 96, 100, c3, 0.65, 'screen');
      // horizon
      line(ctx, 0, 108, W, 108, rgba(c3, 0.45), 1.5);
      // wave lines
      for (let i = 0; i < 34; i++) {
        const y = 116 + i * 8.6;
        const amp = 1.6 + i * 0.16;
        ctx.strokeStyle = rgba(i % 4 === 0 ? c3 : c2, 0.08 + (i % 5) * 0.035);
        ctx.lineWidth = i % 6 === 0 ? 2.2 : 1.2;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 14) {
          const yy = y + Math.sin(x * 0.018 + i * 0.85 + t * 1.1) * amp + Math.sin(x * 0.043 - i * 0.4 + t * 0.7) * amp * 0.5;
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // sun reflection column
      for (let i = 0; i < 26; i++) {
        const y = 116 + i * 10.6;
        const w = 26 + i * 5 + Math.sin(t * 1.4 + i) * 12;
        const x = 466 + Math.sin(t * 0.8 + i * 0.7) * (8 + i * 0.5);
        ctx.strokeStyle = rgba(c4, 0.55 - i * 0.015); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y + Math.sin(i + t) * 1.5); ctx.stroke();
      }
      // ripples
      const ripple = (cx, cy, base, col) => {
        for (let k = 0; k < 5; k++) {
          const ph = mod(t * 26 + k * 46 + base, 230);
          const alpha = (1 - ph / 230) * 0.75;
          ctx.strokeStyle = rgba(col, alpha); ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(cx, cy, 8 + ph, (8 + ph) * 0.42, -0.08, 0, TAU); ctx.stroke();
        }
      };
      ripple(222, 256, 0, c3);
      ripple(150, 184, 70, c2);
      ripple(362, 322, 120, c2);
      // speculars
      for (let i = 0; i < 34; i++) {
        const x = r.range(20, 620), y = r.range(126, 392);
        ctx.fillStyle = rgba(c3, r.range(0.1, 0.5) * (0.6 + 0.4 * Math.sin(t * 1.5 + i)));
        ctx.beginPath(); ctx.ellipse(x, y, r.range(1, 4), r.range(0.5, 1.2), 0, 0, TAU); ctx.fill();
      }
      text(ctx, 'Ripple', 40, 62, `italic 400 42px ${GEORGIA}`, rgba(c3, 0.92));
      stamp(ctx, 'H₂O / SURFACE 01', 604, 372, c3, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.14, 'overlay', 0);
      vignette(ctx, 0.3, '#01121d');

    } else if (v === 'caustics') {
      const pRGB = paletteRGB([darken(bg, 0.1), c1, c2, c3]);
      pixelField(ctx, 128, 80, (x, y, out) => {
        const u = (x / 128) * 4.4, vv = (y / 80) * 2.8;
        const n = fbm(u + Math.sin(vv * 1.6 + t * 0.3) * 0.35, vv + t * 0.1, e.seed, 3);
        const n2 = fbm(u * 1.9 + 4.3 + n * 1.1, vv * 1.9 - t * 0.14, e.seed + 21, 3);
        const f = Math.abs(n * 1.18 + n2 * 0.46 - 0.66);
        const c = Math.pow(clamp(1 - f * 7.2, 0, 1), 2.4) + Math.pow(clamp(1 - Math.abs(n2 * 1.12 - 0.54) * 9, 0, 1), 3) * 0.5;
        const base = clamp(0.1 + n * 0.26 + (1 - y / 80) * 0.25, 0, 1);
        const baseC = rampRGB(pRGB, base * 0.42);
        const glow = rampRGB(pRGB, 0.55 + clamp(c, 0, 1) * 0.45);
        out[0] = clamp(baseC[0] + glow[0] * c * 0.85, 0, 255);
        out[1] = clamp(baseC[1] + glow[1] * c * 0.85, 0, 255);
        out[2] = clamp(baseC[2] + glow[2] * c * 0.85, 0, 255);
      });
      // light shafts
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 4; i++) {
        const x = 110 + i * 150 + Math.sin(t * 0.25 + i) * 20;
        ctx.fillStyle = lin(ctx, x, 0, x + 130, H, [[0, rgba(c3, 0.22)], [0.6, rgba(c2, 0.08)], [1, 'rgba(0,0,0,0)']]);
        polygon(ctx, [[x, -10], [x + 46, -10], [x + 190, H + 10], [x + 70, H + 10]]); ctx.fill();
      }
      ctx.restore();
      softBlob(ctx, 320, 32, 180, c3, 0.3, 'screen');
      // bubbles
      for (let i = 0; i < 12; i++) {
        const bx = r.range(30, 610), by = mod(r.range(0, H) - t * r.range(4, 14), H);
        const br = r.range(2, 7);
        circle(ctx, bx, by, br, rgba(c3, 0.06), rgba(c3, 0.45), 1);
        circle(ctx, bx - br * 0.3, by - br * 0.3, br * 0.25, rgba('#ffffff', 0.6));
      }
      text(ctx, 'Caustics', 38, 62, `italic 400 42px ${GEORGIA}`, rgba(c3, 0.9));
      stamp(ctx, 'UNDERWATER LIGHT NETWORK', 604, 372, c3, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.16, 'overlay', 0);
      vignette(ctx, 0.55, '#001016');

    } else if (v === 'fluid') {
      const pRGB = paletteRGB([bg, c2, c1, c4, c3, c1]);
      pixelField(ctx, 144, 90, (x, y, out) => {
        const u = (x / 144) * 2.4, vv = (y / 90) * 1.5;
        const wx = fbm(u + 1.7, vv + 9.2 + t * 0.05, e.seed, 3) * 1.9;
        const wy = fbm(u + 8.3, vv + 2.8 - t * 0.04, e.seed + 7, 3) * 1.9;
        const n = fbm(u * 1.45 + wx * 1.35 + t * 0.06, vv * 1.45 + wy * 1.35, e.seed + 21, 4);
        const m = fbm(u * 2.4 + wy * 1.3 + 3.1, vv * 2.4 + wx * 1.3 - t * 0.05, e.seed + 33, 3);
        const q = 0.5 + 0.5 * Math.sin((n * 1.5 + m * 0.75) * 9.5 + n * 4 + t * 0.3);
        const tval = clamp(0.12 + n * 0.52 + m * 0.23 + q * 0.25, 0, 1);
        putRGB(out, rampRGB(pRGB, tval));
      });
      // glossy swirls
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = rgba(c3, 0.22); ctx.lineWidth = 2 + i * 2; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k <= 40; k++) {
          const x = k * 16, y = 100 + i * 68 + Math.sin(k * 0.28 + i * 1.7 + t * 0.5) * 34;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      text(ctx, 'Fluid', 40, 368, `italic 400 44px ${GEORGIA}`, rgba(c3, 0.92));
      stamp(ctx, 'NAVIER–STOKES / 60 FPS', 602, 56, c3, 8, 0.65, 'right');
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.35, '#000');
    }
  };

  /* ───────────────────────── 09 · GRADIENT ───────────────────────── */

  RENDERERS.gradient = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'aurora') {
      fillAll(ctx, bg);
      // stars
      for (let i = 0; i < 70; i++) {
        const x = r.range(0, W), y = r.range(0, H * 0.7), s = r.range(0.4, 1.5);
        circle(ctx, x, y, s, rgba('#ffffff', r.range(0.15, 0.7) * (0.6 + 0.4 * Math.sin(t * 1.2 + i))));
      }
      const cols = [c1, c2, c3, c4, c1];
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if ('filter' in ctx) ctx.filter = 'blur(14px)';
      for (let k = 0; k < 6; k++) {
        const yBase = 96 + k * 28, amp = 46 + k * 10, ph = e.seed * 0.01 + k * 0.9 + t * 0.22;
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, rgba(cols[k % 5], 0));
        g.addColorStop(0.2, rgba(cols[k % 5], 0.7));
        g.addColorStop(0.52, rgba(cols[(k + 1) % 5], 0.75));
        g.addColorStop(0.82, rgba(cols[(k + 2) % 5], 0.55));
        g.addColorStop(1, rgba(cols[(k + 2) % 5], 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        for (let x = -30; x <= 690; x += 24) {
          const y = yBase + Math.sin(x * 0.008 + ph) * amp + Math.sin(x * 0.019 + ph * 1.8) * 18;
          if (x === -30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = 690; x >= -30; x -= 24) {
          const y = yBase + 64 + Math.sin(x * 0.007 + ph + 1.2) * amp * 0.8 + Math.sin(x * 0.016 + ph) * 14;
          ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // crisp filaments
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = rgba(k === 1 ? c4 : c1, 0.45); ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let x = -20; x <= 660; x += 18) {
          const y = 116 + k * 44 + Math.sin(x * 0.011 + k * 1.7 + t * 0.3) * 42;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      // horizon + reflection
      ctx.fillStyle = rgba('#000000', 0.42);
      ctx.beginPath(); ctx.moveTo(0, 330);
      for (let x = 0; x <= W; x += 28) ctx.lineTo(x, 318 + Math.sin(x * 0.013 + e.seed) * 12 + Math.abs(x - 320) * 0.03);
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      softBlob(ctx, 320, 372, 260, c1, 0.35, 'screen');
      text(ctx, 'Aurora', 40, 70, `italic 400 44px ${GEORGIA}`, rgba('#ffffff', 0.88));
      stamp(ctx, 'BOREAL / IRIDESCENT LIGHT', 602, 372, '#ffffff', 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      vignette(ctx, 0.3, '#000');

    } else if (v === 'mesh') {
      fillAll(ctx, bg);
      const items = [
        [150 + Math.sin(t * 0.3) * 28, 110 + Math.cos(t * 0.24) * 20, 255, c1, 0.95],
        [505 + Math.cos(t * 0.26) * 26, 130 + Math.sin(t * 0.31) * 18, 250, c2, 0.95],
        [400 + Math.sin(t * 0.2 + 1.2) * 34, 320 + Math.cos(t * 0.27) * 18, 255, c3, 0.85],
        [130 + Math.cos(t * 0.23 + 2) * 22, 350, 220, c4, 0.72],
        [590, 330, 180, c1, 0.5]
      ];
      items.forEach(([x, y, radius, col, al]) => softBlob(ctx, x, y, radius, col, al, 'screen'));
      // crisp contour accent
      ctx.save();
      ctx.strokeStyle = rgba('#ffffff', 0.16); ctx.lineWidth = 1;
      circle(ctx, 400 + Math.sin(t * 0.2 + 1.2) * 34, 320 + Math.cos(t * 0.27) * 18, 130 + Math.sin(t * 0.5) * 6, null, rgba('#ffffff', 0.16), 1);
      ctx.restore();
      text(ctx, 'Mesh', 44, 358, `600 44px ${SERIF}`, rgba('#ffffff', 0.9));
      stamp(ctx, 'MESH GRADIENT / 05 POINTS', 600, 46, '#ffffff', 8, 0.62, 'right');
      addGrain(ctx, e.seed, 0.3, 'overlay', 0);
      addGrain(ctx, e.seed + 3, 0.1, 'screen', 0);
      vignette(ctx, 0.42, '#03040a');

    } else if (v === 'duotone') {
      fillAll(ctx, bg);
      // diagonal split
      const flip = e.seed % 2 === 0;
      ctx.save();
      if (flip) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.fillStyle = c2; polygon(ctx, [[330, 0], [640, 0], [640, 400], [200, 400]]); ctx.fill();
      ctx.fillStyle = rgba(c4, 0.45); polygon(ctx, [[330, 0], [430, 0], [300, 400], [200, 400]]); ctx.fill();
      ctx.restore();
      // radial orb
      const ox = 404 + Math.sin(t * 0.35) * 8, oy = 188 + Math.cos(t * 0.3) * 6;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 16;
      circle(ctx, ox, oy, 108, rad(ctx, ox - 32, oy - 38, 4, 150, [[0, lighten(c4, 0.2)], [0.35, c1], [0.8, c2], [1, darken(c2, 0.3)]]), null);
      ctx.restore();
      ctx.strokeStyle = rgba(c4, 0.6); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(ox, oy, 126, -2.2 + t * 0.2, -0.6 + t * 0.2); ctx.stroke();
      // typography
      text(ctx, 'DUO', 36, 204, `900 138px ${BLACK}`, c1);
      text(ctx, 'TONE', 36, 316, `900 138px ${BLACK}`, c4);
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      text(ctx, 'TONE', 42, 322, `900 138px ${BLACK}`, rgba(c2, 0.75));
      ctx.restore();
      line(ctx, 40, 62, 290, 62, c4, 1.5);
      stamp(ctx, 'TWO INKS / ONE SIGNAL', 42, 52, c4, 8.5, 0.85);
      stamp(ctx, '02 — 2026', 602, 374, c4, 8.5, 0.7, 'right');
      addGrain(ctx, e.seed, 0.3, 'overlay', 0);
      addGrain(ctx, e.seed + 1, 0.12, 'screen', 0);
      vignette(ctx, 0.2, '#1e130c');
    }
  };

  /* ───────────────────────── 10 · DIGITAL ───────────────────────── */

  const BAYER8 = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
    12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
    15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21
  ].map((v) => (v + 0.5) / 64);

  function hash2(a, b, c) {
    let n = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  RENDERERS.digital = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'glitch') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, mix(bg, c1, 0.08)], [0.5, bg], [1, mix(bg, c2, 0.08)]]));
      // background shapes
      softBlob(ctx, 140, 340, 220, c1, 0.14, 'screen');
      softBlob(ctx, 520, 70, 220, c2, 0.16, 'screen');
      for (let i = 0; i < 6; i++) line(ctx, 0, 40 + i * 64, W, 40 + i * 64, rgba('#ffffff', 0.04), 1);
      // compose glitch layer on scratch
      const sc = getScratch(), sx = sc.getContext('2d');
      sx.setTransform(1, 0, 0, 1, 0, 0);
      sx.clearRect(0, 0, W, H);
      const words = ['SIGNAL', 'GLITCH', 'ERROR', 'NOISE', 'LOST'];
      const word = words[e.seed % words.length];
      sx.textAlign = 'center'; sx.textBaseline = 'middle';
      sx.font = `900 ${word.length > 5 ? 118 : 140}px ${BLACK}`;
      sx.fillStyle = c1; sx.fillText(word, 320 - 9, 198);
      sx.fillStyle = c2; sx.fillText(word, 320 + 9, 198);
      sx.fillStyle = c3; sx.fillText(word, 320, 198);
      // ghost offset outline
      sx.strokeStyle = rgba(c4, 0.85); sx.lineWidth = 2; sx.font = `700 14px ${MONO}`;
      sx.fillStyle = c4; sx.textAlign = 'left';
      sx.fillText('ERR//0x' + (e.seed % 65535).toString(16).toUpperCase().padStart(4, '0'), 32, 38);
      sx.textAlign = 'right'; sx.fillText('FRAME DROP — RESYNC', 608, 38);
      sx.fillStyle = c4; sx.fillRect(40, 322, 150, 22);
      sx.fillStyle = bg; sx.font = `800 12px ${MONO}`; sx.textAlign = 'left'; sx.fillText('SIGNAL LOST', 50, 337);
      // copy in glitched slices
      const frame = Math.floor(t * 9);
      let y = 0, i = 0;
      while (y < H) {
        const sh = 8 + Math.floor(hash2(i, frame, e.seed) * 26);
        const jump = hash2(i + 31, frame, e.seed);
        let dx = 0;
        if (jump > 0.66) dx = (hash2(i + 7, frame, e.seed) - 0.5) * 90;
        ctx.drawImage(sc, 0, y, W, sh, dx, y, W, sh);
        y += sh; i++;
      }
      // stray glitch bars
      for (let k = 0; k < 4; k++) {
        const by = hash2(k, frame, e.seed + 9) * H, bh = 2 + hash2(k + 3, frame, 1) * 6;
        ctx.fillStyle = rgba(k % 2 ? c1 : c2, 0.55);
        ctx.fillRect(hash2(k + 5, frame, 2) * 300, by, 80 + hash2(k, frame, 3) * 260, bh);
      }
      scanlines(ctx, 4, 0.28, '#000', t);
      ctx.strokeStyle = rgba(c4, 0.28); ctx.lineWidth = 1; ctx.strokeRect(14, 14, W - 28, H - 28);
      stamp(ctx, 'CHROMA / RGB SPLIT ±9PX', 32, 378, c3, 7.5, 0.72);
      stamp(ctx, 'H-SYNC 60HZ', 608, 378, c3, 7.5, 0.6, 'right');
      addGrain(ctx, e.seed, 0.26, 'overlay', t * 80);
      vignette(ctx, 0.48, '#000');

    } else if (v === 'crt') {
      fillAll(ctx, rad(ctx, 320, 200, 60, 430, [[0, mix(bg, c1, 0.24)], [0.6, bg], [1, '#010603']]));
      // big glow glyph
      softBlob(ctx, 470, 196, 150, c1, 0.22, 'screen');
      text(ctx, '>_', 470, 236, `700 132px ${MONO}`, rgba(c1, 0.28), { align: 'center' });
      // terminal window
      ctx.save();
      ctx.strokeStyle = rgba(c1, 0.55); ctx.lineWidth = 1.5;
      rr(ctx, 34, 46, 572, 308, 12); ctx.stroke();
      ctx.fillStyle = rgba(c1, 0.5); ctx.fillRect(34, 78, 572, 1);
      circle(ctx, 54, 62, 4, c1); circle(ctx, 70, 62, 4, rgba(c1, 0.5)); circle(ctx, 86, 62, 4, rgba(c3, 0.7));
      text(ctx, 'ATLAS://TERMINAL — tty01', 104, 67, `600 11px ${MONO}`, rgba(c1, 0.85), { ls: 1.2 });
      text(ctx, '80×24', 592, 67, `600 10px ${MONO}`, rgba(c1, 0.6), { align: 'right', ls: 1 });
      ctx.shadowColor = c1; ctx.shadowBlur = 8;
      const lines = [
        ['[ OK ] boot surface-engine.sys', c1, 0.95],
        ['[ OK ] phosphor driver P1 loaded', c1, 0.95],
        ['[ OK ] scanline buffer 640×400', c1, 0.95],
        ['> render --texture crt --seed ' + String(e.entry.id).padStart(3, '0'), c4, 0.95],
        ['  drawing raster .......... 100%', c2, 0.9],
        ['  applying curve + bloom .. 100%', c2, 0.9],
        ['> status', c4, 0.95],
        ['  SURFACE READY', c1, 1],
        ['  ████████████████░░░░  82%', c3, 0.95],
        ['> ', c1, 0.95]
      ];
      lines.forEach(([str, col, al], i) => {
        text(ctx, str, 54, 108 + i * 25, `600 14px ${MONO}`, rgba(col, al));
      });
      // blinking cursor
      if (Math.floor(t * 2.2) % 2 === 0) {
        ctx.fillStyle = c1; ctx.fillRect(82, 326, 9, 15);
      }
      ctx.restore();
      // chromatic edge + scanlines
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = rad(ctx, 320, 200, 150, 420, [[0, 'rgba(0,0,0,0)'], [0.8, rgba(c1, 0.05)], [1, rgba(c1, 0.22)]]);
      ctx.fillRect(0, 0, W, H); ctx.restore();
      scanlines(ctx, 4, 0.3, '#000', t);
      scanlines(ctx, 3, 0.05, c1, 0);
      addGrain(ctx, e.seed, 0.22, 'overlay', t * 30);
      vignette(ctx, 0.68, '#000');
      // screen edge
      ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, W - 14, H - 14);

    } else if (v === 'pixel') {
      const cols = 32, rows = 20, cw = W / cols, ch = H / rows;
      const horizon = 12 + (e.seed % 2);
      const sunX = 8 + (e.seed % 17), sunY = 3 + (e.seed % 4), sunR = 2.6 + (e.seed % 2) * 0.6;
      const ridge = [];
      for (let x = 0; x < cols; x++) ridge.push(horizon - 2 - Math.round(1.1 + 1.5 * Math.sin(x * 0.38 + (e.seed % 10)) + 1.1 * Math.sin(x * 0.86 + 1.7)));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          let col;
          if (y < horizon) {
            const band = y / horizon;
            // sunset sky: night indigo → violet → hot pink → tangerine at the horizon
            col = band < 0.48 ? mix(bg, c4, 0.5 + band * 0.55) : band < 0.82 ? mix(c4, c1, (band - 0.48) * 2.7) : mix(c1, c3, (band - 0.82) * 3.4);
            if (band < 0.42 && hash2(x, y, e.seed) > 0.9) col = mix(col, '#ffffff', 0.7);
            // sun disc only while above the ridge line
            if (y < ridge[x]) {
              const dx = (x + 0.5 - sunX) / (sunR * 1.75), dy = (y + 0.5 - sunY) / sunR;
              if (dx * dx + dy * dy < 1) col = (dx * dx + dy * dy > 0.72 && dy < 0) ? c1 : c3;
            }
            if (y >= ridge[x]) {
              // mountain silhouette, getting darker toward the shore
              col = mix(c4, darken(bg, 0.45), clamp((y - ridge[x] + 1) / Math.max(1, horizon - ridge[x]), 0, 1));
              if ((x + y) % 7 === 0 && y === ridge[x]) col = lighten(c4, 0.25);
            }
          } else {
            const gy = y - horizon;
            col = gy < 2 ? mix(c2, c1, 0.25) : mix(darken(c2, 0.28), darken(bg, 0.18), clamp(gy / 6.5, 0, 1));
            // shimmering water streaks
            if (gy >= 1 && gy % 2 === 0 && (x + gy) % 4 === 0) col = mix(col, c2, 0.55);
            // sun reflection column
            if (gy < 4 && Math.abs(x - sunX) <= 1 && (x + gy) % 2 === 0) col = mix(c3, c1, 0.35);
          }
          ctx.fillStyle = col;
          ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
        }
      }
      // tiny HUD text (pixel font-ish)
      ctx.fillStyle = rgba(bg, 0.85); ctx.fillRect(0, 0, W, 24); ctx.fillRect(0, H - 26, W, 26);
      text(ctx, '8-BIT / 32×20', 16, 16, `700 10px ${MONO}`, c3, { ls: 2 });
      text(ctx, 'PIXEL ART', 624, H - 10, `700 10px ${MONO}`, c3, { align: 'right', ls: 2 });
      ctx.strokeStyle = rgba('#ffffff', 0.1); ctx.lineWidth = 1; ctx.strokeRect(8, 8, W - 16, H - 16);
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.3, '#000');

    } else if (v === 'ascii') {
      fillAll(ctx, bg);
      // grid of characters
      const chars = ' .,:;-~=+*#%@';
      const cols = 86, rows = 27, ox = 28, oy = 24, cw = 6.95, ch = 12.6;
      const pRGB = paletteRGB([mix(bg, c4, 0.35), c1, c2, c3]);
      ctx.save();
      ctx.font = `600 11.5px ${MONO}`;
      ctx.textBaseline = 'top';
      for (let ry = 0; ry < rows; ry++) {
        let lineStr = '';
        for (let cx = 0; cx < cols; cx++) lineStr += ' ';
        for (let cx = 0; cx < cols; cx++) {
          const u = (cx - cols / 2) / (cols * 0.26), vv = (ry - rows / 2 + 1) / (rows * 0.3);
          const ang = Math.atan2(vv, u), d = Math.hypot(u, vv);
          const torus = Math.abs(d - 0.82) < 0.24 ? Math.pow(1 - Math.abs(d - 0.82) / 0.24, 0.65) : 0;
          const sphere = d < 0.56 ? Math.pow(1 - d / 0.56, 0.5) * 0.55 : 0;
          const ripple = Math.pow(0.5 + 0.5 * Math.sin(d * 9 - t * 1.8 + Math.sin(ang * 3 + t * 0.4) * 1.3), 3) * Math.max(0, 1 - d / 1.25) * 0.95;
          const val = clamp(Math.max(torus * (0.7 + 0.3 * Math.sin(ang * 5 + t * 0.7)), sphere) + ripple * 0.55, 0, 1);
          if (val < 0.07) continue;
          const ci = Math.min(chars.length - 1, Math.floor(val * chars.length));
          const col = rampRGB(pRGB, clamp(val * 0.95 + 0.05, 0, 1));
          ctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
          ctx.globalAlpha = 0.35 + val * 0.65;
          ctx.fillText(chars[ci], ox + cx * cw, oy + ry * ch);
        }
      }
      ctx.restore();
      // frame + labels
      line(ctx, 26, 34, 614, 34, rgba(c1, 0.3), 1);
      text(ctx, 'ATLAS // ASCII RENDER', 28, 26, `700 10px ${MONO}`, c4, { ls: 2 });
      text(ctx, 'FPS 60', 612, 26, `600 9px ${MONO}`, rgba(c1, 0.7), { align: 'right', ls: 1.5 });
      text(ctx, `> atlas --shader torus --seed ${String(e.entry.id).padStart(3, '0')}_`, 28, 380, `600 11px ${MONO}`, c1);
      if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = c1; ctx.fillRect(474, 370, 7, 12); }
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.4, '#000');

    } else if (v === 'dither') {
      const cols = 160, rows = 100;
      const pRGB = paletteRGB([darken(bg, 0.25), mix(bg, c1, 0.22), c3, c1, c2]);
      pixelField(ctx, cols, rows, (x, y, out) => {
        const nx = (x - 80) / 80, ny = (y - 50) / 50;
        const d = Math.hypot(nx, ny * 1.03);
        const blob = Math.pow(clamp(1 - d / 0.68, 0, 1), 0.7);
        const wave = 0.5 + 0.5 * Math.sin(nx * 5.5 - ny * 2.6 + t * 1.1);
        const band = (ny > 0.34 && ny < 0.4) ? 0.35 : 0;
        const v = clamp(blob * 1.05 + wave * 0.22 * (1 - clamp(d, 0, 1)) + band + (hash2(x, y, e.seed) - 0.5) * 0.05, 0, 1);
        const b = BAYER8[(y % 8) * 8 + (x % 8)];
        const q = Math.floor(clamp(v * 3.4 + b, 0, 3.999));
        putRGB(out, rampRGB(pRGB, clamp(q / 3, 0, 1)));
      }, false);
      // scanline-ish overlay + label
      for (let y = 0; y < H; y += 8) line(ctx, 0, y, W, y, rgba('#000000', 0.12), 1);
      ctx.fillStyle = rgba(bg, 0.88); ctx.fillRect(22, 22, 164, 28); ctx.fillRect(W - 172, H - 46, 150, 24);
      text(ctx, 'DITHER / 1-BIT', 34, 41, `700 11px ${MONO}`, c3, { ls: 2 });
      text(ctx, 'BAYER 8×8', W - 34, H - 30, `600 10px ${MONO}`, c3, { align: 'right', ls: 2 });
      ctx.strokeStyle = rgba(c3, 0.35); ctx.lineWidth = 1; ctx.strokeRect(14, 14, W - 28, H - 28);
      addGrain(ctx, e.seed, 0.14, 'overlay', 0);
      vignette(ctx, 0.36, '#000');

    } else if (v === 'lowpoly') {
      fillAll(ctx, lin(ctx, 0, 0, 0, H, [[0, darken(bg, 0.2)], [0.45, mix(bg, c3, 0.25)], [0.72, mix(c3, c1, 0.35)], [1, bg]]));
      softBlob(ctx, 470, 118, 150, c4, 0.8, 'screen');
      circle(ctx, 470, 118, 46, rgba(c4, 0.9), null);
      softBlob(ctx, 470, 118, 70, '#ffffff', 0.25, 'screen');
      // mesh
      const cols = 12, rows = 8;
      const pts = [];
      for (let j = 0; j <= rows; j++) {
        const row = [];
        for (let i = 0; i <= cols; i++) {
          const x = -30 + i * 62 + (j % 2 ? 14 : 0) + r.range(-10, 10);
          const baseY = 236 + j * 21;
          const n = fbm(i * 0.42 + 2, j * 0.5 + 4, e.seed, 3);
          const ridge = Math.sin(i * 0.55 + j * 0.7 + (e.seed % 7)) * 18;
          const y = baseY - n * 86 - ridge * (j < 5 ? 1 : 0.25) + r.range(-5, 5);
          row.push([x, y, n]);
        }
        pts.push(row);
      }
      const pRGB = paletteRGB([bg, c3, c2, c1, c4]);
      const tri = (a, b, c2p, shade, alpha = 1) => {
        const avg = (a[2] + b[2] + c2p[2]) / 3;
        const col = rampRGB(pRGB, clamp(0.16 + avg * 0.72, 0, 1));
        const k = 0.72 + shade * 0.42;
        ctx.fillStyle = `rgba(${clamp(col[0] * k, 0, 255) | 0},${clamp(col[1] * k, 0, 255) | 0},${clamp(col[2] * k, 0, 255) | 0},${alpha})`;
        polygon(ctx, [[a[0], a[1]], [b[0], b[1]], [c2p[0], c2p[1]]]); ctx.fill();
        ctx.strokeStyle = rgba('#ffffff', 0.1); ctx.lineWidth = 0.8; ctx.stroke();
      };
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = pts[j][i], b = pts[j][i + 1], c2p = pts[j + 1][i + 1], d = pts[j + 1][i];
          const sh1 = ((i + j + (e.seed % 5)) % 3 - 1) * 0.3;
          if ((i + j) % 2 === 0) { tri(a, b, c2p, sh1); tri(a, c2p, d, -sh1); }
          else { tri(a, b, d, sh1); tri(b, c2p, d, -sh1); }
        }
      }
      text(ctx, 'LOW POLY', 34, 52, `800 32px ${SANS}`, rgba('#ffffff', 0.92), { ls: 2 });
      stamp(ctx, 'FACET / TERRAIN ' + (100 + (e.seed % 900)), 604, 372, c4, 8, 0.7, 'right');
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.4, '#02040a');

    } else if (v === 'topo') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, mix(bg, c4, 0.24)], [0.55, bg], [1, darken(bg, 0.2)]]));
      // subtle grid
      for (let x = 40; x < W; x += 80) line(ctx, x, 0, x, H, rgba(c2, 0.06), 1);
      for (let y = 40; y < H; y += 80) line(ctx, 0, y, W, y, rgba(c2, 0.06), 1);
      const peaks = [[244, 208, 31, 0.8], [438, 166, 23, 0.7]];
      peaks.forEach(([px, py, r0, squash], pi) => {
        for (let k = 11; k >= 1; k--) {
          const baseR = r0 * k * 1.15;
          const idx = k % 4 === 0;
          ctx.strokeStyle = rgba(idx ? c1 : c2, idx ? 0.65 : 0.34);
          ctx.lineWidth = idx ? 1.8 : 1;
          ctx.beginPath();
          for (let s = 0; s <= 90; s++) {
            const a = (s / 90) * TAU;
            const wob = 1 + 0.15 * Math.sin(a * 3 + e.seed * 0.02 + pi * 2) + 0.09 * Math.sin(a * 5 + 1.4 + t * 0.15 + pi) + 0.05 * Math.sin(a * 8 + k * 0.3);
            const rr2 = baseR * wob;
            const x = px + Math.cos(a) * rr2;
            const y = py + Math.sin(a) * rr2 * squash;
            if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath(); ctx.stroke();
        }
        // peak marker
        polygon(ctx, [[px, py - 7], [px + 7, py + 5], [px - 7, py + 5]]); ctx.fillStyle = pi === 0 ? c3 : c1; ctx.fill();
      });
      // trail
      ctx.save();
      ctx.strokeStyle = rgba(c3, 0.85); ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(70, 328); ctx.bezierCurveTo(150, 300, 170, 238, 244, 208); ctx.bezierCurveTo(310, 182, 360, 160, 438, 166); ctx.stroke();
      ctx.restore();
      circle(ctx, 438, 166, 12 + Math.sin(t * 2) * 3, null, rgba(c1, 0.5), 1.5);
      // elevation labels
      text(ctx, '1428', 254, 216, `700 11px ${MONO}`, c1, { ls: 1 });
      text(ctx, '0961', 450, 172, `700 11px ${MONO}`, c1, { ls: 1 });
      text(ctx, 'TOPO', 34, 58, `800 36px ${SANS}`, c3, { ls: 3 });
      stamp(ctx, 'CONTOUR SURVEY / 20M', 34, 76, c3, 8, 0.6);
      stamp(ctx, 'N 37°46′ / E 122°25′', 606, 374, c3, 8, 0.6, 'right');
      regMark(ctx, 596, 46, rgba(c3, 0.5), 8);
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.4, '#000');
    }
  };

  /* ───────────────────────── 11 · TECH / SPATIAL ───────────────────────── */

  RENDERERS.tech = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'blueprint') {
      fillAll(ctx, bg);
      softBlob(ctx, 120, 80, 260, c2, 0.25, 'screen');
      softBlob(ctx, 560, 340, 280, '#000000', 0.35);
      for (let x = 0; x <= W; x += 10) line(ctx, x, 0, x, H, rgba(c1, x % 50 === 0 ? 0.16 : 0.055), 1);
      for (let y = 0; y <= H; y += 10) line(ctx, 0, y, W, y, rgba(c1, y % 50 === 0 ? 0.16 : 0.055), 1);
      const bm = (e.seed >>> 6) % 3;
      const lineC = rgba(c1, 0.85), dimC = rgba(c2, 0.85);
      const titleBlock = (label, rev, ox = 496, oy = 334) => {
        ctx.fillStyle = rgba(bg, 0.86); ctx.fillRect(ox, oy, 116, 42);
        ctx.strokeStyle = rgba(c1, 0.65); ctx.lineWidth = 1.2; ctx.strokeRect(ox, oy, 116, 42);
        line(ctx, ox, oy + 14, ox + 116, oy + 14, rgba(c1, 0.4), 1);
        text(ctx, label, ox + 6, oy + 11, `700 7.5px ${MONO}`, c2);
        text(ctx, 'SCALE 1:50', ox + 6, oy + 26, `600 7px ${MONO}`, c2, { alpha: 0.8 });
        text(ctx, rev, ox + 110, oy + 26, `600 7px ${MONO}`, c2, { alpha: 0.8, align: 'right' });
        text(ctx, 'DRAWN BY: TA', ox + 6, oy + 36, `600 6px ${MONO}`, c2, { alpha: 0.6 });
      };
      const dimH = (x0, x1, y, label) => {
        line(ctx, x0, y, x1, y, dimC, 1);
        line(ctx, x0, y - 7, x0, y + 7, dimC, 1); line(ctx, x1, y - 7, x1, y + 7, dimC, 1);
        line(ctx, x0, y, x0 + 6, y - 3, dimC, 1); line(ctx, x1, y, x1 - 6, y - 3, dimC, 1);
        text(ctx, label, (x0 + x1) / 2, y + 16, `600 10px ${MONO}`, c2, { align: 'center', ls: 1.5 });
      };
      const dimV = (x, y0, y1, label) => {
        line(ctx, x, y0, x, y1, dimC, 1);
        line(ctx, x - 7, y0, x + 7, y0, dimC, 1); line(ctx, x - 7, y1, x + 7, y1, dimC, 1);
        ctx.save(); ctx.translate(x + 16, (y0 + y1) / 2); ctx.rotate(Math.PI / 2); text(ctx, label, 0, 0, `600 10px ${MONO}`, c2, { align: 'center', ls: 1.5 }); ctx.restore();
      };

      if (bm === 0) {
        // Layout A — floor plan
        ctx.save();
        ctx.strokeStyle = lineC; ctx.lineWidth = 1.5;
        ctx.strokeRect(150, 102, 340, 196);
        ctx.strokeRect(162, 114, 316, 172);
        ctx.beginPath();
        ctx.moveTo(280, 102); ctx.lineTo(280, 206); ctx.moveTo(392, 106); ctx.lineTo(392, 298);
        ctx.moveTo(280, 206); ctx.lineTo(490, 206); ctx.moveTo(344, 206); ctx.lineTo(344, 286);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(280, 206, 42, -Math.PI / 2, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(280, 206); ctx.lineTo(280, 164); ctx.stroke();
        ctx.beginPath(); ctx.arc(436, 156, 32, 0, TAU); ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(436, 102); ctx.lineTo(436, 210); ctx.moveTo(380, 156); ctx.lineTo(492, 156); ctx.stroke();
        ctx.setLineDash([]);
        dimH(150, 490, 330, '12 400');
        dimV(520, 102, 298, '6 800');
        hatch(ctx, 392, 246, 48, 44, rgba(c2, 0.4), 6, 45);
        ctx.strokeStyle = rgba(c1, 0.6); ctx.strokeRect(392, 246, 48, 44);
        const b = 14;
        [[150, 102, 1, 1], [490, 102, -1, 1], [150, 298, 1, -1], [490, 298, -1, -1]].forEach(([x, y, sx, sy]) => {
          ctx.beginPath(); ctx.moveTo(x + sx * b, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * b); ctx.stroke();
        });
        line(ctx, 562, 76, 562, 44, rgba(c2, 0.85), 1.4);
        polygon(ctx, [[562, 38], [556, 50], [568, 50]]); ctx.fillStyle = c2; ctx.fill();
        text(ctx, 'N', 562, 70, `700 10px ${MONO}`, c2, { align: 'center' });
        ctx.restore();
        const bx = 150 + mod(t * 90, 340), by = 102 + mod(t * 55, 196);
        circle(ctx, bx, by, 4, c3, rgba(c3, 0.4), 7);
        titleBlock('ATLAS / PLAN A-104', 'REV. 03');
      } else if (bm === 1) {
        // Layout B — elevation / façade
        ctx.save();
        ctx.strokeStyle = lineC; ctx.lineWidth = 1.6;
        ctx.strokeRect(224, 126, 170, 186);
        ctx.strokeRect(128, 216, 96, 96);
        ctx.strokeRect(394, 90, 88, 222);
        ctx.strokeRect(212, 116, 194, 10);
        ctx.strokeRect(384, 80, 108, 10);
        line(ctx, 64, 312, 600, 312, rgba(c1, 0.9), 2);
        hatch(ctx, 64, 312, 536, 12, rgba(c2, 0.35), 8, 45);
        // windows
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
          ctx.strokeStyle = rgba(c1, 0.62); ctx.lineWidth = 1.1;
          ctx.strokeRect(246 + c * 38, 142 + r * 38, 22, 24);
        }
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) ctx.strokeRect(148 + c * 38, 236 + r * 34, 22, 22);
        for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) ctx.strokeRect(410 + c * 34, 106 + r * 38, 20, 24);
        // door
        ctx.strokeStyle = rgba(c1, 0.75); ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(296, 312, 28, Math.PI, 0); ctx.stroke();
        line(ctx, 296, 312, 296, 284, rgba(c1, 0.75), 1.2);
        // antenna
        line(ctx, 438, 80, 438, 40, rgba(c1, 0.8), 1.4);
        circle(ctx, 438, 38, 4, c3, rgba(c3, 0.4), 7);
        line(ctx, 424, 54, 438, 44, rgba(c1, 0.6), 1.1); line(ctx, 452, 54, 438, 44, rgba(c1, 0.6), 1.1);
        dimV(92, 126, 312, '9 600');
        dimH(128, 482, 342, '18 200');
        // sun path
        ctx.strokeStyle = rgba(c2, 0.7); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(538, 132, 40, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
        ctx.setLineDash([3, 4]); line(ctx, 498, 132, 578, 132, rgba(c2, 0.55), 1); ctx.setLineDash([]);
        circle(ctx, 560, 40, 9, null, rgba(c3, 0.85), 1.6);
        ctx.fillStyle = rgba(c3, 0.85); circle(ctx, 560, 40, 3, c3);
        const bx = 224 + mod(t * 70, 170), by = 312 - mod(t * 46, 186);
        circle(ctx, bx, by, 4, c3, rgba(c3, 0.4), 7);
        ctx.restore();
        titleBlock('ATLAS / ELEV. A-201', 'REV. 02');
      } else {
        // Layout C — mechanical detail
        const cx = 286, cy = 196;
        ctx.save();
        ctx.strokeStyle = lineC; ctx.lineWidth = 1.8;
        [36, 58, 92, 120].forEach((rad2) => { ctx.beginPath(); ctx.arc(cx, cy, rad2, 0, TAU); ctx.stroke(); });
        ctx.lineWidth = 1;
        ctx.setLineDash([10, 5, 2, 5]);
        ctx.beginPath(); ctx.moveTo(40, cy); ctx.lineTo(620, cy); ctx.moveTo(cx, 36); ctx.lineTo(cx, 360); ctx.stroke();
        ctx.setLineDash([]);
        // bolts
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.26;
          const bx = cx + Math.cos(a) * 105, by = cy + Math.sin(a) * 105;
          circle(ctx, bx, by, 13, rgba(bg, 0.9), lineC, 1.5);
          circle(ctx, bx, by, 6, null, rgba(c1, 0.7), 1.2);
          line(ctx, bx - 15, by, bx + 15, by, rgba(c1, 0.3), 1); line(ctx, bx, by - 15, bx, by + 15, rgba(c1, 0.3), 1);
        }
        // keyway
        ctx.beginPath(); ctx.rect(cx - 8, cy - 78, 16, 18); ctx.strokeStyle = rgba(c1, 0.75); ctx.stroke();
        // leader callouts
        ctx.strokeStyle = rgba(c2, 0.8); ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(cx + 85, cy - 85); ctx.lineTo(430, 86); ctx.lineTo(516, 86); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 101, cy + 30); ctx.lineTo(452, 250); ctx.lineTo(520, 250); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - 26, cy - 34); ctx.lineTo(110, 92); ctx.lineTo(52, 92); ctx.stroke();
        polygon(ctx, [[cx + 85, cy - 85], [cx + 76, cy - 82], [cx + 82, cy - 76]]); ctx.fillStyle = c2; ctx.fill();
        text(ctx, 'Ø 240 OUTER', 440, 82, `600 9px ${MONO}`, c2, { ls: 1.2 });
        text(ctx, '6× M12 BOLTS', 458, 246, `600 9px ${MONO}`, c2, { ls: 1.2 });
        text(ctx, 'BORE Ø 72 H7', 56, 88, `600 9px ${MONO}`, c2, { ls: 1.2 });
        // section wedge
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, 92, -0.55, 0.18); ctx.arc(cx, cy, 58, 0.18, -0.55, true); ctx.closePath();
        ctx.fillStyle = rgba(c2, 0.25); ctx.fill();
        ctx.strokeStyle = rgba(c2, 0.65); ctx.lineWidth = 1.2; ctx.stroke();
        ctx.restore();
        dimH(cx - 120, cx + 120, 344, 'Ø 240 ±0.02');
        circle(ctx, 520, 316, 34, null, rgba(c1, 0.55), 1.2);
        text(ctx, 'DETAIL', 520, 312, `700 8px ${MONO}`, c1, { align: 'center', ls: 1.5 });
        text(ctx, 'B / 1:2', 520, 324, `600 8px ${MONO}`, c2, { align: 'center', ls: 1 });
        const sx = cx + Math.cos(t * 0.7) * 132, sy = cy + Math.sin(t * 0.7) * 132;
        circle(ctx, sx, sy, 4, c3, rgba(c3, 0.4), 7);
        ctx.restore();
        titleBlock('ATLAS / DETAIL B-03', 'REV. 05');
      }
      stamp(ctx, 'BLUEPRINT / TECHNICAL GRID', 34, 34, c1, 8.5, 0.7);
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      vignette(ctx, 0.46, '#00142a');

    } else if (v === 'isometric') {
      fillAll(ctx, rad(ctx, 320, 240, 30, 420, [[0, mix(bg, c2, 0.22)], [0.55, bg], [1, '#04060a']]));
      softBlob(ctx, 500, 110, 220, c2, 0.18, 'screen');
      const ox = 320, oy = 286, tw = 46, th = 23, uh = 30;
      const iso = (gx, gy, gz = 0) => [ox + (gx - gy) * tw, oy + (gx + gy) * th - gz * uh];
      // floor grid
      ctx.save();
      for (let i = -9; i <= 9; i++) {
        let p1 = iso(i, -9), p2 = iso(i, 9);
        ctx.strokeStyle = rgba(c2, 0.11); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
        p1 = iso(-9, i); p2 = iso(9, i);
        ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      }
      ctx.restore();
      // blocks
      const cols = [c3, c2, c4, c1, c3, c2];
      const blocks = [
        [-3, -2, 2, 2, 3, 0], [-1, -2, 1, 2, 1, 1], [0, -2, 2, 1, 4, 3], [0, -1, 2, 1, 2, 2],
        [2, -2, 1, 2, 2, 1], [-3, 0, 2, 1, 1, 4], [-1, 0, 1, 1, 2, 0], [2, 0, 1, 1, 3, 5], [3, -1, 1, 1, 1, 4],
        [-1, 1, 2, 1, 1, 2], [1, 1, 1, 1, 2, 3]
      ];
      const encode = (col, k) => {
        const cc = hexRGB(col);
        return `rgb(${clamp(cc[0] * k, 0, 255) | 0},${clamp(cc[1] * k, 0, 255) | 0},${clamp(cc[2] * k, 0, 255) | 0})`;
      };
      // cluster shadow
      const shp = iso(-3, -2, 0);
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = rgba('#000000', 0.35);
      ctx.beginPath(); ctx.ellipse(ox + 8, oy + 26, 190, 72, 0, 0, TAU); ctx.fill(); ctx.restore();
      blocks.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
      blocks.forEach(([x, y, w, d, h, ci], bi) => {
        const col = cols[ci % cols.length];
        const tl = iso(x, y + d, h), tr = iso(x + w, y + d, h), br = iso(x + w, y, h), bl = iso(x, y, h);
        const bbl = iso(x, y, 0), bbr = iso(x + w, y, 0), btr = iso(x + w, y + d, 0), btl = iso(x, y + d, 0);
        // left face (x, y+d -> x+w,y+d)
        polygon(ctx, [tl, tr, btr, btl]); ctx.fillStyle = encode(col, 0.72); ctx.fill();
        // right face
        polygon(ctx, [tr, br, bbr, btr]); ctx.fillStyle = encode(col, 0.46); ctx.fill();
        // top face
        polygon(ctx, [bl, br, tr, tl]); ctx.fillStyle = encode(col, 1.06); ctx.fill();
        // highlight edges
        ctx.strokeStyle = rgba('#ffffff', 0.32); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(bl[0], bl[1]); ctx.lineTo(tl[0], tl[1]); ctx.lineTo(tr[0], tr[1]); ctx.stroke();
        ctx.strokeStyle = rgba('#000000', 0.18); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(tr[0], tr[1]); ctx.lineTo(br[0], br[1]); ctx.lineTo(bbr[0], bbr[1]); ctx.stroke();
        // window slit on tall blocks
        if (h >= 3 && (bi % 2 === 0)) {
          const mid = iso(x + w * 0.5, y + d, h * 0.62);
          ctx.fillStyle = rgba(c4, 0.85);
          ctx.beginPath(); ctx.ellipse(mid[0] - 12, mid[1] + 8, 10, 4, 0, 0, TAU); ctx.fill();
        }
      });
      // floating cube
      const fy = 96 + Math.sin(t * 1.1 + 1) * 8;
      const f = [iso(2.5, -3.5, 5.2), 30];
      const fpt = (dx, dy, dz) => [f[0][0] + (dx - dy) * 15, fy + (dx + dy) * 7.5 - dz * 17];
      const ftl = fpt(0, 0, 1), ftr = fpt(1, 0, 1), fbl = fpt(0, 1, 1), fbr = fpt(1, 1, 1);
      const fb1 = fpt(1, 0, 0), fb2 = fpt(1, 1, 0), fb3 = fpt(0, 1, 0);
      polygon(ctx, [ftl, fbl, fb3, fpt(0, 0, 0)]); ctx.fillStyle = c1; ctx.fill();
      polygon(ctx, [fbl, fbr, fb2, fb3]); ctx.fillStyle = darken(c1, 0.32); ctx.fill();
      polygon(ctx, [ftl, ftr, fbr, fbl]); ctx.fillStyle = lighten(c1, 0.25); ctx.fill();
      ctx.strokeStyle = rgba(c1, 0.4); ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.ellipse(f[0][0], fy + 22, 32, 11, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      text(ctx, 'ISO', 34, 58, `800 36px ${SANS}`, c4, { ls: 4 });
      stamp(ctx, '30° GRID / MODULAR SPACE', 34, 76, c4, 8, 0.6);
      stamp(ctx, 'X' + (e.seed % 90 + 10) + ' / Y' + (e.seed % 70 + 20) + ' / Z03', 606, 374, c4, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      vignette(ctx, 0.46, '#000');
    }
  };

  /* ───────────────────────── 12 · PATTERN ───────────────────────── */

  RENDERERS.pattern = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'moire') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 200, 320, c1, 0.08, 'screen');
      const dx = Math.sin(t * 0.28) * 22;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rings = (cx, cy, col, maxR, step, alpha, lw) => {
        ctx.strokeStyle = rgba(col, alpha); ctx.lineWidth = lw;
        for (let rad2 = 6; rad2 < maxR; rad2 += step) {
          ctx.beginPath(); ctx.arc(cx, cy, rad2, 0, TAU); ctx.stroke();
        }
      };
      rings(266 + dx, 200 + Math.sin(t * 0.2) * 8, c1, 420, 8, 0.62, 1.5);
      rings(372 - dx, 200 - Math.sin(t * 0.2) * 8, c2, 400, 8, 0.58, 1.5);
      rings(320, 200 + Math.cos(t * 0.23) * 18, c3, 380, 11, 0.26, 1.2);
      ctx.restore();
      softBlob(ctx, 320, 200, 150, c1, 0.1, 'screen');
      circle(ctx, 320, 200, 6, c4, null);
      ctx.fillStyle = rgba(bg, 0.82); ctx.fillRect(24, 24, 176, 30); ctx.fillRect(W - 172, H - 46, 148, 24);
      text(ctx, 'MOIRÉ / INTERFERENCE', 36, 43, `700 10px ${MONO}`, c4, { ls: 1.6 });
      text(ctx, 'PHASE 0' + (1 + (e.seed % 8)), W - 36, H - 30, `600 9px ${MONO}`, c1, { align: 'right', ls: 2 });
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.5, '#000');

    } else if (v === 'tile') {
      fillAll(ctx, bg);
      const bigTiles = e.seed % 3 === 0;
      const cols = bigTiles ? 3 : 4, rows = bigTiles ? 2 : 3, tw = W / cols, th = H / rows + 0.5;
      const pal = [c1, c2, c3, c4];
      const motif = (kind, cx, cy, s) => {
        ctx.save(); ctx.translate(cx, cy);
        if (kind === 0) {
          // fan / quarter circles
          ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(-s, s); ctx.arc(-s, s, s * 2, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = c3; ctx.beginPath(); ctx.moveTo(-s, s); ctx.arc(-s, s, s * 1.3, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-s, s); ctx.arc(-s, s, s * 0.62, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
          circle(ctx, s * 0.72, -s * 0.55, s * 0.26, c2);
          circle(ctx, s * 0.72, -s * 0.55, s * 0.1, bg);
        } else if (kind === 1) {
          // 8-point star from two squares
          for (let k = 0; k < 2; k++) {
            ctx.save(); ctx.rotate(k * Math.PI / 4 + Math.PI / 8);
            ctx.fillStyle = k ? c2 : c1; ctx.fillRect(-s * 0.62, -s * 0.62, s * 1.24, s * 1.24); ctx.restore();
          }
          ctx.fillStyle = c4; circle(ctx, 0, 0, s * 0.34, c4);
          ctx.fillStyle = c2; circle(ctx, 0, 0, s * 0.16, c2);
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => circle(ctx, dx * s * 0.78, dy * s * 0.72, s * 0.1, c3));
        } else if (kind === 2) {
          // concentric arcs
          for (let k = 0; k < 5; k++) {
            ctx.strokeStyle = pal[k % 4]; ctx.lineWidth = s * 0.17;
            ctx.beginPath(); ctx.arc(0, s * 0.6, s * (1.35 - k * 0.25), Math.PI, 0); ctx.stroke();
          }
          circle(ctx, 0, -s * 0.7, s * 0.2, c2);
        } else if (kind === 3) {
          // diamond checker
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
            ctx.save(); ctx.translate(i * s * 0.56, j * s * 0.56); ctx.rotate(Math.PI / 4);
            ctx.fillStyle = (i + j) % 2 === 0 ? c1 : c3;
            ctx.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6);
            ctx.restore();
          }
          circle(ctx, 0, 0, s * 0.16, c2);
        } else if (kind === 4) {
          // leaf sprig
          ctx.strokeStyle = c1; ctx.lineWidth = s * 0.08; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(0, s * 1.05); ctx.lineTo(0, -s * 0.9); ctx.stroke();
          for (let k = 0; k < 4; k++) {
            const yy = s * 0.7 - k * s * 0.44, side = k % 2 ? 1 : -1;
            ctx.fillStyle = k % 2 ? c2 : c3;
            ctx.beginPath(); ctx.ellipse(side * s * 0.34, yy, s * 0.4, s * 0.17, side * 0.7, 0, TAU); ctx.fill();
          }
          circle(ctx, 0, -s * 0.98, s * 0.16, c4);
        } else {
          // crosses & dots
          ctx.strokeStyle = c1; ctx.lineWidth = s * 0.13; ctx.lineCap = 'round';
          for (const [dx, dy] of [[-0.52, -0.42], [0.5, 0.46]]) {
            ctx.beginPath(); ctx.moveTo(dx * s - s * 0.22, dy * s); ctx.lineTo(dx * s + s * 0.22, dy * s);
            ctx.moveTo(dx * s, dy * s - s * 0.22); ctx.lineTo(dx * s, dy * s + s * 0.22); ctx.stroke();
          }
          ctx.strokeStyle = c2; ctx.lineWidth = s * 0.09;
          ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, TAU); ctx.stroke();
          circle(ctx, 0, 0, s * 0.13, c4);
          circle(ctx, -s * 0.56, s * 0.52, s * 0.1, c3);
          circle(ctx, s * 0.6, -s * 0.5, s * 0.1, c3);
        }
        ctx.restore();
      };
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x0 = col * tw, y0 = row * th;
          ctx.save();
          ctx.beginPath(); ctx.rect(x0, y0, tw, th); ctx.clip();
          ctx.translate(x0 + tw / 2, y0 + th / 2);
          ctx.rotate(((row * cols + col + e.seed) % 3 - 1) * 0.02);
          ctx.fillStyle = rgba(c1, 0.06); ctx.fillRect(-tw / 2, -th / 2, tw, th);
          motif((row * cols + col + e.seed) % 6, 0, 0, Math.min(tw, th) * 0.28);
          // hand-painted irregularities
          ctx.fillStyle = rgba(c1, 0.08); ctx.fillRect(-tw / 2, -th / 2, tw, th);
          ctx.restore();
          ctx.strokeStyle = rgba(bg, 0.85); ctx.lineWidth = 4; ctx.strokeRect(x0, y0, tw, th);
          ctx.strokeStyle = rgba(c1, 0.35); ctx.lineWidth = 1; ctx.strokeRect(x0 + 3, y0 + 3, tw - 6, th - 6);
        }
      }
      // label strip
      ctx.fillStyle = rgba(bg, 0.92); ctx.fillRect(20, 20, 184, 30);
      text(ctx, `TILE STUDY / 0${cols}×0${rows}`, 32, 39, `700 10px ${MONO}`, c1, { ls: 1.8 });
      addGrain(ctx, e.seed, 0.26, 'overlay', 0);
      addGrain(ctx, e.seed + 2, 0.12, 'multiply', 0);
      vignette(ctx, 0.26, '#33291b');

    } else if (v === 'dots') {
      fillAll(ctx, rad(ctx, 320, 200, 20, 400, [[0, mix(bg, c1, 0.12)], [0.6, bg], [1, '#050607']]));
      const cols = 33, rows = 20, gap = 18.4, ox = (W - (cols - 1) * gap) / 2, oy = (H - (rows - 1) * gap) / 2 + 4;
      const pRGB = paletteRGB([c4, c1, c2]);
      for (let ry = 0; ry < rows; ry++) {
        for (let cx = 0; cx < cols; cx++) {
          const x = ox + cx * gap, y = oy + ry * gap;
          const u = (cx - cols / 2) / (cols / 2), vv = (ry - rows / 2) / (rows / 2);
          const d = Math.hypot(u * 0.86, vv * 1.2);
          const blob = Math.pow(clamp(1 - d / 0.78, 0, 1), 0.7);
          const wave = 0.5 + 0.5 * Math.sin(u * 5 + vv * 3.4 - t * 1.8);
          const val = clamp(blob * (0.55 + 0.45 * wave) + 0.08, 0, 1);
          const rad2 = 1.1 + val * 5.6;
          const col = rampRGB(pRGB, clamp(val * 0.95 + 0.03, 0, 1));
          const rgbStr = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
          ctx.fillStyle = rgba('#ffffff', 0.05 + val * 0.06);
          ctx.beginPath(); ctx.arc(x, y, rad2 + 4.5, 0, TAU); ctx.fill();
          ctx.fillStyle = val < 0.16 ? rgba(c2, 0.22) : rgbStr;
          ctx.beginPath(); ctx.arc(x, y, rad2, 0, TAU); ctx.fill();
        }
      }
      text(ctx, 'DOT MATRIX', 26, 34, `700 10px ${MONO}`, c4, { ls: 2.4 });
      text(ctx, '33 × 20 / LED', W - 26, H - 20, `600 9px ${MONO}`, rgba(c1, 0.75), { align: 'right', ls: 2 });
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      vignette(ctx, 0.48, '#000');

    } else if (v === 'botanical') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, mix(bg, c1, 0.1)], [1, darken(bg, 0.25)]]));
      softBlob(ctx, 500, 84, 190, c3, 0.85, 'screen');
      softBlob(ctx, 120, 320, 240, c4, 0.25, 'screen');
      circle(ctx, 490, 92, 66, c3, null);
      softBlob(ctx, 490, 92, 110, c3, 0.4, 'screen');
      const vr = new RNG(e.seed ^ 0xbe);
      // vines
      for (let s = 0; s < 5; s++) {
        const bx = 66 + s * 136 + vr.range(-16, 16);
        const topX = bx + vr.range(-56, 56), topY = vr.range(40, 110);
        const cx1 = bx + vr.range(-60, 60), cy1 = 200;
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const tt = i / 10;
          const x = (1 - tt) * (1 - tt) * bx + 2 * (1 - tt) * tt * cx1 + tt * tt * topX;
          const y = (1 - tt) * (1 - tt) * 420 + 2 * (1 - tt) * tt * cy1 + tt * tt * topY;
          pts.push([x, y]);
        }
        ctx.strokeStyle = rgba(c2, 0.8); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
        for (let i = 1; i < pts.length; i++) {
          const [x, y] = pts[i], [px, py] = pts[i - 1];
          const ang = Math.atan2(y - py, x - px);
          const side = (i + s) % 2 ? 1 : -1;
          const size = 24 - i * 1.1 + vr.range(-3, 3);
          const lx = x + Math.cos(ang + (side * Math.PI) / 2.2) * size * 0.8;
          const ly = y + Math.sin(ang + (side * Math.PI) / 2.2) * size * 0.8;
          const col = vr.pick([c2, lighten(c3, 0.15), c4, c2]);
          ctx.save(); ctx.translate(lx, ly); ctx.rotate(ang + side * 0.85 + Math.sin(t * 0.8 + s + i) * 0.03);
          ctx.fillStyle = rgba(col, 0.9);
          ctx.beginPath(); ctx.ellipse(0, 0, size, size * 0.44, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = rgba(bg, 0.55); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-size * 0.8, 0); ctx.lineTo(size * 0.8, 0); ctx.stroke();
          ctx.strokeStyle = rgba(c2, 0.4); ctx.lineWidth = 0.8;
          for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * size * 0.26, 0); ctx.lineTo(k * size * 0.2, size * 0.3); ctx.stroke(); }
          ctx.restore();
        }
        // berries
        for (let k = 0; k < 3; k++) {
          const [x, y] = pts[3 + k * 2];
          circle(ctx, x + vr.range(-26, 26), y + vr.range(-16, 16), vr.range(3, 5.5), vr.pick([c1, c4]), null);
        }
      }
      // big flower
      ctx.save(); ctx.translate(110, 112);
      for (let i = 0; i < 8; i++) {
        ctx.save(); ctx.rotate((i / 8) * TAU + Math.sin(t * 0.5) * 0.04);
        ctx.fillStyle = rgba(c2, 0.9);
        ctx.beginPath(); ctx.ellipse(0, -31, 13, 25, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      circle(ctx, 0, 0, 15, c3, null);
      circle(ctx, 0, 0, 7, c1, null);
      ctx.restore();
      // frame + labels
      ctx.strokeStyle = rgba(c2, 0.42); ctx.lineWidth = 1; ctx.strokeRect(16, 16, W - 32, H - 32);
      ctx.fillStyle = rgba(bg, 0.78); ctx.fillRect(30, 340, 182, 30);
      text(ctx, 'BOTANICAL / FLORA 09', 42, 359, `700 10px ${MONO}`, c2, { ls: 1.6 });
      addGrain(ctx, e.seed, 0.28, 'overlay', 0);
      addGrain(ctx, e.seed + 1, 0.1, 'multiply', 0);
      vignette(ctx, 0.42, '#03110b');
    }
  };

  /* ───────────────────────── 13 · TYPE ───────────────────────── */

  RENDERERS.type = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'editorial') {
      fillAll(ctx, bg);
      softBlob(ctx, 480, 90, 300, '#ffffff', 0.4);
      const em = (e.seed >>> 4) % 3;
      const word = r.pick(['Aura', 'Vogue', 'Still', 'Mora', 'Étude', 'Forma', 'Lumen', 'Serein']);
      if (em === 0) {
        // Layout A — left-aligned cover
        line(ctx, 44, 54, 596, 54, c1, 1.2);
        line(ctx, 44, 348, 596, 348, c1, 1.2);
        stamp(ctx, 'INDEPENDENT JOURNAL — ISSUE 04', 44, 78, c1, 8, 0.65);
        stamp(ctx, 'MMXXVI', 596, 78, c1, 8, 0.65, 'right');
        ctx.save();
        ctx.font = `italic 400 154px ${SERIF}`;
        ctx.fillStyle = c1; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word, 36, 290, 520);
        ctx.restore();
        line(ctx, 44, 100, 150, 100, c2, 2.5);
        text(ctx, 'No.4', 44, 132, `italic 400 28px ${GEORGIA}`, c2);
        line(ctx, 470, 100, 470, 330, rgba(c1, 0.3), 1);
        text(ctx, 'On texture,', 490, 122, `italic 400 17px ${GEORGIA}`, c1);
        text(ctx, 'type & time.', 490, 143, `italic 400 17px ${GEORGIA}`, c1);
        for (let i = 0; i < 7; i++) line(ctx, 490, 164 + i * 11, 592 - (i === 6 ? 36 : r.range(0, 22)), 164 + i * 11, rgba(c1, 0.3), 1.4);
        circle(ctx, 538, 286, 34, c2, null);
        circle(ctx, 538, 286, 44, null, rgba(c1, 0.5), 1);
        text(ctx, 'p. 047', 490, 334, `600 9px ${MONO}`, rgba(c1, 0.65), { ls: 1.6 });
        stamp(ctx, 'SERIF / HIGH CONTRAST / 9 COL', 44, 370, c1, 8, 0.55);
        stamp(ctx, 'ATLAS PRESS', 596, 370, c1, 8, 0.55, 'right');
      } else if (em === 1) {
        // Layout B — centred masthead spread
        line(ctx, 44, 54, 596, 54, c1, 1.2);
        line(ctx, 44, 348, 596, 348, c1, 1.2);
        stamp(ctx, 'ATLAS QUARTERLY — VOL. 04', 44, 78, c1, 8, 0.65);
        stamp(ctx, 'MMXXVI', 596, 78, c1, 8, 0.65, 'right');
        ctx.save();
        ctx.font = `italic 400 150px ${SERIF}`;
        ctx.fillStyle = c1; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word, 320, 230, 520);
        ctx.restore();
        line(ctx, 84, 252, 556, 252, c1, 1);
        line(ctx, 278, 252, 362, 252, c2, 3.5);
        circle(ctx, 544, 112, 34, c2, null);
        circle(ctx, 544, 112, 45, null, rgba(c1, 0.45), 1);
        text(ctx, 'No.4', 84, 112, `italic 400 30px ${GEORGIA}`, c2);
        const cols = [84, 254, 424];
        cols.forEach((cx, ci) => {
          text(ctx, ['On texture,', 'On type,', 'On time,'][ci], cx, 280, `italic 400 16px ${GEORGIA}`, c1);
          for (let i = 0; i < 4; i++) line(ctx, cx, 296 + i * 11, cx + (ci === 2 ? 108 : 142) - (i === 3 ? 34 : r.range(0, 20)), 296 + i * 11, rgba(c1, 0.32), 1.4);
        });
        text(ctx, 'p. 047', 556, 338, `italic 400 13px ${GEORGIA}`, rgba(c1, 0.7), { align: 'right' });
        stamp(ctx, 'SERIF / HIGH CONTRAST / 9 COL', 44, 370, c1, 8, 0.55);
        stamp(ctx, 'ATLAS PRESS', 596, 370, c1, 8, 0.55, 'right');
      } else {
        // Layout C — accent panel + oversized italic
        ctx.fillStyle = c2; ctx.fillRect(0, 0, 198, H);
        softBlob(ctx, 90, 320, 170, '#000000', 0.18, 'multiply');
        text(ctx, 'No.', 30, 88, `italic 400 38px ${GEORGIA}`, bg);
        text(ctx, '04', 24, 188, `italic 400 112px ${SERIF}`, bg);
        line(ctx, 30, 212, 160, 212, rgba(bg, 0.6), 1);
        text(ctx, 'The Surface', 30, 240, `italic 400 17px ${GEORGIA}`, bg);
        text(ctx, 'Issue', 30, 262, `italic 400 17px ${GEORGIA}`, bg);
        stamp(ctx, 'TEXTURE / TYPE / TIME', 30, 356, bg, 7, 0.8);
        circle(ctx, 92, 314, 26, bg, null);
        text(ctx, 'A', 92, 323, `italic 700 26px ${GEORGIA}`, c2, { align: 'center' });
        line(ctx, 236, 54, 596, 54, c1, 1.2);
        line(ctx, 236, 348, 596, 348, c1, 1.2);
        stamp(ctx, 'INDEPENDENT JOURNAL — ISSUE 04', 236, 78, c1, 8, 0.65);
        ctx.save();
        ctx.font = `italic 400 138px ${SERIF}`;
        ctx.fillStyle = c1; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word, 226, 266, 374);
        ctx.restore();
        line(ctx, 236, 286, 596, 286, c1, 1);
        line(ctx, 236, 286, 312, 286, c2, 3.5);
        text(ctx, 'On texture, type & time.', 236, 314, `italic 400 17px ${GEORGIA}`, c1);
        for (let i = 0; i < 3; i++) line(ctx, 236, 326 + i * 7, 566 - i * 24, 326 + i * 7, rgba(c1, 0.3), 1.2);
        stamp(ctx, 'SERIF / HIGH CONTRAST / 9 COL', 236, 370, c1, 8, 0.55);
        stamp(ctx, 'ATLAS PRESS', 596, 370, c1, 8, 0.55, 'right');
      }
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.16, '#3a3020');

    } else if (v === 'swiss') {
      fillAll(ctx, bg);
      const sm = e.seed % 3;
      const word = r.pick(['Raster', 'Ordnung', 'Klar', 'Grid 12', 'Neue', 'System']);
      if (sm === 0) {
        for (let i = 1; i < 12; i++) line(ctx, (W / 12) * i, 0, (W / 12) * i, H, rgba(c2, 0.055), 1);
        for (let y = 40; y < H; y += 40) line(ctx, 0, y, W, y, rgba(c2, 0.05), 1);
        ctx.fillStyle = c1; ctx.fillRect(452, 44, 144, 144);
        circle(ctx, 496, 264, 58, c1, null);
        ctx.save();
        ctx.font = `800 ${word.length > 6 ? 104 : 132}px ${SANS}`;
        ctx.fillStyle = c2; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word, 34, 302, 560);
        ctx.restore();
        line(ctx, 36, 322, 604, 322, c2, 1.5);
        text(ctx, 'Internationale Typografie', 36, 344, `600 14px ${SANS}`, c2);
        stamp(ctx, 'GRID 12 / 8PT BASELINE / 1960', 36, 370, c2, 8, 0.62);
        stamp(ctx, 'ZÜRICH — MÜNCHEN', 604, 370, c2, 8, 0.62, 'right');
        text(ctx, '01', 604, 70, `700 11px ${MONO}`, bg, { align: 'right' });
        text(ctx, '12', 458, 70, `700 11px ${MONO}`, bg);
      } else if (sm === 1) {
        for (let i = 1; i < 12; i++) line(ctx, (W / 12) * i, 0, (W / 12) * i, H, rgba(c2, 0.05), 1);
        ctx.fillStyle = c1; ctx.fillRect(0, 0, W, 96);
        text(ctx, 'Internationale', 34, 58, `700 22px ${SANS}`, bg);
        text(ctx, 'Typografie — 1957', 36, 81, `600 10px ${MONO}`, bg, { ls: 2.5 });
        text(ctx, 'Nr. 04', 604, 58, `700 11px ${MONO}`, bg, { align: 'right', ls: 1 });
        text(ctx, 'CH', 604, 81, `600 9px ${MONO}`, bg, { align: 'right', ls: 2 });
        ctx.save();
        ctx.font = `800 ${word.length > 6 ? 104 : 138}px ${SANS}`;
        ctx.fillStyle = c2; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word, 34, 268, 540);
        ctx.restore();
        circle(ctx, 540, 228, 42, c1, null);
        line(ctx, 36, 300, 604, 300, c2, 1.5);
        for (let i = 0; i < 4; i++) line(ctx, 36, 318 + i * 10, 326 - (i === 3 ? 60 : r.range(0, 30)), 318 + i * 10, rgba(c2, 0.45), 1.4);
        text(ctx, 'Grid · Norm · Weißraum', 604, 344, `600 12px ${SANS}`, c2, { align: 'right' });
        stamp(ctx, 'ZÜRICH / BASEL / 8PT', 604, 370, c2, 8, 0.62, 'right');
      } else {
        ctx.fillStyle = c1; ctx.fillRect(0, 0, 224, H);
        text(ctx, 'Aa', 112, 222, `800 142px ${SANS}`, bg, { align: 'center' });
        text(ctx, 'GRID 12', 28, 40, `700 10px ${MONO}`, bg, { ls: 2.5 });
        line(ctx, 28, 288, 196, 288, bg, 1.5);
        text(ctx, 'Raster', 28, 320, `700 16px ${SANS}`, bg);
        text(ctx, 'und Ordnung', 28, 342, `600 13px ${SANS}`, bg);
        stamp(ctx, '1957 / SCHWEIZ', 28, 372, bg, 7.5, 0.8);
        for (let i = 1; i < 7; i++) line(ctx, 224 + i * 58, 0, 224 + i * 58, H, rgba(c2, 0.055), 1);
        const mid = Math.ceil(word.length / 2);
        ctx.save();
        ctx.font = `800 112px ${SANS}`;
        ctx.fillStyle = c2; ctx.textBaseline = 'alphabetic';
        ctx.fillText(word.slice(0, mid), 252, 166, 340);
        ctx.fillText(word.slice(mid), 252, 266, 340);
        ctx.restore();
        ctx.fillStyle = c1; ctx.fillRect(540, 48, 58, 58);
        line(ctx, 252, 294, 598, 294, c2, 1.5);
        for (let i = 0; i < 4; i++) line(ctx, 252, 314 + i * 10, 598 - r.range(10, 80), 314 + i * 10, rgba(c2, 0.4), 1.4);
        text(ctx, '01', 604, 340, `700 11px ${MONO}`, c2, { align: 'right' });
        stamp(ctx, 'SYSTEM / NORM / FORM', 252, 372, c2, 8, 0.62);
      }
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.14, '#332f26');

    } else if (v === 'bauhaus') {
      fillAll(ctx, bg);
      const rot = r.range(-0.07, 0.07);
      ctx.save(); ctx.translate(320, 200); ctx.rotate(rot); ctx.translate(-320, -200);
      // yellow quarter disc
      ctx.fillStyle = c3; ctx.beginPath(); ctx.arc(610, 400, 190, Math.PI, Math.PI * 1.5); ctx.lineTo(610, 210); ctx.closePath(); ctx.fill();
      // blue triangle
      polygon(ctx, [[250, 70], [420, 310], [130, 310]]); ctx.fillStyle = c2; ctx.fill();
      // red circle
      circle(ctx, 206, 170, 106, c1, null);
      ctx.fillStyle = rgba(bg, 0.95); ctx.beginPath(); ctx.arc(206, 170, 42, 0, TAU); ctx.fill();
      // grid lines
      ctx.strokeStyle = c4; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(40, 322); ctx.lineTo(600, 322); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(452, 52); ctx.lineTo(452, 350); ctx.stroke();
      // big B
      ctx.font = `900 224px ${SANS}`; ctx.fillStyle = c4; ctx.textBaseline = 'alphabetic';
      ctx.fillText('B', 60, 336);
      // black circle + bar
      ctx.fillStyle = c4; ctx.fillRect(414, 96, 74, 74);
      circle(ctx, 520, 250, 30, c4);
      text(ctx, 'bauhaus', 420, 316, `700 22px ${SANS}`, c4, { ls: 2 });
      ctx.restore();
      stamp(ctx, 'FORM FOLLOWS FUNCTION / 1919', 34, 34, c4, 8.5, 0.65);
      stamp(ctx, 'WEIMAR — DESSAU', 606, 374, c4, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.16, '#3a3020');

    } else if (v === 'brutal') {
      fillAll(ctx, bg);
      const word = r.pick(['RAW', 'BRUT', 'LOUD', 'WEB', 'NO.']);
      // hard shadow blocks
      ctx.fillStyle = c4; ctx.fillRect(24, 26, 180, 28);
      text(ctx, 'NO TEMPLATES', 34, 45, `800 12px ${MONO}`, c2, { ls: 2 });
      ctx.fillStyle = c4; ctx.fillRect(0, 274, 250, 62);
      text(ctx, 'HTML / CSS / NOISE', 20, 312, `800 17px ${MONO}`, bg, { ls: 1.5 });
      // giant word w/ hard offset shadow
      ctx.save();
      ctx.translate(320, 196); ctx.rotate(-0.035);
      ctx.font = `900 ${word.length > 3 ? 164 : 180}px ${BLACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = c2; ctx.fillText(word, 11, 12);
      ctx.fillStyle = c1; ctx.fillText(word, 0, 0);
      ctx.strokeStyle = c2; ctx.lineWidth = 4; ctx.strokeText(word, 0, 0);
      ctx.restore();
      // stickers
      ctx.save(); ctx.translate(540, 88); ctx.rotate(0.18);
      circle(ctx, 0, 0, 46, c3, c2, 3);
      text(ctx, 'NEW', 0, 7, `900 24px ${SANS}`, bg, { align: 'center', ls: 2 });
      ctx.restore();
      ctx.save(); ctx.translate(88, 344); ctx.rotate(-0.1);
      ctx.fillStyle = c3; ctx.fillRect(-42, -16, 84, 32);
      text(ctx, '★ 2026', 0, 5, `800 12px ${MONO}`, '#111', { align: 'center' });
      ctx.restore();
      // border
      ctx.strokeStyle = c2; ctx.lineWidth = 4; ctx.strokeRect(12, 12, W - 24, H - 24);
      for (let i = 0; i < 6; i++) line(ctx, 540, 300 + i * 8, 600, 300 + i * 8, rgba(c2, 0.7), 2.5);
      stamp(ctx, 'BRUTALIST / RAW SURFACE', 34, 376, c2, 8, 0.7);
      addGrain(ctx, e.seed, 0.32, 'overlay', 0);
      addGrain(ctx, e.seed + 1, 0.12, 'multiply', 0);
      vignette(ctx, 0.2, '#000');

    } else if (v === 'luxury') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, '#121214'], [0.5, bg], [1, '#060607']]));
      softBlob(ctx, 320, 200, 230, c3, 0.1, 'screen');
      softBlob(ctx, 470, 100, 180, c1, 0.2, 'screen');
      // double frame
      ctx.strokeStyle = rgba(c1, 0.75); ctx.lineWidth = 1; ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.strokeStyle = rgba(c1, 0.3); ctx.lineWidth = 1; ctx.strokeRect(31, 31, W - 62, H - 62);
      [[24, 24, 1, 1], [W - 24, 24, -1, 1], [24, H - 24, 1, -1], [W - 24, H - 24, -1, -1]].forEach(([x, y, sx, sy]) => {
        ctx.strokeStyle = c1; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x + sx * 30, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * 30); ctx.stroke();
      });
      // crest
      ctx.save(); ctx.translate(320, 84);
      ctx.strokeStyle = rgba(c1, 0.8); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
      text(ctx, 'A', 0, 8, `italic 700 23px ${SERIF}`, c1, { align: 'center' });
      line(ctx, -60, 0, -30, 0, rgba(c1, 0.5), 1); line(ctx, 30, 0, 60, 0, rgba(c1, 0.5), 1);
      ctx.restore();
      text(ctx, 'HAUTE MATIÈRE', 320, 138, `600 10px ${MONO}`, rgba(c1, 0.85), { align: 'center', ls: 7 });
      // main word with gold gradient
      const word = r.pick(['MAISON', 'Éclat', 'AURUM', 'Noor', 'Luxe']);
      ctx.save();
      ctx.font = `${word === 'Éclat' ? 'italic ' : ''}400 ${word.length > 5 ? 86 : 104}px ${SERIF}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
      ctx.fillStyle = lin(ctx, 120, 150, 520, 260, [[0, c1], [0.28, lighten(c2, 0.35)], [0.5, c1], [0.7, c2], [1, c1]]);
      ctx.fillText(word, 322 + Math.sin(t * 0.3) * 3, 208);
      ctx.restore();
      // rules & caption
      line(ctx, 200, 274, 300, 274, rgba(c1, 0.65), 1); line(ctx, 340, 274, 440, 274, rgba(c1, 0.65), 1);
      polygon(ctx, [[320, 268], [326, 274], [320, 280], [314, 274]]); ctx.fillStyle = c1; ctx.fill();
      text(ctx, 'PARIS — BY APPOINTMENT ONLY', 320, 310, `500 9px ${MONO}`, rgba(c3, 0.78), { align: 'center', ls: 4 });
      text(ctx, 'EST. MCMXCVIII', 320, 330, `500 8px ${MONO}`, rgba(c1, 0.65), { align: 'center', ls: 4 });
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.5, '#000');

    } else if (v === 'kinetic') {
      fillAll(ctx, rad(ctx, 320, 200, 20, 420, [[0, mix(bg, c3, 0.22)], [0.6, bg], [1, '#05060a']]));
      // speed lines
      for (let i = 0; i < 14; i++) {
        const y = 40 + i * 25 + Math.sin(t * 2 + i) * 8;
        line(ctx, 0, y, W, y, rgba(c4, 0.05 + (i % 3) * 0.02), 1);
      }
      const km = (e.seed >>> 5) % 3;
      const cols = [c1, c2, c3, c4];
      const shift = Math.sin(t * 1.6) * 10;
      if (km === 0) {
        const word = r.pick(['MOTION', 'MOVE', 'KINETIC', 'FLOW', 'DRIFT']);
        const fs = word.length > 5 ? 108 : word.length > 4 ? 126 : 150;
        ctx.save();
        ctx.translate(320, 204); ctx.rotate(-0.14 + ((e.seed >>> 8) % 5) * 0.025);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `900 ${fs}px ${BLACK}`;
        for (let i = 6; i >= 0; i--) {
          const off = (i - 3) * 26 + shift;
          ctx.fillStyle = rgba(cols[i % 4], i === 0 ? 1 : 0.22 + (6 - i) * 0.05);
          ctx.fillText(word, off, (i - 3) * -6);
        }
        ctx.strokeStyle = rgba('#ffffff', 0.5); ctx.lineWidth = 1.5;
        ctx.strokeText(word, shift, 0);
        ctx.restore();
      } else if (km === 1) {
        const pair = r.pick([['MAKE', 'IT MOVE'], ['TYPE', 'IN MOTION'], ['FORM', 'IN FLUX'], ['READ', 'THE SPEED'], ['FEEL', 'THE FLOW']]);
        ctx.save();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const top = 158, bottom = 288;
        [[pair[0], top, 118, 0, 500], [pair[1], bottom, 92, 30, 486]].forEach(([w, yy, fs, dx, maxW], li) => {
          for (let k = 4; k >= 0; k--) {
            ctx.font = `900 ${fs}px ${BLACK}`;
            ctx.fillStyle = rgba(cols[(k + li * 2) % 4], k === 0 ? 1 : 0.3 - k * 0.04);
            ctx.fillText(w, 48 + dx + (4 - k) * 15 + shift * 0.5, yy + k * 7, maxW);
          }
        });
        ctx.font = `900 118px ${BLACK}`;
        ctx.strokeStyle = rgba(c4, 0.7); ctx.lineWidth = 1.4;
        ctx.strokeText(pair[0], 48 + shift * 0.5, top, 500);
        ctx.restore();
        ctx.fillStyle = c1; ctx.fillRect(470, 58, 122, 6);
        ctx.fillStyle = rgba(c4, 0.65); ctx.fillRect(470, 72, 78, 3);
        ctx.fillStyle = c1; ctx.fillRect(600, 110, 8, 186);
        ctx.fillStyle = rgba(c4, 0.4); ctx.fillRect(600, 306, 8, 26);
        circle(ctx, 604, 350, 4, c1, null);
      } else {
        const word = r.pick(['KINETIC', 'VELOCITY', 'MOMENTUM', 'DYNAMIC', 'OVERSIZE']);
        ctx.save();
        ctx.translate(320 - ((e.seed >>> 7) % 5 - 2) * 14, 206);
        ctx.rotate(r.chance(0.5) ? -0.03 : 0.025);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const fs = word.length > 7 ? 132 : 160;
        ctx.font = `900 ${fs}px ${BLACK}`;
        for (let k = 5; k >= 0; k--) {
          ctx.fillStyle = k === 0 ? c4 : rgba(cols[k % 4], 0.85);
          ctx.fillText(word, shift * (1 - k * 0.2) + k * 4, (k - 3) * 13, 548);
        }
        ctx.fillStyle = bg; ctx.fillRect(-360, -8, 720, 5);
        ctx.fillStyle = bg; ctx.fillRect(-360, 22, 720, 3);
        ctx.strokeStyle = rgba(c4, 0.6); ctx.lineWidth = 2;
        ctx.strokeText(word, shift, 0, 548);
        ctx.restore();
        ctx.fillStyle = c2; ctx.fillRect(34, 58, 8, 54);
        ctx.fillStyle = c1; ctx.fillRect(50, 58, 80, 6);
      }
      stamp(ctx, 'KINETIC TYPE / 60 FPS', 34, 38, c4, 8.5, 0.7);
      stamp(ctx, 'VELOCITY ' + (40 + (e.seed % 50)) + '°/S', 606, 370, c1, 8.5, 0.75, 'right');
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.44, '#000');

    } else if (v === 'maximal') {
      const orange = bg, yellow = c1, blue = c2, cream = c3, ink = c4;
      fillAll(ctx, orange);
      // pattern blocks
      ctx.save(); ctx.translate(0, 0); ctx.rotate(-0.08);
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = i % 2 ? yellow : ink;
        ctx.fillRect(-40 + i * 28, 306, 16, 180);
      }
      ctx.restore();
      // checker corner
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        if ((i + j) % 2 === 0) { ctx.fillStyle = ink; ctx.fillRect(480 + i * 26, 22 + j * 26, 26, 26); }
      }
      // blue block
      ctx.fillStyle = blue; ctx.fillRect(34, 44, 144, 96);
      ctx.fillStyle = ink; ctx.fillRect(46, 56, 120, 72);
      for (let i = 0; i < 4; i++) line(ctx, 58, 70 + i * 14, 154 - i * 12, 70 + i * 14, blue, 3);
      // yellow circle badge
      circle(ctx, 508, 286, 78, yellow, ink, 3);
      circle(ctx, 508, 286, 52, null, ink, 2.5);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(ctx, 508 + Math.cos(a) * 58, 286 + Math.sin(a) * 58, 508 + Math.cos(a) * 70, 286 + Math.sin(a) * 70, orange, 3.5); }
      // dotted patch
      for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) circle(ctx, 250 + i * 14, 36 + j * 14, 3.6, j % 2 ? cream : ink);
      // zigzag
      ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.lineJoin = 'miter';
      ctx.beginPath(); for (let i = 0; i <= 10; i++) { const x = 20 + i * 24, y = 248 + (i % 2 ? -14 : 14); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      // big word
      ctx.save(); ctx.translate(320, 196); ctx.rotate(-0.06);
      ctx.font = `900 168px ${BLACK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = ink; ctx.fillText('MORE', 9, 10);
      ctx.lineWidth = 9; ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.strokeText('MORE', 0, 0);
      ctx.fillStyle = cream; ctx.fillText('MORE', 0, 0);
      ctx.restore();
      // stickers
      ctx.save(); ctx.translate(108, 320); ctx.rotate(-0.16);
      circle(ctx, 0, 0, 40, ink, cream, 2.5);
      text(ctx, 'WOW', 0, 7, `900 20px ${SANS}`, cream, { align: 'center', ls: 1 });
      ctx.restore();
      ctx.save(); ctx.translate(580, 74); ctx.rotate(0.2);
      ctx.fillStyle = ink; ctx.fillRect(-34, -17, 68, 34);
      text(ctx, '★', 0, 7, `700 20px ${SANS}`, yellow, { align: 'center' });
      ctx.restore();
      ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.strokeRect(10, 10, W - 20, H - 20);
      stamp(ctx, 'MAXIMALISM / MORE IS MORE', 42, 386, ink, 8, 0.85);
      addGrain(ctx, e.seed, 0.3, 'overlay', 0);
      addGrain(ctx, e.seed + 2, 0.14, 'multiply', 0);
      vignette(ctx, 0.2, '#20304a');

    } else if (v === 'mono') {
      fillAll(ctx, ctx.createLinearGradient && lin(ctx, 0, 0, W, H, [[0, bg], [1, mix(bg, c4, 0.16)]]));
      // ruler
      for (let y = 44; y < 360; y += 8) line(ctx, 26, y, y % 40 === 4 ? 42 : 34, y, rgba(c2, 0.3), 1);
      line(ctx, 48, 0, 48, H, rgba(c2, 0.16), 1);
      // top label
      stamp(ctx, 'SPECIMEN / MONO — 400 / 700', 66, 42, c2, 8.5, 0.65);
      stamp(ctx, 'GLYPH SET 01', 606, 42, c2, 8, 0.5, 'right');
      line(ctx, 66, 56, 606, 56, rgba(c2, 0.25), 1);
      // giant Aa
      text(ctx, 'Aa', 62, 212, `700 150px ${MONO}`, c1);
      text(ctx, 'Rg', 318, 162, `400 74px ${MONO}`, rgba(c3, 0.7));
      text(ctx, '01', 318, 222, `700 56px ${MONO}`, c3);
      // rows
      line(ctx, 66, 236, 606, 236, rgba(c2, 0.25), 1);
      ctx.fillStyle = c1; ctx.fillRect(66, 252, 540, 44);
      text(ctx, 'const grit = 0.82;', 82, 282, `700 26px ${MONO}`, '#0c1008');
      text(ctx, '{ } [ ] < > / \\ | ~ ^', 82, 332, `600 24px ${MONO}`, c2, { alpha: 0.85 });
      text(ctx, 'TEXTURE_ATLAS_2026', 82, 364, `600 17px ${MONO}`, c3, { alpha: 0.75, ls: 2 });
      // block cursor
      if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = c1; ctx.fillRect(506, 348, 10, 18); }
      addGrain(ctx, e.seed, 0.24, 'overlay', 0);
      vignette(ctx, 0.42, '#000');
    }
  };

  /* ───────────────────────── 14 · COLLAGE & PAINT ───────────────────────── */

  RENDERERS.collage = function (ctx, e) {
    const [bg, c1, c2, c3, c4, c5] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'collage') {
      fillAll(ctx, bg);
      softBlob(ctx, 480, 90, 280, '#ffffff', 0.3);
      // background ephemera
      ctx.save(); ctx.globalAlpha = 0.5;
      for (let i = 0; i < 14; i++) line(ctx, 40 + i * 28, 0, 40 + i * 28 + r.range(-10, 10), H, rgba(c4, 0.08), 1);
      ctx.restore();
      // colored torn sheets — three compositions
      const sheetSets = [
        [[70, 70, 230, 170, -0.1, c2], [300, 60, 260, 150, 0.06, c3], [150, 190, 280, 150, 0.04, c1], [380, 190, 200, 150, -0.07, c4]],
        [[34, 64, 206, 286, -0.05, c2], [238, 108, 238, 214, 0.07, c3], [398, 42, 196, 196, -0.09, c1], [338, 236, 248, 132, 0.04, c4]],
        [[56, 156, 264, 150, 0.16, c1], [284, 44, 274, 160, -0.1, c2], [430, 186, 176, 156, 0.08, c3], [112, 50, 178, 126, 0.06, c4]]
      ];
      const sheets = sheetSets[(e.seed >>> 6) % sheetSets.length];
      sheets.forEach(([x, y, w, h, a, col], i) => {
        const sr = new RNG(e.seed + i * 31);
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2 + Math.sin(t * 0.6 + i) * 2); ctx.rotate(a);
        ctx.shadowColor = 'rgba(30,25,15,.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 9;
        tornRect(ctx, -w / 2, -h / 2, w, h, sr, 4);
        ctx.fillStyle = col; ctx.fill();
        ctx.shadowColor = 'transparent';
        // inner paper tone
        ctx.fillStyle = rgba(i % 2 ? bg : '#ffffff', 0.14); ctx.fill();
        ctx.restore();
      });
      // halftone scrap
      ctx.save(); ctx.translate(430, 80); ctx.rotate(0.1);
      ctx.fillStyle = bg; ctx.fillRect(-88, -44, 176, 88);
      ctx.fillStyle = c1;
      for (let y = -38; y < 40; y += 8) for (let x = -82; x < 82; x += 8) {
        const d = Math.hypot(x, y) / 88; if (d > 1) continue;
        ctx.beginPath(); ctx.arc(x, y, 3.2 * (1 - d), 0, TAU); ctx.fill();
      }
      ctx.restore();
      // torn newsprint strip with type
      ctx.save(); ctx.translate(306, 302); ctx.rotate(-0.045);
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#f4f0e6'; ctx.fillRect(-178, -30, 356, 60);
      ctx.shadowColor = 'transparent';
      text(ctx, 'CUT · TEAR · PASTE · REPEAT', 0, 4, `900 21px ${BLACK}`, c4, { align: 'center' });
      for (let i = 0; i < 3; i++) line(ctx, -162, 17 + i * 3, 162, 17 + i * 3, rgba(c4, 0.35), 1);
      ctx.restore();
      // tape strips
      const tape = (x, y, a, len = 90) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        ctx.fillStyle = rgba('#f3e7c8', 0.72); ctx.fillRect(-len / 2, -12, len, 24);
        ctx.fillStyle = rgba('#ffffff', 0.25); ctx.fillRect(-len / 2, -12, len, 5);
        ctx.strokeStyle = rgba('#8a7a5a', 0.25); ctx.lineWidth = 1; ctx.strokeRect(-len / 2, -12, len, 24);
        ctx.restore();
      };
      tape(82, 66, -0.35); tape(556, 206, 0.4); tape(214, 220, -0.1, 72);
      // marker scribbles + cut star
      ctx.save();
      ctx.strokeStyle = c4; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(118, 274, 46, 0.2, 5.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(120, 272, 30, 0.6, 4.9); ctx.stroke();
      ctx.restore();
      // cut-out letter A
      ctx.save(); ctx.translate(552, 292); ctx.rotate(0.14);
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fill();
      ctx.shadowColor = 'transparent';
      text(ctx, 'A', 0, 22, `900 70px ${SERIF}`, c2, { align: 'center' });
      ctx.restore();
      stamp(ctx, 'ANALOG COLLAGE / 05', 34, 376, c4, 8, 0.7);
      addGrain(ctx, e.seed, 0.28, 'overlay', 0);
      addGrain(ctx, e.seed + 3, 0.12, 'multiply', 0);
      vignette(ctx, 0.2, '#3a2f1c');

    } else if (v === 'doodle') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 200, 320, '#ffffff', 0.45);
      // grid dots
      for (let y = 20; y < H; y += 24) for (let x = 20; x < W; x += 24) circle(ctx, x, y, 0.9, rgba(c1, 0.16));
      // highlight swipe behind title
      ctx.save();
      ctx.fillStyle = rgba(c4, 0.9);
      polygon(ctx, [[118, 190], [526, 176], [534, 252], [108, 266]]);
      ctx.fill();
      ctx.restore();
      const word = r.pick(['PLAY!', 'IDEA!', 'MAKE!', 'DRAW!', 'WOW!']);
      text(ctx, word, 320, 252, `700 122px "Marker Felt", "Comic Sans MS", cursive`, c1, { align: 'center' });
      // underline squiggle
      ctx.strokeStyle = c3; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); for (let x = 140; x <= 500; x += 12) { const y = 282 + Math.sin(x * 0.08) * 7; x === 140 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
      // doodles
      const dr = new RNG(e.seed ^ 0xd0);
      const cols = [c1, c1, c2, c3];
      const doodle = (kind, x, y, s, col) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(dr.range(-0.4, 0.4));
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (kind === 0) { // star
          ctx.beginPath();
          for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, rr2 = i % 2 ? s * 0.45 : s; const px = Math.cos(a) * rr2, py = Math.sin(a) * rr2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
          ctx.closePath(); ctx.stroke();
        } else if (kind === 1) { // spiral
          ctx.beginPath(); for (let i = 0; i <= 34; i++) { const a = i * 0.42, rr2 = i * s * 0.036; const px = Math.cos(a) * rr2, py = Math.sin(a) * rr2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
        } else if (kind === 2) { // smiley
          ctx.beginPath(); ctx.arc(0, 0, s, 0, TAU); ctx.stroke();
          circle(ctx, -s * 0.32, -s * 0.2, s * 0.1, col); circle(ctx, s * 0.32, -s * 0.2, s * 0.1, col);
          ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0.25, Math.PI - 0.25); ctx.stroke();
        } else if (kind === 3) { // arrow
          ctx.beginPath(); ctx.moveTo(-s, s * 0.3); ctx.quadraticCurveTo(0, -s * 0.8, s, -s * 0.1); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(s, -s * 0.1); ctx.lineTo(s * 0.45, -s * 0.45); ctx.moveTo(s, -s * 0.1); ctx.lineTo(s * 0.52, s * 0.32); ctx.stroke();
        } else if (kind === 4) { // lightning
          ctx.beginPath(); ctx.moveTo(s * 0.2, -s); ctx.lineTo(-s * 0.5, s * 0.1); ctx.lineTo(0, s * 0.1); ctx.lineTo(-s * 0.24, s); ctx.lineTo(s * 0.55, -s * 0.2); ctx.lineTo(s * 0.05, -s * 0.2); ctx.closePath(); ctx.stroke();
        } else { // loop-de-loop
          ctx.beginPath(); ctx.moveTo(-s, 0);
          ctx.bezierCurveTo(-s * 0.5, -s, 0, -s, s * 0.2, -s * 0.2);
          ctx.bezierCurveTo(s * 0.4, s * 0.4, -s * 0.1, s * 0.7, s * 0.1, 0);
          ctx.bezierCurveTo(s * 0.3, -s * 0.5, s * 0.8, -s * 0.2, s, 0.2 * s);
          ctx.stroke();
        }
        ctx.restore();
      };
      const spots = [[74, 78], [166, 52], [530, 86], [588, 166], [84, 180], [72, 330], [566, 320], [176, 352], [420, 62], [262, 60], [496, 346]];
      spots.forEach(([x, y], i) => {
        const bob = Math.sin(t * 1.2 + i) * 3;
        doodle((i + e.seed) % 6, x, y + bob, 17 + (i % 3) * 4, cols[i % cols.length]);
      });
      ctx.save(); ctx.translate(500, 250); ctx.rotate(0.18);
      ctx.fillStyle = c2; ctx.fillRect(-36, -20, 72, 40);
      text(ctx, 'YES!', 0, 6, `700 19px "Marker Felt", cursive`, bg, { align: 'center' });
      ctx.restore();
      stamp(ctx, 'DOODLE / MARKER ON PAPER', 34, 374, c1, 8, 0.6);
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.14, '#3a3020');

    } else if (v === 'ink') {
      fillAll(ctx, bg);
      softBlob(ctx, 120, 90, 280, '#ffffff', 0.45);
      // ink wash
      const ir = new RNG(e.seed ^ 0x1a);
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(16px)';
      softBlob(ctx, 250, 190, 170, c1, 0.45);
      softBlob(ctx, 330, 280, 160, c2, 0.35);
      ctx.restore();
      // enso brush circle
      const cx = 250, cy = 196, R = 98;
      const segs = 42, start = -1.9 + Math.sin(t * 0.25) * 0.06, sweep = TAU * 0.9;
      for (let pass = 0; pass < 3; pass++) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(c1, pass === 0 ? 0.28 : pass === 1 ? 0.75 : 0.92);
        for (let i = 0; i < segs; i++) {
          const a0 = start + (i / segs) * sweep, a1 = start + ((i + 1.06) / segs) * sweep;
          const f = i / segs;
          const width = (4 + 24 * Math.sin(Math.PI * clamp(f * 1.1, 0, 1))) * (pass === 0 ? 1.3 : pass === 1 ? 1 : 0.5);
          ctx.lineWidth = Math.max(1, width + (pass === 2 ? ir.range(-2, 2) : 0));
          ctx.beginPath(); ctx.arc(cx + (pass === 0 ? 2 : 0), cy + (pass === 0 ? 3 : 0), R + pass * 1.4 + Math.sin(f * 22) * 2, a0, a1); ctx.stroke();
        }
        ctx.restore();
      }
      // dry brush streaks
      ctx.save(); ctx.lineCap = 'round';
      for (let i = 0; i < 24; i++) {
        const a = start + ir.range(0.4, sweep * 0.94);
        const rr2 = R + ir.range(-14, 14);
        const x = cx + Math.cos(a) * rr2, y = cy + Math.sin(a) * rr2;
        line(ctx, x, y, cx + Math.cos(a + 0.08) * (rr2 + ir.range(-4, 4)), cy + Math.sin(a + 0.08) * (rr2 + ir.range(-4, 4)), rgba(bg, 0.7), ir.range(1, 3));
      }
      ctx.restore();
      // ink mountains
      ctx.save();
      if ('filter' in ctx) ctx.filter = 'blur(2px)';
      ctx.fillStyle = rgba(c2, 0.55);
      ctx.beginPath(); ctx.moveTo(330, 400);
      ctx.lineTo(350, 330); ctx.quadraticCurveTo(380, 280, 410, 322); ctx.quadraticCurveTo(450, 244, 510, 330); ctx.quadraticCurveTo(550, 300, 590, 340); ctx.lineTo(640, 326); ctx.lineTo(640, 400); ctx.closePath(); ctx.fill();
      ctx.restore();
      // splatters
      for (let i = 0; i < 28; i++) {
        const a = ir.range(0, TAU), d = ir.range(110, 240);
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
        if (x < 20 || x > 620 || y < 20 || y > 380) continue;
        circle(ctx, x, y, ir.range(0.8, 4), rgba(c1, ir.range(0.25, 0.75)));
      }
      // seal
      ctx.save(); ctx.translate(116, 316); ctx.rotate(-0.04);
      rr(ctx, 0, 0, 44, 44, 4); ctx.fillStyle = c3; ctx.fill();
      text(ctx, '墨', 22, 32, `700 27px ${CJK}`, bg, { align: 'center' });
      ctx.restore();
      // vertical caption
      ctx.save(); ctx.translate(580, 80); ctx.rotate(Math.PI / 2);
      text(ctx, 'INK BLEED — SUMI STUDY 01', 0, 0, `600 9px ${MONO}`, rgba(c1, 0.65), { ls: 3 });
      ctx.restore();
      stamp(ctx, '墨迹 / 渗化', 44, 54, c1, 11, 0.75);
      paperFibers(ctx, e, 100, [c4, c1], 0.2);
      fiberGrain(ctx, e, 0.2);
      vignette(ctx, 0.18, '#3a2f1c');

    } else if (v === 'watercolor') {
      fillAll(ctx, bg);
      softBlob(ctx, 320, 200, 340, '#ffffff', 0.5);
      const wr = new RNG(e.seed ^ 0xaa);
      const wash = (x, y, rad2, col, alpha, jitter) => {
        const pts = [];
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU, rr2 = rad2 * (1 + wr.range(-jitter, jitter));
          pts.push([x + Math.cos(a) * rr2, y + Math.sin(a) * rr2 * 0.82]);
        }
        // blurred bleed
        ctx.save();
        if ('filter' in ctx) ctx.filter = 'blur(11px)';
        smoothClosed(ctx, pts); ctx.fillStyle = rgba(col, alpha * 0.8); ctx.fill();
        ctx.restore();
        // sharp inner wash
        ctx.save();
        smoothClosed(ctx, pts.map(([px, py]) => [x + (px - x) * 0.9, y + (py - y) * 0.9]));
        ctx.fillStyle = rgba(col, alpha * 0.55); ctx.fill();
        ctx.strokeStyle = rgba(col, alpha * 0.5); ctx.lineWidth = 2.5; ctx.stroke();
        ctx.restore();
      };
      wash(228, 166, 130, c1, 0.62, 0.2);
      wash(404, 208, 138, c2, 0.6, 0.22);
      wash(314, 288, 100, c3, 0.6, 0.18);
      wash(478, 112, 74, c4, 0.55, 0.2);
      wash(140, 290, 66, c4, 0.45, 0.2);
      // ink branch
      ctx.save();
      ctx.strokeStyle = rgba(c5 || c3, 0.7); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(398, 334); ctx.quadraticCurveTo(420, 296, 458, 280); ctx.quadraticCurveTo(488, 266, 506, 236); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const [lx, ly] = [[432, 300], [466, 276], [486, 260], [504, 244], [450, 284]][i];
        ctx.fillStyle = rgba(i % 2 ? c4 : c2, 0.7);
        ctx.beginPath(); ctx.ellipse(lx + 10, ly - 9, 13, 5.5, -0.7, 0, TAU); ctx.fill();
      }
      ctx.restore();
      // splatters
      for (let i = 0; i < 44; i++) {
        const x = wr.range(40, 600), y = wr.range(40, 360), rr2 = wr.range(0.8, 4.4);
        circle(ctx, x, y, rr2, rgba(wr.pick([c1, c2, c3, c4]), wr.range(0.2, 0.6)));
      }
      text(ctx, 'Aquarelle', 42, 350, `italic 400 38px ${GEORGIA}`, rgba(c5 || c3, 0.85));
      stamp(ctx, 'WATERCOLOR / WET ON WET', 604, 370, c3, 8, 0.6, 'right');
      paperFibers(ctx, e, 110, [c3, '#ffffff'], 0.22);
      fiberGrain(ctx, e, 0.2);

    } else if (v === 'oil') {
      fillAll(ctx, ctx.createLinearGradient && lin(ctx, 0, 0, 0, H, [[0, darken(bg, 0.1)], [1, bg]]));
      // canvas weave
      for (let x = 0; x < W; x += 5) line(ctx, x, 0, x, H, rgba('#ffffff', 0.03), 2);
      for (let y = 0; y < H; y += 5) line(ctx, 0, y, W, y, rgba('#ffffff', 0.03), 2);
      const or = new RNG(e.seed ^ 0x01);
      const brush = (x, y, len, ang, width, col, light = 0.3) => {
        const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
        ctx.save(); ctx.lineCap = 'round';
        // shadow edge
        ctx.strokeStyle = rgba('#000000', 0.32); ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(x + 2, y + 3); ctx.lineTo(x + dx + 2, y + dy + 3); ctx.stroke();
        // body
        ctx.strokeStyle = col; ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();
        // impasto highlight
        ctx.strokeStyle = rgba(lighten(col, 0.45), light); ctx.lineWidth = width * 0.24;
        ctx.beginPath(); ctx.moveTo(x - Math.sin(ang) * width * 0.22, y + Math.cos(ang) * width * 0.22); ctx.lineTo(x + dx - Math.sin(ang) * width * 0.22, y + dy + Math.cos(ang) * width * 0.22); ctx.stroke();
        ctx.restore();
      };
      // sky strokes
      for (let i = 0; i < 44; i++) {
        const x = or.range(-20, 620), y = or.range(0, 200);
        const col = or.pick([darken(c4, 0.15), c3, darken(c2, 0.2), c1]);
        brush(x, y, or.range(28, 70), or.range(-0.55, -0.1), or.range(12, 24), col, 0.25);
      }
      // sun swirl
      for (let ring = 0; ring < 4; ring++) {
        const rr2 = 22 + ring * 22, n = 8 + ring * 4;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + ring * 0.4;
          const x = 438 + Math.cos(a) * rr2, y = 142 + Math.sin(a) * rr2 * 0.86;
          const col = ring % 2 ? c1 : (ring === 0 ? c4 : c2);
          brush(x, y, 18 + ring * 4, a + Math.PI / 2, 14 - ring * 1.5, col, 0.45);
        }
      }
      // hills
      for (let i = 0; i < 60; i++) {
        const x = or.range(-30, 600), y = or.range(232, 390);
        const hz = clamp((y - 220) / 180, 0, 1);
        const col = or.pick([darken(c3, 0.25 + hz * 0.25), darken(c1, 0.35), darken(c2, 0.3), bg]);
        brush(x, y, or.range(30, 76), or.range(0.05, 0.45), or.range(14, 28), col, 0.2);
      }
      // foreground reeds
      for (let i = 0; i < 9; i++) {
        const x = 44 + i * 16 + or.range(-6, 6);
        brush(x, 400, or.range(-90, -150), or.range(-1.9, -1.6), 5, darken(c3, 0.5), 0.2);
      }
      // palette knife dabs
      for (let i = 0; i < 18; i++) {
        const x = or.range(30, 610), y = or.range(40, 350);
        ctx.fillStyle = rgba(or.pick([c1, c2, c4, c3]), 0.35);
        ctx.save(); ctx.translate(x, y); ctx.rotate(or.range(0, 3)); ctx.fillRect(-8, -3, or.range(10, 22), 6); ctx.restore();
      }
      stamp(ctx, 'OIL ON CANVAS / IMPASTO', 34, 38, c4, 8.5, 0.7);
      stamp(ctx, 'No.' + (e.seed % 90 + 10) + ' — 2026', 606, 372, c4, 8, 0.6, 'right');
      addGrain(ctx, e.seed, 0.32, 'overlay', 0);
      vignette(ctx, 0.46, '#000');
    }
  };

  /* ───────────────────────── 15 · GENERATIVE & 3D ───────────────────────── */

  RENDERERS.particles = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'flow') {
      fillAll(ctx, rad(ctx, 320, 200, 20, 420, [[0, mix(bg, c3, 0.16)], [0.6, bg], [1, '#030408']]));
      softBlob(ctx, 320, 200, 130, c1, 0.16, 'screen');
      const cols = [c1, c2, c3, c4];
      ctx.save();
      ctx.lineCap = 'round';
      // flow streams
      for (let s = 0; s < 34; s++) {
        const a0 = (s / 34) * TAU + e.seed * 0.01 + t * 0.12;
        const rad0 = 44 + (s % 5) * 13;
        let x = 320 + Math.cos(a0) * rad0, y = 200 + Math.sin(a0) * rad0 * 0.72;
        const col = cols[s % cols.length];
        let prevX = x, prevY = y;
        const steps = 16 + (s % 6);
        for (let k = 1; k <= steps; k++) {
          const ang = Math.sin(x * 0.011 + t * 0.5 + s) * 1.4 + Math.cos(y * 0.013 - t * 0.35 + s * 0.6) * 1.2 + a0 * 0.35;
          x += Math.cos(ang) * 9.5; y += Math.sin(ang) * 8.0;
          if (x < -20 || x > 660 || y < -20 || y > 420) break;
          ctx.strokeStyle = rgba(col, 0.16 + (k / steps) * 0.55);
          ctx.lineWidth = 0.8 + (k / steps) * 1.6;
          ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(x, y); ctx.stroke();
          prevX = x; prevY = y;
        }
        circle(ctx, prevX, prevY, 2.2, rgba(col, 0.95));
        softBlob(ctx, prevX, prevY, 12, col, 0.35, 'screen');
      }
      // orbit rings
      ctx.strokeStyle = rgba(c4, 0.14); ctx.lineWidth = 1;
      [[120, 46, 0.4], [210, 72, -0.35]].forEach(([rx, ry, rot]) => { ctx.beginPath(); ctx.ellipse(320, 200, rx, ry, rot, 0, TAU); ctx.stroke(); });
      ctx.restore();
      // core
      softBlob(ctx, 320, 200, 42, '#ffffff', 0.75, 'screen');
      circle(ctx, 320, 200, 7, c4, null);
      text(ctx, 'Generative', 38, 356, `italic 400 38px ${GEORGIA}`, rgba(c4, 0.85));
      stamp(ctx, 'PARTICLE FLOW / 34 STREAMS', 604, 46, c1, 8, 0.66, 'right');
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      vignette(ctx, 0.46, '#000');

    } else if (v === 'orbit') {
      fillAll(ctx, rad(ctx, 350, 180, 30, 420, [[0, '#1b2236'], [0.42, bg], [1, '#04060b']]));
      // stars
      for (let i = 0; i < 60; i++) {
        const x = r.range(0, W), y = r.range(0, H);
        circle(ctx, x, y, r.range(0.4, 1.4), rgba('#ffffff', r.range(0.2, 0.7) * (0.6 + 0.4 * Math.sin(t + i))));
      }
      const flip = ((e.seed >>> 11) & 1) === 1;
      const cx = (flip ? 290 : 344) + ((e.seed >>> 3) % 3 - 1) * 10, cy = 196 + ((e.seed >>> 6) % 3 - 1) * 7;
      const r1 = (flip ? 0.38 : -0.42) + ((e.seed % 5) - 2) * 0.055;
      const r2 = flip ? -0.86 : 0.9;
      // back orbit (half)
      const ring = (rx, ry, rot, col, alpha, lw = 1.4) => {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
        ctx.strokeStyle = rgba(col, alpha); ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      };
      ring(174, 52, r1, c1, 0.4);
      ring(146, 112, r2, c2, 0.22);
      // sphere shadow
      softBlob(ctx, cx, cy, 190, c4, 0.2, 'screen');
      // sphere
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 18;
      circle(ctx, cx, cy, 94, rad(ctx, cx - 34, cy - 40, 6, 140, [[0, lighten(c4, 0.55)], [0.22, c1], [0.55, c2], [0.82, darken(c2, 0.5)], [1, '#070912']]), null);
      ctx.shadowColor = 'transparent';
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 94, 0, TAU); ctx.clip();
      // latitude
      for (let i = -3; i <= 3; i++) {
        ctx.strokeStyle = rgba('#ffffff', 0.14); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(cx, cy + i * 22, Math.sqrt(Math.max(0, 94 * 94 - (i * 22) * (i * 22))), 12, 0, 0, TAU); ctx.stroke();
      }
      // longitude
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(i) * 26 + 5, 94, 0, 0, TAU); ctx.strokeStyle = rgba('#ffffff', 0.1); ctx.stroke();
      }
      // terminator shade
      ctx.fillStyle = lin(ctx, cx + 10, cy - 60, cx + 104, cy + 70, [[0, 'rgba(0,0,20,0)'], [0.55, 'rgba(0,0,20,.5)'], [1, 'rgba(0,0,10,.88)']]);
      ctx.fillRect(cx - 100, cy - 100, 200, 200);
      // highlight
      softBlob(ctx, cx - 36, cy - 40, 34, '#ffffff', 0.85, 'screen');
      ctx.restore();
      ctx.restore();
      // front orbits & satellites
      const orb = (rx, ry, rot, col, ph, speed, size) => {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
        ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0.05, Math.PI - 0.05); ctx.stroke();
        const a = ph + t * speed;
        const sx = Math.cos(a) * rx, sy = Math.sin(a) * ry;
        softBlob(ctx, sx, sy, size * 4, col, 0.45, 'screen');
        circle(ctx, sx, sy, size, lighten(col, 0.3), null);
        ctx.restore();
      };
      orb(174, 52, r1, c1, 0.6 + (e.seed % 5) * 0.55, 0.55, 6);
      orb(128, 32, flip ? -0.35 : 0.35, c2, 2.1 + (e.seed % 4) * 0.4, -0.7, 4.5);
      // floating geometry
      ctx.save(); ctx.translate(flip ? 534 : 110, 96 + Math.sin(t * 0.8) * 6); ctx.rotate(0.4 + (e.seed % 5) * 0.2);
      ctx.strokeStyle = rgba(c4, 0.5); ctx.lineWidth = 1.4; ctx.strokeRect(-22, -22, 44, 44); ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();
      text(ctx, 'Orbital', 40, 356, `italic 400 40px ${GEORGIA}`, rgba(c4, 0.88));
      stamp(ctx, '3D / ORBIT 0' + (1 + (e.seed % 9)) + ' — LIVE', 604, 48, c4, 8, 0.62, 'right');
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.46, '#000');

    } else if (v === 'glow') {
      fillAll(ctx, rad(ctx, 320, 176, 20, 420, [[0, mix(bg, c2, 0.2)], [0.55, bg], [1, '#020504']]));
      // volumetric rays
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if ('filter' in ctx) ctx.filter = 'blur(7px)';
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI * 0.82 + i * 0.205 + Math.sin(t * 0.3 + i) * 0.04;
        const len = 360;
        const x1 = 320 + Math.cos(a) * len, y1 = 176 + Math.sin(a) * len;
        const a2 = a + 0.045;
        const x2 = 320 + Math.cos(a2) * len, y2 = 176 + Math.sin(a2) * len;
        ctx.fillStyle = lin(ctx, 320, 176, x1, y1, [[0, rgba(i % 3 === 0 ? c1 : c4, 0.42)], [0.5, rgba(i % 3 === 0 ? c1 : c2, 0.14)], [1, 'rgba(0,0,0,0)']]);
        polygon(ctx, [[320, 176], [x1, y1], [x2, y2]]); ctx.fill();
      }
      ctx.restore();
      // luminous rings (raymarch tunnel)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let k = 0; k < 7; k++) {
        const ph = mod(k * 0.16 + t * 0.06, 1);
        const rad2 = 26 + ph * ph * 250;
        const alpha = (1 - ph) * 0.6;
        ctx.strokeStyle = rgba(k % 2 ? c1 : c2, alpha); ctx.lineWidth = 2 + (1 - ph) * 6;
        ctx.beginPath(); ctx.ellipse(320, 190, rad2, rad2 * 0.52, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
      // core orb
      softBlob(ctx, 320, 184, 150, c2, 0.45, 'screen');
      softBlob(ctx, 320, 184, 86, c1, 0.7, 'screen');
      softBlob(ctx, 320, 184, 40, '#ffffff', 0.95, 'screen');
      circle(ctx, 320, 184, 18, rgba('#ffffff', 0.95), null);
      // floor reflection lines
      for (let i = 0; i < 7; i++) line(ctx, 120 - i * 30, 330 + i * 12, 520 + i * 30, 330 + i * 12, rgba(c1, 0.12 - i * 0.012), 1.5);
      // sparkles
      for (let i = 0; i < 34; i++) {
        const x = r.range(20, 620), y = r.range(20, 380), s = r.range(0.8, 2.4);
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
        circle(ctx, x, y, s, rgba(i % 3 ? c4 : c1, 0.5 * tw));
      }
      stamp(ctx, 'RAYMARCH / VOLUMETRIC LIGHT', 34, 38, c4, 8.5, 0.68);
      stamp(ctx, 'PASSES 64 — 60 FPS', 606, 372, c1, 8, 0.7, 'right');
      addGrain(ctx, e.seed, 0.2, 'overlay', 0);
      vignette(ctx, 0.62, '#000');
    }
  };

  /* ───────────────────────── 16 · CONSOLE & UI ───────────────────────── */

  RENDERERS.console = function (ctx, e) {
    const [bg, c1, c2, c3, c4] = e.pal;
    const r = e.rng, t = e.t, v = e.variant;

    if (v === 'dashboard') {
      fillAll(ctx, bg);
      // subtle grid
      for (let x = 0; x < W; x += 32) line(ctx, x, 0, x, H, rgba(c1, 0.035), 1);
      for (let y = 0; y < H; y += 32) line(ctx, 0, y, W, y, rgba(c1, 0.035), 1);
      // header
      stamp(ctx, 'ATLAS / OPS CONSOLE', 20, 26, c4, 9, 0.85);
      circle(ctx, 484, 22, 3.4, c1); text(ctx, 'LIVE', 494, 26, `700 9px ${MONO}`, c1, { ls: 1.5 });
      text(ctx, '14:32:' + String(10 + (Math.floor(t) % 50)).padStart(2, '0'), 620, 26, `600 9px ${MONO}`, rgba(c4, 0.6), { align: 'right', ls: 1 });
      line(ctx, 20, 36, 620, 36, rgba(c4, 0.14), 1);
      // KPI cards
      const kpis = [['TEXTURES', '500', '+12', c1], ['VISUAL THEMES', '77', '+08', c2], ['DIRECT SITES', '204', 'LIVE', c3]];
      kpis.forEach(([lab, val, delta, col], i) => {
        const x = 20 + i * 202, y = 48, w = 194, h = 62;
        rr(ctx, x, y, w, h, 8); ctx.fillStyle = rgba(c4, 0.045); ctx.fill();
        ctx.strokeStyle = rgba(c4, 0.12); ctx.lineWidth = 1; ctx.stroke();
        text(ctx, lab, x + 12, y + 18, `600 7.5px ${MONO}`, rgba(c4, 0.55), { ls: 1.4 });
        text(ctx, val, x + 12, y + 46, `700 27px ${SANS}`, c4);
        text(ctx, delta, x + w - 12, y + 44, `700 10px ${MONO}`, col, { align: 'right' });
        line(ctx, x + 12, y + 53, x + w - 12, y + 53, rgba(col, 0.5), 2);
      });
      // main chart
      const cx = 20, cy = 122, cw = 380, ch = 154;
      rr(ctx, cx, cy, cw, ch, 8); ctx.fillStyle = rgba(c4, 0.035); ctx.fill(); ctx.strokeStyle = rgba(c4, 0.12); ctx.stroke();
      text(ctx, 'SURFACE ACTIVITY / 24H', cx + 12, cy + 18, `700 8px ${MONO}`, rgba(c4, 0.65), { ls: 1.4 });
      text(ctx, '4,821', cx + 12, cy + 40, `700 18px ${SANS}`, c4);
      text(ctx, '+18.4%', cx + 62, cy + 40, `700 9px ${MONO}`, c1);
      for (let i = 0; i < 4; i++) line(ctx, cx + 12, cy + 58 + i * 24, cx + cw - 12, cy + 58 + i * 24, rgba(c4, 0.08), 1);
      const cr = new RNG(e.seed ^ 0xda);
      const pts = []; for (let i = 0; i <= 13; i++) pts.push([cx + 14 + (i / 13) * (cw - 28), cy + 132 - (0.24 + 0.5 * cr.next() + 0.16 * Math.sin(i * 0.8 + t * 0.7)) * 78]);
      ctx.save();
      ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.lineTo(pts[pts.length - 1][0], cy + 138); ctx.lineTo(pts[0][0], cy + 138); ctx.closePath();
      ctx.fillStyle = lin(ctx, 0, cy + 50, 0, cy + 140, [[0, rgba(c1, 0.35)], [1, rgba(c1, 0)]]); ctx.fill();
      ctx.strokeStyle = c1; ctx.lineWidth = 2.2; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      const lp = pts[Math.floor(mod(t * 1.4, 13)) % pts.length];
      circle(ctx, lp[0], lp[1], 3.4, c4, c1, 2);
      ctx.restore();
      // right donut
      const dx = 412, dy = 122, dw = 208, dh = 154;
      rr(ctx, dx, dy, dw, dh, 8); ctx.fillStyle = rgba(c4, 0.035); ctx.fill(); ctx.strokeStyle = rgba(c4, 0.12); ctx.stroke();
      text(ctx, 'MEDIA MIX', dx + 12, dy + 18, `700 8px ${MONO}`, rgba(c4, 0.65), { ls: 1.4 });
      const dcx = dx + 66, dcy = dy + 86, dr = 44;
      const arcs = [[c1, 0.44], [c2, 0.27], [c3, 0.16], [c4, 0.13]];
      let a0 = -Math.PI / 2 + t * 0.15;
      arcs.forEach(([col, frac], i) => {
        ctx.strokeStyle = col; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(dcx, dcy, dr, a0 + 0.06, a0 + frac * TAU - 0.06); ctx.stroke();
        a0 += frac * TAU;
      });
      text(ctx, '77', dcx, dcy + 5, `700 23px ${SANS}`, c4, { align: 'center' });
      text(ctx, 'THEMES', dcx, dcy + 18, `600 6.5px ${MONO}`, rgba(c4, 0.55), { align: 'center', ls: 1 });
      [[c1, 'MATERIAL', '34'], [c2, 'PRINT', '21'], [c3, 'OPTICAL', '12'], [c4, 'OTHER', '10']].forEach(([col, lab, val], i) => {
        circle(ctx, dx + 130, dy + 62 + i * 20, 4, col);
        text(ctx, lab, dx + 140, dy + 65 + i * 20, `600 7.5px ${MONO}`, rgba(c4, 0.7), { ls: 1 });
        text(ctx, val + '%', dx + dw - 12, dy + 65 + i * 20, `700 8px ${MONO}`, c4, { align: 'right' });
      });
      // bottom list
      const by = 288, bh = 96;
      rr(ctx, 20, by, 380, bh, 8); ctx.fillStyle = rgba(c4, 0.035); ctx.fill(); ctx.strokeStyle = rgba(c4, 0.12); ctx.stroke();
      const rows = [['Liquid Chrome', 'MATERIAL', '0.94', c2], ['Risograph', 'PRINT', '0.88', c1], ['Glassmorphism', 'OPTICAL', '0.81', c3], ['Kinetic Type', 'TYPE', '0.76', c4]];
      rows.forEach(([lab, cat, val, col], i) => {
        const yy = by + 16 + i * 19;
        circle(ctx, 34, yy - 3, 3, col);
        text(ctx, lab, 44, yy, `600 10px ${SANS}`, rgba(c4, 0.9));
        text(ctx, cat, 190, yy, `600 7.5px ${MONO}`, rgba(c4, 0.45), { ls: 1 });
        ctx.fillStyle = rgba(c4, 0.1); ctx.fillRect(260, yy - 7, 88, 5);
        ctx.fillStyle = col; ctx.fillRect(260, yy - 7, 88 * parseFloat(val), 5);
        text(ctx, val, 388, yy, `700 8.5px ${MONO}`, c4, { align: 'right' });
      });
      // right bars
      rr(ctx, 412, by, 208, bh, 8); ctx.fillStyle = rgba(c4, 0.035); ctx.fill(); ctx.strokeStyle = rgba(c4, 0.12); ctx.stroke();
      text(ctx, 'SEEDS / HOUR', 424, by + 18, `700 8px ${MONO}`, rgba(c4, 0.65), { ls: 1.4 });
      const br = new RNG(e.seed ^ 0xbb);
      for (let i = 0; i < 16; i++) {
        const hgt = 14 + br.next() * 44 + Math.sin(t * 1.2 + i) * 4;
        ctx.fillStyle = i === 11 ? c2 : rgba(c1, 0.55 + (i % 3) * 0.15);
        ctx.fillRect(426 + i * 11.6, by + 84 - hgt, 7, hgt);
      }
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.32, '#000');

    } else if (v === 'mission') {
      fillAll(ctx, rad(ctx, 260, 200, 30, 430, [[0, mix(bg, c2, 0.18)], [0.6, bg], [1, '#020508']]));
      // grids
      for (let x = 0; x < W; x += 40) line(ctx, x, 0, x, H, rgba(c1, 0.05), 1);
      for (let y = 0; y < H; y += 40) line(ctx, 0, y, W, y, rgba(c1, 0.05), 1);
      const flip = ((e.seed >>> 7) & 1) === 1;
      // header
      text(ctx, 'MISSION CONTROL / ATLAS-0' + (2 + (e.seed % 8)), 28, 34, `700 11px ${MONO}`, c1, { ls: 2 });
      text(ctx, 'T+ 00:42:' + String(10 + Math.floor(t) % 50), 612, 34, `700 11px ${MONO}`, c2, { align: 'right', ls: 1.5 });
      line(ctx, 28, 46, 612, 46, rgba(c1, 0.25), 1);
      // radar
      const cx = flip ? 402 : 238, cy = 214, R = 126;
      for (let k = 1; k <= 4; k++) circle(ctx, cx, cy, (R / 4) * k, null, rgba(c1, k === 4 ? 0.55 : 0.22), k === 4 ? 1.6 : 1);
      line(ctx, cx - R, cy, cx + R, cy, rgba(c1, 0.22), 1);
      line(ctx, cx, cy - R, cx, cy + R, rgba(c1, 0.22), 1);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); line(ctx, -R, 0, R, 0, rgba(c1, 0.12), 1); line(ctx, 0, -R, 0, R, rgba(c1, 0.12), 1); ctx.restore();
      // sweep
      const sang = t * 0.9 + (e.seed % 7);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(sang);
      ctx.fillStyle = ctx.createConicGradient ? (() => { const g = ctx.createConicGradient(-0.6, 0, 0); g.addColorStop(0, rgba(c1, 0)); g.addColorStop(0.1, rgba(c1, 0.32)); g.addColorStop(0.12, rgba(c1, 0)); g.addColorStop(1, rgba(c1, 0)); return g; })() : rgba(c1, 0.12);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, 0, TAU); ctx.closePath(); ctx.fill();
      line(ctx, 0, 0, R, 0, rgba(c1, 0.9), 2);
      ctx.restore();
      // blips
      const br = new RNG(e.seed ^ 0x51);
      for (let i = 0; i < 6; i++) {
        const a = br.range(0, TAU), rr2 = br.range(88, 182), col = [c2, c1, c2, c3, c1, c2][i];
        const ph = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7 + (e.seed % 9));
        circle(ctx, cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2, 3 + ph * 2, rgba(col, 0.5 + ph * 0.5));
        if (ph > 0.5) circle(ctx, cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2, 9 + (1 - ph) * 14, null, rgba(col, (1 - ph) * 0.35), 1);
      }
      // orbit ellipse + satellite
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(flip ? 0.36 : -0.36);
      ctx.strokeStyle = rgba(c2, 0.55); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(0, 0, 174, 60, 0, 0, TAU); ctx.stroke();
      const oa = t * 0.6 + 1 + (e.seed % 6);
      const sx = Math.cos(oa) * 174, sy = Math.sin(oa) * 60;
      softBlob(ctx, sx, sy, 16, c2, 0.5, 'screen'); circle(ctx, sx, sy, 4.5, c2, null);
      ctx.restore();
      // telemetry panel
      const tx = flip ? 28 : 410, ty = 72, tw = 202, th = 288;
      rr(ctx, tx, ty, tw, th, 6); ctx.fillStyle = rgba('#020a10', 0.72); ctx.fill(); ctx.strokeStyle = rgba(c1, 0.3); ctx.lineWidth = 1; ctx.stroke();
      const sd = (e.seed % 100) / 100;
      const tel = [
        ['ALTITUDE', (396 + sd * 26).toFixed(1), 'KM'],
        ['VELOCITY', (7.56 + sd * 0.18).toFixed(2), 'KM/S'],
        ['SIGNAL', (94.2 + sd * 5.2).toFixed(1), '%'],
        ['THERMAL', (-36 - sd * 12).toFixed(1), '°C']
      ];
      tel.forEach(([lab, val, unit], i) => {
        const yy = ty + 24 + i * 52;
        text(ctx, lab, tx + 14, yy, `600 7.5px ${MONO}`, rgba(c1, 0.55), { ls: 1.6 });
        text(ctx, val, tx + 14, yy + 22, `700 22px ${MONO}`, i === 2 ? c2 : c4);
        text(ctx, unit, tx + tw - 14, yy + 22, `600 8px ${MONO}`, rgba(c1, 0.65), { align: 'right' });
        line(ctx, tx + 14, yy + 32, tx + tw - 14, yy + 32, rgba(c1, 0.14), 1);
      });
      // signal bars animated
      for (let i = 0; i < 18; i++) {
        const bh = 3 + 12 * Math.abs(Math.sin(t * 2 + i * 0.6)) * (0.4 + 0.6 * (i / 18));
        ctx.fillStyle = i > 14 ? c2 : c1; ctx.fillRect(tx + 14 + i * 9.6, ty + th - 14 - bh, 5, bh);
      }
      // footer ticker
      line(ctx, 28, 364, 612, 364, rgba(c1, 0.22), 1);
      text(ctx, 'SYS NOMINAL · LINK STABLE · SURFACE SCAN ACTIVE · TELEMETRY 0X' + (e.seed % 65535).toString(16).toUpperCase().padStart(4, '0') + ' ·', 28, 382, `600 8.5px ${MONO}`, rgba(c1, 0.65), { ls: 1.4 });
      cornerMarks(ctx, rgba(c1, 0.55), 14, 12);
      scanlines(ctx, 4, 0.12, '#000', 0);
      addGrain(ctx, e.seed, 0.22, 'overlay', 0);
      vignette(ctx, 0.5, '#000');

    } else if (v === 'cyber') {
      fillAll(ctx, lin(ctx, 0, 0, 0, H, [[0, '#0b0418'], [0.5, bg], [0.53, '#140a2e'], [1, '#06030d']]));
      const hz = 214;
      // sun + slats
      softBlob(ctx, 320, hz - 6, 190, c1, 0.4, 'screen');
      ctx.save();
      ctx.beginPath(); ctx.arc(320, hz - 4, 86, Math.PI, 0); ctx.closePath(); ctx.clip();
      ctx.fillStyle = lin(ctx, 0, hz - 92, 0, hz, [[0, c3], [0.5, c1], [1, c2]]); ctx.fillRect(220, hz - 100, 200, 100);
      ctx.fillStyle = bg;
      for (let i = 0; i < 6; i++) ctx.fillRect(220, hz - 28 + i * 8, 200, 2 + i * 0.7);
      ctx.restore();
      ctx.strokeStyle = rgba(c3, 0.6); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(320, hz - 4, 92, Math.PI, 0); ctx.stroke();
      // perspective floor
      ctx.save();
      for (let i = -12; i <= 12; i++) {
        ctx.strokeStyle = rgba(i % 2 ? c1 : c2, 0.42); ctx.lineWidth = 1.2;
        ctx.shadowColor = i % 2 ? c1 : c2; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.moveTo(320 + i * 15, hz); ctx.lineTo(320 + i * 118, H + 10); ctx.stroke();
      }
      const off = mod(t * 0.35, 1);
      for (let k = 0; k < 9; k++) {
        const f = (k + off) / 9;
        const yy = hz + f * f * (H - hz + 30);
        ctx.strokeStyle = rgba(c2, 0.14 + f * 0.4); ctx.lineWidth = 1 + f * 1.2;
        ctx.shadowColor = c2; ctx.shadowBlur = 5;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      }
      ctx.restore();
      line(ctx, 0, hz, W, hz, rgba(c1, 0.9), 2);
      // HUD frame
      cornerMarks(ctx, c2, 18, 20);
      ctx.save();
      ctx.strokeStyle = rgba(c2, 0.8); ctx.lineWidth = 1.4; ctx.shadowColor = c2; ctx.shadowBlur = 8;
      polygon(ctx, [[320, 48], [372, 88], [320, 128], [268, 88]]); ctx.stroke();
      line(ctx, 320, 48, 320, 128, rgba(c2, 0.5), 1); line(ctx, 268, 88, 372, 88, rgba(c2, 0.5), 1);
      ctx.restore();
      text(ctx, 'SYS // ONLINE', 36, 46, `700 11px ${MONO}`, c2, { ls: 2 });
      text(ctx, '0x' + (e.seed % 65535).toString(16).toUpperCase().padStart(4, '0'), 604, 46, `700 11px ${MONO}`, c1, { align: 'right', ls: 1.5 });
      text(ctx, 'NEURAL', 36, 98, `700 22px ${SANS}`, c1);
      text(ctx, 'SURFACE', 36, 122, `700 22px ${SANS}`, c2);
      text(ctx, 'UPLINK 98%', 604, 86, `600 9px ${MONO}`, c3, { align: 'right', ls: 1.5 });
      // side meters
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = rgba(i < 5 ? c2 : c1, 0.75); ctx.fillRect(604 - i * 8, 98, 4, 12 + i * 1.5);
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      text(ctx, '[ ACCESS GRANTED ]', 320, 372, `700 10px ${MONO}`, rgba(c2, 0.65 + pulse * 0.35), { align: 'center', ls: 3 });
      // floating glyphs
      text(ctx, '01', 78, 180, `700 10px ${MONO}`, rgba(c1, 0.65), { ls: 1 });
      text(ctx, 'ERR0', 520, 186, `600 9px ${MONO}`, rgba(c2, 0.6));
      scanlines(ctx, 4, 0.24, '#000', t);
      addGrain(ctx, e.seed, 0.24, 'overlay', t * 30);
      vignette(ctx, 0.5, '#000');

    } else if (v === 'directory') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, mix(bg, c3, 0.05)], [1, bg]]));
      const dm = (e.seed >>> 5) % 3;
      const rowStart = e.seed % 5;
      const allRows = [
        ['Liquid Chrome', 'MATERIAL · 光学'],
        ['Risograph Ink', 'PRINT · 印刷'],
        ['Warm Paper', 'MATERIAL · 材质'],
        ['Glassmorphism', 'OPTICAL · 光学'],
        ['Kinetic Type', 'TYPE · 字体']
      ];
      const rows = allRows.slice(rowStart).concat(allRows.slice(0, rowStart));
      const swSet = [
        [lighten(c1, 0.45), c3, c1], [c2, c4, c1], [lighten(c4, 0.5), c1, c2], [c1, c2, c4], [c3, c1, c2]
      ];
      const active = Math.floor(mod(t * 0.55 + (e.seed % 7) * 0.4, rows.length));
      const drawSearch = (x, y, w, h) => {
        rr(ctx, x, y, w, h, 10); ctx.fillStyle = rgba('#ffffff', 0.05); ctx.fill();
        ctx.strokeStyle = rgba(c1, 0.6); ctx.lineWidth = 1.2; ctx.stroke();
        const cy = y + h / 2;
        circle(ctx, x + 18, cy, 6, null, rgba(c1, 0.9), 1.8); line(ctx, x + 23, cy + 5, x + 28, cy + 10, rgba(c1, 0.9), 1.8);
        text(ctx, 'search texture, material, mood…', x + 38, cy + 4, `500 11.5px ${SANS}`, rgba(c3, 0.55));
        rr(ctx, x + w - 50, cy - 10, 40, 20, 6); ctx.fillStyle = rgba(c3, 0.1); ctx.fill();
        text(ctx, '⌘ K', x + w - 30, cy + 4, `600 8.5px ${MONO}`, rgba(c3, 0.7), { align: 'center' });
      };
      const drawThumb = (x, y, w, h, sw, radius = 6, activeOn = false) => {
        rr(ctx, x, y, w, h, radius);
        ctx.fillStyle = lin(ctx, x, y, x + w, y + h, [[0, sw[0]], [1, sw[1]]]); ctx.fill();
        ctx.save(); rr(ctx, x, y, w, h, radius); ctx.clip();
        const c0x = x + w * 0.3, c0y = y + h * 0.36, r0 = Math.min(w, h) * 0.4;
        circle(ctx, c0x, c0y, r0, sw[1], null);
        circle(ctx, x + w * 0.74, y + h * 0.72, r0 * 0.7, sw[2], null);
        if (activeOn) { circle(ctx, x + w * 0.78, y + h * 0.22, 4, c1, null); }
        ctx.restore();
      };

      if (dm === 0) {
        // Layout A — dense list
        rr(ctx, 24, 22, 592, 358, 16); ctx.fillStyle = rgba(bg, 0.85); ctx.fill();
        ctx.strokeStyle = rgba(c3, 0.14); ctx.lineWidth = 1; ctx.stroke();
        circle(ctx, 44, 42, 4.5, c2); circle(ctx, 60, 42, 4.5, c3); circle(ctx, 76, 42, 4.5, rgba(c3, 0.35));
        text(ctx, 'ATLAS — VISUAL INDEX', 96, 46, `700 10px ${MONO}`, rgba(c3, 0.8), { ls: 1.8 });
        text(ctx, '500 ENTRIES', 600, 46, `600 9px ${MONO}`, rgba(c3, 0.45), { align: 'right', ls: 1.4 });
        line(ctx, 24, 60, 616, 60, rgba(c3, 0.12), 1);
        drawSearch(40, 74, 560, 38);
        ['ALL 500', 'MATERIAL', 'PRINT', 'OPTICAL', 'TYPE', 'MOTION'].forEach((f, i) => {
          const w = 14 + f.length * 7.4, x = 40 + [0, 70, 154, 224, 300, 360][i];
          rr(ctx, x, 126, w, 24, 12); ctx.fillStyle = i === 0 ? c1 : rgba(c3, 0.07); ctx.fill();
          text(ctx, f, x + w / 2, 142, `700 8px ${MONO}`, i === 0 ? '#101508' : rgba(c3, 0.65), { align: 'center', ls: 1 });
        });
        text(ctx, 'SORT: CURATED ↓', 600, 142, `600 8px ${MONO}`, rgba(c3, 0.45), { align: 'right', ls: 1 });
        rows.forEach(([name, meta], i) => {
          const y = 164 + i * 41, on = i === active;
          rr(ctx, 40, y, 560, 35, 9);
          ctx.fillStyle = on ? rgba(c1, 0.12) : rgba('#ffffff', 0.025); ctx.fill();
          ctx.strokeStyle = on ? rgba(c1, 0.55) : rgba(c3, 0.08); ctx.lineWidth = 1; ctx.stroke();
          if (on) { ctx.fillStyle = c1; rr(ctx, 40, y + 6, 3, 23, 1.5); ctx.fill(); }
          drawThumb(52, y + 6, 23, 23, swSet[i], 5);
          text(ctx, name, 86, y + 17, `600 12px ${SANS}`, on ? c4 : rgba(c3, 0.86));
          text(ctx, meta, 86, y + 29, `600 6.5px ${MONO}`, rgba(c3, 0.42), { ls: 1.2 });
          for (let k = 0; k < 3; k++) line(ctx, 380 + k * 42, y + 22 - k * 4, 414 + k * 42, y + 22 - k * 4, rgba(c3, 0.18), 1.5);
          text(ctx, '↗', 584, y + 23, `600 14px ${SANS}`, on ? c1 : rgba(c3, 0.45), { align: 'center' });
        });
      } else if (dm === 1) {
        // Layout B — card grid view
        rr(ctx, 24, 22, 592, 358, 16); ctx.fillStyle = rgba(bg, 0.85); ctx.fill();
        ctx.strokeStyle = rgba(c3, 0.14); ctx.lineWidth = 1; ctx.stroke();
        circle(ctx, 44, 42, 4.5, c2); circle(ctx, 60, 42, 4.5, c3); circle(ctx, 76, 42, 4.5, rgba(c3, 0.35));
        text(ctx, 'ATLAS — GALLERY VIEW', 96, 46, `700 10px ${MONO}`, rgba(c3, 0.8), { ls: 1.8 });
        rr(ctx, 488, 32, 112, 22, 11); ctx.fillStyle = rgba(c1, 0.14); ctx.fill();
        text(ctx, '▦  GRID / 06', 544, 47, `700 8px ${MONO}`, rgba(c1, 0.9), { align: 'center', ls: 1 });
        line(ctx, 24, 60, 616, 60, rgba(c3, 0.12), 1);
        drawSearch(40, 70, 560, 34);
        const galleryActive = Math.floor(mod(t * 0.5 + (e.seed % 5) * 0.3, 6));
        const cards = rows.concat([rows[0]]);
        for (let i = 0; i < 6; i++) {
          const col = i % 3, row = Math.floor(i / 3);
          const x = 44 + col * 186, y = 118 + row * 130, w = 174, h = 120, on = i === galleryActive;
          rr(ctx, x, y, w, h, 12);
          ctx.fillStyle = on ? rgba(c1, 0.1) : rgba('#ffffff', 0.03); ctx.fill();
          ctx.strokeStyle = on ? rgba(c1, 0.65) : rgba(c3, 0.1); ctx.lineWidth = on ? 1.5 : 1; ctx.stroke();
          drawThumb(x + 10, y + 10, w - 20, 66, swSet[i % 5], 8, on);
          text(ctx, cards[i][0], x + 12, y + 95, `600 11.5px ${SANS}`, on ? c4 : rgba(c3, 0.86));
          text(ctx, cards[i][1], x + 12, y + 110, `600 6.2px ${MONO}`, rgba(c3, 0.42), { ls: 1 });
          text(ctx, on ? '●' : '↗', x + w - 16, y + 24, `600 11px ${SANS}`, on ? c1 : rgba(c3, 0.55), { align: 'right' });
        }
      } else {
        // Layout C — split sidebar + list
        rr(ctx, 24, 22, 592, 358, 16); ctx.fillStyle = rgba(bg, 0.85); ctx.fill();
        ctx.strokeStyle = rgba(c3, 0.14); ctx.lineWidth = 1; ctx.stroke();
        line(ctx, 206, 22, 206, 380, rgba(c3, 0.12), 1);
        text(ctx, 'ATLAS', 44, 58, `800 19px ${SANS}`, c4, { ls: 2 });
        text(ctx, 'VISUAL INDEX / 26', 44, 74, `600 7px ${MONO}`, rgba(c3, 0.45), { ls: 1.6 });
        text(ctx, '500', 42, 124, `800 42px ${SANS}`, c1);
        text(ctx, 'ENTRIES', 128, 124, `600 8px ${MONO}`, rgba(c3, 0.5), { ls: 2 });
        ['All textures', 'Material', 'Print', 'Optical', 'Type', 'Motion'].forEach((f, i) => {
          const y = 154 + i * 29, on = i === 0;
          if (on) { rr(ctx, 38, y - 15, 152, 25, 7); ctx.fillStyle = c1; ctx.fill(); }
          circle(ctx, 52, y - 3, 3, on ? '#11160a' : rgba(c3, 0.5));
          text(ctx, f, 64, y + 1, `${on ? 700 : 500} 11px ${SANS}`, on ? '#11160a' : rgba(c3, 0.7));
          text(ctx, ['500', '60', '47', '71', '88', '42'][i], 178, y + 1, `600 8px ${MONO}`, on ? 'rgba(17,22,10,.7)' : rgba(c3, 0.35), { align: 'right' });
        });
        rr(ctx, 38, 334, 152, 34, 8); ctx.fillStyle = rgba(c3, 0.05); ctx.fill(); ctx.strokeStyle = rgba(c3, 0.14); ctx.stroke();
        text(ctx, '77 TEXTURE RECIPES', 114, 355, `600 7.5px ${MONO}`, rgba(c3, 0.65), { align: 'center', ls: 1.3 });
        text(ctx, 'Visual Index', 228, 52, `700 16px ${SANS}`, c4);
        text(ctx, 'CURATED / LIVE', 600, 52, `600 8px ${MONO}`, rgba(c1, 0.75), { align: 'right', ls: 1.6 });
        drawSearch(228, 68, 372, 34);
        rows.slice(1).forEach(([name, meta], i) => {
          const y = 120 + i * 58, on = i === active % 4;
          rr(ctx, 228, y, 372, 48, 10);
          ctx.fillStyle = on ? rgba(c1, 0.11) : rgba('#ffffff', 0.03); ctx.fill();
          ctx.strokeStyle = on ? rgba(c1, 0.55) : rgba(c3, 0.08); ctx.lineWidth = 1; ctx.stroke();
          drawThumb(238, y + 8, 54, 32, swSet[(i + 1) % 5], 6, on);
          text(ctx, name, 306, y + 22, `600 12px ${SANS}`, on ? c4 : rgba(c3, 0.86));
          text(ctx, meta, 306, y + 36, `600 6.5px ${MONO}`, rgba(c3, 0.42), { ls: 1 });
          text(ctx, '↗', 580, y + 29, `600 14px ${SANS}`, on ? c1 : rgba(c3, 0.45), { align: 'center' });
        });
      }
      addGrain(ctx, e.seed, 0.16, 'overlay', 0);
      vignette(ctx, 0.36, '#000');

    } else if (v === 'bento') {
      fillAll(ctx, bg);
      const card = (x, y, w, h, fill, stroke = rgba('#ffffff', 0.08), rad2 = 18) => {
        ctx.save();
        rr(ctx, x, y, w, h, rad2); ctx.fillStyle = fill; ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      };
      const ink = '#14200a';
      const cream = '#f1ecdf';
      const jx = ((e.seed % 7) - 3) * 7, jy = ((e.seed >>> 4) % 5 - 2) * 6;

      const tileHero = (x, y, w, h) => {
        card(x, y, w, h, bg, rgba('#ffffff', 0.1), 20);
        ctx.save(); rr(ctx, x, y, w, h, 20); ctx.clip();
        const unit = Math.min(w, h);
        softBlob(ctx, x + w * 0.28 + jx + Math.sin(t * 0.3) * 12, y + h * 0.36 + jy, unit * 0.82, c2, 0.85, 'screen');
        softBlob(ctx, x + w * 0.78 - jx * 0.5, y + h * 0.52 - jy + Math.cos(t * 0.27) * 10, unit * 0.82, c3, 0.8, 'screen');
        softBlob(ctx, x + w * 0.5 + jx * 0.6, y + h * 0.92 - jy * 0.5, unit * 0.74, c1, 0.7, 'screen');
        addGrain(ctx, e.seed, 0.35, 'overlay', 0);
        ctx.restore();
        const fs = Math.min(w * 0.35, h * 0.44, 96);
        const low = w < 240;
        text(ctx, '500', x + 20, y + h - (low ? 64 : 40), `800 ${fs}px ${SANS}`, '#ffffff');
        if (low) {
          text(ctx, 'VISUAL', x + 22, y + h - 42, `700 8px ${MONO}`, rgba('#ffffff', 0.8), { ls: 2 });
          text(ctx, 'REFERENCE', x + 22, y + h - 28, `700 8px ${MONO}`, rgba('#ffffff', 0.8), { ls: 2 });
        } else {
          text(ctx, 'VISUAL REFERENCES / LIVE', x + 22, y + h - 20, `700 8px ${MONO}`, rgba('#ffffff', 0.82), { ls: 1.6 });
        }
        circle(ctx, x + w - 18, y + 24, 6, c1);
      };
      const tileKpi = (x, y, w, h) => {
        card(x, y, w, h, c1, 'rgba(0,0,0,.12)');
        const fs = Math.min(w * 0.36, 54, h * 0.5);
        text(ctx, '77', x + 16, y + 22 + fs, `800 ${fs}px ${SANS}`, ink);
        text(ctx, 'THEMES', x + 18, y + h - 16, `700 8.5px ${MONO}`, rgba(ink, 0.72), { ls: 1.6 });
        if (w > 110) {
          const icx = x + w - 26, icy = y + 26;
          circle(ctx, icx, icy, 13, null, rgba(ink, 0.7), 2);
          line(ctx, icx, icy - 9, icx, icy + 4, rgba(ink, 0.7), 2); line(ctx, icx - 6, icy, icx + 6, icy, rgba(ink, 0.7), 2);
        }
      };
      const tileRings = (x, y, w, h) => {
        card(x, y, w, h, mix(bg, c3, 0.16));
        ctx.save(); rr(ctx, x, y, w, h, 18); ctx.clip();
        const cx = x + w * 0.5, cy = y + h * 0.5, step = Math.min(w, h) * 0.1;
        for (let k = 0; k < 7; k++) circle(ctx, cx, cy, step * 1.1 + k * step + Math.sin(t * 1.2 + k * 0.5 + (e.seed % 5)) * 2, null, rgba(k % 2 ? c2 : c4, 0.55), 1.5);
        ctx.restore();
      };
      const tileType = (x, y, w, h) => {
        card(x, y, w, h, cream, 'rgba(0,0,0,.1)');
        const fs = Math.min(h * 0.72, w * 0.46, 82);
        text(ctx, ['Aa', 'Rg', 'Qq', 'Gg', '&'][(e.seed + (w > 250 ? 0 : 1)) % 5], x + 20, y + h - 22, `italic 400 ${fs}px ${SERIF}`, '#141414');
        text(ctx, 'TYPE', x + w - 14, y + h - 22, `700 9px ${MONO}`, rgba('#141414', 0.55), { align: 'right', ls: 2 });
        if (w > 150) text(ctx, '77 recipes', x + w - 14, y + 34, `italic 400 16px ${GEORGIA}`, '#b33a2f', { align: 'right' });
      };
      const tileOrb = (x, y, w, h) => {
        card(x, y, w, h, c2, 'rgba(0,0,0,.12)');
        const cx = x + w * 0.5 + ((e.seed % 5) - 2) * (w * 0.035), cy = y + h * 0.46;
        softBlob(ctx, cx, cy, Math.min(w, h) * 0.5, '#ffffff', 0.4, 'screen');
        circle(ctx, cx + Math.sin(t * 0.5 + (e.seed % 4)) * 5, cy, Math.min(w, h) * 0.21 + (e.seed % 3) * 3, rgba('#ffffff', 0.75));
        text(ctx, 'OPTICAL', x + 14, y + h - 14, `700 8px ${MONO}`, rgba('#2a1305', 0.75), { ls: 1.8 });
      };
      const tileBars = (x, y, w, h) => {
        card(x, y, w, h, mix(bg, c3, 0.1));
        const n = Math.max(5, Math.floor((w - 28) / 16));
        const gap = (w - 28) / n;
        for (let i = 0; i < n; i++) {
          const hh = 12 + (h - 54) * Math.abs(Math.sin(t * 1.1 + i * 0.7 + (e.seed % 9))) * 0.85 + ((i + e.seed) % 3) * 5;
          ctx.fillStyle = i % 2 ? c1 : c4;
          rr(ctx, x + 16 + i * gap, y + h - 18 - hh, Math.min(9, gap * 0.55), hh, 3); ctx.fill();
        }
      };
      const tileDots = (x, y, w, h) => {
        card(x, y, w, h, c3, 'rgba(0,0,0,.1)');
        const cols = Math.max(3, Math.floor((w - 24) / 28)), rows = Math.max(2, Math.floor((h - 24) / 26));
        const gx = (w - 24) / Math.max(1, cols - 1), gy = (h - 24) / Math.max(1, rows - 1);
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const on = (i + j + Math.floor(t) + e.seed) % 4 === 0;
          circle(ctx, x + 12 + i * gx, y + 12 + j * gy, on ? 9 : 5, on ? c1 : rgba(c4, 0.5), null);
        }
      };
      const tileCta = (x, y, w, h) => {
        card(x, y, w, h, cream, 'rgba(0,0,0,.1)');
        const fs = Math.min(30, h * 0.28);
        text(ctx, '速览', x + 18, y + h * 0.52, `700 ${fs}px ${SANS}`, '#141414');
        text(ctx, 'QUICK PREVIEW', x + 18, y + h * 0.52 + 22, `700 8px ${MONO}`, rgba('#141414', 0.6), { ls: 1.4 });
        const ax = x + w - 32, ay = y + h * 0.46;
        circle(ctx, ax, ay, 18, '#141414');
        text(ctx, '↗', ax, ay + 6, `600 16px ${SANS}`, cream, { align: 'center' });
        if (w > 240) {
          line(ctx, x + 96, y + h * 0.3, x + w - 64, y + h * 0.3, rgba('#141414', 0.16), 1);
          for (let i = 0; i < 3; i++) line(ctx, x + 172, y + h * 0.3 + 10 + i * 7, x + w - 64 - i * 22, y + h * 0.3 + 10 + i * 7, rgba('#141414', 0.22), 1.4);
        }
      };

      const layout = (e.seed >>> 5) % 3;
      if (layout === 0) {
        tileHero(16, 16, 300, 242);
        tileKpi(326, 16, 144, 116);
        tileRings(480, 16, 144, 116);
        tileType(326, 142, 298, 116);
        tileOrb(16, 268, 144, 116);
        tileBars(170, 268, 144, 116);
        tileDots(324, 268, 144, 116);
        tileCta(478, 268, 146, 116);
      } else if (layout === 1) {
        tileKpi(16, 16, 144, 116);
        tileRings(170, 16, 144, 116);
        tileHero(324, 16, 300, 242);
        tileType(16, 142, 188, 116);
        tileOrb(214, 142, 100, 116);
        tileBars(16, 268, 144, 116);
        tileDots(170, 268, 144, 116);
        tileCta(324, 268, 300, 116);
      } else {
        tileHero(16, 16, 196, 368);
        tileType(222, 16, 196, 150);
        tileKpi(428, 16, 100, 116);
        tileRings(538, 16, 86, 116);
        tileOrb(222, 176, 92, 116);
        tileBars(324, 176, 94, 116);
        tileDots(428, 142, 196, 116);
        tileCta(428, 268, 196, 116);
      }
      addGrain(ctx, e.seed, 0.16, 'overlay', 0);
      vignette(ctx, 0.22, '#000');

    } else if (v === 'micro') {
      fillAll(ctx, lin(ctx, 0, 0, W, H, [[0, mix(bg, c3, 0.14)], [0.6, bg], [1, '#06080b']]));
      softBlob(ctx, 130, 90, 240, c2, 0.18, 'screen');
      softBlob(ctx, 540, 320, 260, c3, 0.16, 'screen');
      // floating product card
      const flip = ((e.seed >>> 12) & 1) === 1;
      const mx = (flip ? 444 : 192) + ((e.seed >>> 3) % 5 - 2) * 11;
      const my = 195 + ((e.seed >>> 6) % 3 - 1) * 9;
      const rot = (flip ? 0.065 : -0.065) + ((e.seed >>> 9) % 7) * 0.021 * (flip ? -1 : 1);
      ctx.save();
      ctx.translate(mx, my); ctx.rotate(rot);
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 18;
      rr(ctx, -128, -104, 256, 208, 22);
      ctx.fillStyle = lin(ctx, -128, -104, 128, 104, [[0, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,.05)']]);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = rgba('#ffffff', 0.24); ctx.lineWidth = 1.2; ctx.stroke();
      rr(ctx, -106, -82, 212, 78, 14); ctx.fillStyle = rgba(c1, 0.16); ctx.fill();
      circle(ctx, -74, -44, 20, c1, null);
      text(ctx, r.pick(['Tactile Kit', 'Soft Focus', 'Motion Lab', 'Cursor Play', 'Hover Study']), -42, -50, `700 19px ${SANS}`, c4);
      text(ctx, r.pick(['micro-interaction study', 'easing & feedback 01', 'motion detail kit', 'hover state research']), -42, -32, `500 9px ${MONO}`, rgba(c4, 0.55), { ls: 1 });
      line(ctx, -106, 14, 106, 14, rgba('#ffffff', 0.14), 1);
      rr(ctx, -106, 26, 104 - (e.seed % 3) * 16, 8, 4); ctx.fillStyle = rgba(c4, 0.22); ctx.fill();
      rr(ctx, -106, 42, 72 + (e.seed % 4) * 8, 8, 4); ctx.fillStyle = rgba(c4, 0.14); ctx.fill();
      // lime button
      const hover = 0.5 + 0.5 * Math.sin(t * 1.6);
      ctx.save();
      ctx.shadowColor = rgba(c1, hover > 0.5 ? 0.6 : 0.25); ctx.shadowBlur = 18 + hover * 12;
      rr(ctx, -106, 62, 142, 34, 17); ctx.fillStyle = c1; ctx.fill();
      ctx.restore();
      text(ctx, r.pick(['Hover me  →', 'Press me  →', 'Drag me  →', 'Tap here  →']), -35, 84, `700 11px ${MONO}`, '#12190a', { align: 'center', ls: 1.2 });
      ctx.restore();
      // tooltip
      ctx.save(); ctx.translate(mx + (flip ? -8 : 8), my - 102 + Math.sin(t * 1.2) * 3);
      rr(ctx, -64, -18, 128, 36, 10); ctx.fillStyle = '#f3f5f7'; ctx.fill();
      polygon(ctx, [[-8, 18], [8, 18], [0, 27]]); ctx.fillStyle = '#f3f5f7'; ctx.fill();
      text(ctx, r.pick(['HOVER · 120MS', 'EASE · 240MS', 'PRESS · 80MS', 'DRAG · 60FPS']), 0, 4, `700 10px ${MONO}`, '#16181c', { align: 'center', ls: 1 });
      ctx.restore();
      // cursor
      const cx = mx + (flip ? -188 : 188) + Math.sin(t * 0.9 + (e.seed % 5)) * 13, cy = my + 34 + Math.cos(t * 1.1 + (e.seed % 3)) * 8;
      // ripple
      const ph = mod(t * 0.7, 1);
      circle(ctx, cx + 6, cy + 8, 14 + ph * 54, null, rgba(c1, (1 - ph) * 0.55), 2);
      ctx.save(); ctx.translate(cx, cy);
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
      polygon(ctx, [[0, 0], [0, 42], [11, 32], [19, 50], [27, 46], [19, 29], [33, 28]]);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#16181c'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.restore();
      // side chips
      const chipX1 = flip ? 38 : 484, chipX2 = flip ? 52 : 470;
      rr(ctx, chipX1, 76, 118, 32, 16); ctx.fillStyle = rgba('#ffffff', 0.07); ctx.fill(); ctx.strokeStyle = rgba('#ffffff', 0.2); ctx.stroke();
      text(ctx, r.pick(['ease-out 240ms', 'spring 0.42 · 18', 'cubic-bezier', 'delay 80ms']), chipX1 + 59, 96, `600 9px ${MONO}`, rgba(c4, 0.75), { align: 'center' });
      rr(ctx, chipX2, 292, 132, 36, 18); ctx.fillStyle = rgba(c1, 0.12); ctx.fill(); ctx.strokeStyle = rgba(c1, 0.5); ctx.stroke();
      circle(ctx, chipX2 + 20, 310, 7, c1); text(ctx, 'cursor: pointer', chipX2 + 34, 314, `600 9px ${MONO}`, rgba(c1, 0.9));
      stamp(ctx, 'MICRO-INTERACTION / 0' + (1 + (e.seed % 9)), flip ? 606 : 34, 38, c4, 8.5, 0.62, flip ? 'right' : 'left');
      stamp(ctx, '60 FPS', flip ? 34 : 606, 372, c1, 8.5, 0.75, flip ? 'left' : 'right');
      addGrain(ctx, e.seed, 0.18, 'overlay', 0);
      vignette(ctx, 0.42, '#000');
    }
  };

  /* ───────────────────────── public API ───────────────────────── */

  function prepare(entry) {
    const theme = (root.ATLAS_THEMES || {})[entry.theme];
    if (!theme) throw new Error('Unknown theme: ' + entry.theme);
    if (!RENDERERS[theme.renderer]) throw new Error('Unknown renderer: ' + theme.renderer);
    return { theme, renderer: RENDERERS[theme.renderer] };
  }

  /**
   * Draw a swatch into a canvas.
   * @param {HTMLCanvasElement} canvas
   * @param {object} entry  enriched atlas entry
   * @param {object} [opts] { time: seconds, width: css px, height: css px, dpr: number }
   */
  function draw(canvas, entry, opts) {
    opts = opts || {};
    const theme = (root.ATLAS_THEMES || {})[entry.theme];
    if (!theme) throw new Error('Unknown theme: ' + entry.theme);
    const renderer = RENDERERS[theme.renderer];
    if (!renderer) throw new Error('Unknown renderer: ' + theme.renderer);
    const ctx = canvas.getContext('2d');
    const cw = canvas.width, ch = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.save();
    ctx.scale(cw / W, ch / H);
    // ensure the clip covers the full 640x400 logical frame
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    const time = typeof opts.time === 'number' ? opts.time : (entry.id % 17) * 0.37;
    const e = {
      entry, theme, key: entry.theme, variant: theme.variant,
      pal: paletteFor(theme, entry.seed || 1), seed: entry.seed || 1, t: time,
      rng: new RNG((entry.seed || 1) ^ 0x9e3779b9)
    };
    drawLabels = opts.labels !== false;
    try {
      renderer(ctx, e);
    } finally {
      drawLabels = true;
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  /** Resize a canvas to its CSS box (with DPR) and render. */
  function drawResponsive(canvas, entry, opts) {
    opts = opts || {};
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(opts.dpr || root.devicePixelRatio || 1, 2);
    const w = Math.max(160, Math.round((rect.width || 640) * dpr));
    const h = Math.max(100, Math.round((rect.height || 400) * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    draw(canvas, entry, opts);
  }

  root.TextureEngine = {
    W, H, THEMES: null,
    renderers: RENDERERS,
    draw, drawResponsive,
    _util: { mulberry32, RNG, hexRGB, fbm, vnoise }
  };
})(typeof window !== 'undefined' ? window : globalThis);

