<template>
  <div class="flex h-screen w-screen flex-col overflow-hidden bg-surface text-gray-200">
    <header
      class="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-panel px-4"
    >
      <div class="flex min-w-0 items-center gap-3">
        <span class="shrink-0 select-none text-sm font-semibold tracking-wide text-white">movy.js</span>
        <span class="h-4 w-px bg-border-subtle"></span>
        <span class="truncate text-sm text-gray-300">{{ currentInstance?.name || '未选择实例' }}</span>
        <span v-if="dirty" class="shrink-0 text-xs text-amber-400">未保存</span>
        <span v-else-if="savedAt" class="shrink-0 text-xs text-gray-500">已保存</span>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <select
          v-model="exportFormat"
          class="rounded-md border border-border-subtle bg-surface px-2 py-1.5 text-sm text-gray-300 outline-none focus:border-accent"
          aria-label="导出格式"
        >
          <option value="webm">WebM (逐帧)</option>
          <option value="webm-fast">WebM (实时)</option>
          <option value="png">PNG 序列 (.tar)</option>
        </select>
        <button
          type="button"
          :disabled="uiDisabled"
          class="rounded-md bg-danger px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
          @click.prevent="exportVideo()"
        >
          {{ isExporting ? 'Exporting…' : 'EXPORT (ctrl-m)' }}
        </button>
      </div>
    </header>

    <main class="flex min-h-0 flex-1 overflow-hidden">
      <!-- 项目 / 实例树 -->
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
              :disabled="uiDisabled || !defaultRoot"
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
              :disabled="uiDisabled || !defaultRoot"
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
              :title="rowTitle(row)"
              @click="activateRow(row)"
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
                @click.stop="deleteFolderRow(row)"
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
                @click.stop="deleteFileRow(row)"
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

      <!-- 预览 -->
      <section class="flex min-h-0 min-w-0 flex-1 flex-col">
        <div class="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black p-4">
          <div class="relative w-full">
            <div
              ref="containerRef"
              class="relative w-full"
              :style="{ paddingTop: `${(1 / aspect) * 100}%` }"
            ></div>
            <div
              v-if="isLoading"
              class="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-black/95 text-sm tracking-wider text-gray-400"
            >
              <span
                class="h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-accent"
              ></span>
              loading…
            </div>
          </div>
        </div>

        <!-- 时间轴 -->
        <section
          class="flex h-[254px] shrink-0 flex-col border-t border-border-subtle bg-panel select-none"
          aria-label="时间轴"
          data-testid="timeline"
        >
          <!-- 控制栏 -->
          <div class="flex h-11 shrink-0 items-center gap-2 border-b border-border-subtle px-2">
            <div class="flex items-center gap-0.5">
              <button
                type="button"
                class="timeline-tool-btn"
                title="跳到开头 (Home)"
                :disabled="!ready || uiDisabled"
                @click="seek(0)"
              >
                <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M6 5h2v14H6zM19 5v14l-9-7z" fill="currentColor" /></svg>
              </button>
              <button
                type="button"
                class="timeline-tool-btn"
                title="上一帧 (←)"
                :disabled="!ready || uiDisabled"
                data-testid="timeline-prev-frame"
                @click="stepFrames(-1)"
              >
                <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M7 5h2v14H7zM18 5v14l-8-7z" fill="currentColor" /></svg>
              </button>
              <button
                type="button"
                class="mx-0.5 flex h-7 w-8 items-center justify-center rounded-md text-white transition disabled:cursor-not-allowed disabled:opacity-40"
                :class="playing ? 'bg-accent hover:bg-accent-hover' : 'bg-accent/90 hover:bg-accent-hover'"
                :title="playing ? '暂停 (空格)' : '播放 (空格)'"
                :disabled="!ready || uiDisabled"
                data-testid="timeline-play"
                @click="togglePlay"
              >
                <svg v-if="playing" viewBox="0 0 24 24" class="h-4 w-4">
                  <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
                </svg>
                <svg v-else viewBox="0 0 24 24" class="h-4 w-4">
                  <path d="M8 5v14l11-7z" fill="currentColor" />
                </svg>
              </button>
              <button
                type="button"
                class="timeline-tool-btn"
                title="下一帧 (→)"
                :disabled="!ready || uiDisabled"
                data-testid="timeline-next-frame"
                @click="stepFrames(1)"
              >
                <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M15 5h2v14h-2zM6 5v14l8-7z" fill="currentColor" /></svg>
              </button>
              <button
                type="button"
                class="timeline-tool-btn"
                title="跳到结尾 (End)"
                :disabled="!ready || uiDisabled"
                @click="seek(duration)"
              >
                <svg viewBox="0 0 24 24" class="h-4 w-4"><path d="M16 5h2v14h-2zM5 5v14l9-7z" fill="currentColor" /></svg>
              </button>
            </div>

            <div class="mx-1 h-5 w-px bg-white/10"></div>

            <div class="flex min-w-0 items-baseline gap-2">
              <span class="font-mono text-[13px] tracking-tight text-white tabular-nums" data-testid="timeline-timecode">{{ timecode }}</span>
              <span class="truncate text-[10px] text-gray-500" data-testid="timeline-frame-info">
                帧 {{ currentFrame }} / {{ totalFrames }} · {{ fps }} FPS
              </span>
            </div>

            <div class="ml-auto flex shrink-0 items-center gap-1.5">
              <span class="mr-1 hidden text-[10px] text-gray-500 sm:inline">
                {{ tracks.length }} 轨 · {{ clips.length }} 剪辑
              </span>
              <button type="button" class="timeline-mini-btn" title="缩小 (-)" :disabled="!ready" @click="zoomBy(1 / 1.5)">−</button>
              <span class="w-10 text-center text-[10px] text-gray-400 tabular-nums">{{ zoomLabel }}</span>
              <button type="button" class="timeline-mini-btn" title="放大 (+)" :disabled="!ready" @click="zoomBy(1.5)">+</button>
              <button
                type="button"
                class="rounded border border-border-subtle px-1.5 py-0.5 text-[10px] text-gray-400 transition hover:border-accent/60 hover:text-white disabled:opacity-40"
                title="缩放到适合宽度"
                :disabled="!ready"
                @click="fitToWidth"
              >
                适合
              </button>
            </div>
          </div>

          <!-- 时间轴主体 -->
          <div
            ref="scrollRef"
            class="relative min-h-0 flex-1 overflow-auto overscroll-contain"
            @wheel="onWheel"
          >
            <div v-if="!ready" class="flex h-full items-center justify-center text-xs text-gray-500">
              {{ timeline ? '场景没有可显示的动画' : '运行脚本后在这里显示时间轴' }}
            </div>

            <div
              v-else
              class="relative min-h-full"
              :style="{ width: `${HEADER_WIDTH + laneWidth}px` }"
            >
              <!-- 标尺 -->
              <div class="sticky top-0 z-30 flex h-[30px] border-b border-border-subtle bg-panel">
                <div
                  class="sticky left-0 z-40 flex w-[188px] shrink-0 items-center justify-between border-r border-border-subtle bg-panel px-2 text-[10px] tracking-wider text-gray-500 uppercase"
                  :style="{ width: `${HEADER_WIDTH}px` }"
                >
                  <span>时间轴</span>
                  <span class="text-gray-600">{{ formatSeconds(duration) }}</span>
                </div>
                <div
                  ref="rulerRef"
                  class="relative h-full shrink-0 cursor-ew-resize overflow-hidden"
                  :style="{ width: `${laneWidth}px` }"
                  @pointerdown="startScrub"
                  @pointermove="onRulerMove"
                  @pointerleave="hover = null"
                >
                  <!-- 刻度 -->
                  <div
                    v-for="tick in ticks"
                    :key="`tick-${tick.time}`"
                    class="pointer-events-none absolute inset-y-0 w-px bg-white/10"
                    :style="{ left: `${tick.x}px` }"
                  ></div>
                  <span
                    v-for="tick in ticks"
                    :key="`label-${tick.time}`"
                    class="pointer-events-none absolute top-[1px] text-[9px] leading-none text-gray-500 tabular-nums"
                    :style="{ left: `${tick.x + 3}px` }"
                  >
                    {{ tick.label }}
                  </span>

                  <!-- 标记 -->
                  <div
                    v-for="marker in markerLayout"
                    :key="`marker-${marker.name}-${marker.time}`"
                    class="pointer-events-none absolute inset-y-0 z-[1] w-px bg-amber-400/50"
                    :style="{ left: `${marker.x}px` }"
                  ></div>
                  <div
                    v-for="marker in markerLayout.filter((m) => m.showLabel)"
                    :key="`marker-label-${marker.name}-${marker.time}`"
                    class="pointer-events-auto absolute bottom-[1px] z-[2] h-[13px] max-w-36 cursor-pointer truncate rounded-sm bg-amber-400/20 px-1 text-[9px] leading-[13px] text-amber-200 transition hover:bg-amber-400/30"
                    :style="{ left: `${marker.labelLeft}px` }"
                    :title="`${marker.name} · ${formatSeconds(marker.time)}`"
                    @click.stop="seek(marker.time)"
                  >
                    {{ marker.name }}
                  </div>

                  <!-- 播放头手柄 -->
                  <div
                    class="absolute top-0 z-20 h-full w-3 -translate-x-1/2 cursor-ew-resize"
                    :style="{ left: `${playheadX}px` }"
                    title="拖动播放头"
                    @pointerdown.stop="startScrub($event, rulerRef)"
                  >
                    <div class="mx-auto h-[10px] w-[10px] bg-red-400" style="clip-path: polygon(0 0, 100% 0, 50% 100%)"></div>
                    <div class="mx-auto h-2 w-px bg-red-400/80"></div>
                  </div>

                  <!-- 时间提示 -->
                  <div
                    v-if="hover !== null"
                    class="pointer-events-none absolute top-full z-50 mt-1 -translate-x-1/2 rounded bg-black/90 px-1.5 py-0.5 font-mono text-[10px] text-gray-200 tabular-nums shadow-lg"
                    :style="{ left: `${hover.x}px` }"
                  >
                    {{ formatSeconds(hover.time) }}
                  </div>
                </div>
              </div>

              <!-- 轨道 -->
              <div class="relative">
                <!-- 网格与标记贯穿线 -->
                <div
                  class="pointer-events-none absolute inset-y-0"
                  :style="{
                    left: `${HEADER_WIDTH}px`,
                    width: `${laneWidth}px`,
                    backgroundImage: gridImage,
                    backgroundSize: `${gridSize}px 100%`,
                  }"
                ></div>
                <div
                  v-for="marker in markerLayout"
                  :key="`marker-line-${marker.name}-${marker.time}`"
                  class="pointer-events-none absolute inset-y-0 z-[1] w-px bg-amber-400/20"
                  :style="{ left: `${HEADER_WIDTH + marker.x}px` }"
                ></div>

                <div
                  v-for="track in tracks"
                  :key="track.id"
                  class="flex h-[30px] border-b border-white/5"
                  data-testid="timeline-track"
                  :class="selectedTrackId === track.id ? 'bg-white/[0.025]' : ''"
                >
                  <div
                    class="sticky left-0 z-20 flex h-full shrink-0 items-center gap-1.5 border-r border-border-subtle bg-panel px-2"
                    :style="{ width: `${HEADER_WIDTH}px` }"
                  >
                    <span
                      class="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-semibold"
                      :class="kindBadge(track.kind).class"
                    >
                      {{ kindBadge(track.kind).text }}
                    </span>
                    <span class="min-w-0 flex-1 truncate text-[11px] text-gray-300" :title="track.label">
                      {{ track.label }}
                    </span>
                    <span class="shrink-0 text-[9px] text-gray-600 tabular-nums">
                      {{ clipsFor(track.id).length }}
                    </span>
                  </div>

                  <div
                    class="relative h-full shrink-0 cursor-crosshair"
                    :style="{ width: `${laneWidth}px` }"
                    @pointerdown="startScrub"
                  >
                    <div
                      v-for="clip in clipsFor(track.id)"
                      :key="clip.id"
                      class="absolute top-[4px] z-[2] h-[22px] cursor-pointer overflow-hidden rounded-[3px] border px-1.5 text-[10px] leading-[20px] whitespace-nowrap transition-colors"
                      :class="[clipClass(clip.category), selectedClipId === clip.id ? 'z-10 ring-1 ring-white/80' : '']"
                      :style="{ left: `${clip.start * pps}px`, width: `${clipWidth(clip)}px` }"
                      data-testid="timeline-clip"
                      :title="`${clip.name} · ${formatSeconds(clip.start)} → ${formatSeconds(clip.start + clip.duration)}`"
                      @pointerdown.stop
                      @click.stop="selectClip(clip)"
                    >
                      <span v-if="clipWidth(clip) >= 34" class="block truncate">{{ clip.name }}</span>
                    </div>
                  </div>
                </div>

                <div
                  v-if="!tracks.length"
                  class="flex h-16 items-center justify-center text-[11px] text-gray-500"
                >
                  该场景还没有动画剪辑
                </div>

                <!-- 播放头贯穿线 -->
                <div
                  class="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-red-400/80"
                  :style="{ left: `${HEADER_WIDTH + playheadX}px` }"
                ></div>
              </div>
            </div>
          </div>
        </section>
      </section>

      <!-- 代码 + 导出管理 -->
      <section class="flex w-[420px] shrink-0 flex-col border-l border-border-subtle bg-code-bg">
        <div class="relative min-h-0 flex-1 overflow-hidden">
          <div ref="codeContainerRef" class="h-full w-full text-sm"></div>
          <div class="absolute right-3 top-3 z-10 flex gap-2">
            <button
              type="button"
              :disabled="!currentInstance || currentInstance.readonly"
              class="rounded-md border border-border-subtle bg-panel/80 px-3 py-1.5 text-xs font-medium text-gray-300 backdrop-blur transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              @click.prevent="saveCurrent()"
            >
              保存 (ctrl-s)
            </button>
            <button
              type="button"
              class="rounded-md bg-emerald-600/80 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-emerald-500"
              @click.prevent="runCode(liveCode)"
            >
              RUN (ctrl-enter)
            </button>
          </div>
        </div>

        <div class="flex h-56 shrink-0 flex-col border-t border-border-subtle bg-panel">
          <div class="flex items-center justify-between px-3 py-2">
            <span class="text-xs font-medium tracking-wider text-gray-500 uppercase">导出管理</span>
            <button
              type="button"
              class="text-xs text-gray-500 transition hover:text-white"
              @click="refreshExports"
            >
              刷新
            </button>
          </div>

          <div v-if="isExporting" class="px-3 pb-2">
            <div class="h-1.5 w-full overflow-hidden rounded bg-white/10">
              <div
                class="h-full bg-accent transition-[width]"
                :style="{ width: `${Math.round(exportProgress * 100)}%` }"
              ></div>
            </div>
            <p class="mt-1 text-[11px] text-gray-400">
              {{ exportStatus || '导出中…' }} {{ Math.round(exportProgress * 100) }}%
            </p>
          </div>

          <ul class="min-h-0 flex-1 overflow-auto px-1 pb-1">
            <li
              v-for="item in exports"
              :key="item.name"
              class="group flex items-center gap-2 rounded px-2 py-1.5 hover:bg-white/5"
            >
              <span
                class="shrink-0 rounded px-1 text-[10px]"
                :class="
                  item.format === 'webm'
                    ? 'bg-blue-500/20 text-blue-300'
                    : 'bg-purple-500/20 text-purple-300'
                "
              >
                {{ item.format.toUpperCase() }}
              </span>
              <span class="min-w-0 flex-1 truncate text-xs text-gray-300" :title="item.name">
                {{ item.name }}
              </span>
              <span class="shrink-0 text-[10px] text-gray-500">{{ formatSize(item.size) }}</span>
              <a
                :href="exportDownloadUrl(item.name)"
                class="shrink-0 rounded px-1 text-xs text-accent opacity-0 transition group-hover:opacity-100 hover:text-white"
                :download="item.name"
                title="下载"
              >
                ↓
              </a>
              <button
                type="button"
                class="shrink-0 rounded px-1 text-xs text-gray-500 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
                :title="`删除 ${item.name}`"
                @click="removeExport(item)"
              >
                ✕
              </button>
            </li>
            <li v-if="!exports.length" class="px-2 py-2 text-xs text-gray-500">
              还没有导出文件，点击右上角 EXPORT 生成。
            </li>
          </ul>
        </div>
      </section>
    </main>
  </div>
</template>

<script lang="ts">
import { createApp } from 'vue';
// 单文件入口：本组件即应用根组件。自导入绑定要等模块求值结束才初始化，
// 所以延后到微任务里再挂载。
import Editor from './editor.vue';

queueMicrotask(() => createApp(Editor).mount('#app'));
</script>

<script setup lang="ts">
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { basicSetup } from 'codemirror';
import { EditorView } from '@codemirror/view';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type {
  Timeline as TimelineData,
  TimelineClip,
  TimelineClipCategory,
} from './movy/core';

/* ------------------------------- URL 小工具 ------------------------------- */

function getParameterByName(name: string) {
  const regex = new RegExp(`[?&]${name}(=([^&#]*)|&|#|$)`);
  const results = regex.exec(window.location.href);
  if (!results || !results[2]) return undefined;
  if (!results[2]) return '';
  return decodeURIComponent(results[2].replace(/\+/g, ' '));
}

function getFileNameWithoutExtension(path: string) {
  return path.split('/').pop().split('.').shift();
}

/* --------------------------- 实例 / 导出 HTTP 接口 -------------------------- */
/* 编辑器与本地服务端（server/api.mjs）之间的唯一通道，只有本组件使用。         */

interface InstanceInfo {
  folder: string;
  path: string;
  name: string;
  label: string;
  readonly: boolean;
  mtime: number;
  size: number;
}

interface InstanceDirInfo {
  id: number;
  label: string;
  readonly: boolean;
  path: string;
  writable: boolean;
}

interface InstanceFolderInfo {
  folder: string;
  path: string;
}

interface InstancesPayload {
  dirs: InstanceDirInfo[];
  items: InstanceInfo[];
  folders: InstanceFolderInfo[];
  writeRoot: string | null;
  writeRoots: string[];
}

interface ExportInfo {
  name: string;
  format: 'webm' | 'png';
  size: number;
  mtime: number;
}

interface CreateOptions {
  folder?: string;
  root?: string;
  content?: string;
}

async function json<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `${res.status} ${res.statusText}`);
  }
  return data as T;
}

async function listInstances(): Promise<InstancesPayload> {
  const data = await json<Partial<InstancesPayload>>(await fetch('/api/instances'));
  return {
    dirs: data.dirs || [],
    items: data.items || [],
    folders: data.folders || [],
    writeRoot: data.writeRoot || null,
    writeRoots: data.writeRoots || [],
  };
}

async function createInstance(name: string, options: CreateOptions = {}): Promise<InstanceInfo> {
  return json<InstanceInfo>(
    await fetch('/api/instances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        folder: options.folder || '',
        root: options.root || undefined,
        content: options.content,
      }),
    })
  );
}

async function createFolder(
  name: string,
  options: CreateOptions = {}
): Promise<InstanceFolderInfo> {
  return json<InstanceFolderInfo>(
    await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        folder: options.folder || '',
        root: options.root || undefined,
      }),
    })
  );
}

async function deleteFolder(path: string, root?: string): Promise<void> {
  const q = root ? `?root=${encodeURIComponent(root)}` : '';
  await json(await fetch(`/api/folders/${encodeURIComponent(path)}${q}`, { method: 'DELETE' }));
}

async function readInstance(path: string): Promise<InstanceInfo & { content: string }> {
  return json(await fetch(`/api/instances/${encodeURIComponent(path)}`));
}

async function saveInstance(path: string, content: string): Promise<InstanceInfo> {
  return json(
    await fetch(`/api/instances/${encodeURIComponent(path)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    })
  );
}

async function deleteInstance(path: string): Promise<void> {
  await json(await fetch(`/api/instances/${encodeURIComponent(path)}`, { method: 'DELETE' }));
}

async function listExports(): Promise<ExportInfo[]> {
  return json<{ items: ExportInfo[] }>(await fetch('/api/exports')).then((d) => d.items);
}

async function uploadExport(name: string, format: string, blob: Blob): Promise<ExportInfo> {
  const q = new URLSearchParams({ name, format });
  return json<ExportInfo>(await fetch(`/api/exports?${q}`, { method: 'POST', body: blob }));
}

function exportDownloadUrl(name: string): string {
  return `/api/exports/${encodeURIComponent(name)}`;
}

async function deleteExport(name: string): Promise<void> {
  await json(await fetch(`/api/exports/${encodeURIComponent(name)}`, { method: 'DELETE' }));
}

/* ------------------------------- 编辑器状态 ------------------------------- */

const containerRef = ref<HTMLDivElement>(null);
const codeContainerRef = ref<HTMLDivElement>(null);
const isExporting = ref(false);
const isLoading = ref(false);
const sourceCode = ref('');
const liveCode = ref('');
const dirty = ref(false);
const savedAt = ref(0);
const iframe = ref<HTMLIFrameElement>(null);
const aspect = ref(16 / 9);
const timeline = ref<TimelineData>(null);
const position = ref(0);
const playing = ref(false);

const instances = ref<InstanceInfo[]>([]);
const instanceDirs = ref<InstanceDirInfo[]>([]);
const instanceFolders = ref<InstanceFolderInfo[]>([]);
const writeRoot = ref<string>(null);
const currentInstance = ref<InstanceInfo>(null);

const exports = ref<ExportInfo[]>([]);
const exportFormat = ref('webm');
const exportProgress = ref(0);
const exportStatus = ref('');

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/* ------------------------------ 代码编辑器状态 ----------------------------- */

let codeView: EditorView = null;

/* ------------------------------ 项目浏览器状态 ----------------------------- */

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

const query = ref('');
const expanded = ref(new Set<string>());
const createOpen = ref(false);
const createType = ref<'file' | 'folder'>('file');
const createName = ref('');
const createError = ref('');
const creating = ref(false);
const nameInput = ref<HTMLInputElement>(null);
const createParent = ref<{ rootId: number; rootPath: string; rootLabel: string; folder: string } | null>(null);

/* -------------------------------- 时间轴状态 ------------------------------- */

const HEADER_WIDTH = 188;
const NICE_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];

const scrollRef = ref<HTMLDivElement>(null);
const rulerRef = ref<HTMLDivElement>(null);
const viewportWidth = ref(800);
const pps = ref(80);
const autoFit = ref(true);
const selectedClipId = ref<string | null>(null);
const hover = ref<{ x: number; time: number } | null>(null);

const clips = computed(() => timeline.value?.clips || []);
const tracks = computed(() => timeline.value?.tracks || []);
const duration = computed(() => Math.max(0, timeline.value?.duration || 0));
const fps = computed(() => Math.max(1, Math.round(timeline.value?.frameRate || 30)));
const ready = computed(() => !!timeline.value);

const selectedTrackId = computed(() => {
  const clip = clips.value.find((item) => item.id === selectedClipId.value);
  return clip ? clip.trackId : null;
});

const laneMinWidth = computed(() => Math.max(160, viewportWidth.value - HEADER_WIDTH - 2));
const fitPps = computed(() => (duration.value > 0 ? laneMinWidth.value / duration.value : 80));
const laneWidth = computed(() => Math.max(laneMinWidth.value, duration.value * pps.value));

const gridSize = computed(() => Math.max(24, majorStep.value * pps.value));
const gridImage = computed(
  () =>
    'repeating-linear-gradient(to right, rgba(255,255,255,0.055) 0, rgba(255,255,255,0.055) 1px, transparent 1px, transparent 100%)'
);

const majorStep = computed(() => {
  if (pps.value <= 0) return NICE_STEPS[NICE_STEPS.length - 1];
  return NICE_STEPS.find((step) => step * pps.value >= 64) ?? 600;
});

const ticks = computed(() => {
  if (!duration.value) return [];
  const step = majorStep.value;
  const out: { time: number; x: number; label: string }[] = [];
  for (let t = 0; t <= duration.value + 1e-6; t += step) {
    const time = Math.round(t * 1000) / 1000;
    out.push({ time, x: time * pps.value, label: rulerLabel(time, step) });
  }
  return out;
});

const markerLayout = computed(() => {
  const data = timeline.value;
  if (!data || !duration.value) return [];
  const sorted = [...data.markers].sort((a, b) => a.time - b.time);
  let lastRight = -Infinity;
  return sorted.map((marker) => {
    const x = Math.min(laneWidth.value, Math.max(0, marker.time * pps.value));
    const labelWidth = Math.min(140, Math.max(26, marker.name.length * 11 + 10));
    const labelLeft = Math.max(0, Math.min(x, laneWidth.value - labelWidth));
    const showLabel = labelLeft >= lastRight + 4 && marker.time <= duration.value;
    if (showLabel) lastRight = labelLeft + labelWidth;
    return { ...marker, x, labelLeft, showLabel };
  });
});

const playheadX = computed(() => Math.min(duration.value, Math.max(0, position.value)) * pps.value);
const currentFrame = computed(() => Math.round(Math.min(duration.value, Math.max(0, position.value)) * fps.value));
const totalFrames = computed(() => Math.round(duration.value * fps.value));
const timecode = computed(() => formatTimecode(position.value, fps.value));
const zoomLabel = computed(() => {
  if (autoFit.value) return '适合';
  if (!fitPps.value) return '100%';
  return `${Math.max(1, Math.round((pps.value / fitPps.value) * 100))}%`;
});

const CLIP_CLASSES: Record<TimelineClipCategory, string> = {
  transform: 'border-sky-400/50 bg-sky-500/25 text-sky-100 hover:bg-sky-500/35',
  position: 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100 hover:bg-emerald-500/35',
  rotation: 'border-cyan-400/50 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/35',
  scale: 'border-teal-400/50 bg-teal-500/25 text-teal-100 hover:bg-teal-500/35',
  opacity: 'border-violet-400/50 bg-violet-500/25 text-violet-100 hover:bg-violet-500/35',
  visibility: 'border-slate-400/50 bg-slate-500/25 text-slate-100 hover:bg-slate-500/35',
  text: 'border-amber-400/50 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35',
  color: 'border-pink-400/50 bg-pink-500/25 text-pink-100 hover:bg-pink-500/35',
  camera: 'border-fuchsia-400/50 bg-fuchsia-500/25 text-fuchsia-100 hover:bg-fuchsia-500/35',
  effect: 'border-rose-400/50 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35',
  wait: 'border-zinc-400/40 bg-zinc-500/20 text-zinc-200 hover:bg-zinc-500/30',
  other: 'border-indigo-400/50 bg-indigo-500/25 text-indigo-100 hover:bg-indigo-500/35',
};

const KIND_BADGES: Record<string, { text: string; class: string }> = {
  文本: { text: 'T', class: 'bg-amber-500/20 text-amber-300' },
  分组: { text: '▣', class: 'bg-sky-500/20 text-sky-300' },
  线条: { text: '⌁', class: 'bg-cyan-500/20 text-cyan-300' },
  几何: { text: '◆', class: 'bg-emerald-500/20 text-emerald-300' },
  公式: { text: 'ƒ', class: 'bg-violet-500/20 text-violet-300' },
  坐标轴: { text: '✛', class: 'bg-teal-500/20 text-teal-300' },
  视锥: { text: '◺', class: 'bg-indigo-500/20 text-indigo-300' },
  相机: { text: '◉', class: 'bg-fuchsia-500/20 text-fuchsia-300' },
  特效: { text: '✦', class: 'bg-rose-500/20 text-rose-300' },
  场景: { text: '▤', class: 'bg-zinc-500/20 text-zinc-300' },
  对象: { text: '•', class: 'bg-gray-500/20 text-gray-300' },
};

let observer: ResizeObserver | undefined;

/* -------------------------------- 编辑器逻辑 ------------------------------- */

const uiDisabled = computed(() => isLoading.value || isExporting.value);

function isCurrent(item: InstanceInfo) {
  return currentInstance.value?.path === item.path && currentInstance.value?.folder === item.folder;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function setLiveCode(value: string) {
  liveCode.value = value;
  if (!currentInstance.value || currentInstance.value.readonly) return;
  if (value === sourceCode.value) return;
  dirty.value = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveCurrent(true), 800);
}

async function saveCurrent(silent = false) {
  if (!currentInstance.value || currentInstance.value.readonly) return;
  if (saveTimer) clearTimeout(saveTimer);
  const content = liveCode.value;
  try {
    await saveInstance(currentInstance.value.path, content);
    sourceCode.value = content;
    dirty.value = false;
    savedAt.value = Date.now();
    await refreshInstances();
  } catch (err) {
    if (!silent) console.error('Save failed:', err);
  }
}

async function refreshInstances() {
  const data = await listInstances();
  instances.value = data.items;
  instanceDirs.value = data.dirs;
  instanceFolders.value = data.folders;
  writeRoot.value = data.writeRoot;
}

async function refreshExports() {
  try {
    exports.value = await listExports();
  } catch (err) {
    console.error('Failed to list exports:', err);
  }
}

async function selectInstance(item: InstanceInfo) {
  if (uiDisabled.value) return;
  if (isCurrent(item)) return;
  if (dirty.value) await saveCurrent();
  window.history.pushState(null, '', `?file=${encodeURIComponent(item.path)}`);
  await loadAnimation(item.path);
}

async function handleCreated(item: InstanceInfo) {
  await refreshInstances();
  await selectInstance(item);
}

function resetPreview() {
  if (iframe.value) {
    iframe.value.remove();
    iframe.value = null;
  }
  if (containerRef.value) {
    while (containerRef.value.firstChild) containerRef.value.firstChild.remove();
  }
  currentInstance.value = null;
  sourceCode.value = '';
  liveCode.value = '';
  dirty.value = false;
  timeline.value = null;
  position.value = 0;
  playing.value = false;
}

async function removeInstance(item: InstanceInfo) {
  if (item.readonly) return;
  if (!window.confirm(`确认删除实例 ${item.name}？此操作会删除磁盘文件。`)) return;
  try {
    await deleteInstance(item.path);
    await refreshInstances();
    if (isCurrent(item)) {
      // 切到列表里的第一个可用实例；没有就清空预览
      const next = instances.value.find((candidate) => !candidate.readonly) || instances.value[0];
      resetPreview();
      if (next) await selectInstance(next);
    }
  } catch (err) {
    console.error('Delete instance failed:', err);
  }
}

async function removeFolder(target: { folder: string; path: string; root: string }) {
  if (!window.confirm(`确认删除文件夹 ${target.path}？里面的实例会一并删除。`)) return;
  try {
    await deleteFolder(target.path, target.root);
    await refreshInstances();
    const current = currentInstance.value;
    if (current && current.folder === target.folder && current.path.startsWith(`${target.path}/`)) {
      const next = instances.value.find((candidate) => !candidate.readonly) || instances.value[0];
      resetPreview();
      if (next) await selectInstance(next);
    }
  } catch (err) {
    console.error('Delete folder failed:', err);
    window.alert(`删除文件夹失败：${(err as any)?.message || err}`);
  }
}

/** 用户拖动/点击时间轴：先暂停再定位，避免播放头跟播放进度打架。 */
function seek(p: number) {
  if (!iframe.value) return;
  if (playing.value) pause();
  const maxDuration = timeline.value?.duration || 0;
  const target = Math.min(maxDuration, Math.max(0, Number(p) || 0));
  position.value = target;
  iframe.value.contentWindow.postMessage({ type: 'seek', position: target }, '*');
}

function play() {
  if (!iframe.value) return;
  playing.value = true;
  iframe.value.contentWindow.postMessage({ type: 'play' }, '*');
}

function pause() {
  if (!iframe.value) return;
  playing.value = false;
  iframe.value.contentWindow.postMessage({ type: 'pause' }, '*');
}

function stepFrames(frames: number) {
  if (!iframe.value) return;
  if (playing.value) pause();
  playing.value = false;
  iframe.value.contentWindow.postMessage({ type: 'step', frames }, '*');
}

function exportVideo(options?: { name?: string; format?: string }) {
  if (!currentInstance.value && !options) return;
  const name = options?.name || currentInstance.value?.name || 'untitled';
  const format = options?.format || exportFormat.value;
  exportProgress.value = 0;
  exportStatus.value = '准备导出…';
  isExporting.value = true;
  if (iframe.value) {
    iframe.value.contentWindow.postMessage({ type: 'exportVideo', name, format }, '*');
  }
}

async function handleExportReady(data: { name: string; format: string; blob: Blob; metadata: any }) {
  const baseName = getFileNameWithoutExtension(data.name);
  exportStatus.value = '上传到导出目录…';
  try {
    await uploadExport(baseName, data.format, data.blob);
    if (data.metadata) {
      await uploadExport(
        baseName,
        'json',
        new Blob([JSON.stringify(data.metadata, null, 2)], { type: 'application/json' })
      );
    }
    await refreshExports();
    exportStatus.value = '完成';
  } catch (err) {
    console.error('Upload export failed:', err);
    exportStatus.value = `上传失败：${err}`;
  }
  isExporting.value = false;
  exportProgress.value = 1;
}

function runCode(code: string) {
  if (!containerRef.value) {
    return;
  }

  isLoading.value = true;
  timeline.value = null;
  position.value = 0;
  playing.value = false;

  const container = containerRef.value;
  while (container.firstChild) {
    container.firstChild.remove();
  }

  const iframeNew = document.createElement('iframe');
  iframeNew.style.border = 'none';
  iframeNew.style.position = 'absolute';
  iframeNew.style.top = '0';
  iframeNew.style.left = '0';
  iframeNew.style.width = '100%';
  iframeNew.style.height = '100%';
  iframeNew.src = document.URL;
  container.appendChild(iframeNew);

  const imports: Record<string, string> = { movy: __MOVY_MODULE__ };
  const importRegex = /import\s+(?:[^'";]+?from\s+)?["']([^"']+)["']/g;
  let match = importRegex.exec(code);
  while (match) {
    const moduleName = match[1];
    if (!moduleName.startsWith('.') && !moduleName.startsWith('/')) {
      if (!imports[moduleName]) {
        imports[moduleName] = `./${moduleName}.js`;
      }
    }
    match = importRegex.exec(code);
  }

  const doc = iframeNew.contentWindow.document;
  doc.open();
  doc.write('<html><body>');
  doc.write(`<script type="importmap">${JSON.stringify({ imports }, null, 2)}</scr` + `ipt>`);
  doc.write('<script src="mathjax/tex-svg.js"></scr' + 'ipt>');
  doc.write('<script type="module">');
  doc.write(code.replace(/<\/script>/g, '<\\/scr' + 'ipt>'));
  doc.write('</scr' + 'ipt></body></html>');
  doc.close();

  iframe.value = iframeNew;
}

async function loadAnimation(file: string) {
  isLoading.value = true;
  const rel = file.startsWith('examples/') ? file.slice('examples/'.length) : file;
  try {
    const info = await readInstance(rel);
    currentInstance.value = { ...info };
    sourceCode.value = info.content;
    liveCode.value = info.content;
    dirty.value = false;
    savedAt.value = 0;
    runCode(info.content);
  } catch (err) {
    console.error('Load instance failed:', err);
    isLoading.value = false;
  }
}

async function reloadAnimation() {
  const file = getParameterByName('file');
  if (file) {
    await loadAnimation(file);
    return;
  }
  // 默认优先打开可写实例（第一个非只读项），没有则回退 hello-movy 或列表首项。
  const list = instances.value;
  const fallback = list.find((i) => i.path === 'hello-movy.js' && !i.readonly) || list.find((i) => !i.readonly) || list[0];
  if (fallback) await loadAnimation(fallback.path);
}

async function removeExport(item: ExportInfo) {
  if (!window.confirm(`确认删除导出文件 ${item.name}？`)) return;
  try {
    await deleteExport(item.name);
    await refreshExports();
  } catch (err) {
    console.error('Delete export failed:', err);
  }
}

function isTypingTarget(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  if (!element) return false;
  const tag = element.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    element.isContentEditable
  );
}

function onKeyDown(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'Enter') {
      e.preventDefault();
      runCode(liveCode.value);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      exportVideo();
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrent();
    }
    return;
  }
  if (isTypingTarget(e.target) || uiDisabled.value) return;

  if (e.code === 'Space') {
    e.preventDefault();
    if (playing.value) pause();
    else play();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    stepFrames(e.shiftKey ? -10 : -1);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    stepFrames(e.shiftKey ? 10 : 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    seek(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    seek(timeline.value?.duration || 0);
  }
}

function handleMessage(event: MessageEvent) {
  if (!event.data || typeof event.data !== 'object' || !event.data.type) {
    return;
  }
  if (event.data.type === 'videoExported') {
    // exportReady 负责收尾；webm-fast 等没有 blob 的路径在 2s 后兜底结束导出态
    window.setTimeout(() => {
      if (isExporting.value && !/上传|完成/.test(exportStatus.value)) {
        isExporting.value = false;
      }
    }, 2000);
  } else if (event.data.type === 'exportFailed') {
    console.error('Export failed:', event.data.message);
    exportStatus.value = `导出失败：${event.data.message}`;
    isExporting.value = false;
  } else if (event.data.type === 'exportReady') {
    handleExportReady(event.data);
  } else if (event.data.type === 'exportProgress') {
    exportProgress.value = event.data.progress || 0;
    exportStatus.value = '逐帧渲染中…';
  } else if (event.data.type === 'scriptLoaded') {
    isLoading.value = false;
    aspect.value = event.data.aspect;
    timeline.value = event.data.timeline;
    playing.value = event.data.playing !== false;
    position.value = 0;
  } else if (event.data.type === 'playbackState') {
    playing.value = !!event.data.playing;
    if (typeof event.data.position === 'number') {
      position.value = event.data.position;
    }
  } else if (event.data.type === 'positionChanged' && !isExporting.value) {
    position.value = event.data.position;
  }
}

function handlePopState() {
  reloadAnimation();
}

/* ------------------------------- 项目浏览器逻辑 ------------------------------ */

const defaultRoot = computed(
  () => instanceDirs.value.find((dir) => dir.writable) || instanceDirs.value.find((dir) => !dir.readonly) || null
);

const totalFiles = computed(() => instances.value.length);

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

  for (const dir of instanceDirs.value) {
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

  for (const folder of instanceFolders.value) {
    const dir = instanceDirs.value.find((item) => item.path === folder.folder);
    if (!dir || dir.readonly) continue;
    ensureFolder(dir, folder.path.split('/').filter(Boolean));
  }

  for (const item of instances.value) {
    const dir = instanceDirs.value.find((candidate) => candidate.path === item.folder);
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
  if (row.kind === 'file' && currentInstance.value) {
    const item = (row.node as FileNode).item;
    if (item.folder === currentInstance.value.folder && item.path === currentInstance.value.path) {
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

function rowTitle(row: Row) {
  if (row.kind === 'file') return (row.node as FileNode).item.path;
  const node = row.node as FolderNode;
  return node.path || node.name;
}

function activateRow(row: Row) {
  if (row.kind === 'file') selectInstance((row.node as FileNode).item);
  else toggleFolder(row.node);
}

function deleteFolderRow(row: Row) {
  if (row.kind !== 'folder') return;
  const node = row.node as FolderNode;
  removeFolder({ folder: node.folder, path: node.path, root: node.rootPath });
}

function deleteFileRow(row: Row) {
  if (row.kind !== 'file') return;
  removeInstance((row.node as FileNode).item);
}

function toggleFolder(node: TreeNode) {
  if (node.kind !== 'folder') return;
  const next = new Set(expanded.value);
  if (next.has(node.key)) next.delete(node.key);
  else next.add(node.key);
  expanded.value = next;
}

function openCreate(type: 'file' | 'folder', node?: TreeNode) {
  if (uiDisabled.value || !defaultRoot.value) return;
  let root = defaultRoot.value;
  let folder = '';
  if (node && node.kind === 'folder') {
    root = instanceDirs.value.find((dir) => dir.path === node.rootPath) || root;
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
      await handleCreated(item);
    } else {
      const folder = await createFolder(name, { root: parent.rootPath, folder: parent.folder });
      expand(`${parent.rootId}:${parent.folder}`);
      expand(`${parent.rootId}:${folder.path}`);
      createOpen.value = false;
      await refreshInstances();
    }
  } catch (err: any) {
    createError.value = err?.message || String(err);
  } finally {
    creating.value = false;
  }
}

const parentLabel = computed(() => {
  const parent = createParent.value;
  if (!parent) return '';
  return parent.folder ? `${parent.rootLabel} / ${parent.folder}` : parent.rootLabel;
});

/* -------------------------------- 时间轴逻辑 ------------------------------- */

function kindBadge(kind: string) {
  return KIND_BADGES[kind] || KIND_BADGES['对象'];
}

function clipClass(category: TimelineClipCategory) {
  return CLIP_CLASSES[category] || CLIP_CLASSES.other;
}

function clipsFor(trackId: string) {
  return clips.value.filter((clip) => clip.trackId === trackId);
}

function clipWidth(clip: TimelineClip) {
  return Math.max(clip.duration > 0 ? 5 : 3, clip.duration * pps.value - 1);
}

function selectClip(clip: TimelineClip) {
  selectedClipId.value = clip.id;
  seek(clip.start);
}

function togglePlay() {
  if (playing.value) pause();
  else play();
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatSeconds(value: number) {
  if (!Number.isFinite(value)) return '0.00s';
  return `${value.toFixed(2)}s`;
}

function formatTimecode(value: number, rate: number) {
  const total = Math.max(0, Math.round(value * rate));
  const frames = total % rate;
  const seconds = Math.floor(total / rate);
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(
    seconds % 60
  )}:${pad(frames)}`;
}

function rulerLabel(time: number, step: number) {
  if (step < 1) return `${time.toFixed(1)}s`;
  if (duration.value >= 60) {
    const total = Math.round(time);
    return `${Math.floor(total / 60)}:${pad(total % 60)}`;
  }
  return `${Math.round(time)}s`;
}

function setZoom(next: number, anchorClientX?: number) {
  if (!ready.value) return;
  const element = scrollRef.value;
  const previous = pps.value;
  const min = Math.max(0.4, fitPps.value * 0.25);
  // 短场景的 fitPps 可能很大，放大上限必须跟着 fit 走，否则“+”会失效。
  const max = Math.max(1000, fitPps.value * 20);
  const clamped = Math.min(max, Math.max(min, next));
  if (!element || clamped === previous) {
    autoFit.value = false;
    pps.value = clamped;
    return;
  }

  const rect = element.getBoundingClientRect();
  const pointerOffset = anchorClientX === undefined
    ? Math.max(0, (rect.width - HEADER_WIDTH) / 2)
    : Math.max(0, Math.min(element.clientWidth - HEADER_WIDTH, anchorClientX - rect.left - HEADER_WIDTH));
  const anchorTime = (element.scrollLeft + pointerOffset) / previous;

  autoFit.value = false;
  pps.value = clamped;
  nextTick(() => {
    if (!scrollRef.value) return;
    scrollRef.value.scrollLeft = Math.max(0, anchorTime * clamped - pointerOffset);
  });
}

function zoomBy(factor: number) {
  setZoom(pps.value * factor);
}

function fitToWidth() {
  autoFit.value = true;
  pps.value = fitPps.value;
  if (scrollRef.value) scrollRef.value.scrollLeft = 0;
}

function onWheel(event: WheelEvent) {
  if (!ready.value) return;
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    setZoom(pps.value * Math.exp(-event.deltaY * 0.0015), event.clientX);
    return;
  }
  if (event.shiftKey && scrollRef.value) {
    event.preventDefault();
    scrollRef.value.scrollLeft += event.deltaY;
  }
}

function timeFromEvent(event: PointerEvent, element: HTMLElement | null) {
  if (!element) return 0;
  const rect = element.getBoundingClientRect();
  const x = Math.min(rect.width, Math.max(0, event.clientX - rect.left));
  return Math.min(duration.value, x / pps.value);
}

function onRulerMove(event: PointerEvent) {
  if (!ready.value) return;
  const time = timeFromEvent(event, rulerRef.value);
  const rect = rulerRef.value?.getBoundingClientRect();
  hover.value = { x: rect ? event.clientX - rect.left : 0, time };
}

function startScrub(event: PointerEvent, elementOverride?: HTMLElement | null) {
  if (!ready.value || uiDisabled.value || event.button !== 0) return;
  event.preventDefault();
  const element = elementOverride || (event.currentTarget as HTMLElement);
  seek(timeFromEvent(event, element));

  const onMove = (moveEvent: PointerEvent) => seek(timeFromEvent(moveEvent, element));
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

/* ------------------------------- 代码编辑器逻辑 ------------------------------ */

function initCodeEditor() {
  codeView = new EditorView({
    doc: sourceCode.value,
    parent: codeContainerRef.value,
    extensions: [
      basicSetup,
      javascript(),
      oneDark,
      EditorView.theme({
        '&': { height: '100%', maxHeight: '100%' },
        '.cm-scroller': { overflow: 'auto' },
        '&.cm-focused': { outline: 'none' },
      }),
      EditorView.updateListener.of((vu) => {
        if (vu.docChanged) {
          setLiveCode(vu.state.doc.toString());
        }
      }),
    ],
  });
}

watch(sourceCode, (value) => {
  if (!codeView) return;
  const current = codeView.state.doc.toString();
  if (value !== current) {
    codeView.dispatch({
      changes: { from: 0, to: current.length, insert: value || '' },
    });
  }
});

/* --------------------------------- 生命周期 -------------------------------- */

function initTimelineViewport() {
  if (!scrollRef.value) return;
  viewportWidth.value = scrollRef.value.clientWidth;
  observer = new ResizeObserver((entries) => {
    viewportWidth.value = entries[0].contentRect.width;
    if (autoFit.value) pps.value = fitPps.value;
  });
  observer.observe(scrollRef.value);
  pps.value = fitPps.value;
}

watch(
  instanceDirs,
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
  currentInstance,
  (current) => {
    if (!current) return;
    const dir = instanceDirs.value.find((candidate) => candidate.path === current.folder);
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

watch(timeline, () => {
  selectedClipId.value = null;
  autoFit.value = true;
  nextTick(() => {
    pps.value = fitPps.value;
    if (scrollRef.value) scrollRef.value.scrollLeft = 0;
  });
});

watch(duration, () => {
  if (autoFit.value) pps.value = fitPps.value;
});

// 播放时让播放头保持在可视范围内（与 PR/剪映一致的跟随行为）。
watch(position, (value) => {
  if (!playing.value || !scrollRef.value) return;
  const element = scrollRef.value;
  const x = Math.min(duration.value, Math.max(0, value)) * pps.value;
  const visible = Math.max(80, element.clientWidth - HEADER_WIDTH);
  const start = element.scrollLeft;
  const end = start + visible;
  if (x < start + 24 || x > end - 40) {
    element.scrollLeft = Math.max(0, x - visible * 0.2);
  }
});

onMounted(async () => {
  initCodeEditor();
  initTimelineViewport();
  window.exportVideo = exportVideo;
  window.addEventListener('message', handleMessage);
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('popstate', handlePopState);
  await Promise.all([refreshInstances(), refreshExports()]);
  await reloadAnimation();
});

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
  window.exportVideo = undefined;
  window.removeEventListener('message', handleMessage);
  window.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('popstate', handlePopState);
  if (codeView) {
    codeView.destroy();
    codeView = null;
  }
  observer?.disconnect();
});
</script>

<style>
@import 'tailwindcss';

@theme {
  --font-sans: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, 'Cascadia Code', Consolas, monospace;
  --color-accent: #3b82f6;
  --color-accent-hover: #2563eb;
  --color-danger: #ef4444;
  --color-surface: #0f1115;
  --color-panel: #151821;
  --color-border-subtle: #262a36;
  --color-code-bg: #0b0d12;
}

html,
body {
  height: 100%;
  margin: 0;
}

body {
  background-color: var(--color-surface);
  color: #e5e7eb;
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}

/* thin scrollbar */
::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: #3b4152;
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: content-box;
}

::-webkit-scrollbar-thumb:hover {
  background: #525a70;
  background-clip: content-box;
}
</style>

<style scoped>
/* CodeMirror */
:deep(.cm-editor) {
  background-color: var(--color-code-bg) !important;
}

:deep(.cm-editor .cm-gutters) {
  background-color: var(--color-code-bg);
  border-right: 1px solid var(--color-border-subtle);
}

/* 项目浏览器 */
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

/* 时间轴 */
.timeline-tool-btn {
  display: inline-flex;
  height: 28px;
  width: 28px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  color: #9ca3af;
  transition:
    color 0.15s,
    background-color 0.15s;
}
.timeline-tool-btn:hover:not(:disabled) {
  background-color: rgb(255 255 255 / 0.06);
  color: #fff;
}
.timeline-tool-btn:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}

.timeline-mini-btn {
  display: inline-flex;
  height: 20px;
  width: 20px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-subtle);
  border-radius: 4px;
  font-size: 13px;
  line-height: 1;
  color: #9ca3af;
  transition:
    color 0.15s,
    border-color 0.15s;
}
.timeline-mini-btn:hover:not(:disabled) {
  border-color: rgb(59 130 246 / 0.6);
  color: #fff;
}
.timeline-mini-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
</style>