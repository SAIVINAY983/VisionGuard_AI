import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Trash2, XCircle } from 'lucide-react';
import { gatewayApi, getEvidenceUrl } from '../lib/api';

const CLASSES_12 = [
  'helmet',
  'gloves',
  'vest',
  'boots',
  'goggles',
  'Person',
  'no_helmet',
  'no_goggle',
  'no_gloves',
  'no_boots',
  'forklift',
  'no_vest',
];

interface YoloBox {
  class_id: number;
  x_center: number;
  y_center: number;
  width: number;
  height: number;
}

export function AnnotationStudioPage() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [boxes, setBoxes] = useState<YoloBox[]>([]);
  const [activeClassId, setActiveClassId] = useState(6);
  const [drawStart, setDrawStart] = useState<[number, number] | null>(null);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const listQ = useQuery({
    queryKey: ['annotations'],
    queryFn: async () => (await gatewayApi.get('/annotations')).data,
  });

  const selectedItem = (listQ.data || []).find((a: any) => a.id === selectedId) || null;

  const selectReview = (item: any) => {
    setSelectedId(item.id);
    setBoxes(item.reviewed_boxes || item.model_predictions || []);
    setNotes(item.notes || '');
    setStatusMsg(null);
  };

  const reviewMut = useMutation({
    mutationFn: async (review_status: 'APPROVED' | 'REJECTED') =>
      (
        await gatewayApi.patch(`/annotations/${selectedId}`, {
          reviewed_boxes: boxes,
          review_status,
          notes,
        })
      ).data,
    onSuccess: (data) => {
      setStatusMsg(`Saved as ${data.review_status}`);
      qc.invalidateQueries({ queryKey: ['annotations'] });
    },
    onError: (err: any) => {
      setStatusMsg(err?.response?.data?.message || 'Sign in as SAFETY_OFFICER or ADMIN to save');
    },
  });

  const handleExportYolo = async () => {
    try {
      const { data } = await gatewayApi.get('/annotations/export/yolo');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'visionguard_reviewed_yolo_export.json';
      a.click();
    } catch (err: any) {
      setStatusMsg(err?.response?.data?.message || 'Sign in as SAFETY_OFFICER or ADMIN to export');
    }
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setDrawStart([
      (e.clientX - rect.left) / rect.width,
      (e.clientY - rect.top) / rect.height,
    ]);
  };

  const handleSvgMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!drawStart) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ex = (e.clientX - rect.left) / rect.width;
    const ey = (e.clientY - rect.top) / rect.height;
    const w = Math.abs(ex - drawStart[0]);
    const h = Math.abs(ey - drawStart[1]);
    if (w > 0.015 && h > 0.015) {
      setBoxes((prev) => [
        ...prev,
        {
          class_id: activeClassId,
          x_center: (drawStart[0] + ex) / 2,
          y_center: (drawStart[1] + ey) / 2,
          width: w,
          height: h,
        },
      ]);
    }
    setDrawStart(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">HITL Annotation Studio</h1>
          <p className="text-xs text-slate-400">
            Review model predictions, draw/relabel/delete 12-class boxes, and export YOLO datasets
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportYolo}
          className="inline-flex items-center gap-1.5 bg-[#111C2E] border border-slate-700 hover:border-[#38BDF8] text-slate-200 px-3 py-1.5 rounded text-xs font-mono-num"
        >
          <Download className="w-3.5 h-3.5" /> Export Approved YOLO
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-2">
          <div className="text-sm font-semibold text-white mb-2">Review Queue</div>
          {(listQ.data || []).map((item: any) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectReview(item)}
              className={`w-full text-left p-2.5 rounded border text-xs font-mono-num ${
                selectedId === item.id
                  ? 'bg-[#0B1120] border-[#38BDF8]'
                  : 'bg-[#0B1120] border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex justify-between">
                <span className="text-slate-200">
                  #{item.id} · {item.source_id}
                </span>
                <span className="text-[#F59E0B]">{item.review_status}</span>
              </div>
              <div className="text-slate-400 mt-1">
                Boxes: {(item.reviewed_boxes || item.model_predictions || []).length}
              </div>
            </button>
          ))}
          {(listQ.data || []).length === 0 && (
            <div className="text-xs text-slate-400">
              No annotation review candidates queued yet.
            </div>
          )}
        </div>

        <div className="lg:col-span-8 bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-4">
          {!selectedItem ? (
            <div className="py-16 text-center text-xs text-slate-400">
              Select a review item from the queue to draw, relabel, or approve bounding boxes.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-slate-400">Active Draw Label:</span>
                <select
                  value={activeClassId}
                  onChange={(e) => setActiveClassId(Number(e.target.value))}
                  className="bg-[#0B1120] border border-slate-700 rounded px-2.5 py-1 font-mono-num"
                >
                  {CLASSES_12.map((name, idx) => (
                    <option key={name} value={idx}>
                      {idx}: {name}
                    </option>
                  ))}
                </select>
                <span className="text-slate-400">Drag on image to add a box</span>
              </div>

              <div className="relative w-full bg-[#0B1120] border border-slate-800 rounded overflow-hidden">
                {getEvidenceUrl(selectedItem.image_path) && (
                  <img
                    src={getEvidenceUrl(selectedItem.image_path)!}
                    alt="Annotation target"
                    className="w-full h-auto block select-none"
                    draggable={false}
                  />
                )}
                <svg
                  viewBox="0 0 1000 600"
                  preserveAspectRatio="none"
                  onMouseDown={handleSvgMouseDown}
                  onMouseUp={handleSvgMouseUp}
                  className="absolute inset-0 w-full h-full cursor-crosshair"
                >
                  {boxes.map((b, idx) => {
                    const x = (b.x_center - b.width / 2) * 1000;
                    const y = (b.y_center - b.height / 2) * 600;
                    return (
                      <g key={idx}>
                        <rect
                          x={x}
                          y={y}
                          width={b.width * 1000}
                          height={b.height * 600}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={2}
                        />
                        <text x={x} y={Math.max(14, y - 4)} fill="#38BDF8" fontSize={14}>
                          {CLASSES_12[b.class_id] || b.class_id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs font-mono-num">
                {boxes.map((b, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-[#0B1120] border border-slate-800 rounded px-3 py-1.5"
                  >
                    <select
                      value={b.class_id}
                      onChange={(e) => {
                        const next = [...boxes];
                        next[idx] = { ...b, class_id: Number(e.target.value) };
                        setBoxes(next);
                      }}
                      className="bg-transparent text-slate-200"
                    >
                      {CLASSES_12.map((n, cid) => (
                        <option key={n} value={cid} className="bg-[#0B1120]">
                          {cid}: {n}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setBoxes((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  placeholder="Review notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="flex-1 bg-[#0B1120] border border-slate-700 rounded px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => reviewMut.mutate('APPROVED')}
                  className="inline-flex items-center gap-1.5 bg-[#22C55E] text-[#0B1120] font-semibold px-3 py-1.5 rounded text-xs"
                >
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
                <button
                  type="button"
                  onClick={() => reviewMut.mutate('REJECTED')}
                  className="inline-flex items-center gap-1.5 bg-[#EF4444] text-white font-semibold px-3 py-1.5 rounded text-xs"
                >
                  <XCircle className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
              {statusMsg && <div className="text-xs text-[#38BDF8]">{statusMsg}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
