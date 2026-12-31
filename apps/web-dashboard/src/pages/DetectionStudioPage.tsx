import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2, Upload } from 'lucide-react';
import { submitImageInference } from '../lib/api';
import type { ImagePredictionResponse } from '../types/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'];

export function DetectionStudioPage() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState('studio-cam-01');
  const [conf, setConf] = useState(0.25);
  const [iou, setIou] = useState(0.45);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ImagePredictionResponse | null>(null);

  const mutation = useMutation({
    mutationFn: submitImageInference,
    onSuccess: (data) => {
      setResult(data);
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['violations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err: any) => {
      setErrorMsg(err?.response?.data?.detail || err?.message || 'Inference request failed');
    },
  });

  const handleFileSelect = (selected: File | null) => {
    setErrorMsg(null);
    setResult(null);
    if (!selected) return;
    if (!ALLOWED_TYPES.includes(selected.type)) {
      setErrorMsg(`Unsupported file type: ${selected.type || selected.name}`);
      return;
    }
    if (selected.size > 50 * 1024 * 1024) {
      setErrorMsg('File exceeds 50 MB upload limit.');
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const classCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of result?.detections || []) {
      counts[d.class_name] = (counts[d.class_name] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [result]);

  const handleDownload = () => {
    if (!result?.annotated_image_base64) return;
    const link = document.createElement('a');
    link.href = `data:image/jpeg;base64,${result.annotated_image_base64}`;
    link.download = `visionguard_${result.job_id}.jpg`;
    link.click();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Detection Studio</h1>
        <p className="text-xs text-[#A0A8B4]">
          Interactive image PPE detection powered by FastAPI &amp; ONNX Runtime
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Controls */}
        <div className="lg:col-span-4 bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-4">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileSelect(e.dataTransfer.files?.[0] || null);
            }}
            className="flex flex-col items-center justify-center border-2 border-dashed border-[#283340] hover:border-[#C5F467] rounded-lg p-6 cursor-pointer text-center transition-colors"
          >
            <Upload className="w-6 h-6 text-[#38BDF8] mb-2" />
            <span className="text-sm text-slate-200 font-medium">
              {file ? file.name : 'Drop image or click to browse'}
            </span>
            <span className="text-xs text-[#A0A8B4] mt-1">JPG, PNG, WEBP up to 50 MB</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
            />
          </label>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-[#A0A8B4] mb-1">Source ID</label>
              <input
                type="text"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 text-sm font-mono-num text-slate-100"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#A0A8B4] mb-1">
                <span>Confidence Threshold</span>
                <span className="font-mono-num text-[#38BDF8]">{conf.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={conf}
                onChange={(e) => setConf(Number(e.target.value))}
                className="w-full accent-[#38BDF8]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#A0A8B4] mb-1">
                <span>IoU Threshold (NMS)</span>
                <span className="font-mono-num text-[#38BDF8]">{iou.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={iou}
                onChange={(e) => setIou(Number(e.target.value))}
                className="w-full accent-[#38BDF8]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={!file || mutation.isPending}
            onClick={() =>
              file &&
              mutation.mutate({
                file,
                sourceId: sourceId || 'studio-cam-01',
                confThreshold: conf,
                iouThreshold: iou,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 bg-[#38BDF8] text-[#080B10] font-semibold py-2 rounded disabled:opacity-50 hover:bg-sky-300 transition-colors"
          >
            {mutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Running Inference...
              </>
            ) : (
              'Run PPE Detection'
            )}
          </button>

          {errorMsg && (
            <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444]">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="border-t border-[#283340] pt-3 space-y-2 text-xs font-mono-num">
              <div className="text-[#A0A8B4] uppercase">Latency Breakdown ({result.backend})</div>
              <div className="grid grid-cols-2 gap-1.5 text-[#C8CFD8]">
                <span>Preprocess: {result.preprocess_ms.toFixed(2)} ms</span>
                <span>Model: {result.inference_ms.toFixed(2)} ms</span>
                <span>Postprocess: {result.postprocess_ms.toFixed(2)} ms</span>
                <span className="text-[#38BDF8]">Total: {result.total_ms.toFixed(2)} ms</span>
              </div>
            </div>
          )}
        </div>

        {/* Visual Canvas & Results */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-white">
                {result ? `Detections (${result.detections.length})` : 'Image Preview'}
              </span>
              {result?.annotated_image_base64 && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded border border-[#283340]"
                >
                  <Download className="w-3.5 h-3.5" /> Download Annotated
                </button>
              )}
            </div>

            {!previewUrl ? (
              <div className="h-72 flex items-center justify-center border border-[#283340] rounded bg-[#080B10] text-xs text-[#A0A8B4]">
                Upload an image to inspect PPE detections and safety violations.
              </div>
            ) : (
              <div className="relative inline-block w-full bg-[#080B10] rounded overflow-hidden border border-[#283340]">
                <img
                  src={previewUrl}
                  alt="Uploaded preview"
                  className="w-full h-auto block"
                />
                {result && (
                  <svg
                    viewBox={`0 0 ${result.image_shape[1]} ${result.image_shape[0]}`}
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    preserveAspectRatio="none"
                  >
                    {result.detections.map((d, i) => {
                      const isViolation = d.class_name.startsWith('no_');
                      const stroke = isViolation ? '#EF4444' : '#22C55E';
                      const w = d.bbox.x2 - d.bbox.x1;
                      const h = d.bbox.y2 - d.bbox.y1;
                      return (
                        <g key={`${d.class_id}-${i}`}>
                          <rect
                            x={d.bbox.x1}
                            y={d.bbox.y1}
                            width={w}
                            height={h}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={Math.max(2, result.image_shape[1] / 400)}
                          />
                          <text
                            x={d.bbox.x1}
                            y={Math.max(16, d.bbox.y1 - 4)}
                            fill={stroke}
                            fontSize={Math.max(14, result.image_shape[1] / 55)}
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight="600"
                          >
                            {d.class_name} {(d.confidence * 100).toFixed(0)}%
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>
            )}
          </div>

          {result && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
                <h3 className="text-xs uppercase tracking-wider text-[#A0A8B4] mb-3">
                  Class-Wise Detection Counts
                </h3>
                <div className="space-y-1.5 text-xs font-mono-num">
                  {classCounts.map(([name, count]) => (
                    <div key={name} className="flex justify-between text-slate-200">
                      <span className={name.startsWith('no_') ? 'text-[#EF4444]' : 'text-[#22C55E]'}>
                        {name}
                      </span>
                      <span>{count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
                <h3 className="text-xs uppercase tracking-wider text-[#A0A8B4] mb-3">
                  Violations Triggered ({result.violations_triggered.length})
                </h3>
                {result.violations_triggered.length === 0 ? (
                  <div className="text-xs text-[#A0A8B4]">
                    No primary violations (`no_helmet`, `no_vest`) triggered above threshold.
                  </div>
                ) : (
                  <div className="space-y-2 text-xs font-mono-num">
                    {result.violations_triggered.map((v) => (
                      <div
                        key={v.event_id}
                        className="p-2 rounded bg-[#080B10] border border-red-500/30 flex justify-between"
                      >
                        <span className="text-[#EF4444]">{v.violation_class}</span>
                        <span className="text-[#C8CFD8]">{(v.confidence * 100).toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
