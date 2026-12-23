import { Box, Cloud, Cpu, Settings2, Sparkles } from 'lucide-react';
import { CLOUD_ENDPOINTS } from '../config/apiConfig';
import type { ApiSettings } from '../types';

interface HeaderProps {
  apiSettings: ApiSettings;
  onOpenSettings: () => void;
  onLoadQuickSample: () => void;
  isGenerating: boolean;
  mobileTab: 'input' | 'viewport' | 'export';
  onChangeMobileTab: (tab: 'input' | 'viewport' | 'export') => void;
}

export function Header({
  apiSettings,
  onOpenSettings,
  onLoadQuickSample,
  isGenerating,
  mobileTab,
  onChangeMobileTab,
}: HeaderProps) {
  const endpoint = CLOUD_ENDPOINTS[apiSettings.activeProvider];
  const hasCustomUrl = apiSettings.activeProvider === 'custom' && apiSettings.customUrl.trim().length > 0;
  const dotColor =
    apiSettings.activeProvider === 'custom'
      ? hasCustomUrl
        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
        : 'bg-amber-400'
      : endpoint.defaultStatus === 'online'
        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
        : 'bg-amber-400';

  return (
    <header className="glass-panel relative z-20 flex h-14 shrink-0 items-center justify-between border-b border-white/[0.08] px-3 sm:px-4">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-violet-600 shadow-glow">
          <Box className="h-4.5 w-4.5 text-slate-950" strokeWidth={2.5} />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold tracking-tight text-white">Forge3D</span>
            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-cyan-300 ring-1 ring-inset ring-cyan-500/30">
              Studio
            </span>
          </div>
          <p className="hidden text-[10px] text-slate-400 sm:block">Cloud Image-to-3D · Zero Local GPU</p>
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <nav className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5 ring-1 ring-inset ring-white/[0.06] lg:hidden">
        {(['input', 'viewport', 'export'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => onChangeMobileTab(tab)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition ${
              mobileTab === tab
                ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-inset ring-cyan-400/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab === 'viewport' ? '3D View' : tab}
          </button>
        ))}
      </nav>

      {/* Right Status & Settings */}
      <div className="flex items-center gap-2">
        <div
          className="hidden items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-inset ring-emerald-500/25 md:flex"
          title="All 3D mesh generation and texture baking execute on remote cloud GPUs"
        >
          <Cpu className="h-3.5 w-3.5" />
          <span>0% Local GPU Load</span>
        </div>

        <button
          type="button"
          onClick={onLoadQuickSample}
          disabled={isGenerating}
          className="hidden items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-inset ring-white/[0.08] transition hover:border-cyan-400/40 hover:bg-white/[0.08] hover:text-cyan-200 disabled:opacity-50 xl:flex"
        >
          <Sparkles className="h-3.5 w-3.5 text-violet-400" />
          <span>Demo GLB</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2 rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-inset ring-white/[0.1] transition hover:bg-white/[0.09] hover:ring-cyan-400/40"
          title="Configure Hugging Face Space or Custom Google Colab Backend"
        >
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <Cloud className="hidden h-3.5 w-3.5 text-cyan-300 sm:block" />
          <span className="max-w-[110px] truncate sm:max-w-[150px]">{endpoint.name}</span>
          <Settings2 className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </div>
    </header>
  );
}
