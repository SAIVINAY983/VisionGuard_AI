import { useMemo, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export interface LandingDetection {
  id: string;
  class_name: string;
  confidence: number;
  bbox: [number, number, number, number]; // normalized x1, y1, x2, y2
}

export interface LandingScene {
  id: string;
  source_file: string;
  image: string;
  width: number;
  height: number;
  inference_ms: number;
  detections: LandingDetection[];
}

export interface DetectionsManifest {
  hero?: LandingScene;
  no_helmet?: LandingScene;
  no_vest?: LandingScene;
  forklift?: LandingScene;
  person_ppe?: LandingScene;
}

const VIOLATION_CLASSES = new Set(['no_helmet', 'no_vest', 'no_boots', 'no_gloves', 'no_goggle']);

function boxColor(cls: string): string {
  if (VIOLATION_CLASSES.has(cls)) return '#EF4444';
  if (cls === 'forklift') return '#F59E0B';
  if (cls === 'Person') return '#F1F3F5';
  return '#C5F467';
}

const TABS: Array<{ key: keyof DetectionsManifest; label: string; focusClass: string }> = [
  { key: 'no_helmet', label: 'Helmet Violations', focusClass: 'no_helmet' },
  { key: 'no_vest', label: 'Safety Vest Violations', focusClass: 'no_vest' },
  { key: 'forklift', label: 'Forklift Detection', focusClass: 'forklift' },
  { key: 'person_ppe', label: 'Person & Multi-PPE', focusClass: 'Person' },
];

export function DetectionShowcase({ manifest }: { manifest: DetectionsManifest }) {
  const [activeKey, setActiveKey] = useState<keyof DetectionsManifest>('no_helmet');
  const [split, setSplit] = useState(54);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const scene = manifest[activeKey] || manifest.hero;

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(4, Math.min(96, Math.round(pct * 10) / 10)));
  };

  const summary = useMemo(() => {
    if (!scene) return { total: 0, violations: 0, topClasses: [] as Array<[string, number]> };
    const counts = new Map<string, number>();
    let violations = 0;
    for (const d of scene.detections) {
      counts.set(d.class_name, (counts.get(d.class_name) || 0) + 1);
      if (VIOLATION_CLASSES.has(d.class_name)) violations += 1;
    }
    return {
      total: scene.detections.length,
      violations,
      topClasses: Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    };
  }, [scene]);

  if (!scene) {
    return (
      <div className="border border-[#F1F3F5]/10 bg-[#151C26] p-12 text-center vg-mono text-xs text-[#A0A8B4]">
        Loading verified model prediction manifest...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F1F3F5]/10 pb-4">
        <div role="tablist" aria-label="Detection showcase scenarios" className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const active = activeKey === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveKey(tab.key)}
                className={`vg-mono px-3.5 py-2 text-[11px] uppercase tracking-[0.12em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                  active
                    ? 'bg-[#C5F467] font-semibold text-[#080B10]'
                    : 'border border-[#F1F3F5]/15 bg-[#151C26] text-[#A0A8B4] hover:border-[#F1F3F5]/35 hover:text-[#F1F3F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="vg-mono flex items-center gap-4 text-[11px] text-[#A0A8B4]">
          <span>
            MODEL: <strong className="text-[#F1F3F5]">v2_yolo11n_60ep</strong>
          </span>
          <span>
            INFER: <strong className="text-[#C5F467]">{scene.inference_ms.toFixed(1)} ms</strong>
          </span>
          <span>
            DETS: <strong className="text-[#F1F3F5]">{summary.total}</strong>
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Before / After Comparison Slider */}
        <div className="lg:col-span-9">
          <div
            ref={containerRef}
            onPointerDown={(e) => {
              draggingRef.current = true;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              updateSplitFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              updateSplitFromClientX(e.clientX);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            className="relative aspect-[16/10.6] w-full cursor-ew-resize select-none overflow-hidden border border-[#F1F3F5]/15 bg-[#080B10]"
          >
            {/* Base: Annotated Output (Right side visible) */}
            <img
              src={scene.image}
              alt={`Industrial site frame analyzed by VisionGuard AI (${scene.source_file})`}
              loading="lazy"
              className="h-full w-full object-cover"
            />

            {/* Real v2_yolo11n_60ep SVG Detection Overlay */}
            <svg
              viewBox="0 0 1000 664"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {scene.detections.map((d) => {
                const [x1, y1, x2, y2] = d.bbox;
                const rx = x1 * 1000;
                const ry = y1 * 664;
                const rw = Math.max(4, (x2 - x1) * 1000);
                const rh = Math.max(4, (y2 - y1) * 664);
                const color = boxColor(d.class_name);
                const isAlert = VIOLATION_CLASSES.has(d.class_name);
                const showLabel = isAlert || d.class_name === 'forklift' || d.class_name === 'Person' || d.confidence >= 0.72;
                return (
                  <g key={d.id}>
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      fill={isAlert ? 'rgba(239,68,68,0.12)' : 'none'}
                      stroke={color}
                      strokeWidth={isAlert ? 2.2 : 1.3}
                      strokeOpacity={isAlert ? 0.95 : 0.78}
                    />
                    {showLabel && (
                      <g>
                        <rect
                          x={rx}
                          y={Math.max(0, ry - 15)}
                          width={Math.min(180, (d.class_name.length + 6) * 6.8)}
                          height={15}
                          fill={color}
                        />
                        <text
                          x={rx + 4}
                          y={Math.max(11, ry - 4)}
                          fill={isAlert ? '#FFFFFF' : '#080B10'}
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="600"
                        >
                          {d.class_name} {Math.round(d.confidence * 100)}%
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Clipped Raw Unannotated Image (Left side) */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            >
              <img
                src={scene.image}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>

            {/* Corner labels */}
            <span className="vg-mono pointer-events-none absolute left-3 top-3 border border-[#F1F3F5]/20 bg-[#080B10]/85 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[#F1F3F5]">
              Raw Input
            </span>
            <span className="vg-mono pointer-events-none absolute right-3 top-3 border border-[#C5F467]/40 bg-[#080B10]/85 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[#C5F467]">
              VisionGuard Prediction
            </span>

            {/* Slider Handle */}
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-[#C5F467]"
              style={{ left: `${split}%` }}
            >
              <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center border border-[#C5F467] bg-[#080B10] text-[#C5F467]">
                <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-4">
            <label htmlFor="vg-compare-range" className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4] shrink-0">
              Compare Split
            </label>
            <input
              id="vg-compare-range"
              type="range"
              min={4}
              max={96}
              value={split}
              onChange={(e) => setSplit(Number(e.target.value))}
              className="h-1 flex-1 cursor-pointer appearance-none bg-[#F1F3F5]/15 accent-[#C5F467]"
            />
            <span className="vg-mono w-10 text-right text-[11px] text-[#F1F3F5]">{Math.round(split)}%</span>
          </div>
        </div>

        {/* Real Detection Breakdown Panel */}
        <aside className="flex flex-col justify-between border border-[#F1F3F5]/10 bg-[#151C26] p-5 lg:col-span-3">
          <div className="space-y-4">
            <div>
              <div className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#A0A8B4]">
                Inference Telemetry
              </div>
              <div className="vg-display mt-1 text-lg font-semibold text-[#F1F3F5]">
                Verified Detections
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-y border-[#F1F3F5]/10 py-3">
              <div>
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Total Boxes</div>
                <div className="vg-mono mt-0.5 text-xl font-semibold text-[#F1F3F5]">{summary.total}</div>
              </div>
              <div>
                <div className="vg-mono text-[10px] uppercase text-[#A0A8B4]">Violations</div>
                <div
                  className={`vg-mono mt-0.5 text-xl font-semibold ${
                    summary.violations > 0 ? 'text-[#EF4444]' : 'text-[#C5F467]'
                  }`}
                >
                  {summary.violations}
                </div>
              </div>
            </div>

            <ul className="space-y-2">
              {summary.topClasses.map(([cls, count]) => (
                <li key={cls} className="flex items-center justify-between vg-mono text-xs">
                  <span className="flex items-center gap-2 text-[#F1F3F5]">
                    <span
                      className="h-2 w-2 shrink-0"
                      style={{ backgroundColor: boxColor(cls) }}
                      aria-hidden="true"
                    />
                    {cls}
                  </span>
                  <span className="text-[#A0A8B4]">×{count}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 border-t border-[#F1F3F5]/10 pt-3 vg-mono text-[10px] leading-relaxed text-[#A0A8B4]">
            Source: Construction-PPE val split (CC BY 4.0) —{' '}
            <span className="text-[#F1F3F5]">{scene.source_file}</span>. Output produced locally by{' '}
            <span className="text-[#C5F467]">best.onnx</span> (conf 0.25, IoU 0.45).
          </div>
        </aside>
      </div>
    </div>
  );
}
