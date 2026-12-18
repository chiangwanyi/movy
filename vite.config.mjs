import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createApi, CONTENT_TYPES } from './server/api.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));

// 开发/预览模式下挂载与 bin/movy.js 相同的实例/导出管理 API。
// 额外传入 MYOV_INSTANCES_DIR 可指定实例目录；默认用仓库根 .movy-instances 作为可写实例目录。
function apiPlugin() {
  const api = createApi({
    root,
    exportDir: '.movy-exports',
    instanceDirs: [
      {
        dir: process.env.MOVY_INSTANCES_DIR || path.join(root, '.movy-instances'),
        label: '我的项目',
      },
    ],
  });
  const staticDirs = [
    { path: path.join(root, 'node_modules/mathjax/es5'), url: '/mathjax/' },
    { path: path.join(root, 'assets'), url: '/' },
    { path: path.join(root, 'src/examples'), url: '/examples/' },
  ];
  return {
    name: 'movy-api',
    configureServer(server) {
      server.middlewares.use(
        api.createMiddleware(staticDirs, path.join(root, 'index.html'))
      );
    },
    configurePreviewServer(server) {
      server.middlewares.use(
        api.createMiddleware(staticDirs, path.join(root, 'dist', 'index.html'))
      );
    },
  };
}

// Assets copied to dist root (contents of assets/, examples/, mathjax/).
const staticDirs = [
  { from: 'node_modules/mathjax/es5', to: 'mathjax' },
  { from: 'assets', to: '.' },
  { from: 'src/examples', to: 'examples' },
];

function copyContents(fromDir, toDir) {
  fs.mkdirSync(toDir, { recursive: true });
  for (const entry of fs.readdirSync(fromDir, { withFileTypes: true })) {
    fs.cpSync(path.join(fromDir, entry.name), path.join(toDir, entry.name), { recursive: true });
  }
}

function staticFilesPlugin() {
  return {
    name: 'movy-static-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const candidates = [];
        if (urlPath.startsWith('/mathjax/')) {
          candidates.push(path.join(root, 'node_modules/mathjax/es5', urlPath.slice('/mathjax/'.length)));
        }
        if (urlPath.startsWith('/examples/')) {
          candidates.push(path.join(root, 'src/examples', urlPath.slice('/examples/'.length)));
        }
        candidates.push(path.join(root, 'assets', urlPath.replace(/^\/+/, '')));
        const file = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (!file) {
          next();
          return;
        }
        res.setHeader('Content-Type', CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      for (const { from, to } of staticDirs) {
        copyContents(path.resolve(root, from), path.resolve(root, 'dist', to));
      }
    },
  };
}

// seedrandom 会探测 Node 内置模块 fs / crypto；浏览器构建里用虚拟空模块顶掉。
function emptyNodeBuiltinPlugin() {
  return {
    name: 'movy-empty-node-builtin',
    resolveId(id) {
      if (id === 'fs' || id === 'crypto') {
        return '\0movy-empty';
      }
      return null;
    },
    load(id) {
      if (id === '\0movy-empty') {
        return 'export default {};';
      }
      return null;
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const isLib = mode === 'lib';
  const isBuild = command === 'build';
  const isProdBuild = isBuild && !isLib;

  const alias = {
    movy: path.resolve(root, 'src/movy.ts'),
  };

  const define = {
    __MOVY_MODULE__: JSON.stringify(isProdBuild ? './movy.js' : '/src/movy.ts'),
  };

  if (isLib) {
    return {
      plugins: [emptyNodeBuiltinPlugin()],
      resolve: { alias },
      build: {
        outDir: 'dist',
        emptyOutDir: false,
        lib: {
          entry: path.resolve(root, 'src/movy.ts'),
          formats: ['es'],
          fileName: () => 'movy.js',
        },
      },
    };
  }

  return {
    plugins: [emptyNodeBuiltinPlugin(), vue(), tailwindcss(), apiPlugin(), staticFilesPlugin()],
    resolve: { alias },
    define,
    base: './',
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 4096,
    },
  };
});