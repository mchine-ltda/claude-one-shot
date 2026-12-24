#!/usr/bin/env node
// The one-shot command line. Run it inside a film folder. `node cli.mjs help` lists everything.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import {spawn, spawnSync} from 'node:child_process'; import {fileURLToPath} from 'node:url'; import {once} from 'node:events';

const ENGINE = path.dirname(fileURLToPath(import.meta.url)), PROJECT = process.cwd();
const HELP = `one-shot: coded 3D films with no cuts

  new <folder>                      start a film from the template
  stills <t1,t2,...>                contact sheet of moments (seconds) -> out/stills.jpg
         --cols 6 --scale 0.3 --samples 8
  video                             render the picture -> out/silent.mp4
         --samples 6                quick draft (leave out for final quality)
         --from 3 --to 6            only part of it (seconds)
         --jobs 2                   browsers working side by side
  words <whisper.json>              word timings from a Whisper JSON file -> words.json
  finish                            picture + audio/mix.wav -> out/film.mp4 (the only video it leaves;
                                    run it again after changing the sound, no new render needed)
  check [file]                      cuts, loop, length and loudness of out/film.mp4
`;
const [cmd, ...rest] = process.argv.slice(2), args = [], opt = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[++i]; else args.push(rest[i]);
const num = (k, d) => { if (opt[k] === undefined) return d; const n = Number(opt[k]); if (!Number.isFinite(n) || n < 0) die(`--${k} needs a number`); return n; };
function die(m) { console.error(m); process.exit(1); }
const out = f => { fs.mkdirSync(path.join(PROJECT, 'out'), {recursive: true}); return path.join(PROJECT, 'out', f); };
const needFilm = () => { if (!fs.existsSync(path.join(PROJECT, 'film.js'))) die('No film.js here. Run this inside a film folder, or start one: new <folder>'); };
function run(bin, a, o = {}) {
  const r = spawnSync(bin, a, {maxBuffer: 1 << 30, ...o});
  if (r.error?.code === 'ENOENT') die(`${bin} is not installed`);
  if (r.status) die(`${bin} failed:\n${r.stderr}`);
  return r;
}

const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml'};
/** one browser showing the film; every frame it posts goes to `sink` */
async function openFilm(sink) {
  let chromium; try { ({chromium} = await import('playwright-core')); } catch { die(`The engine is not installed. Run: npm install --prefix "${ENGINE}"`); }
  const server = http.createServer(async (q, s) => {
    try {
      if (q.method === 'POST') { const b = []; for await (const d of q) b.push(d); await sink(Buffer.concat(b)); return s.end('ok'); }
      const url = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      const [root, rel] = url === '/' ? [ENGINE, 'index.html'] : url.startsWith('/engine/') ? [ENGINE, url.slice(8)] : [PROJECT, url.slice(1)];
      const file = path.resolve(root, rel);
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { s.writeHead(404); return s.end(); }
      s.writeHead(200, {'content-type': MIME[path.extname(file)] || 'application/octet-stream'}); fs.createReadStream(file).pipe(s);
    } catch (e) { s.writeHead(500); s.end(String(e)); }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const launch = {headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]};
  let browser;
  for (const o of process.env.CHROME_PATH ? [{executablePath: process.env.CHROME_PATH}] : [{channel: 'chrome'}, {channel: 'msedge'}]) { try { browser = await chromium.launch({...launch, ...o}); break; } catch (e) { var why = e; } }
  if (!browser) { server.close(); die(`Could not open Chrome or Edge. Install one, or set CHROME_PATH.\n${why.message.split('\n')[0]}`); }
  const page = await browser.newPage({viewport: {width: 540, height: 960}}), errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error('film.js:', e.message); });
  page.on('console', m => { if (['error', 'warning', 'log'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 600)); });
  const close = async () => { await browser.close(); server.close(); };
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  for (let i = 0; !(await page.evaluate(() => !!window.film)); i++) { if (errors.length || i > 300) { await close(); die('The film did not load.'); } await new Promise(r => setTimeout(r, 100)); }
  const info = await page.evaluate(() => ({duration: film.duration, fps: film.fps, frames: film.frames}));
  return {page, errors, close, ...info};
}
function encoder(a) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', ...a], {stdio: ['pipe', 'inherit', 'inherit']});
  ff.on('error', () => die('ffmpeg is not installed')); ff.stdin.on('error', () => {});
  const closed = once(ff, 'close');
  return {write: b => new Promise(r => ff.stdin.write(b, r)), end: async () => { ff.stdin.end(); const [code] = await closed; if (code) die('ffmpeg could not write the file'); }};
}

async function stills() {
  needFilm();
  const times = (args[0] || '').split(',').map(Number); if (!args[0] || times.some(t => !Number.isFinite(t))) die('Give me moments in seconds: stills 0,1.5,3');
  const cols = Math.min(num('cols', 6), times.length), k = num('scale', .3), file = out('stills.jpg');
  const enc = encoder(['-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', `scale=${Math.round(1080 * k)}:${Math.round(1920 * k)},tile=${cols}x${Math.ceil(times.length / cols)}:padding=4`, '-frames:v', '1', '-q:v', '3', file]);
  const f = await openFilm(enc.write);
  await f.page.evaluate(([t, n]) => film.stills(t, n), [times, num('samples', 8)]); await enc.end(); await f.close(); console.log(file);
}

async function video() {
  needFilm();
  const jobs = Math.max(1, Math.round(num('jobs', 1))), n = num('samples', 0), t0 = Date.now(), parts = []; let count = 0, total = 0;
  const work = async k => {
    const file = out(`part-${k}.mp4`); parts[k] = file; let enc;
    const f = await openFilm(async b => { await enc.write(b); if (++count % 60 === 0) console.log(`${count}/${total} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s`); });
    const a = Math.round(num('from', 0) * f.fps), b = Math.min(f.frames, Math.round(num('to', f.duration) * f.fps)); total = b - a; if (total < jobs) { await f.close(); die('Nothing to render in that range'); }
    enc = encoder(['-f', 'image2pipe', '-framerate', String(f.fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file]);
    await f.page.evaluate(([x, y, n]) => film.range(x, y, n), [a + Math.floor(total * k / jobs), a + Math.floor(total * (k + 1) / jobs), n]); await enc.end(); await f.close();
    if (f.errors.length) die('The film threw errors while rendering.');
  };
  await Promise.all(Array.from({length: jobs}, (_, k) => work(k)));
  const list = out('parts.txt'), file = out('silent.mp4'); fs.writeFileSync(list, parts.map(p => `file '${path.basename(p)}'`).join('\n'));
  run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', list, '-c', 'copy', file]); [...parts, list].forEach(p => fs.rmSync(p));
  console.log(`${file}  (${count} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}

function create() {
  if (!args[0]) die('Name a folder: new my-film');
  const dir = path.resolve(PROJECT, args[0]); if (fs.existsSync(dir) && fs.readdirSync(dir).length) die(`${dir} already has files in it`);
  fs.cpSync(path.join(ENGINE, '..', 'template'), dir, {recursive: true}); console.log(`${dir}\nNext: cd there and run  stills 0,2,4,6,8,10`);
}

function words() {
  if (!args[0]) die('Give me a Whisper JSON file made with word timestamps');
  const j = JSON.parse(fs.readFileSync(path.resolve(PROJECT, args[0]), 'utf8')), raw = (j.words || (j.segments || []).flatMap(s => s.words || [])), list = [];
  for (const w of raw) { const text = (w.word ?? w.text ?? '').trim(); if (!text) continue; // whisper splits "5.6" into "5" ".6"
    if (/^[.,'’-]/.test(text) && list.length) { list.at(-1).w += text; list.at(-1).e = w.end; } else list.push({w: text, s: w.start, e: w.end}); }
  if (!list.length) die('No word timings in that file. Run Whisper with word timestamps switched on.');
  fs.writeFileSync(path.join(PROJECT, 'words.json'), '[\n' + list.map(w => JSON.stringify(w)).join(',\n') + '\n]\n'); console.log(`words.json: ${list.length} words\n${list.map(w => w.w).join(' ')}`);
}

function finish() {
  // one video is kept: the picture is copied, never compressed again, and the silent render goes once it is inside film.mp4
  const silent = out('silent.mp4'), a = path.join(PROJECT, 'audio/mix.wav'), file = out('film.mp4'), tmp = out('film.tmp.mp4'), v = fs.existsSync(silent) ? silent : file;
  if (!fs.existsSync(v)) die('Render the picture first: video'); if (!fs.existsSync(a)) die('Make the sound first: python3 score.py');
  run('ffmpeg', ['-v', 'error', '-y', '-i', v, '-i', a, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, file); fs.rmSync(silent, {force: true}); console.log(file);
}

function check() {
  const file = args[0] ? path.resolve(PROJECT, args[0]) : out('film.mp4'); if (!fs.existsSync(file)) die(`No file at ${file}`);
  const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file]).stdout), v = info.streams.find(s => s.codec_type === 'video'), a = info.streams.find(s => s.codec_type === 'audio');
  const w = 90, h = 160, z = w * h, px = run('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-']).stdout, n = px.length / z, fps = v.r_frame_rate.split('/').reduce((x, y) => x / y);
  const diff = (i, k) => { let s = 0; for (let p = 0; p < z; p++) s += Math.abs(px[i * z + p] - px[k * z + p]); return s / z; };
  const d = Array.from({length: n - 1}, (_, i) => diff(i, i + 1)), hits = [];
  d.forEach((x, i) => { const near = d.slice(Math.max(0, i - 6), i + 7).filter((_, k) => k !== Math.min(i, 6)).sort((p, q) => p - q), m = near[near.length >> 1]; if (x > 6 && x > m * 4) hits.push(`${((i + 1) / fps).toFixed(2)}s (${x.toFixed(0)}, neighbours ${m.toFixed(0)})`); });
  console.log(`picture   ${v.width}x${v.height}, ${n} frames, ${(n / fps).toFixed(2)}s at ${fps} fps`);
  console.log(hits.length ? `jumps     look at: ${hits.join(', ')}` : 'jumps     none: nothing in it looks like a cut');
  const loop = diff(n - 1, 0); console.log(`loop      last frame differs from the first by ${loop.toFixed(2)} of 255${loop < 1 ? ': seamless' : ''}`);
  if (!a) return console.log('sound     none');
  const e = String(run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']).stderr), last = r => [...e.matchAll(r)].at(-1)?.[1];
  console.log(`sound     ${last(/I:\s+(-?[\d.]+|-inf) LUFS/g)} LUFS, peak ${last(/Peak:\s+(-?[\d.]+|-inf) dBFS/g)} dBFS, ${Number(a.duration).toFixed(2)}s`);
}

const commands = {new: create, stills, video, words, finish, check};
if (!commands[cmd]) { console.log(HELP); process.exit(!cmd || cmd === 'help' ? 0 : 1); }
await commands[cmd]();
