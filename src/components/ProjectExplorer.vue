<template>
  <aside
    class="flex w-64 shrink-0 flex-col border-r border-border-subtle bg-panel"
    aria-label="实例管理"
    data-testid="project-explorer"
  >
    <div class="flex h-9 shrink-0 items-center justify-between border-b border-border-subtle px-3">
      <span class="text-[10px] font-medium tracking-wider text-gray-500 uppercase">项目</span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="explorer-icon-btn"
          title="新建文件"
          aria-label="新建文件"
          :disabled="disabled || !defaultRoot"
          @click="openCreate('file')"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5">
            <path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M12 12v6M9 15h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
        <button
          type="button"
          class="explorer-icon-btn"
          title="新建文件夹"
          aria-label="新建文件夹"
          :disabled="disabled || !defaultRoot"
          @click="openCreate('folder')"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5">
            <path d="M3 6h7l2 2h9v11H3z" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M13 11v5M10.5 13.5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>

    <div class="shrink-0 px-2 py-2">
      <div class="relative">
        <svg viewBox="0 0 24 24" class="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-gray-600">
          <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.7" />
          <path d="M15 15l5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        <input
          v-model="query"
          type="text"
          placeholder="搜索实例…"
          class="w-full rounded border border-border-subtle bg-surface py-1 pr-7 pl-7 text-xs text-gray-200 outline-none placeholder:text-gray-600 focus:border-accent"
          aria-label="搜索实例"
        />
        <button
          v-if="query"
          type="button"
          class="absolute top-1/2 right-1.5 -translate-y-1/2 text-xs text-gray-500 hover:text-white"
          title="清除搜索"
          @click="query = ''"
        >
          ✕
        </button>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-auto pb-2">
      <div
        v-for="row in rows"
        :key="row.key"
        class="group flex h-7 items-center gap-1 pr-1.5 transition-colors"
        :class="rowClass(row)"
        :data-testid="row.kind === 'folder' ? 'project-folder-row' : 'project-file-row'"
        :data-name="displayName(row)"
        :style="{ paddingLeft: `${6 + row.depth * 12}px` }"
      >
        <button
          v-if="row.kind === 'folder'"
          type="button"
          class="flex h-4 w-4 shrink-0 items-center justify-center rounded text-gray-500 hover:text-white"
          :title="row.expanded ? '折叠' : '展开'"
          @click="toggleFolder(row.node)"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3 w-3 transition-transform"
            :class="row.expanded ? 'rotate-90' : ''"
          >
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>
        <span v-else class="w-4 shrink-0"></span>

        <span v-if="row.kind === 'folder'" class="shrink-0" :class="row.isRoot && row.node.readonly ? 'text-amber-400/80' : 'text-sky-400/80'">
          <svg v-if="row.isRoot" viewBox="0 0 24 24" class="h-4 w-4">
            <rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M3 9h18M8 4v5" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
          <svg v-else viewBox="0 0 24 24" class="h-4 w-4">
            <path d="M3 6h7l2 2h9v11H3z" fill="none" stroke="currentColor" stroke-width="1.6" />
          </svg>
        </span>
        <span v-else class="shrink-0 text-gray-500">
          <svg viewBox="0 0 24 24" class="h-4 w-4">
            <path d="M6 2h8l4 4v16H6z" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M14 2v5h5" fill="none" stroke="currentColor" stroke-width="1.5" />
          </svg>
        </span>

        <button
          type="button"
          class="min-w-0 flex-1 truncate text-left text-xs"
          :class="row.kind === 'folder' ? 'font-medium text-gray-300' : 'text-gray-400'"
          :title="row.kind === 'file' ? row.node.item.path : row.node.path || row.node.name"
          @click="row.kind === 'file' ? emit('select', row.node.item) : toggleFolder(row.node)"
        >
          {{ displayName(row) }}
        </button>

        <span
          v-if="row.kind === 'folder' && row.count > 0"
          class="shrink-0 text-[9px] text-gray-600 tabular-nums"
        >
          {{ row.count }}
        </span>
        <span
          v-if="row.kind === 'folder' && row.isRoot && row.node.readonly"
          class="shrink-0 rounded bg-amber-400/10 px-1 text-[9px] text-amber-300/80"
        >
          只读
        </span>

        <div class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            v-if="row.kind === 'folder' && !row.node.readonly"
            type="button"
            class="explorer-row-btn"
            title="在此文件夹新建文件"
            @click.stop="openCreate('file', row.node)"
          >
            <svg viewBox="0 0 24 24" class="h-3 w-3">
              <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>
          <button
            v-if="row.kind === 'folder' && !row.node.readonly && !row.isRoot"
            type="button"
            class="explorer-row-btn hover:text-red-400"
            title="删除文件夹"
            @click.stop="emit('deleteFolder', { folder: row.node.folder, path: row.node.path, root: row.node.rootPath })"
          >
            <svg viewBox="0 0 24 24" class="h-3 w-3">
              <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
          </button>
          <button
            v-if="row.kind === 'file' && !row.node.item.readonly"
            type="button"
            class="explorer-row-btn hover:text-red-400"
            title="删除实例"
            @click.stop="emit('delete', row.node.item)"
          >
            <svg viewBox="0 0 24 24" class="h-3 w-3">
              <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <div v-if="!rows.length" class="px-3 py-3 text-xs text-gray-500">
        {{ query ? '没有匹配的实例' : '还没有实例，点击右上角新建。' }}
      </div>
    </div>

    <div class="flex h-7 shrink-0 items-center justify-between border-t border-border-subtle px-3 text-[9px] text-gray-600">
      <span>{{ totalFiles }} 个实例</span>
      <span v-if="defaultRoot" class="truncate" :title="defaultRoot.path">{{ defaultRoot.label }}</span>
    </div>

    <!-- 新建对话框 -->
    <div
      v-if="createOpen"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      @pointerdown.self="closeCreate"
    >
      <form
        class="w-[360px] max-w-full rounded-lg border border-border-subtle bg-panel p-4 shadow-2xl"
        @submit.prevent="submitCreate"
      >
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-sm font-semibold text-white">
            {{ createType === 'file' ? '新建实例文件' : '新建文件夹' }}
          </h2>
          <button type="button" class="text-xs text-gray-500 hover:text-white" @click="closeCreate">✕</button>
        </div>

        <div class="mb-3 flex rounded-md border border-border-subtle p-0.5">
          <button
            type="button"
            class="flex-1 rounded px-2 py-1 text-xs transition"
            :class="createType === 'file' ? 'bg-accent text-white' : 'text-gray-400 hover:text-white'"
            @click="createType = 'file'"
          >
            实例文件
          </button>
          <button
            type="button"
            class="flex-1 rounded px-2 py-1 text-xs transition"
            :class="createType === 'folder' ? 'bg-accent text-white' : 'text-gray-400 hover:text-white'"
            @click="createType = 'folder'"
          >
            文件夹
          </button>
        </div>

        <p class="mb-2 truncate text-[10px] text-gray-500" :title="parentLabel">
          位置：{{ parentLabel }}
        </p>

        <input
          ref="nameInput"
          v-model="createName"
          type="text"
          class="mb-2 w-full rounded border border-border-subtle bg-surface px-2.5 py-2 text-sm text-gray-100 outline-none placeholder:text-gray-600 focus:border-accent"
          :placeholder="createType === 'file' ? '例如 my-scene' : '例如 scenes'"
          autocomplete="off"
          spellcheck="false"
        />

        <p class="mb-2 text-[10px] text-gray-500">
          {{ createType === 'file' ? '会自动补全 .js 后缀，并套用起始模板。' : '文件夹会创建在所选项目目录中。' }}
        </p>
        <p v-if="createError" class="mb-2 text-[11px] text-red-400">{{ createError }}</p>

        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="rounded border border-border-subtle px-3 py-1.5 text-xs text-gray-400 transition hover:text-white"
            @click="closeCreate"
          >
            取消
          </button>
          <button
            type="submit"
            class="rounded bg-accent px-3 py-1.5 text-xs font-medium text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="creating || !createName.trim()"
          >
            {{ creating ? '创建中…' : '创建' }}
          </button>
        </div>
      </form>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import {
  createFolder,
  createInstance,
  type InstanceDirInfo,
  type InstanceFolderInfo,
  type InstanceInfo,
} from '../api';

interface FolderNode {
  kind: 'folder';
  key: string;
  name: string;
  /** 相对项目根的文件夹路径（根为空字符串）。 */
  path: string;
  /** 项目根的绝对路径。 */
  folder: string;
  rootId: number;
  rootPath: string;
  rootLabel: string;
  readonly: boolean;
  children: TreeNode[];
}

interface FileNode {
  kind: 'file';
  key: string;
  name: string;
  item: InstanceInfo;
}

type TreeNode = FolderNode | FileNode;

interface Row {
  key: string;
  depth: number;
  kind: 'folder' | 'file';
  node: FolderNode | FileNode;
  isRoot: boolean;
  expanded: boolean;
  count: number;
}

const props = defineProps<{
  items: InstanceInfo[];
  dirs: InstanceDirInfo[];
  folders: InstanceFolderInfo[];
  current: InstanceInfo | null;
  disabled: boolean;
}>();

const emit = defineEmits<{
  select: [item: InstanceInfo];
  delete: [item: InstanceInfo];
  deleteFolder: [folder: { folder: string; path: string; root: string }];
  created: [item: InstanceInfo];
  changed: [];
}>();

const query = ref('');
const expanded = ref(new Set<string>());
const createOpen = ref(false);
const createType = ref<'file' | 'folder'>('file');
const createName = ref('');
const createError = ref('');
const creating = ref(false);
const nameInput = ref<HTMLInputElement>(null);
const createParent = ref<{ rootId: number; rootPath: string; rootLabel: string; folder: string } | null>(null);

const defaultRoot = computed(
  () => props.dirs.find((dir) => dir.writable) || props.dirs.find((dir) => !dir.readonly) || null
);

const totalFiles = computed(() => props.items.length);

function rootKey(dir: InstanceDirInfo) {
  return `${dir.id}:`;
}

function folderKey(dir: InstanceDirInfo, path: string) {
  return `${dir.id}:${path}`;
}

function sortNodes(nodes: TreeNode[]) {
  nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
  });
}

const tree = computed<FolderNode[]>(() => {
  const roots: FolderNode[] = [];
  const rootById = new Map<number, FolderNode>();

  for (const dir of props.dirs) {
    const root: FolderNode = {
      kind: 'folder',
      key: rootKey(dir),
      name: dir.label || dir.path,
      path: '',
      folder: dir.path,
      rootId: dir.id,
      rootPath: dir.path,
      rootLabel: dir.label || dir.path,
      readonly: dir.readonly,
      children: [],
    };
    roots.push(root);
    rootById.set(dir.id, root);
  }

  const ensureFolder = (dir: InstanceDirInfo, segments: string[]) => {
    const root = rootById.get(dir.id);
    if (!root) return null;
    let node = root;
    let path = '';
    for (const segment of segments) {
      path = path ? `${path}/${segment}` : segment;
      let child = node.children.find(
        (item): item is FolderNode => item.kind === 'folder' && item.name === segment
      );
      if (!child) {
        child = {
          kind: 'folder',
          key: folderKey(dir, path),
          name: segment,
          path,
          folder: dir.path,
          rootId: dir.id,
          rootPath: dir.path,
          rootLabel: dir.label || dir.path,
          readonly: dir.readonly,
          children: [],
        };
        node.children.push(child);
      }
      node = child;
    }
    return node;
  };

  for (const folder of props.folders) {
    const dir = props.dirs.find((item) => item.path === folder.folder);
    if (!dir || dir.readonly) continue;
    ensureFolder(dir, folder.path.split('/').filter(Boolean));
  }

  for (const item of props.items) {
    const dir = props.dirs.find((candidate) => candidate.path === item.folder);
    if (!dir) continue;
    const segments = item.path.split('/').filter(Boolean);
    const fileName = segments.pop() || item.path;
    const parent = ensureFolder(dir, segments);
    if (!parent) continue;
    parent.children.push({
      kind: 'file',
      key: `${dir.id}:${item.path}`,
      name: fileName.replace(/\.js$/i, ''),
      item,
    });
  }

  // 示例文件夹不显示空目录，避免列表噪音；用户项目保留空文件夹。
  const pruneExamples = (node: FolderNode) => {
    node.children = node.children.filter((child) => {
      if (node.readonly && child.kind === 'folder' && !child.children.length) return false;
      if (child.kind === 'folder') pruneExamples(child);
      return true;
    });
    sortNodes(node.children);
  };
  for (const root of roots) pruneExamples(root);

  roots.sort((a, b) => Number(a.readonly) - Number(b.readonly) || a.rootId - b.rootId);
  return roots;
});

function countFiles(node: FolderNode): number {
  let count = 0;
  for (const child of node.children) {
    if (child.kind === 'file') count++;
    else count += countFiles(child);
  }
  return count;
}

function filterTree(nodes: TreeNode[]): TreeNode[] {
  const keyword = query.value.trim().toLowerCase();
  if (!keyword) return nodes;

  const filterNode = (node: TreeNode): TreeNode | null => {
    if (node.kind === 'file') {
      return node.item.name.toLowerCase().includes(keyword) || node.item.path.toLowerCase().includes(keyword)
        ? node
        : null;
    }
    const selfMatch = node.name.toLowerCase().includes(keyword) || node.path.toLowerCase().includes(keyword);
    const children = selfMatch ? node.children : node.children.map(filterNode).filter(Boolean) as TreeNode[];
    if (!selfMatch && !children.length) return null;
    return { ...node, children };
  };

  return nodes.map(filterNode).filter(Boolean) as TreeNode[];
}

const filteredTree = computed(() => filterTree(tree.value));

const rows = computed<Row[]>(() => {
  const searching = !!query.value.trim();
  const out: Row[] = [];

  const walk = (nodes: TreeNode[], depth: number) => {
    for (const node of nodes) {
      const key = node.key;
      const isRoot = depth === 0;
      if (node.kind === 'folder') {
        const open = searching || expanded.value.has(key);
        out.push({
          key,
          depth,
          kind: 'folder',
          node,
          isRoot,
          expanded: open,
          count: countFiles(node),
        });
        if (open) walk(node.children, depth + 1);
      } else {
        out.push({ key, depth, kind: 'file', node, isRoot: false, expanded: false, count: 0 });
      }
    }
  };
  walk(filteredTree.value, 0);
  return out;
});

function rowClass(row: Row) {
  if (row.kind === 'file' && props.current) {
    const item = (row.node as FileNode).item;
    if (item.folder === props.current.folder && item.path === props.current.path) {
      return 'bg-accent/15 text-white';
    }
  }
  if (row.isRoot) return 'hover:bg-white/[0.03]';
  return 'hover:bg-white/[0.04]';
}

function displayName(row: Row) {
  if (row.kind === 'file') return (row.node as FileNode).name;
  const node = row.node as FolderNode;
  return node.name;
}

function toggleFolder(node: TreeNode) {
  if (node.kind !== 'folder') return;
  const next = new Set(expanded.value);
  if (next.has(node.key)) next.delete(node.key);
  else next.add(node.key);
  expanded.value = next;
}

function openCreate(type: 'file' | 'folder', node?: TreeNode) {
  if (props.disabled || !defaultRoot.value) return;
  let root = defaultRoot.value;
  let folder = '';
  if (node && node.kind === 'folder') {
    root = props.dirs.find((dir) => dir.path === node.rootPath) || root;
    folder = node.path;
  }
  createParent.value = {
    rootId: root.id,
    rootPath: root.path,
    rootLabel: root.label || root.path,
    folder,
  };
  createType.value = type;
  createName.value = '';
  createError.value = '';
  createOpen.value = true;
  nextTick(() => nameInput.value?.focus());
}

function closeCreate() {
  if (creating.value) return;
  createOpen.value = false;
  createError.value = '';
}

async function submitCreate() {
  const parent = createParent.value;
  const name = createName.value.trim();
  if (!parent || !name || creating.value) return;
  creating.value = true;
  createError.value = '';
  const expand = (key: string) => {
    const next = new Set(expanded.value);
    next.add(key);
    expanded.value = next;
  };
  try {
    if (createType.value === 'file') {
      const item = await createInstance(name, { root: parent.rootPath, folder: parent.folder });
      expand(`${parent.rootId}:${parent.folder}`);
      createOpen.value = false;
      emit('created', item);
    } else {
      const folder = await createFolder(name, { root: parent.rootPath, folder: parent.folder });
      expand(`${parent.rootId}:${parent.folder}`);
      expand(`${parent.rootId}:${folder.path}`);
      createOpen.value = false;
      emit('changed');
    }
  } catch (err: any) {
    createError.value = err?.message || String(err);
  } finally {
    creating.value = false;
  }
}

watch(
  () => props.dirs,
  (dirs) => {
    const next = new Set(expanded.value);
    for (const dir of dirs) {
      if (!dir.readonly) next.add(rootKey(dir));
    }
    expanded.value = next;
  },
  { immediate: true }
);

watch(
  () => props.current,
  (current) => {
    if (!current) return;
    const dir = props.dirs.find((candidate) => candidate.path === current.folder);
    if (!dir) return;
    const next = new Set(expanded.value);
    next.add(rootKey(dir));
    const segments = current.path.split('/').filter(Boolean);
    segments.pop();
    let path = '';
    for (const segment of segments) {
      path = path ? `${path}/${segment}` : segment;
      next.add(folderKey(dir, path));
    }
    expanded.value = next;
  },
  { immediate: true }
);

const parentLabel = computed(() => {
  const parent = createParent.value;
  if (!parent) return '';
  return parent.folder ? `${parent.rootLabel} / ${parent.folder}` : parent.rootLabel;
});
</script>

<style scoped>
.explorer-icon-btn {
  display: inline-flex;
  height: 22px;
  width: 22px;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  color: #9ca3af;
  transition:
    color 0.15s,
    background-color 0.15s;
}
.explorer-icon-btn:hover:not(:disabled) {
  background-color: rgb(255 255 255 / 0.06);
  color: #fff;
}
.explorer-icon-btn:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}

.explorer-row-btn {
  display: inline-flex;
  height: 18px;
  width: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 3px;
  color: #9ca3af;
}
.explorer-row-btn:hover {
  background-color: rgb(255 255 255 / 0.07);
  color: #fff;
}
</style>