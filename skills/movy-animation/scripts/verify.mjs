#!/usr/bin/env node
// movy-verify — headless QA harness for movy.js scene scripts.
//
// Serves a scene through the local movy editor, opens it in headless Chrome/Edge,
// reads the compiled timeline (duration + markers), captures checkpoint PNGs at
// requested times, and optionally renders the final video (webm / png tar).
//
// Zero npm dependencies. Node >= 22 (uses global WebSocket/fetch). Needs Chrome or Edge.
//
// Usage:
//   node verify.mjs <scene.js> [--times 0.5,2,3.5] [--out dir] [--export webm|png]
//                               [--port 8976] [--movy <movy-repo-root>] [--keep]
//
// Exit code 0 on clean run (no console/page errors and no 404s), 1 otherwise.

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

// ---------------------------------------------------------------- args

function parseArgs(argv) {
  const out = { _: [], times: [], export: '', keep: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    const take = () => { i++; return next; };
    if (key === 'keep') out.keep = true;
    else if (key === 'times') out.times = String(take() || '').split(',').map(Number).filter((n) => !Number.isNaN(n));
    else if (key === 'out') out.out = take();
    else if (key === 'export') out.export = take();
    else if (key === 'port') out.port = Number(take());
    else if (key === 'movy') out.movy = take();
    else if (key === 'timeout') out.timeout = Number(take());
    else if (key === 'chrome') out.chrome = take();
    else throw new Error(`unknown option --${key}`);
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

// ---------------------------------------------------------------- locate movy

function findMovyRoot(startDir, explicit) {
  const candidates = [];
  if (explicit) candidates.push(explicit);
  if (process.env.MOVY_HOME) candidates.push(process.env.MOVY_HOME);
  // walk up from the scene directory and from cwd, looking for a built movy repo
  for (const base of [startDir, process.cwd()]) {
    let dir = path.resolve(base);
    for (let depth = 0; depth < 8; depth++) {
      candidates.push(dir);
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  for (const c of candidates) {
    const root = path.resolve(c);
    if (fs.existsSync(path.join(root, 'bin', 'movy.js')) && fs.existsSync(path.join(root, 'package.json'))) {
      return root;
    }
  }
  return null;
}

function findChrome(explicit) {
  const list = [
    explicit,
    process.env.CHROME_PATH,
    process.env.AB_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  for (const p of list) if (fs.existsSync(p)) return p;
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    try {
      const p = execFileSync('which', [name], { encoding: 'utf8' }).trim();
      if (p && fs.existsSync(p)) return p;
    } catch {}
  }
  return null;
}

// ---------------------------------------------------------------- CDP client

class Cdp {
  constructor(wsUrl) {
    this.ws = null;
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    this.network = [];
    this.wsUrl = wsUrl;
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', () => rej(new Error('CDP websocket error')), { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) p.reject(new Error(JSON.stringify(m.error)));
        else p.resolve(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails || {};
        this.errors.push({ kind: 'exception', text: String(d.exception?.description || d.text || 'exception') });
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push({ kind: 'console', text: m.params.args.map((a) => a.value ?? a.description ?? '').join(' ') });
      } else if (m.method === 'Network.responseReceived' && m.params.response?.status >= 400) {
        this.network.push(`${m.params.response.status} ${m.params.response.url}`);
      }
    });
    return this;
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }
      }, 120000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval failed');
    }
    return r.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

// ---------------------------------------------------------------- main

const args = parseArgs(process.argv.slice(2));
const sceneArg = args._[0];
if (!sceneArg) {
  console.error('Usage: node verify.mjs <scene.js> [--times 0.5,2] [--out dir] [--export webm|png] [--movy <repo>] [--keep]');
  process.exit(2);
}
const scene = path.resolve(sceneArg);
if (!fs.existsSync(scene)) { console.error(`scene not found: ${scene}`); process.exit(2); }
const sceneBase = path.basename(scene);
const sceneName = sceneBase.replace(/\.[^.]+$/, '');

const movyRoot = findMovyRoot(path.dirname(scene), args.movy);
if (!movyRoot) {
  console.error('Cannot locate a movy checkout (bin/movy.js + package.json). Pass --movy <repo-root> or set MOVY_HOME.');
  process.exit(2);
}
if (!fs.existsSync(path.join(movyRoot, 'dist', 'movy.js'))) {
  console.error(`movy dist missing at ${path.join(movyRoot, 'dist', 'movy.js')}. Run "npm run build" in ${movyRoot} first.`);
  process.exit(2);
}
const chromePath = findChrome(args.chrome);
if (!chromePath) { console.error('No Chrome/Edge found. Pass --chrome <path> or set CHROME_PATH.'); process.exit(2); }

// Default output dir lives under the OS temp dir — never inside the project / skill folder,
// so a plain check run leaves no artefacts behind.
const outDir = path.resolve(args.out || path.join(os.tmpdir(), 'movy-check', sceneName));
fs.mkdirSync(outDir, { recursive: true });

const port = args.port || await freePort();
const cdpPort = await freePort();
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movy-verify-'));
const log = (...a) => console.log(...a);
// bin/movy.js drops a jsconfig.json next to the scene for editor IntelliSense; remember whether
// it already existed so cleanup can remove the one this run created.
const jsconfigPath = path.join(path.dirname(scene), 'jsconfig.json');
const jsconfigExisted = fs.existsSync(jsconfigPath);

let server = null;
let chrome = null;
let cdp = null;
let exitCode = 0;

async function cleanup() {
  try {
    if (args.export) {
      // make sure browser has flushed downloads
      await sleep(300);
    }
  } catch {}
  try { cdp?.close(); } catch {}
  if (chrome && !args.keep) {
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
      else chrome.kill('SIGKILL');
    } catch {}
  }
  if (server && !args.keep) {
    try {
      if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
      else server.kill('SIGKILL');
    } catch {}
  }
  if (!args.keep) {
    try {
      if (!jsconfigExisted && fs.existsSync(jsconfigPath)) fs.rmSync(jsconfigPath, { force: true });
    } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

try {
  // 1) start movy editor server for the scene's directory
  server = spawn(process.execPath, [path.join(movyRoot, 'bin', 'movy.js'), scene, '--port', String(port), '--no-open'], {
    cwd: movyRoot,
    stdio: 'ignore',
    windowsHide: true,
  });
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) { ready = true; break; }
    } catch {}
    await sleep(250);
  }
  if (!ready) throw new Error(`movy server failed to start on port ${port}`);

  // 2) launch headless browser
  chrome = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--window-size=1280,900',
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true });

  let wsUrl = null;
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
      const t = list.find((x) => x.type === 'page');
      if (t?.webSocketDebuggerUrl) { wsUrl = t.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(200);
  }
  if (!wsUrl) throw new Error('headless browser did not expose a CDP page');

  cdp = await new Cdp(wsUrl).connect();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Network.enable');
  const dlDir = path.join(outDir, '_downloads');
  if (args.export) {
    fs.rmSync(dlDir, { recursive: true, force: true });
    fs.mkdirSync(dlDir, { recursive: true });
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true });
  }

  // 3) open the editor with the scene
  // 场景在仓库示例目录里时用相对 examples 根的路径（?file=basic/arrow.js），和自己运行 movy 一致。
  const examplesRoot = path.join(movyRoot, 'src', 'examples');
  const relToExamples = path.relative(examplesRoot, scene).split(path.sep).join('/');
  const queryFile = !relToExamples.startsWith('..') && !path.isAbsolute(relToExamples) ? relToExamples : sceneBase;
  const pageUrl = `http://127.0.0.1:${port}/?file=${encodeURIComponent(queryFile)}`;
  await cdp.send('Page.navigate', { url: pageUrl });

  // wait until inner iframe has a canvas
  let hasCanvas = false;
  for (let i = 0; i < 120; i++) {
    try {
      hasCanvas = await cdp.eval(`!!(document.querySelector('iframe') && document.querySelector('iframe').contentDocument && document.querySelector('iframe').contentDocument.querySelector('canvas'))`);
    } catch {}
    if (hasCanvas) break;
    await sleep(200);
  }
  if (!hasCanvas) throw new Error('scene iframe did not render a canvas');
  await sleep(1500); // let fonts/images/textures settle

  // 4) read the compiled timeline: attach a message listener in the parent, then trigger the editor's RUN
  await cdp.eval(`(() => { window.__movyTl = null; if (!window.__movyTlHooked) { window.__movyTlHooked = true; window.addEventListener('message', (e) => { if (e.data && e.data.type === 'scriptLoaded') window.__movyTl = e.data.timeline; }); } return true; })()`);
  // click RUN (or Ctrl+Enter) to reload the iframe and receive scriptLoaded again
  const clicked = await cdp.eval(`(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /RUN/i.test(b.innerText || ''));
    if (btn) { btn.click(); return 'button'; }
    return null;
  })()`);
  if (!clicked) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 2 });
  }
  // wait for the fresh iframe canvas + timeline
  let timeline = null;
  for (let i = 0; i < 150; i++) {
    await sleep(200);
    try {
      const raw = await cdp.eval(`window.__movyTl ? JSON.stringify(window.__movyTl) : null`);
      const canvasOk = await cdp.eval(`!!(document.querySelector('iframe') && document.querySelector('iframe').contentDocument && document.querySelector('iframe').contentDocument.querySelector('canvas'))`);
      if (raw && canvasOk) { timeline = JSON.parse(raw); break; }
    } catch {}
  }
  if (!timeline) throw new Error('timeline was not reported by the editor (scene may have thrown on load)');
  await sleep(1000);

  const duration = Number(timeline.duration || 0);
  const markers = (timeline.markers || []).map((m) => ({ name: m.name, t: Number(m.time) }));
  log(`scene:    ${scene}`);
  log(`duration: ${duration.toFixed(2)}s   markers: ${markers.length ? markers.map((m) => `${m.name}@${m.t.toFixed(2)}`).join(', ') : '(none)'}`);

  // 5) checkpoint captures: hold the iframe timeline at t by re-seeking every frame
  //    (playback keeps running after seek), then crop a real page screenshot.
  //    WebGL canvas.toDataURL() is blank without preserveDrawingBuffer in headless.
  if (args.times.length && !args.export) {
    for (const t of args.times) {
      const p = Math.min(Math.max(t, 0), Math.max(duration, 0));
      await cdp.eval(`(() => {
        if (window.__movyHoldTimer) clearInterval(window.__movyHoldTimer);
        const f = document.querySelector('iframe');
        window.__movyHoldTimer = setInterval(() => f.contentWindow.postMessage({ type: 'seek', position: ${p} }, '*'), 16);
        return true;
      })()`);
      await sleep(250);
      const rectRaw = await cdp.eval(`(() => { const r = document.querySelector('iframe').getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, width: r.width, height: r.height }); })()`);
      const rect = JSON.parse(rectRaw);
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: Math.max(0, rect.x), y: Math.max(0, rect.y), width: Math.max(1, rect.width), height: Math.max(1, rect.height), scale: 1 },
      });
      await cdp.eval(`(() => { clearInterval(window.__movyHoldTimer); window.__movyHoldTimer = null; return true; })()`);
      const file = path.join(outDir, `t-${p.toFixed(2)}.png`);
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      log(`capture:  ${file}  (seek ${p.toFixed(2)}s)`);
    }
  }

  // 6) optional full render
  if (args.export) {
    const format = args.export === true ? 'webm' : args.export;
    if (!['webm', 'png', 'webm-fast'].includes(format)) throw new Error(`bad --export format: ${format}`);
    const t0 = Date.now();
    await cdp.eval(`window.exportVideo({ name: ${JSON.stringify(sceneName)}, format: ${JSON.stringify(format)} })`);
    const expected = format === 'png' ? `${sceneName}.tar` : `${sceneName}.webm`;
    const timeoutMs = args.timeout || Math.max(60000, Math.round((duration || 10) * 8000) + 30000);
    // 导出落点：新版编辑器上传到服务端 .movy-exports；旧行为走浏览器下载目录。
    const exportsDir = path.join(movyRoot, '.movy-exports');
    const serverFile = path.join(exportsDir, expected);
    let source = null;
    const startedAt = Date.now();
    const serverExistedBefore = fs.existsSync(serverFile);
    const serverMtimeBefore = serverExistedBefore ? fs.statSync(serverFile).mtimeMs : 0;
    while (Date.now() - startedAt < timeoutMs) {
      await sleep(400);
      if (fs.existsSync(path.join(dlDir, expected))) {
        // wait for the size to settle (download still in flight)
        const s1 = fs.statSync(path.join(dlDir, expected)).size;
        await sleep(400);
        const s2 = fs.existsSync(path.join(dlDir, expected)) ? fs.statSync(path.join(dlDir, expected)).size : -1;
        if (s1 === s2 && s2 > 0) { source = { file: path.join(dlDir, expected), meta: path.join(dlDir, `${sceneName}.json`), from: 'download' }; break; }
      }
      // 服务端文件：新文件或 mtime 更新过才算本次导出，避免读到上一次的旧产物。
      if (fs.existsSync(serverFile)) {
        const stat = fs.statSync(serverFile);
        const fresh = !serverExistedBefore || stat.mtimeMs > serverMtimeBefore + 1;
        if (fresh && stat.size > 0) {
          await sleep(300);
          source = { file: serverFile, meta: path.join(exportsDir, `${sceneName}.json`), from: 'server' };
          break;
        }
      }
    }
    if (!source) throw new Error(`export timed out after ${timeoutMs} ms (${expected} not produced)`);
    const finalPath = path.join(outDir, expected);
    fs.copyFileSync(source.file, finalPath);
    log(`exported: ${finalPath}  (${fs.statSync(finalPath).size} bytes, ${((Date.now() - t0) / 1000).toFixed(1)}s, via ${source.from})`);
    if (fs.existsSync(source.meta)) {
      fs.copyFileSync(source.meta, path.join(outDir, `${sceneName}.json`));
      log(`metadata: ${path.join(outDir, `${sceneName}.json`)}`);
    }
    if (format === 'png') {
      // quick sanity: count frames in the tar
      const tar = fs.readFileSync(finalPath);
      let off = 0; let frames = 0;
      while (off + 512 <= tar.length) {
        const name = tar.slice(off, off + 100).toString().replace(/\0/g, '');
        if (!/[^\u0000]/.test(name)) break;
        const size = parseInt(tar.slice(off + 124, off + 136).toString().replace(/\0/g, '').trim(), 8);
        frames += 1;
        off += 512 + Math.ceil(size / 512) * 512;
      }
      log(`frames:   ${frames}  (${(frames / 30).toFixed(2)}s assumed at 30fps)`);
    }
  }

  // 7) console / network report
  await sleep(300);
  const errs = cdp.errors.slice();
  const nets = cdp.network.slice();
  if (nets.length) log(`network errors:\n  ${nets.join('\n  ')}`);
  if (errs.length) log(`console/page errors:\n  ${errs.map((e) => `  [${e.kind}] ${e.text}`).join('\n')}`);
  if (errs.length || nets.length) exitCode = 1;
  if (!errs.length && !nets.length) log('errors:   none');
  log(`outDir:   ${outDir}`);
} catch (err) {
  console.error(`verify failed: ${err.message}`);
  exitCode = 1;
} finally {
  await cleanup();
}
process.exit(exitCode);