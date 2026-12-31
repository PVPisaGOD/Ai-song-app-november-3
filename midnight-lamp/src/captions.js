import { clamp, SPEED } from './util.js';
const SP = { M: ['LORD MOTHWICK', '#f0b877'], P: ['PIP', '#8fd3e8'], G: ['ADMIRAL GLIMM', '#7ff0cf'], O: ['MOSS', '#c9d67a'] };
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
  c.lines.forEach((l, li) => { const lw = width(l); let x = (bw - lw) / 2; const y = 64 * u + lh * (li + .78), sp = g.measureText(' ').width; for (const [t, t0] of l) { const tw = g.measureText(t).width, on = i === cur && !noiseLine(l); const a = (s - t0) / SPEED, pop = on ? 1 + Math.min(.1, .55 * sp / tw) * Math.exp(-a * 12) : 1; g.save(); g.translate(x + tw / 2, y - fs * .32); g.scale(pop, pop); g.fillStyle = on ? col : noiseLine(l) ? '#c9c9d6' : '#fff'; g.fillText(t, -tw / 2, fs * .32); g.restore(); x += tw + sp; i++; } }); g.restore();
}
/** opening title card */
export function drawTitle(g, W, H, s) {
  if (s > 3) return; const u = W / 1080, o = clamp(s / .5) * clamp((3 - s) / .5); g.save(); g.globalAlpha = o; g.translate(W / 2, 330 * u); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 30 * u;
  g.fillStyle = '#f6e7c4'; g.font = `${60 * u}px Kalam`; g.fillText('The', 0, -120 * u); g.font = `${150 * u}px Anton`; g.fillText('MIDNIGHT', 0, 30 * u); g.fillStyle = '#f0a35a'; g.fillText('LAMP', 0, 195 * u); g.restore();
}
