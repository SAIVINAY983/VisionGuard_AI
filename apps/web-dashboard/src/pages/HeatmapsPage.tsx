import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { gatewayApi, inferenceApi } from '../lib/api';

export function HeatmapsPage() {
  const [cameraId, setCameraId] = useState('e2e-ws-cam');

  const camsQ = useQuery({
    queryKey: ['cameras'],
    queryFn: async () => (await gatewayApi.get('/cameras')).data,
  });

  const hmQ = useQuery({
    queryKey: ['heatmap', cameraId],
    queryFn: async () => (await inferenceApi.get(`/heatmaps/${encodeURIComponent(cameraId)}`)).data,
    refetchInterval: 4000,
  });

  const grid: number[][] = hmQ.data?.grid || [];
  const maxVal = Math.max(1, ...grid.flat());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Worker Movement Heatmaps</h1>
          <p className="text-xs text-[#A0A8B4]">
            Anonymous spatial occupancy grid &amp; movement trails from temporary ByteTrack IDs
          </p>
        </div>
        <select
          value={cameraId}
          onChange={(e) => setCameraId(e.target.value)}
          className="bg-[#111820] border border-[#283340] rounded px-3 py-1.5 text-xs font-mono-num"
        >
          <option value="e2e-ws-cam">e2e-ws-cam</option>
          <option value="browser-webcam-01">browser-webcam-01</option>
          {(camsQ.data || []).map((c: any) => (
            <option key={c.camera_id} value={c.camera_id}>
              {c.camera_id}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3">
        <div className="text-xs font-mono-num text-[#A0A8B4]">
          Grid: {hmQ.data?.grid_cols ?? 12}×{hmQ.data?.grid_rows ?? 8} · Active Trails:{' '}
          {Object.keys(hmQ.data?.trails || {}).length}
        </div>
        <div className="grid grid-cols-12 gap-1 bg-[#080B10] p-3 rounded border border-[#283340]">
          {grid.flatMap((row, rIdx) =>
            row.map((val, cIdx) => {
              const alpha = val === 0 ? 0.05 : 0.15 + 0.8 * (val / maxVal);
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  title={`(${cIdx}, ${rIdx}): ${val} hits`}
                  style={{ backgroundColor: `rgba(56, 189, 248, ${alpha.toFixed(2)})` }}
                  className="h-8 rounded-sm border border-slate-900 flex items-center justify-center text-[10px] font-mono-num text-slate-200"
                >
                  {val > 0 ? val : ''}
                </div>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
