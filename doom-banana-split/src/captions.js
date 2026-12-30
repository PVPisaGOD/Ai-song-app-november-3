import { clamp, SPEED } from './util.js';
const SP = { D: ['DOOM', '#7dfb91'], V: ['VENDOR', '#ff62a5'], T: ['THANOS', '#a78bff'], B: ['BIG BRUNO', '#f5e25c'], S: ['DOOM', '#7dfb91'] };
/** draw the caption box for reel time s (seconds before the speed-up) */
export function drawCaptions(g, W, H, caps, s) {
  const c = caps.find(c => s >= c.a && s < c.b); if (!c) return; const [label, col] = SP[c.sp], u = W / 1080, noiseLine = l => c.sp === 'S' || l[0][0].startsWith('(');
  let fs = 58 * u; const font = l => noiseLine(l) ? `italic 700 ${fs}px Rubik` : `800 ${fs}px Rubik`; const width = l => { g.font = font(l); return g.measureText(l.map(w => w[0]).join(' ')).width; };
  const max = 850 * u; let w = Math.max(...c.lines.map(width)); if (w > max) { fs *= max / w; w = Math.max(...c.lines.map(width)); }
  const lh = fs * 1.32, padX = 44 * u, bw = Math.max(w + padX * 2, 250 * u), bh = c.lines.length * lh + 88 * u, cx = W / 2, cy = H * .688;
  const age = (s - c.a) / SPEED, k = 1 - Math.exp(-age * 26) * Math.cos(age * 30) * .16, out = clamp((c.b - s) / .07);
  g.save(); g.globalAlpha = clamp(age / .05) * out; g.translate(cx, cy); g.scale(k, k); g.translate(-bw / 2, -bh / 2);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 26 * u; g.shadowOffsetY = 8 * u; g.fillStyle = 'rgba(13,13,22,.93)'; g.beginPath(); g.roundRect(0, 0, bw, bh, 24 * u); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 2 * u; g.stroke(); g.fillStyle = col; g.beginPath(); g.roundRect(bw / 2 - 58 * u, -3 * u, 116 * u, 8 * u, 4 * u); g.fill();
  g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.font = `800 ${27 * u}px Rubik`; g.fillText(label, bw / 2, 42 * u);
  const all = c.lines.flat(); let cur = 0; all.forEach((x, i) => { if (s >= x[1]) cur = i; }); let i = 0; g.textAlign = 'left';
  c.lines.forEach((l, li) => { const lw = width(l); let x = (bw - lw) / 2; const y = 64 * u + lh * (li + .78), sp = g.measureText(' ').width; for (const [t, t0] of l) { const tw = g.measureText(t).width, on = i === cur && !noiseLine(l) && c.sp !== 'B'; const a = (s - t0) / SPEED, pop = on ? 1 + Math.min(.1, .55 * sp / tw) * Math.exp(-a * 12) : 1; g.save(); g.translate(x + tw / 2, y - fs * .32); g.scale(pop, pop); g.fillStyle = on ? col : noiseLine(l) ? '#c9c9d6' : '#fff'; g.fillText(t, -tw / 2, fs * .32); g.restore(); x += tw + sp; i++; } }); g.restore();
}
/** opening title card */
export function drawTitle(g, W, H, s) {
  if (s > 2.0) return; const u = W / 1080, a = s / SPEED, k = 1 - Math.exp(-a * 14) * Math.cos(a * 22) * .5, o = clamp((2 - s) / .35); g.save(); g.globalAlpha = o; g.translate(W / 2, 215 * u); g.scale(k, k); g.rotate(-.012); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#0c0d16'; g.strokeStyle = '#f2d544'; g.lineWidth = 7 * u; g.beginPath(); g.roundRect(-315 * u, -105 * u, 630 * u, 212 * u, 30 * u); g.fill(); g.stroke(); g.font = `${88 * u}px Anton`; g.fillStyle = '#fff'; g.fillText('DOOM WANTS A', 0, -10 * u); g.fillStyle = '#f7dc4b'; g.fillText('BANANA SPLIT', 0, 86 * u); g.restore();
}
export function drawPlate(g, W, H, s, a, b) { // "Big Bruno" wooden name plate
  if (s < a || s > b) return; const u = W / 1080, t = (s - a) / SPEED, k = 1 - Math.exp(-t * 11) * Math.cos(t * 20), y = H * .672 + (1 - Math.min(1, t * 8)) * 160 * u; g.save(); g.globalAlpha = clamp((b - s) / .08) * clamp(t * 12); g.translate(W / 2, y); g.scale(k, k); g.rotate(-.035);
  g.fillStyle = '#4f9d3a'; for (const d of [-1, 1]) for (const r of [-.5, .1, .7]) { g.save(); g.translate(d * 395 * u, 0); g.scale(d, 1); g.rotate(r); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(50 * u, -34 * u, 112 * u, 0); g.quadraticCurveTo(50 * u, 34 * u, 0, 0); g.fill(); g.restore(); }
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24 * u; g.fillStyle = '#6b4226'; g.beginPath(); g.roundRect(-400 * u, -118 * u, 800 * u, 236 * u, 18 * u); g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = '#4a2b17'; g.lineWidth = 3 * u; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(-392 * u, (-118 + i * 40) * u); g.bezierCurveTo(-120 * u, (-126 + i * 40) * u, 140 * u, (-106 + i * 40) * u, 392 * u, (-118 + i * 40) * u); g.stroke(); }
  g.fillStyle = '#c9c3b6'; for (const x of [-1, 1]) for (const v of [-1, 1]) { g.beginPath(); g.arc(x * 372 * u, v * 92 * u, 9 * u, 0, 7); g.fill(); } g.fillStyle = '#1f6b34'; g.strokeStyle = '#f5e25c'; g.lineWidth = 6 * u; g.beginPath(); g.arc(0, -140 * u, 56 * u, 0, 7); g.fill(); g.stroke(); g.lineWidth = 17 * u; g.lineCap = 'round'; g.beginPath(); g.arc(-10 * u, -158 * u, 34 * u, .25, 1.75); g.stroke();
  g.textAlign = 'center'; g.font = `${118 * u}px Anton`; g.fillStyle = '#2b180b'; g.fillText('BIG BRUNO', 4 * u, 38 * u); g.fillStyle = '#f7dc4b'; g.fillText('BIG BRUNO', 0, 32 * u); g.font = `800 ${32 * u}px Rubik`; g.fillStyle = '#fff'; g.fillText('KEEPER OF THE YELLOW GOODS', 0, 88 * u); g.restore();
}
