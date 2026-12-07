// Headless test of the train you can board (run `npm run build` first):
//   1. board: walk through an open doorway, ride, be held in the tunnel, hear
//      the driver, arrive at a station on another line, step off; the wrong
//      line must count as a wrong turn.
//   2. do not board: the doors shut, the train leaves, nothing else changes.
//   3. an expected ride: one station up the Northern line, no wrong turn.
// Options: --mobile (phone viewport with touch), --shots=dir (save pictures).
// Skips (exit 0) without puppeteer-core or Chrome, like tests/smoke.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist');
const args = process.argv.slice(2), mobile = args.includes('--mobile');
const shots = (args.find((a) => a.startsWith('--shots=')) || '').slice(8);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist) || !fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function main() {
  if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('ride: dist/ not found — run `npm run build` first'); process.exit(1); }
  let puppeteer;
  try { puppeteer = (await import('puppeteer-core')).default; } catch { console.log('ride: puppeteer-core not installed — skipped'); return; }
  const exe = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((c) => c && fs.existsSync(c));
  if (!exe) { console.log('ride: no Chrome binary found — skipped'); return; }
  const server = await serve(), url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const errors = [];
  let failed = false;
  const watchdog = setTimeout(() => { console.error('ride: timed out'); process.exit(1); }, 170000);
  try {
    const page = await browser.newPage();
    await page.setViewport(mobile ? { width: 390, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 720 });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game && window.__game.ready, { timeout: 20000 });
    await page.evaluate(() => window.__game.start());
    const ev = (fn, ...a) => page.evaluate(fn, ...a);
    const state = () => ev(() => { const s = window.__game.state; return { ride: s.ride, rides: s.rides, train: s.train, station: s.station, wrongTurns: s.wrongTurns, wrongTrains: s.wrongTrains, progress: s.progress, wrong: s.wrong, to: s.rideTo, hold: s.rideHold, caption: s.caption, drawCalls: s.drawCalls, triangles: s.triangles, errors: s.errors, segment: s.segment }; });
    const until = async (what, test, ms = 30000) => {
      const t0 = Date.now();
      for (;;) { const s = await state(); if (test(s)) return s; if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(s)}`); await sleep(150); }
    };
    const check = (ok, msg) => { if (!ok) throw new Error(msg); };
    const shot = async (name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${mobile ? 'mobile_' : ''}${name}.png`) }); } };
    const scene = (o) => ev((opts) => { const d = window.__game.debug; d.scene('ride', opts); d.hush(); }, o);

    // --- 1. board, ride through the stop, arrive on another line
    await scene({ state: 'doors', outcome: 'wrong', to: 'central', hold: 'red', x: -0.4 });
    const s0 = await until('doors open', (s) => s.ride === 'doors');
    const platform = { dc: s0.drawCalls, tri: s0.triangles };
    await ev(() => window.__game.debug.input(0, 1));                 // walk forward, through the doorway
    await until('aboard', (s) => s.ride === 'aboard' || s.ride === 'moving', 8000);
    const inCar = await until('moving', (s) => s.ride === 'moving', 12000);
    check(inCar.rides === 1 && inCar.segment === 'ride', 'not in the car after boarding');
    await sleep(1200);                                               // (still walking: the car must hold you)
    const cost = await state();
    check((await ev(() => window.__game.debug.local().type)) === 'ride', 'walked out of a moving train');
    await ev(() => { window.__game.debug.input(0, 0); window.__game.debug.ride('stop'); });
    await until('the stop', (s) => s.ride === 'stop', 5000);
    await ev(() => window.__game.debug.ride('announce'));
    const said = await until('the driver', (s) => s.ride === 'announce' && /Ladies and gentlemen.*red signal/.test(s.caption), 8000);
    check(said.hold === 'red', `wrong hold: ${said.hold}`);
    await ev(() => window.__game.debug.ride('resume'));
    await until('resume', (s) => s.ride === 'resume', 5000);
    await ev(() => window.__game.debug.ride('arrive'));
    const arr = await until('doors open at the far end', (s) => s.ride === 'arrive' && /^"This is /.test(s.caption), 20000);
    check(['Holborn', 'Chancery Lane', 'Lancaster Gate'].includes(arr.station), `not a Central line station: ${arr.station}`);
    check(arr.wrongTurns === 1 && arr.wrongTrains === 1 && arr.progress === 0 && arr.wrong > 1, `the wrong line did not count: ${JSON.stringify(arr)}`);
    const sign = await ev(() => { const n = window.__game.game.world.current, it = n.built.items.find((q) => q.label === 'read line diagram'); return it.text; });
    check(/^Central line\./.test(sign) && sign.includes(arr.station), `the diagram is not the Central line's: ${sign}`);
    // step off: turn to the open doors and walk
    await ev(() => { const d = window.__game.debug; d.look(Math.PI, 0); d.input(0, 1); });
    const off = await until('stepping off', (s) => s.ride === '', 8000);
    await ev(() => window.__game.debug.input(0, 0));
    check(off.segment === 'platform' && off.station === arr.station, 'not on the platform after stepping off');
    await ev(() => new Promise((r) => { const g = window.__game.game, t = setInterval(() => { if (!g.ride.busy) { clearInterval(t); r(); } }, 200); }));
    console.log(`ride: boarded → held ("${said.hold}") → ${arr.station}; wrongTurns ${arr.wrongTurns}; riding costs ${cost.drawCalls} draw calls / ${cost.triangles} triangles (platform with train: ${platform.dc} / ${platform.tri})`);

    // --- 2. do not board
    await scene({ state: 'doors' });
    await until('doors open', (s) => s.ride === 'doors');
    await until('doors shut', (s) => s.ride === '' && s.train === 'dwell', 20000);
    const gone = await until('the train has left', (s) => s.train === 'depart' || s.train === 'idle', 12000);
    await shot('06_not_boarded_departed');
    check(gone.rides === 0 && gone.wrongTurns === 0 && gone.segment === 'platform' && gone.progress === 1, `not boarding changed something: ${JSON.stringify(gone)}`);
    await ev(() => window.__game.debug.input(0, 1)); await sleep(600);
    check((await state()).segment === 'platform', 'cannot walk on after the train left');
    await ev(() => window.__game.debug.input(0, 0));
    console.log('ride: not boarding → doors shut, train left, nothing changed');

    // --- 3. an expected ride
    await scene({ state: 'doors', outcome: 'right' });
    await until('doors open', (s) => s.ride === 'doors');
    check(await ev(() => window.__game.debug.board()), 'could not board');
    await ev(() => window.__game.debug.ride('arrive'));
    const ok = await until('arrival', (s) => s.ride === 'arrive' && /^"This is /.test(s.caption), 20000);
    check(ok.station === 'Chalk Farm' && ok.progress === 2 && ok.wrongTurns === 0, `expected ride went wrong: ${JSON.stringify(ok)}`);
    console.log(`ride: expected ride → ${ok.station}, progress ${ok.progress}, no wrong turn`);
    const end = await state();
    check(!end.errors, `the game loop caught ${end.errors} error(s)`);
  } catch (e) { failed = true; console.error('ride: FAILED —', e.message); } finally { clearTimeout(watchdog); await browser.close(); server.close(); }
  if (errors.length) { failed = true; console.error(`ride: ${errors.length} page error(s):`); for (const e of errors.slice(0, 20)) console.error('  ' + e); }
  if (failed) process.exit(1);
  console.log('ride: OK');
}

main().catch((e) => { console.error(e); process.exit(1); });
