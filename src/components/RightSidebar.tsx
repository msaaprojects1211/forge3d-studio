import {
  Box,
  Clock,
  Download,
  FileBox,
  History,
  Info,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatBytes, formatCount } from '../services/exporters';
import type { GeneratedModel } from '../types';

interface RightSidebarProps {
  activeModel: GeneratedModel | null;
  history: GeneratedModel[];
  isExporting: boolean;
  onDownloadGLB: () => void;
  onDownloadOBJ: () => void;
  onSelectHistory: (model: GeneratedModel) => void;
  onDeleteHistory: (id: string) => void;
  onLoadSample: (id: 'drone' | 'vase' | 'helmet') => void;
}

export function RightSidebar({
  activeModel,
  history,
  isExporting,
  onDownloadGLB,
  onDownloadOBJ,
  onSelectHistory,
  onDeleteHistory,
  onLoadSample,
}: RightSidebarProps) {
  return (
    <aside className="glass-panel flex h-full w-full flex-col overflow-y-auto border-l border-white/[0.08] p-4 lg:w-[288px] xl:w-[308px]">
      {/* Export Section */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Download className="h-3.5 w-3.5 text-cyan-400" />
          Export Asset
        </h2>

        <div className="space-y-2">
          <button
            type="button"
            disabled={!activeModel || isExporting}
            onClick={onDownloadGLB}
            className="flex w-full items-center justify-between rounded-xl bg-gradient-to-r from-cyan-500/20 to-sky-500/15 px-3.5 py-2.5 text-left ring-1 ring-inset ring-cyan-400/40 transition hover:from-cyan-500/30 hover:to-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
                <Box className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Download .GLB</p>
                <p className="text-[10px] text-cyan-200/80">Embedded PBR textures</p>
              </div>
            </div>
            <span className="font-mono text-[10px] text-cyan-200">
              {activeModel?.fileSizeBytes ? formatBytes(activeModel.fileSizeBytes) : 'GLTF'}
            </span>
          </button>

          <button
            type="button"
            disabled={!activeModel || isExporting}
            onClick={onDownloadOBJ}
            className="flex w-full items-center justify-between rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-left ring-1 ring-inset ring-white/[0.1] transition hover:bg-white/[0.08] hover:ring-violet-400/40 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                <FileBox className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-100">Download .OBJ</p>
                <p className="text-[10px] text-slate-400">Universal · SketchUp / Blender</p>
              </div>
            </div>
            <span className="font-mono text-[10px] text-slate-400">MESH</span>
          </button>
        </div>

        <div className="glass-card flex items-start gap-2 rounded-xl px-3 py-2 text-[10px] leading-relaxed text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400/80" />
          <span>
            Import <strong className="text-slate-200">.GLB</strong> into Blender via{' '}
            <span className="font-mono text-slate-300">File → Import → glTF 2.0</span>, or{' '}
            <strong className="text-slate-200">.OBJ</strong> directly into SketchUp.
          </span>
        </div>
      </section>

      <div className="my-4 h-px bg-white/[0.07]" />

      {/* Active Mesh Inspector */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Model Inspector
        </h2>

        {activeModel ? (
          <div className="glass-card space-y-2.5 rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-semibold text-white">{activeModel.name}</p>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider ${
                  activeModel.isSample
                    ? 'bg-violet-500/20 text-violet-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {activeModel.isSample ? 'Sample' : 'Cloud'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="rounded-lg bg-black/25 px-2.5 py-1.5">
                <p className="font-sans text-[9px] uppercase text-slate-500">Vertices</p>
                <p className="text-slate-100">
                  {activeModel.stats ? formatCount(activeModel.stats.vertices) : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/25 px-2.5 py-1.5">
                <p className="font-sans text-[9px] uppercase text-slate-500">Triangles</p>
                <p className="text-slate-100">
                  {activeModel.stats ? formatCount(activeModel.stats.triangles) : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/25 px-2.5 py-1.5">
                <p className="font-sans text-[9px] uppercase text-slate-500">Materials</p>
                <p className="text-slate-100">
                  {activeModel.stats ? activeModel.stats.materials : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/25 px-2.5 py-1.5">
                <p className="font-sans text-[9px] uppercase text-slate-500">Textures</p>
                <p className={activeModel.stats?.hasTextures ? 'text-emerald-300' : 'text-slate-400'}>
                  {activeModel.stats?.hasTextures ? 'PBR Ready' : 'Untextured'}
                </p>
              </div>
            </div>

            {activeModel.stats && (
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Bounds (W×H×D)</span>
                <span className="font-mono text-slate-300">
                  {activeModel.stats.dimensions.x} × {activeModel.stats.dimensions.y} ×{' '}
                  {activeModel.stats.dimensions.z}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[10px] text-slate-500">
              <span className="truncate">{activeModel.source}</span>
              <span className="flex shrink-0 items-center gap-1 font-mono">
                <Clock className="h-3 w-3" />
                {new Date(activeModel.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        ) : (
          <div className="glass-card rounded-xl p-3 text-center text-[11px] text-slate-500">
            No active 3D model yet. Generate from an image or load a sample PBR asset.
          </div>
        )}
      </section>

      <div className="my-4 h-px bg-white/[0.07]" />

      {/* Session History */}
      <section className="flex min-h-0 flex-1 flex-col space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <History className="h-3.5 w-3.5 text-violet-400" />
            Session History
          </h2>
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {history.length}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="glass-card flex flex-col items-center gap-2 rounded-xl px-3 py-5 text-center">
            <Sparkles className="h-5 w-5 text-slate-500" />
            <p className="text-[11px] text-slate-400">Your generated models appear here</p>
            <button
              type="button"
              onClick={() => onLoadSample('drone')}
              className="mt-1 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-[11px] font-medium text-cyan-300 ring-1 ring-inset ring-cyan-400/30 transition hover:bg-cyan-500/25"
            >
              Load Sample Model
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 pb-2">
            {history.map((item) => {
              const isSelected = activeModel?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectHistory(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectHistory(item);
                  }}
                  className={`group relative cursor-pointer overflow-hidden rounded-xl border transition ${
                    isSelected
                      ? 'border-cyan-400/80 bg-cyan-500/10 shadow-glow'
                      : 'border-white/[0.08] bg-white/[0.03] hover:border-white/25'
                  }`}
                >
                  <div className="aspect-square w-full overflow-hidden bg-[#0b0d12]">
                    {item.thumbnailDataUrl ? (
                      <img
                        src={item.thumbnailDataUrl}
                        alt={item.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-600">
                        <Box className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteHistory(item.id);
                    }}
                    className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-slate-300 opacity-0 transition hover:bg-rose-500/80 hover:text-white group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <div className="px-2 py-1.5">
                    <p className="truncate text-[10px] font-medium text-slate-200">{item.name}</p>
                    <p className="font-mono text-[9px] text-slate-500">
                      {item.stats ? `${formatCount(item.stats.triangles)} tris` : item.format.toUpperCase()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </aside>
  );
}
