import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

interface ManifestModel {
  architecture: string;
  epochs: number;
  pt_path: string;
  onnx_path: string;
  val_metrics: {
    precision: number;
    recall: number;
    mAP50: number;
    mAP50_95: number;
    no_helmet_recall?: number;
    no_vest_recall?: number;
  };
  cpu_benchmark: {
    onnx_e2e_mean_ms: number;
    onnx_p95_ms: number;
    onnx_fps: number;
    onnx_size_mb: number;
    stream_1_fps?: number;
    stream_4_fps_per_stream?: number;
    stream_4_mean_latency_ms?: number;
  };
}

interface ManifestData {
  active_model: string;
  models: Record<string, ManifestModel>;
}

const PROFILES: Array<{
  key: string;
  modelId: string;
  name: string;
  tagline: string;
  tradeoff: string;
}> = [
  {
    key: 'performance',
    modelId: 'v1_yolo11n_25ep',
    name: 'Performance',
    tagline: 'YOLO11n • 25 Epochs (Fallback)',
    tradeoff:
      'Lowest single-image CPU latency (42.60 ms) and smallest baseline footprint, retained as the safe fallback model when raw speed matters more than recall.',
  },
  {
    key: 'balanced',
    modelId: 'v2_yolo11n_60ep',
    name: 'Balanced',
    tagline: 'YOLO11n • 60 Epochs (Active Default)',
    tradeoff:
      'Selected production default: lifts no_helmet recall by +4.28 pp and mAP@50 by +2.13 pp over v1 while sustaining 3.6 FPS/stream across 4 cameras (0 dropped frames) and 3.72 FPS over a 10-minute sustained run.',
  },
  {
    key: 'accuracy',
    modelId: 'v3_yolo11s_40ep',
    name: 'Accuracy',
    tagline: 'YOLO11s • 40 Epochs',
    tradeoff:
      'Highest validation mAP@50 (79.56%) and violation recall (61.45% no_helmet, 68.46% no_vest), but 3.6× larger disk footprint and slower CPU throughput (2.3 FPS/stream on 4 cameras). Best suited for GPU nodes or batch review.',
  },
];

function MetricBar({
  label,
  value,
  max = 100,
  display,
  accent = false,
}: {
  label: string;
  value: number;
  max?: number;
  display: string;
  accent?: boolean;
}) {
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between vg-mono text-xs">
        <span className="text-[#A0A8B4]">{label}</span>
        <span className={accent ? 'font-semibold text-[#C5F467]' : 'text-[#F1F3F5]'}>{display}</span>
      </div>
      <div className="h-1.5 w-full bg-[#F1F3F5]/10">
        <div
          className="h-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: accent ? '#C5F467' : '#F1F3F5' }}
        />
      </div>
    </div>
  );
}

export function ModelLab() {
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<string>('balanced');

  useEffect(() => {
    fetch('/artifacts/phase6/manifest.json')
      .then((r) => r.json())
      .then(setManifest)
      .catch(() => null);
  }, []);

  const profile = PROFILES.find((p) => p.key === selectedProfile) || PROFILES[1];
  const m = manifest?.models?.[profile.modelId];

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-3" role="tablist" aria-label="Trained model profiles">
        {PROFILES.map((p) => {
          const active = p.key === selectedProfile;
          const pm = manifest?.models?.[p.modelId];
          return (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedProfile(p.key)}
              className={`border p-5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                active
                  ? 'border-[#C5F467] bg-[#151C26]'
                  : 'border-[#F1F3F5]/12 bg-[#0E141D] hover:border-[#F1F3F5]/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#A0A8B4]">
                  Profile / {p.key}
                </span>
                {p.key === 'balanced' && (
                  <span className="vg-mono bg-[#C5F467] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#080B10]">
                    Default
                  </span>
                )}
              </div>
              <div className="vg-display mt-2 text-2xl font-semibold text-[#F1F3F5]">{p.name}</div>
              <div className="vg-mono mt-1 text-xs text-[#A0A8B4]">{p.tagline}</div>
              {pm && (
                <div className="vg-mono mt-4 flex items-center justify-between border-t border-[#F1F3F5]/10 pt-3 text-xs">
                  <span className="text-[#C5F467]">
                    {(pm.val_metrics.mAP50 * 100).toFixed(2)}% mAP50
                  </span>
                  <span className="text-[#F1F3F5]">
                    {pm.cpu_benchmark.onnx_e2e_mean_ms.toFixed(1)} ms
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {m && (
        <div className="grid gap-8 border border-[#F1F3F5]/10 bg-[#151C26] p-6 lg:grid-cols-12 lg:p-8">
          <div className="space-y-4 lg:col-span-6">
            <div className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#C5F467]">
              Validation Metrics (200 Images, 2,961 Instances)
            </div>
            <MetricBar
              label="Precision"
              value={m.val_metrics.precision * 100}
              display={`${(m.val_metrics.precision * 100).toFixed(2)}%`}
            />
            <MetricBar
              label="Recall"
              value={m.val_metrics.recall * 100}
              display={`${(m.val_metrics.recall * 100).toFixed(2)}%`}
              accent
            />
            <MetricBar
              label="mAP@50"
              value={m.val_metrics.mAP50 * 100}
              display={`${(m.val_metrics.mAP50 * 100).toFixed(2)}%`}
              accent
            />
            <MetricBar
              label="mAP@50-95"
              value={m.val_metrics.mAP50_95 * 100}
              display={`${(m.val_metrics.mAP50_95 * 100).toFixed(2)}%`}
            />
          </div>

          <div className="flex flex-col justify-between space-y-6 lg:col-span-6 lg:border-l lg:border-[#F1F3F5]/10 lg:pl-8">
            <div className="grid grid-cols-2 gap-x-6 gap-y-4">
              <div>
                <div className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                  Single-Img CPU
                </div>
                <div className="vg-mono mt-1 text-xl font-semibold text-[#F1F3F5]">
                  {m.cpu_benchmark.onnx_e2e_mean_ms.toFixed(2)} ms
                </div>
              </div>
              <div>
                <div className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                  ONNX Size (FP32)
                </div>
                <div className="vg-mono mt-1 text-xl font-semibold text-[#F1F3F5]">
                  {m.cpu_benchmark.onnx_size_mb.toFixed(2)} MB
                </div>
              </div>
              <div>
                <div className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                  4-Stream CPU
                </div>
                <div className="vg-mono mt-1 text-xl font-semibold text-[#C5F467]">
                  {m.cpu_benchmark.stream_4_fps_per_stream
                    ? `${m.cpu_benchmark.stream_4_fps_per_stream} FPS/cam`
                    : 'Baseline'}
                </div>
              </div>
              <div>
                <div className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                  no_helmet / no_vest R
                </div>
                <div className="vg-mono mt-1 text-base font-semibold text-[#F1F3F5]">
                  {m.val_metrics.no_helmet_recall
                    ? `${(m.val_metrics.no_helmet_recall * 100).toFixed(1)}% / ${((m.val_metrics.no_vest_recall ?? 0) * 100).toFixed(1)}%`
                    : '—'}
                </div>
              </div>
            </div>

            <div className="border-t border-[#F1F3F5]/10 pt-4 space-y-3">
              <p className="text-sm leading-relaxed text-[#A0A8B4]">{profile.tradeoff}</p>
              <Link
                to="/model-insights"
                className="vg-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#C5F467] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
              >
                Open Full Model Insights <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
