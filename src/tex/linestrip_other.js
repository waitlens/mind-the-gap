// The platform strip map for a line other than the Northern (the station a
// wrong train leaves you at): one horizontal line in the line's colour,
// every station a tick, interchanges a ring, labels leaning away alternately
// above and below, and a "You are here" marker. Same manner as tex/linestrip.js.
import { HEAD_FONT, fitText } from './canvas.js';

const INK = '#16213f', BOX = '#1c3f94', PANEL = '#f6f6f1';

// info: from arrivalInfo() — { name, lineName, stations, inter }; color: the line's colour
export function drawOtherStrip(ctx, w, h, info, color) {
  ctx.fillStyle = PANEL; ctx.fillRect(0, 0, w, h);
  const fr = Math.max(2, h * 0.03);
  ctx.strokeStyle = '#5f6467'; ctx.lineWidth = fr; ctx.strokeRect(fr / 2, fr / 2, w - fr, h - fr);
  // title block, bottom right
  ctx.fillStyle = color; ctx.fillRect(w * 0.845, h * 0.76, w * 0.14, h * 0.16);
  // (white lettering, except on the pale lines)
  ctx.fillStyle = info.line === 'jubilee' || info.line === 'victoria' ? '#10131c' : '#fff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  fitText(ctx, info.lineName, w * 0.125, h * 0.1, HEAD_FONT);
  ctx.fillText(info.lineName, w * 0.915, h * 0.845);

  const st = info.stations, n = st.length;
  const x0 = w * 0.035, dx = (w * 0.9) / (n - 1), y = h * 0.5;
  const r = Math.max(2, h * 0.022), lw = Math.max(2, h * 0.026), size = Math.min(h * 0.054, dx * 0.62 + h * 0.02);
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + dx * (n - 1), y); ctx.stroke();
  st.forEach((name, i) => {
    const x = x0 + i * dx, up = i % 2 === 0, cur = name === info.name, big = cur || !!info.inter[name] || i === 0 || i === n - 1;
    ctx.strokeStyle = color; ctx.lineWidth = lw * 0.7;
    if (big) { ctx.fillStyle = cur ? BOX : '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, 7); ctx.fill(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + (up ? -r * 1.6 : r * 1.6)); ctx.stroke(); }
    // the label, leaning away from its tick
    ctx.save();
    ctx.translate(x, y + (up ? -r * 2.2 : r * 2.2)); ctx.rotate(up ? -0.87 : 0.87);
    ctx.font = `400 ${size}px ${HEAD_FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const short = name.replace('Heathrow Terminals', 'Heathrow T').replace('Heathrow Terminal', 'Heathrow T').replace(' St. Pancras', '');
    if (cur) { const wt = ctx.measureText(short).width; ctx.fillStyle = BOX; ctx.fillRect(size * 0.55, -size * 0.62, wt + size * 0.7, size * 1.24); }
    ctx.fillStyle = cur ? '#fff' : INK;
    ctx.fillText(short, size * 0.9, 0);
    ctx.restore();
  });
  // "You are here", under the line (or over it, if the label hangs below)
  const i = st.indexOf(info.name);
  if (i < 0) return;
  const x = Math.min(w - size * 3.6, Math.max(size * 3.6, x0 + i * dx)), xt = x0 + i * dx, down = i % 2 === 0, s = down ? 1 : -1;
  ctx.fillStyle = BOX;
  ctx.beginPath(); ctx.moveTo(xt, y + s * r * 2.2); ctx.lineTo(xt - r * 1.6, y + s * r * 4.6); ctx.lineTo(xt + r * 1.6, y + s * r * 4.6); ctx.fill();
  const by = down ? y + r * 4.5 : y - r * 4.5 - size * 1.5;
  ctx.fillRect(x - size * 3.4, by, size * 6.8, size * 1.5);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 ${size}px ${HEAD_FONT}`;
  ctx.fillText('You are here', x, by + size * 0.8);
}
