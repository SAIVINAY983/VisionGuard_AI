import { useEffect, useState } from 'react';

interface EvalMetrics {
  split: string;
  model: string;
  epochs: number;
  imgsz: number;
  overall: {
    precision: number;
    recall: number;
    mAP50: number;
    mAP50_95: number;
  };
  per_class: Record<
    string,
    { precision: number; recall: number; ap50: number; ap50_95: number }
  >;
}

const SAMPLE_PREDICTIONS = [
  '/artifacts/samples/source-00f1fbfd9c8193a3c5a071512cf8c0a7.jpg',
  '/artifacts/samples/source-150feca69395fa769adccdc8e157e935.jpg',
  '/artifacts/samples/source-17e8cd16e406c9f394f05f7ec1b33947.jpg',
  '/artifacts/samples/source-1bf1b490d2ff04f9db9bb55f74db9bd5.jpg',
];

export function ModelInsightsPage() {
  const [evalData, setEvalData] = useState<EvalMetrics | null>(null);

  useEffect(() => {
    fetch('/artifacts/eval_metrics.json')
      .then((r) => r.json())
      .then(setEvalData)
      .catch(() => setEvalData(null));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Model Insights &amp; Benchmarks</h1>
        <p className="text-xs text-slate-400">
          Verified YOLO11n training artifacts, validation metrics, and CPU inference optimization
        </p>
      </div>

      {/* Architecture & Training Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Precision (val)</div>
          <div className="text-2xl font-mono-num text-[#22C55E] mt-1">86.33%</div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Recall (val)</div>
          <div className="text-2xl font-mono-num text-[#F59E0B] mt-1">67.99%</div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">mAP@50 (val)</div>
          <div className="text-2xl font-mono-num text-[#38BDF8] mt-1">74.40%</div>
        </div>
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">mAP@50-95 (val)</div>
          <div className="text-2xl font-mono-num text-white mt-1">52.75%</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Dataset & Training Config */}
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-white">
            Architecture, Dataset &amp; Training Config
          </h2>
          <div className="grid grid-cols-2 gap-2 font-mono-num text-slate-300">
            <span>Architecture: YOLO11n (2.60M params)</span>
            <span>Dataset: Construction-PPE (CC BY 4.0)</span>
            <span>Split: 800 train / 200 val (14,863 boxes)</span>
            <span>Epochs: 25 (Tesla T4 GPU, 10m 41s)</span>
            <span>Input Size: 640×640 (letterbox)</span>
            <span>Seed: 42 (flipud=0.0, mosaic=1.0)</span>
          </div>
        </div>

        {/* Inference Optimization Benchmark */}
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              CPU Inference Optimization Comparison
            </h2>
            <span className="font-mono-num text-[#38BDF8] bg-[#0B1120] px-2 py-0.5 rounded border border-slate-800">
              MEASURED BENCHMARK
            </span>
          </div>
          <div className="space-y-1.5 font-mono-num text-slate-300">
            <div className="flex justify-between">
              <span>Baseline ONNX (default threads)</span>
              <span>172.28 ms (5.80 FPS)</span>
            </div>
            <div className="flex justify-between">
              <span>Warmed PyTorch CPU</span>
              <span>41.83 ms (23.91 FPS)</span>
            </div>
            <div className="flex justify-between text-[#22C55E] font-semibold">
              <span>Optimized ONNX (intra=6, inter=1, seq)</span>
              <span>33.58 ms (29.78 FPS · 5.13x)</span>
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            Measured on 12th Gen Intel Core i5-1240P (50 val images, 5 warm-up). Represents
            controlled benchmark results, not live multi-client system throughput.
          </div>
        </div>
      </div>

      {/* Training Curves */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-semibold text-white">
          Actual Training &amp; Validation Loss Curves (25 Epochs)
        </h2>
        <img
          src="/artifacts/results.png"
          alt="YOLO11n 25-epoch training and validation curves"
          className="w-full rounded border border-slate-800 bg-[#0B1120]"
        />
      </div>

      {/* Per-class Table */}
      {evalData && (
        <div className="bg-[#111C2E] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 text-sm font-semibold text-white">
            Per-Class Validation Metrics (val Split)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono-num">
              <thead className="text-slate-400 bg-[#0B1120] border-b border-slate-800 uppercase">
                <tr>
                  <th className="px-4 py-2">Class</th>
                  <th className="px-4 py-2">Precision</th>
                  <th className="px-4 py-2">Recall</th>
                  <th className="px-4 py-2">AP@50</th>
                  <th className="px-4 py-2">AP@50-95</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {Object.entries(evalData.per_class).map(([cls, m]) => (
                  <tr key={cls} className="hover:bg-slate-800/40">
                    <td
                      className={`px-4 py-2 ${
                        cls.startsWith('no_') ? 'text-[#EF4444]' : 'text-slate-200'
                      }`}
                    >
                      {cls}
                    </td>
                    <td className="px-4 py-2">{(m.precision * 100).toFixed(2)}%</td>
                    <td className="px-4 py-2">{(m.recall * 100).toFixed(2)}%</td>
                    <td className="px-4 py-2">{(m.ap50 * 100).toFixed(2)}%</td>
                    <td className="px-4 py-2">{(m.ap50_95 * 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sample Predictions */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-semibold text-white">Sample Validation Predictions</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {SAMPLE_PREDICTIONS.map((src) => (
            <img
              key={src}
              src={src}
              alt="Validation prediction sample"
              className="w-full h-52 object-cover rounded border border-slate-800"
            />
          ))}
        </div>
      </div>

      {/* Limitations */}
      <div className="bg-[#111C2E] border border-amber-500/30 rounded-lg p-4 text-xs text-slate-300 space-y-1.5">
        <div className="font-semibold text-[#F59E0B]">Known Model Limitations</div>
        <p>
          • All metrics above are from the 200-image validation split; an independent external
          real-world test set has not yet been annotated and evaluated.
        </p>
        <p>
          • Small/minority violation classes show lower recall after 25 epochs with YOLO11n
          (e.g., <span className="font-mono-num">no_goggle</span> recall 20.73%,{' '}
          <span className="font-mono-num">no_helmet</span> recall 53.07%,{' '}
          <span className="font-mono-num">no_vest</span> recall 61.93%).
        </p>
      </div>
    </div>
  );
}
