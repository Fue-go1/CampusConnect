/**
 * qr.js
 * Renders a QR code as an inline SVG using the local QR library in
 * /vendor/qrcode.mjs (Kazuhiko Arase, MIT licence). It is stored locally,
 * not loaded from a CDN, so check-in codes still work offline.
 */
import qrcode from '../../vendor/qrcode.mjs';
import { esc } from '../utils.js';

/**
 * @param {string} text   what the code contains
 * @param {string} label  accessible description, e.g. "Check-in code for Open Mic Night"
 */
export function qrSvg(text, label) {
  try {
    const qr = qrcode(0, 'M'); // 0 = pick the smallest size that fits; M = 15% error correction
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const margin = 4; // the "quiet zone" scanners need around the code
    const size = n + margin * 2;
    let path = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) path += `M${c + margin} ${r + margin}h1v1h-1z`;
      }
    }
    return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges">
      <rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#1F1927"/></svg>`;
  } catch (err) {
    console.error('QR code failed', err);
    return `<p class="notice notice--error">Could not draw the code. Show this instead: <code>${esc(text)}</code></p>`;
  }
}
