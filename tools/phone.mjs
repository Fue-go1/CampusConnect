/**
 * tools/phone.mjs — try CampusConnect on a phone over Wi-Fi.
 *
 *   node tools/phone.mjs          (port 5512)
 *   node tools/phone.mjs 6000     (another port)
 *
 * Serves the project folder to your local network (Live Server here only
 * listens on 127.0.0.1, which a phone cannot reach) and prints a QR code in
 * the terminal. Scan it with the phone's camera; the phone must be on the
 * same Wi-Fi as this computer. Stop with Ctrl+C.
 *
 * Over plain http on a network address the browser does not run service
 * workers, so offline mode and Install are off on the phone. Everything else
 * works. For the full PWA, use the deployed HTTPS site (README, section 2).
 *
 * Only the app's own files are served: hidden files and folders (.git,
 * .vscode) and paths outside the project are refused.
 */
import http from 'node:http';
import os from 'node:os';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcode from '../vendor/qrcode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 5512;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/** The file a URL path maps to, or null if it is outside the project or hidden. */
function resolveFile(urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (rel.split('/').some((part) => part.startsWith('.'))) return null;
  const file = path.resolve(ROOT, `.${rel}`);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;
  return file;
}

const server = http.createServer(async (req, res) => {
  let file = resolveFile(req.url || '/');
  if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache', // always the newest files while testing
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

/**
 * This computer's addresses on the local network (IPv4, not loopback):
 * Wi-Fi first, then wired, and virtual adapters (VMware, VirtualBox, WSL,
 * Docker), which a phone cannot reach, last.
 */
function lanAddresses() {
  const rank = (name) => {
    if (/vmware|virtualbox|vbox|vethernet|hyper-v|wsl|docker|loopback|bluetooth|tailscale|zerotier/i.test(name)) return 3;
    if (/wi-?fi|wlan|wireless|^wl/i.test(name)) return 0;
    if (/ethernet|^en|^eth/i.test(name)) return 1;
    return 2;
  };
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, list]) => (list || [])
      .filter((a) => a.family === 'IPv4' && !a.internal)
      .map((a) => ({ ip: a.address, rank: rank(name) })))
    .sort((a, b) => a.rank - b.rank)
    .map((a) => a.ip);
}

/** The QR code as text: two rows of modules per line, dark on light. */
function qrText(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const margin = 4; // the quiet zone scanners need around the code
  const dark = (r, c) => r >= 0 && c >= 0 && r < n && c < n && qr.isDark(r, c);
  const lines = [];
  for (let r = -margin; r < n + margin; r += 2) {
    let line = '';
    for (let c = -margin; c < n + margin; c++) {
      const top = dark(r, c);
      const bottom = dark(r + 1, c);
      // Light modules are drawn as blocks so the code shows on dark terminals.
      line += top && bottom ? ' ' : top ? '▄' : bottom ? '▀' : '█';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE'
    ? `Port ${PORT} is in use. Try another: node tools/phone.mjs ${PORT + 1}`
    : err.message);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanAddresses();
  if (!ips.length) {
    console.log(`Serving on http://localhost:${PORT}/ but no Wi-Fi or network connection was found.`);
    return;
  }
  const url = `http://${ips[0]}:${PORT}/`;
  console.log(`\nCampusConnect on your phone\n\n${qrText(url)}\n`);
  console.log(`Scan with the phone's camera, or type: ${url}`);
  if (ips.length > 1) console.log(`Other addresses: ${ips.slice(1).map((ip) => `http://${ip}:${PORT}/`).join('  ')}`);
  console.log('The phone must be on the same Wi-Fi. If it cannot connect, allow Node.js through Windows Firewall (private networks).');
  console.log('Press Ctrl+C to stop.\n');
});
