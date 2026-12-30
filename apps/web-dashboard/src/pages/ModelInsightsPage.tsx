import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface ClassMetrics {
  precision: number;
  recall: number;
  ap50: number;
  ap50_95: number;
}

interface EvalMetrics {
  split?: string;
  experiment?: string;
  model?: string;
  weights?: string;
  epochs?: number;
  imgsz?: number;
  overall: {
    precision: number;
    recall: number;
    mAP50: number;
    mAP50_95: number;
  };
  per_class: Record<string, ClassMetrics>;
}

interface EpochPoint {
  epoch: number;
  map50: number;
  boxLoss: number;
  recall: number;
}

function parseResultsCsv(csvText: string): EpochPoint[] {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  const idxEpoch = headers.findIndex((h) => h === 'epoch');
  const idxMap50 = headers.findIndex((h) => h.includes('mAP50(B)'));
  const idxRecall = headers.findIndex((h) => h.includes('recall(B)'));
  const idxLoss = headers.findIndex((h) => h === 'train/box_loss');
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => Number(c.trim()));
    return {
      epoch: cols[idxEpoch] ?? 0,
      map50: Number(((cols[idxMap50] ?? 0) * 100).toFixed(2)),
      recall: Number(((cols[idxRecall] ?? 0) * 100).toFixed(2)),
      boxLoss: Number((cols[idxLoss] ?? 0).toFixed(3)),
    };
  });
}

const SAMPLE_PREDICTIONS = [
  '/artifacts/samples/source-00f1fbfd9c8193a3c5a071512cf8c0a7.jpg',
  '/artifacts/samples/source-150feca69395fa769adccdc8e157e935.jpg',
  '/artifacts/samples/source-17e8cd16e406c9f394f05f7ec1b33947.jpg',
  '/artifacts/samples/source-1bf1b490d2ff04f9db9bb55f74db9bd5.jpg',
];

type ModelTab = 'v2_yolo11n_60ep' | 'v1_yolo11n_25ep' | 'v3_yolo11s_40ep';

const MODEL_META: Record<
  ModelTab,
  {
    profile: string;
    arch: string;
    params: string;
    epochs: string;
    duration: string;
    gpuMem: string;
    onnxSize: string;
    cpuSingleMs: string;
    cpuSingleFps: string;
    stream1: string;
    stream4: string;
  }
> = {
  v1_yolo11n_25ep: {
    profile: 'Performance (Fallback)',
    arch: 'YOLO11n',
    params: '2.60M',
    epochs: '25 (T4 GPU)',
    duration: '10m 41s',
    gpuMem: '2.95 GB',
    onnxSize: '10.10 MB',
    cpuSingleMs: '42.60 ms (49.63 ms P95)',
    cpuSingleFps: '23.48 FPS',
    stream1: 'Not re-benchmarked in Phase 6',
    stream4: 'Baseline 4-stream capable',
  },
  v2_yolo11n_60ep: {
    profile: 'Balanced (Active Default)',
    arch: 'YOLO11n',
    params: '2.60M',
    epochs: '60 (fresh T4 fine-tune, cos_lr)',
    duration: '24m 36s (0.410 h)',
    gpuMem: '3.07 GB',
    onnxSize: '10.10 MB',
    cpuSingleMs: '57.24 ms (67.68 ms P95)',
    cpuSingleFps: '17.47 FPS',
    stream1: '3.9 FPS / 44.03 ms (0 drops)',
    stream4: '3.6 FPS/stream / 84.77 ms (0 drops)',
  },
  v3_yolo11s_40ep: {
    profile: 'Accuracy',
    arch: 'YOLO11s',
    params: '9.42M',
    epochs: '40 (fresh T4 transfer, cos_lr)',
    duration: '16m 52s (0.281 h)',
    gpuMem: '4.96 GB',
    onnxSize: '36.10 MB',
    cpuSingleMs: '135.44 ms (171.71 ms P95)',
    cpuSingleFps: '7.38 FPS',
    stream1: '3.9 FPS / 116.33 ms (0 drops)',
    stream4: '2.3 FPS/stream / 216.30 ms (0 drops)',
  },
};

export function ModelInsightsPage() {
  const [selected, setSelected] = useState<ModelTab>('v2_yolo11n_60ep');
  const [v1Eval, setV1Eval] = useState<EvalMetrics | null>(null);
  const [v2Eval, setV2Eval] = useState<EvalMetrics | null>(null);
  const [v3Eval, setV3Eval] = useState<EvalMetrics | null>(null);
  const [v2Curve, setV2Curve] = useState<EpochPoint[]>([]);
  const [v3Curve, setV3Curve] = useState<EpochPoint[]>([]);

  useEffect(() => {
    fetch('/artifacts/eval_metrics.json').then((r) => r.json()).then(setV1Eval).catch(() => null);
    fetch('/artifacts/phase6/v2/eval_metrics.json').then((r) => r.json()).then(setV2Eval).catch(() => null);
    fetch('/artifacts/phase6/v3/eval_metrics.json').then((r) => r.json()).then(setV3Eval).catch(() => null);
    fetch('/artifacts/phase6/v2/results.csv')
      .then((r) => r.text())
      .then((t) => setV2Curve(parseResultsCsv(t)))
      .catch(() => null);
    fetch('/artifacts/phase6/v3/results.csv')
      .then((r) => r.text())
      .then((t) => setV3Curve(parseResultsCsv(t)))
      .catch(() => null);
  }, []);

  const activeEval = useMemo(() => {
    if (selected === 'v2_yolo11n_60ep') return v2Eval;
    if (selected === 'v3_yolo11s_40ep') return v3Eval;
    return v1Eval;
  }, [selected, v1Eval, v2Eval, v3Eval]);

  const activeCurve = selected === 'v3_yolo11s_40ep' ? v3Curve : v2Curve;
  const meta = MODEL_META[selected];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Model Insights &amp; Benchmarks</h1>
          <p className="text-xs text-slate-400">
            Verified validation metrics (200 val images), isolated CPU benchmarks, and multi-camera streaming results
          </p>
        </div>
        <div className="flex gap-2 text-xs font-mono-num">
          {(['v2_yolo11n_60ep', 'v1_yolo11n_25ep', 'v3_yolo11s_40ep'] as ModelTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSelected(tab)}
              className={`px-3 py-1.5 rounded border ${
                selected === tab
                  ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                  : 'bg-[#111C2E] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Model Validation KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Precision (val — {selected})</div>
          <div className="text-2xl font-mono-num text-[#22C55E] mt-1">
            {activeEval ? `${(activeEval.overall.precision * 100).toFixed(2)}%` : '—'}
          </div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Recall (val — {selected})</div>
          <div className="text-2xl font-mono-num text-[#F59E0B] mt-1">
            {activeEval ? `${(activeEval.overall.recall * 100).toFixed(2)}%` : '—'}
          </div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">mAP@50 (val — {selected})</div>
          <div className="text-2xl font-mono-num text-[#38BDF8] mt-1">
            {activeEval ? `${(activeEval.overall.mAP50 * 100).toFixed(2)}%` : '—'}
          </div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">mAP@50-95 (val — {selected})</div>
          <div className="text-2xl font-mono-num text-white mt-1">
            {activeEval ? `${(activeEval.overall.mAP50_95 * 100).toFixed(2)}%` : '—'}
          </div>
        </div>
      </div>

      {/* Three-Model Comparison Matrix */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Three-Model Comparison: Validation vs. CPU Inference vs. Streaming Throughput
          </h2>
          <span className="text-[11px] font-mono-num text-slate-400">
            12th Gen Intel Core i5-1240P CPU • ONNX Runtime (6 intra-op threads)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2">Model &amp; Profile</th>
                <th className="py-2 text-right">mAP@50 (val)</th>
                <th className="py-2 text-right">no_helmet R (val)</th>
                <th className="py-2 text-right">no_vest R (val)</th>
                <th className="py-2 text-right">ONNX Size</th>
                <th className="py-2 text-right">Single-Img CPU</th>
                <th className="py-2 text-right">4-Stream CPU</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono-num text-slate-200">
              <tr>
                <td className="py-2">v1_yolo11n_25ep (Performance)</td>
                <td className="py-2 text-right">74.40%</td>
                <td className="py-2 text-right">53.07%</td>
                <td className="py-2 text-right">61.93%</td>
                <td className="py-2 text-right">10.10 MB</td>
                <td className="py-2 text-right">42.60 ms (23.48 FPS)</td>
                <td className="py-2 text-right text-slate-400">Baseline</td>
              </tr>
              <tr className="bg-[#38BDF8]/5">
                <td className="py-2 text-[#38BDF8] font-semibold">v2_yolo11n_60ep (Balanced • Active)</td>
                <td className="py-2 text-right">76.53%</td>
                <td className="py-2 text-right text-[#22C55E]">57.35%</td>
                <td className="py-2 text-right text-[#22C55E]">62.91%</td>
                <td className="py-2 text-right">10.10 MB</td>
                <td className="py-2 text-right">57.24 ms (17.47 FPS)</td>
                <td className="py-2 text-right text-[#22C55E]">3.6 FPS/cam (84.77 ms)</td>
              </tr>
              <tr>
                <td className="py-2">v3_yolo11s_40ep (Accuracy)</td>
                <td className="py-2 text-right">79.56%</td>
                <td className="py-2 text-right">61.45%</td>
                <td className="py-2 text-right">68.46%</td>
                <td className="py-2 text-right">36.10 MB</td>
                <td className="py-2 text-right text-[#F59E0B]">135.44 ms (7.38 FPS)</td>
                <td className="py-2 text-right text-[#EF4444]">2.3 FPS/cam (216.30 ms)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Config + FP32 vs INT8 Quantization */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-white">
            Selected Model Configuration ({selected})
          </h2>
          <div className="grid grid-cols-2 gap-2 font-mono-num text-slate-300">
            <span>Profile: {meta.profile}</span>
            <span>Architecture: {meta.arch} ({meta.params})</span>
            <span>Training: {meta.epochs}</span>
            <span>Duration / VRAM: {meta.duration} / {meta.gpuMem}</span>
            <span>ONNX Size: {meta.onnxSize}</span>
            <span>Single-Img: {meta.cpuSingleMs}</span>
            <span>1-Stream: {meta.stream1}</span>
            <span>4-Stream: {meta.stream4}</span>
          </div>
          <p className="text-slate-400">
            <strong className="text-slate-200">Selection Rationale:</strong>{' '}
            <code className="text-[#38BDF8]">v2_yolo11n_60ep</code> is frozen as the default because
            it improves <code className="text-red-400">no_helmet</code> recall (+4.28 pp) and{' '}
            <code className="text-red-400">no_vest</code> recall (+0.98 pp) over{' '}
            <code>v1</code> while sustaining 3.6 FPS/stream across 4 concurrent cameras (0 dropped
            frames). <code>v3_yolo11s_40ep</code> offers higher mAP50 (79.56%) but drops to 2.3
            FPS/stream under 4-camera CPU load.
          </p>
        </div>

        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-white">
            FP32 vs. Dynamic INT8 Quantization (Isolated CPU Benchmark)
          </h2>
          <div className="grid grid-cols-2 gap-3 font-mono-num">
            <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
              <div className="text-slate-400">FP32 ONNX (Retained)</div>
              <div className="text-lg text-[#22C55E] mt-1">47.53 ms (21.04 FPS)</div>
              <div className="text-slate-400 mt-1">10.10 MB • 727 detections</div>
            </div>
            <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
              <div className="text-slate-400">Dynamic INT8 ONNX</div>
              <div className="text-lg text-[#EF4444] mt-1">108.08 ms (9.25 FPS)</div>
              <div className="text-slate-400 mt-1">2.81 MB • 2.27× slower on i5-1240P</div>
            </div>
          </div>
          <p className="text-slate-400">
            Confirms dynamic INT8 quantization reduces disk size (3.6×) at the cost of 2.27× slower
            CPU inference due to per-tensor activation quantization overhead; FP32 ONNX is retained.
          </p>
        </div>
      </div>

      {/* Training Curves */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-semibold text-white">
          Training &amp; Validation Curves ({selected === 'v1_yolo11n_25ep' ? 'v1 results.png' : `${selected} Epoch Progression`})
        </h2>
        {selected === 'v1_yolo11n_25ep' || activeCurve.length === 0 ? (
          <img
            src="/artifacts/results.png"
            alt="YOLO11n training and validation loss curves"
            className="w-full rounded border border-slate-800 bg-[#0B1120]"
          />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="epoch" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0B1120', borderColor: '#334155', fontSize: 12 }}
                />
                <Legend />
                <Line type="monotone" dataKey="map50" name="mAP@50 (%)" stroke="#38BDF8" dot={false} />
                <Line type="monotone" dataKey="recall" name="Recall (%)" stroke="#22C55E" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Per-Class Evaluation Table */}
      {activeEval && (
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-white mb-3">
            Per-Class Validation Metrics ({selected} — 200 Images)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2">Class</th>
                  <th className="py-2 text-right">Precision</th>
                  <th className="py-2 text-right">Recall</th>
                  <th className="py-2 text-right">AP@50</th>
                  <th className="py-2 text-right">AP@50-95</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono-num">
                {Object.entries(activeEval.per_class).map(([cls, m]) => {
                  const isPrimary = cls === 'no_helmet' || cls === 'no_vest';
                  return (
                    <tr key={cls} className={isPrimary ? 'bg-red-500/5' : ''}>
                      <td className={`py-2 ${isPrimary ? 'text-red-400 font-semibold' : 'text-slate-200'}`}>
                        {cls} {isPrimary && '(Primary Alert)'}
                      </td>
                      <td className="py-2 text-right text-slate-300">{(m.precision * 100).toFixed(2)}%</td>
                      <td className="py-2 text-right text-slate-300">{(m.recall * 100).toFixed(2)}%</td>
                      <td className="py-2 text-right text-[#38BDF8]">{(m.ap50 * 100).toFixed(2)}%</td>
                      <td className="py-2 text-right text-slate-400">{(m.ap50_95 * 100).toFixed(2)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sample Validation Detections + Limitations */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Validation Sample Predictions</h2>
          <div className="grid grid-cols-2 gap-3">
            {SAMPLE_PREDICTIONS.map((src) => (
              <img key={src} src={src} alt="Validation prediction sample" className="rounded border border-slate-800" />
            ))}
          </div>
        </div>

        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3 text-xs text-slate-300">
          <h2 className="text-sm font-semibold text-white">Known Limitations &amp; External Evaluation Status</h2>
          <ul className="list-disc pl-4 space-y-2 leading-relaxed">
            <li>
              <strong>Validation vs. Independent External Testing:</strong> Metrics above are from the
              200-image Construction-PPE validation split. Independent 25-image Wikimedia Commons external
              evaluation awaits final human label approval in <code>/annotation-studio</code>.
            </li>
            <li>
              <strong>Violation Recall Ceiling:</strong> Even with <code>v2_yolo11n_60ep</code>,{' '}
              <code>no_helmet</code> recall is <code>57.35%</code> and <code>no_vest</code> recall is{' '}
              <code>62.91%</code>; small or occluded targets still produce false negatives, and{' '}
              <code>no_goggle</code> (<code>26.83%</code>) remains experimental.
            </li>
            <li>
              <strong>CPU Concurrency Budget:</strong> On 12th Gen Intel i5-1240P CPU, 4 simultaneous
              streams run at <code>3.6 FPS/stream</code> with <code>v2</code>; deploying <code>v3</code>{' '}
              without a GPU reduces 4-stream throughput to <code>2.3 FPS/stream</code>.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
