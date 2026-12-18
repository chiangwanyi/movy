#!/usr/bin/env node
'use strict';

// movy 本地服务器：托管 dist/ 静态文件 + 实例/导出管理 API。
// 用法：movy [file.js] [--port 8080] [--no-open] [--content dir]
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const minimist = require('minimist');

const projectRoot = path.resolve(__dirname, '..');
const distPath = path.resolve(projectRoot, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svm': 'image/svg+xml',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webm': 'video/webm',
  '.tar': 'application/x-tar',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.obj': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function createExampleFile(file) {
  // 自动创建空白场景脚本。
  if (!fs.existsSync(file)) {
    fs.writeFileSync(
      file,
      `import * as mo from "movy";

mo.addText("Hello, Movy!", {
  scale: 0.8,
  color: "yellow",
}).grow();
`
    );
  }
}

function createJsConfig(file, baseUrl, contentPath) {
  // 为 VSCode 生成 jsconfig.json（IntelliSense）。
  const jsconfig = path.resolve(path.dirname(file), 'jsconfig.json');
  if (fs.existsSync(jsconfig)) return;
  const paths = [`${baseUrl}/*`];
  if (contentPath) paths.push(`${contentPath}/*`);
  const include = ['*.js', `${baseUrl}/*`];
  if (contentPath) include.push(`${contentPath}/*`);
  fs.writeFileSync(
    jsconfig,
    JSON.stringify(
      {
        compilerOptions: {
          module: 'es6',
          target: 'es2016',
          jsx: 'preserve',
          baseUrl: '.',
          paths: { '*': paths },
        },
        include,
        exclude: ['node_modules', '**/node_modules/*'],
      },
      null,
      2
    )
  );
}

function sendFile(res, file, downloadName) {
  const ext = path.extname(file).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  if (downloadName) res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  fs.createReadStream(file).pipe(res);
}

function openBrowser(url) {
  try {
    const cmd =
      process.platform === 'win32'
        ? { command: 'cmd', args: ['/c', 'start', '', url] }
        : process.platform === 'darwin'
          ? { command: 'open', args: [url] }
          : { command: 'xdg-open', args: [url] };
    const child = spawn(cmd.command, cmd.args, { stdio: 'ignore', detached: true });
    child.unref();
  } catch {
    // 打不开浏览器不影响服务
  }
}

(async () => {
  const argv = minimist(process.argv.slice(2));
  const file = argv._.length > 0 ? path.resolve(argv._[0]) : undefined;
  const port = argv.port ? parseInt(argv.port, 10) : 8080;

  if (file) {
    createExampleFile(file);
    createJsConfig(file, 'movy', argv.content);
  }

  const { createApi } = await import(pathToFileURL(path.join(projectRoot, 'server', 'api.mjs')).href);
  const exampleRoot = path.resolve(projectRoot, 'src', 'examples');
  const instanceDirs = [];
  // 仓库示例目录内置为只读示例；传进来的文件若在示例目录里，就不再把它当可写实例目录。
  if (file && path.dirname(file) !== exampleRoot && !path.dirname(file).startsWith(exampleRoot + path.sep)) {
    // 实例目录优先于 dist；场景脚本同目录的其他 .js 一起列出来，供实例管理。
    instanceDirs.push({ dir: path.dirname(file), label: path.basename(path.dirname(file)) });
  }
  if (argv.content) {
    const dir = path.resolve(argv.content);
    if (dir !== exampleRoot) instanceDirs.push({ dir, label: path.basename(dir) });
  }
  const api = createApi({ root: projectRoot, exportDir: '.movy-exports', instanceDirs });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        const handled = await api.handleApi(req, res, url);
        if (!handled) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'not found' }));
        }
        return;
      }

      const urlPath = decodeURIComponent(url.pathname);
      // 1) 用户正在编辑的场景文件目录（file 所在目录 / --content），优先于 dist
      for (const d of instanceDirs) {
        const candidate = path.resolve(d.dir, `.${urlPath}`.replace(/^\.\//, ''));
        if (candidate.startsWith(d.dir + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          sendFile(res, candidate);
          return;
        }
      }
      // 2) dist 静态资源
      const staticFile = path.resolve(distPath, `.${urlPath}`.replace(/^\.\//, ''));
      if (staticFile.startsWith(distPath) && fs.existsSync(staticFile) && fs.statSync(staticFile).isFile()) {
        sendFile(res, staticFile);
        return;
      }
      // 3) 单页回退
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        sendFile(res, indexPath);
        return;
      }
      res.statusCode = 404;
      res.end('Not found');
    } catch (err) {
      res.statusCode = 500;
      res.end(String((err && err.message) || err));
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`端口 ${port} 已被占用，请用 --port 指定其他端口`);
      process.exit(1);
    }
    throw err;
  });

  server.listen(port, '0.0.0.0', () => {
    const open = argv.open !== undefined ? argv.open : true;
    if (!open) return;
    // 仓库示例用相对示例目录的路径；用户场景用相对其所在目录的文件名。
    let rel = '';
    if (file) {
      const inExamples = path.dirname(file) === exampleRoot || path.dirname(file).startsWith(exampleRoot + path.sep);
      rel = inExamples
        ? path.relative(exampleRoot, file).split(path.sep).join('/')
        : path.basename(file);
    }
    const query = rel ? `?file=${encodeURIComponent(rel)}` : '';
    openBrowser(`http://localhost:${port}/${query}`);
  });
})();