import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import { ENDPOINT_LIST, TRIPOSR_MIRRORS } from '../config/apiConfig';
import { checkSpaceStatus, type SpaceRuntimeInfo } from '../services/gradioClient';
import type { ApiSettings, CloudProviderId } from '../types';

interface SettingsModalProps {
  open: boolean;
  apiSettings: ApiSettings;
  onClose: () => void;
  onSave: (next: ApiSettings) => void;
}

export function SettingsModal({ open, apiSettings, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<ApiSettings>(apiSettings);
  const [statuses, setStatuses] = useState<Record<string, SpaceRuntimeInfo>>({});
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(apiSettings);
    }
  }, [open, apiSettings]);

  const refreshStatuses = async () => {
    setChecking(true);
    const entries = await Promise.all(
      ENDPOINT_LIST.filter((e) => e.id !== 'custom').map(async (ep) => {
        const spaceId = ep.id === 'triposr' ? draft.triposrMirror : ep.spaceId;
        const info = await checkSpaceStatus(spaceId);
        return [ep.id, info] as const;
      })
    );
    setStatuses(Object.fromEntries(entries));
    setChecking(false);
  };

  useEffect(() => {
    if (open) {
      void refreshStatuses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const renderBadge = (providerId: CloudProviderId) => {
    if (providerId === 'custom') {
      return (
        <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-300">
          Your GPU
        </span>
      );
    }
    const st = statuses[providerId];
    if (!st) {
      return (
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-400">
          Checking…
        </span>
      );
    }
    if (st.ok) {
      return (
        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
          RUNNING {st.hardware ? `· ${st.hardware}` : ''}
        </span>
      );
    }
    return (
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
        {st.stage}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 ring-1 ring-inset ring-cyan-400/30">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Cloud Backend & API Settings</h2>
              <p className="text-[11px] text-slate-400">
                All 3D generation executes remotely — switch Hugging Face Spaces or paste a Colab URL.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={refreshStatuses}
              disabled={checking}
              className="flex items-center gap-1 rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:bg-white/[0.1] disabled:opacity-50"
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid gap-2.5">
            {ENDPOINT_LIST.map((ep) => {
              const selected = draft.activeProvider === ep.id;
              return (
                <div
                  key={ep.id}
                  onClick={() => setDraft((prev) => ({ ...prev, activeProvider: ep.id }))}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setDraft((prev) => ({ ...prev, activeProvider: ep.id }));
                    }
                  }}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    selected
                      ? 'border-cyan-400/70 bg-cyan-500/10 shadow-glow'
                      : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          selected ? 'border-cyan-400 bg-cyan-400 text-slate-950' : 'border-slate-500'
                        }`}
                      >
                        {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                      </span>
                      <span className="text-xs font-semibold text-white">{ep.name}</span>
                      <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider text-slate-300">
                        {ep.badge}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {renderBadge(ep.id)}
                      <a
                        href={ep.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-slate-500 transition hover:text-cyan-300"
                        title="Open Space"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                  <p className="mt-1.5 pl-6 text-[11px] text-slate-400">{ep.description}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 pl-6 font-mono text-[10px] text-slate-500">
                    <span>Est: {ep.estimatedTime}</span>
                    <span>Formats: {ep.nativeFormats.map((f) => `.${f.toUpperCase()}`).join(', ')}</span>
                    {ep.spaceId && <span>{ep.id === 'triposr' ? draft.triposrMirror : ep.spaceId}</span>}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Custom Colab / Ngrok URL Input */}
          {draft.activeProvider === 'custom' && (
            <div className="space-y-2 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-violet-200">
                <Terminal className="h-3.5 w-3.5" />
                Custom Google Colab / Gradio / Ngrok URL
              </label>
              <input
                type="url"
                value={draft.customUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, customUrl: e.target.value }))}
                placeholder="https://xxxx-xxxx.gradio.live"
                className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <p className="text-[10px] leading-relaxed text-violet-200/80">
                Run <span className="font-mono text-white">colab/forge3d_colab_backend.py</span> on a
                free Google Colab T4 GPU to get a queue-free <span className="font-mono">*.gradio.live</span> URL.
              </p>
            </div>
          )}

          {/* TripoSR Mirror Selector */}
          {draft.activeProvider === 'triposr' && (
            <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <label className="text-xs font-medium text-slate-200">TripoSR Space Mirror</label>
              <div className="flex flex-wrap gap-1.5">
                {TRIPOSR_MIRRORS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, triposrMirror: m }))}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[10px] transition ${
                      draft.triposrMirror === m
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-inset ring-cyan-400/40'
                        : 'bg-white/[0.05] text-slate-400 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={draft.triposrMirror}
                onChange={(e) => setDraft((prev) => ({ ...prev, triposrMirror: e.target.value }))}
                placeholder="owner/space-name"
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-1.5 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          )}

          {/* Optional HF Token */}
          <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              Optional Hugging Face Token
              <span className="text-[10px] font-normal text-slate-500">(extra free ZeroGPU quota)</span>
            </label>
            <input
              type="password"
              value={draft.hfToken}
              onChange={(e) => setDraft((prev) => ({ ...prev, hfToken: e.target.value }))}
              placeholder="hf_..."
              className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />
            <p className="text-[10px] text-slate-500">
              Stored locally in your browser only. Never sent anywhere except the Hugging Face Space you select.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
          <span className="text-[10px] text-slate-500">
            Modular endpoint definitions live in <span className="font-mono text-slate-400">src/config/apiConfig.ts</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-1.5 text-xs font-semibold text-white shadow-glow transition hover:brightness-110"
            >
              Save Endpoint
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
