import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));

function listExamples() {
  const base = path.resolve(root, 'src');
  return (function traverse(d) {
    const children = [];
    fs.readdirSync(`${base}/${d}`).forEach((f) => {
      if (f.endsWith('.js')) {
        children.push({ name: f, children: [], path: `${d}/${f}` });
      } else if (fs.statSync(`${base}/${d}/${f}`).isDirectory()) {
        children.push({ name: f, children: traverse(`${d}/${f}`) });
      }
    });
    return children;
  })('examples');
}

// Assets copied to dist root (contents of assets/, examples/, mathjax/).
const staticDirs = [
  { from: 'node_modules/mathjax/es5', to: 'mathjax', url: '/mathjax/' },
  { from: 'assets', to: '.', url: '/' },
  { from: 'src/examples', to: 'examples', url: '/examples/' },
];

const mimeTypes = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.obj': 'text/plain',
  '.css': 'text/css',
};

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
        res.setHeader('Content-Type', mimeTypes[path.extname(file)] || 'application/octet-stream');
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

export default defineConfig(({ command, mode }) => {
  const isLib = mode === 'lib';
  const isBuild = command === 'build';
  const isProdBuild = isBuild && !isLib;

  const alias = {
    movy: path.resolve(root, 'src/movy.ts'),
    // Node-only fallbacks referenced by seedrandom.
    fs: path.resolve(root, 'src/utils/empty.js'),
    crypto: path.resolve(root, 'src/utils/empty.js'),
  };

  const define = {
    __EXAMPLES__: JSON.stringify(listExamples()),
    __MOVY_MODULE__: JSON.stringify(isProdBuild ? './movy.js' : '/src/movy.ts'),
    __MOVY_STYLES__: JSON.stringify(isProdBuild ? './movy.css' : null),
  };

  if (isLib) {
    return {
      resolve: { alias },
      build: {
        outDir: 'dist',
        emptyOutDir: false,
        lib: {
          entry: path.resolve(root, 'src/movy.ts'),
          formats: ['es'],
          fileName: () => 'movy.js',
          cssFileName: 'movy',
        },
      },
    };
  }

  return {
    plugins: [vue(), staticFilesPlugin()],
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