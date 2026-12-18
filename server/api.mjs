// 实例（场景脚本）与导出文件的文件系统管理 API。
// 仅依赖 Node 内置模块；挂在 bin/movy.js、Vite dev 和 vite preview 上共用。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORMATS = { webm: 'webm', 'webm-fast': 'webm', png: 'tar', json: 'json' };
const CONTENT_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.webm': 'video/webm',
  '.tar': 'application/x-tar',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.obj': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.md': 'text/markdown; charset=utf-8',
};

export function safeName(name) {
  const n = String(name || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(n) || n.includes('..')) return null;
  return n;
}

// 实例/文件夹名允许中文、空格等常见字符，但拒绝路径分隔符、控制字符和 Windows 保留名。
const RESERVED_WIN_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function safeSegment(name, max = 80) {
  const n = String(name == null ? '' : name).trim();
  if (!n || n.length > max) return null;
  if (n === '.' || n === '..' || n.includes('..')) return null;
  if (/[. ]$/.test(n)) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N}._\- ]*$/u.test(n)) return null;
  if (RESERVED_WIN_NAMES.test(n)) return null;
  return n;
}

function safeInstanceName(name) {
  return safeSegment(String(name == null ? '' : name).trim().replace(/\.js$/i, ''));
}

// 把 "a/b" 这样的相对目录规范化为安全形式；非法时返回 null。
function normalizeFolder(folder) {
  if (folder === undefined || folder === null || folder === '') return '';
  if (typeof folder !== 'string') return null;
  const parts = folder.replace(/\\/g, '/').split('/').filter(Boolean);
  const out = [];
  for (const part of parts) {
    if (part === '.' || part === '..') return null;
    const segment = safeSegment(part);
    if (!segment) return null;
    out.push(segment);
  }
  return out.join('/');
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readBody(req, limit = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function streamFile(res, file, type, downloadName) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    send(res, 404, { error: 'not found' });
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', stat.size);
  if (downloadName) {
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  }
  fs.createReadStream(file).pipe(res);
}

export function createApi({ root = REPO_ROOT, exportDir, instanceDirs = [] }) {
  const baseRoot = path.resolve(root);
  const exportsPath = path.resolve(baseRoot, exportDir);
  fs.mkdirSync(exportsPath, { recursive: true });

  // 实例目录：仓库示例（只读）在前，用户目录（可写、可删）在后。
  const dirs = [{ path: path.resolve(baseRoot, 'src/examples'), label: '示例', readonly: true }];
  for (const d of instanceDirs) {
    const abs = path.resolve(d.dir);
    if (!dirs.some((x) => x.path === abs)) {
      fs.mkdirSync(abs, { recursive: true });
      dirs.push({ path: abs, label: d.label || '本地', readonly: false });
    }
  }
  const writeDirs = dirs.filter((d) => !d.readonly);
  const writeDir = writeDirs[writeDirs.length - 1] || null;

  function listDir(dirPath, rel, d) {
    const out = [];
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'jsconfig.json') continue;
      const abs = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        out.push(...listDir(abs, rel ? `${rel}/${entry.name}` : entry.name, d));
      } else if (entry.name.endsWith('.js')) {
        const stat = fs.statSync(abs);
        out.push(makeInfo(d, rel ? `${rel}/${entry.name}` : entry.name, stat));
      }
    }
    return out;
  }

  // 空文件夹也要出现在项目树里，所以单独返回目录列表（相对项目根的路径）。
  function listFolders(dirPath, rel = '', out = []) {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      out.push(childRel);
      listFolders(path.join(dirPath, entry.name), childRel, out);
    }
    return out;
  }

  function pickWriteDir(root) {
    if (!writeDirs.length) return null;
    if (root === undefined || root === null || root === '') return writeDir;
    const abs = path.resolve(String(root));
    return writeDirs.find((d) => d.path === abs) || null;
  }

  function existsInAnyDir(rel) {
    return dirs.some((d) => fs.existsSync(path.resolve(d.path, rel)));
  }

  function makeInfo(d, rel, stat) {
    return {
      folder: d.path,
      path: rel,
      name: path.basename(rel).replace(/\.js$/, ''),
      label: d.label,
      readonly: d.readonly,
      mtime: stat.mtimeMs,
      size: stat.size,
    };
  }

  function resolveInstance(rel) {
    const clean = String(rel || '').replace(/^\/+/, '');
    // 用户目录优先于示例目录，避免示例目录的同名路径挡住用户自己的文件。
    const order = [...dirs].sort((a, b) => Number(a.readonly) - Number(b.readonly));
    for (const d of order) {
      const abs = path.resolve(d.path, clean);
      if (!abs.startsWith(d.path + path.sep)) continue;
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        const relFromDir = path.relative(d.path, abs).split(path.sep).join('/');
        return { abs, rel: relFromDir, dir: d };
      }
    }
    // 只读示例也允许以相对示例根目录的路径访问（?file=basic/arrow.js）。
    const exampleDir = dirs.find((d) => d.readonly);
    if (exampleDir) {
      const abs = path.resolve(exampleDir.path, clean);
      if (abs.startsWith(exampleDir.path + path.sep) && abs.endsWith('.js') && fs.existsSync(abs)) {
        return { abs, rel: path.relative(exampleDir.path, abs).split(path.sep).join('/'), dir: exampleDir };
      }
    }
    return null;
  }

  const exportInfo = (name, stat) => {
    const ext = path.extname(name);
    // 导出完成后会同时生成同名 .json 元数据（markers），列表里不单独显示。
    if (ext === '.json') return null;
    return {
      name,
      format: ext === '.tar' ? 'png' : 'webm',
      size: stat.size,
      mtime: stat.mtimeMs,
    };
  };

  async function handleApi(req, res, url) {
    const method = req.method || 'GET';
    const pathname = url.pathname;
    try {
      // ---- instances ----
      if (pathname === '/api/instances' && method === 'GET') {
        const items = [];
        const order = [...dirs].sort((a, b) => Number(a.readonly) - Number(b.readonly));
        for (const d of order) {
          if (!fs.existsSync(d.path)) continue;
          items.push(...listDir(d.path, '', d));
        }
        items.sort((a, b) => Number(a.readonly) - Number(b.readonly) || b.mtime - a.mtime);
        const folders = [];
        for (const d of dirs) {
          if (!fs.existsSync(d.path)) continue;
          for (const rel of listFolders(d.path)) {
            folders.push({ folder: d.path, path: rel });
          }
        }
        send(res, 200, {
          dirs: dirs.map((d, id) => ({
            id,
            label: d.label,
            readonly: d.readonly,
            path: d.path,
            writable: !d.readonly,
          })),
          items,
          folders,
          writeRoot: writeDir ? writeDir.path : null,
          writeRoots: writeDirs.map((d) => d.path),
        });
        return true;
      }

      if (pathname === '/api/instances' && method === 'POST') {
        if (!writeDirs.length) {
          send(res, 403, { error: '没有可写实例目录：用 movy <你的场景.js> 启动，会在该文件所在目录管理实例' });
          return true;
        }
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        const name = safeInstanceName(body.name);
        if (!name) {
          send(res, 400, { error: '名称只能包含文字、数字、点、下划线和短横线（1-80 个字符）' });
          return true;
        }
        const folder = normalizeFolder(body.folder);
        if (folder === null) {
          send(res, 400, { error: '文件夹路径不合法' });
          return true;
        }
        const targetDir = pickWriteDir(body.root);
        if (!targetDir) {
          send(res, 403, { error: '没有权限在该目录新建实例' });
          return true;
        }
        const rel = folder ? `${folder}/${name}.js` : `${name}.js`;
        const abs = path.resolve(targetDir.path, rel);
        if (!abs.startsWith(targetDir.path + path.sep)) {
          send(res, 400, { error: '路径不合法' });
          return true;
        }
        if (existsInAnyDir(rel)) {
          send(res, 409, { error: `实例 ${name}.js 已存在` });
          return true;
        }
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        const content =
          body.content ||
          `import * as mo from 'movy';\n\nmo.addText('Hello, Movy!', {\n  scale: 0.8,\n  color: 'yellow',\n}).grow();\n`;
        fs.writeFileSync(abs, content, 'utf8');
        send(res, 201, makeInfo(targetDir, rel, fs.statSync(abs)));
        return true;
      }

      // ---- folders ----
      if (pathname === '/api/folders' && method === 'POST') {
        if (!writeDirs.length) {
          send(res, 403, { error: '没有可写实例目录' });
          return true;
        }
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        const name = safeSegment(body.name);
        if (!name) {
          send(res, 400, { error: '文件夹名只能包含文字、数字、点、下划线和短横线（1-80 个字符）' });
          return true;
        }
        const parent = normalizeFolder(body.folder);
        if (parent === null) {
          send(res, 400, { error: '文件夹路径不合法' });
          return true;
        }
        const targetDir = pickWriteDir(body.root);
        if (!targetDir) {
          send(res, 403, { error: '没有权限在该目录新建文件夹' });
          return true;
        }
        const rel = parent ? `${parent}/${name}` : name;
        const abs = path.resolve(targetDir.path, rel);
        if (!abs.startsWith(targetDir.path + path.sep)) {
          send(res, 400, { error: '路径不合法' });
          return true;
        }
        if (fs.existsSync(abs)) {
          send(res, 409, { error: `文件夹 ${rel} 已存在` });
          return true;
        }
        fs.mkdirSync(abs, { recursive: true });
        send(res, 201, { folder: targetDir.path, path: rel, name });
        return true;
      }

      const folderMatch = pathname.match(/^\/api\/folders\/(.+)$/);
      if (folderMatch && method === 'DELETE') {
        const rel = normalizeFolder(decodeURIComponent(folderMatch[1]));
        if (!rel) {
          send(res, 400, { error: '文件夹路径不合法' });
          return true;
        }
        const rootParam = url.searchParams.get('root');
        const roots = rootParam ? [pickWriteDir(rootParam)].filter(Boolean) : writeDirs;
        for (const d of roots) {
          const abs = path.resolve(d.path, rel);
          if (!abs.startsWith(d.path + path.sep)) continue;
          if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
            fs.rmSync(abs, { recursive: true, force: true });
            send(res, 200, { ok: true });
            return true;
          }
        }
        send(res, 404, { error: '文件夹不存在或不可删除' });
        return true;
      }

      const instMatch = pathname.match(/^\/api\/instances\/([^/]+)$/);
      if (instMatch) {
        const rel = decodeURIComponent(instMatch[1]);
        const hit = resolveInstance(rel);
        if (!hit) {
          send(res, 404, { error: '实例不存在' });
          return true;
        }
        if (method === 'GET') {
          send(res, 200, {
            ...makeInfo(hit.dir, hit.rel, fs.statSync(hit.abs)),
            content: fs.readFileSync(hit.abs, 'utf8'),
          });
          return true;
        }
        if (method === 'PUT') {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
          if (typeof body.content !== 'string') {
            send(res, 400, { error: '缺少 content' });
            return true;
          }
          fs.writeFileSync(hit.abs, body.content, 'utf8');
          send(res, 200, makeInfo(hit.dir, hit.rel, fs.statSync(hit.abs)));
          return true;
        }
        if (method === 'DELETE') {
          if (hit.dir.readonly) {
            send(res, 403, { error: '示例只读，不能删除' });
            return true;
          }
          fs.rmSync(hit.abs, { force: true });
          send(res, 200, { ok: true });
          return true;
        }
      }

      // ---- exports ----
      if (pathname === '/api/exports' && method === 'GET') {
        const items = fs
          .readdirSync(exportsPath, { withFileTypes: true })
          .filter((e) => e.isFile() && /\.(webm|tar)$/.test(e.name))
          .map((e) => exportInfo(e.name, fs.statSync(path.join(exportsPath, e.name))))
          .filter(Boolean)
          .sort((a, b) => b.mtime - a.mtime);
        send(res, 200, { dir: exportsPath, items });
        return true;
      }

      if (pathname === '/api/exports' && method === 'POST') {
        const q = url.searchParams;
        const format = FORMATS[q.get('format')] ? q.get('format') : 'webm';
        const name = safeName(q.get('name') || '') || 'untitled';
        const fileName = `${name}.${FORMATS[format]}`;
        const abs = path.join(exportsPath, fileName);
        await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(abs);
          req.pipe(ws);
          ws.on('finish', resolve);
          ws.on('error', reject);
          req.on('error', reject);
        });
        const stat = fs.statSync(abs);
        send(res, 201, exportInfo(fileName, stat));
        return true;
      }

      const expMatch = pathname.match(/^\/api\/exports\/([^/]+)$/);
      if (expMatch) {
        const safe = safeName(decodeURIComponent(expMatch[1]));
        if (!safe || !/\.(webm|tar)$/.test(safe)) {
          send(res, 404, { error: 'not found' });
          return true;
        }
        const abs = path.join(exportsPath, safe);
        if (!fs.existsSync(abs)) {
          send(res, 404, { error: 'not found' });
          return true;
        }
        if (method === 'GET') {
          const type = CONTENT_TYPES[path.extname(safe)] || 'application/octet-stream';
          streamFile(res, abs, type, safe);
          return true;
        }
        if (method === 'DELETE') {
          fs.rmSync(abs, { force: true });
          // 同名的 JSON 元数据一起删掉
          fs.rmSync(abs.replace(/\.(webm|tar)$/, '.json'), { force: true });
          send(res, 200, { ok: true });
          return true;
        }
      }
      return false;
    } catch (err) {
      send(res, 500, { error: String((err && err.message) || err) });
      return true;
    }
  }

  // Vite dev / preview 中间件：/api/* 交给 handleApi，其余按 staticDirs 找静态文件。
  function createMiddleware(staticDirs, indexHtml) {
    return async (req, res, next) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const handled = await handleApi(req, res, url);
        if (!handled) send(res, 404, { error: 'not found' });
        return;
      }
      const urlPath = decodeURIComponent(url.pathname);
      let file = null;
      for (const sd of staticDirs) {
        if (!urlPath.startsWith(sd.url)) continue;
        const candidate = path.join(sd.path, urlPath.slice(sd.url.length));
        if (candidate.startsWith(sd.path) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          file = candidate;
          break;
        }
      }
      if (file) {
        streamFile(res, file, CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
        return;
      }
      if (indexHtml && (urlPath === '/' || urlPath === '/index.html')) {
        streamFile(res, indexHtml, 'text/html; charset=utf-8');
        return;
      }
      next();
    };
  }

  return { handleApi, streamFile, createMiddleware, exportsPath, dirs };
}

export { CONTENT_TYPES, FORMATS };