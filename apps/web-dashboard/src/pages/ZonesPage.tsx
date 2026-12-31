import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { deleteZone, fetchCameras, fetchZones, upsertZone } from '../lib/api';

export function ZonesPage() {
  const qc = useQueryClient();
  const [cameraId, setCameraId] = useState('browser-webcam-01');
  const [zoneName, setZoneName] = useState('Crane Swing Exclusion');
  const [points, setPoints] = useState<[number, number][]>([]);
  const [cooldown, setCooldown] = useState(30);

  const camsQ = useQuery({ queryKey: ['cameras'], queryFn: fetchCameras });
  const zonesQ = useQuery({ queryKey: ['zones'], queryFn: () => fetchZones() });

  const saveMut = useMutation({
    mutationFn: upsertZone,
    onSuccess: () => {
      setPoints([]);
      qc.invalidateQueries({ queryKey: ['zones'] });
    },
  });

  const delMut = useMutation({
    mutationFn: deleteZone,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['zones'] }),
  });

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Number(((e.clientX - rect.left) / rect.width).toFixed(4));
    const y = Number(((e.clientY - rect.top) / rect.height).toFixed(4));
    setPoints((prev) => [...prev, [x, y]]);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Restricted Zone Editor</h1>
        <p className="text-xs text-[#A0A8B4]">
          Click on the normalized canvas to draw polygon vertices (worker foot-anchor point-in-polygon)
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap gap-3 text-xs">
            <select
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 font-mono-num"
            >
              <option value="browser-webcam-01">browser-webcam-01</option>
              {(camsQ.data || []).map((c: any) => (
                <option key={c.camera_id} value={c.camera_id}>
                  {c.camera_id}
                </option>
              ))}
            </select>
            <input
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="Zone Name"
              className="bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 flex-1"
            />
            <input
              type="number"
              value={cooldown}
              onChange={(e) => setCooldown(Number(e.target.value))}
              className="w-24 bg-[#080B10] border border-[#283340] rounded px-2 py-1.5 font-mono-num"
              title="Cooldown seconds"
            />
          </div>

          <svg
            viewBox="0 0 1000 600"
            onClick={handleSvgClick}
            className="w-full h-72 bg-[#080B10] border border-[#283340] rounded cursor-crosshair"
          >
            {/* Existing zones */}
            {(zonesQ.data || [])
              .filter((z: any) => z.camera_id === cameraId)
              .map((z: any) => (
                <polygon
                  key={z.zone_id}
                  points={(z.polygon || []).map(([x, y]: [number, number]) => `${x * 1000},${y * 600}`).join(' ')}
                  fill="rgba(245, 158, 11, 0.18)"
                  stroke="#F59E0B"
                  strokeWidth={2}
                />
              ))}

            {/* Draft polygon */}
            {points.length > 0 && (
              <polygon
                points={points.map(([x, y]) => `${x * 1000},${y * 600}`).join(' ')}
                fill="rgba(56, 189, 248, 0.2)"
                stroke="#38BDF8"
                strokeWidth={2}
              />
            )}
            {points.map(([x, y], idx) => (
              <circle key={idx} cx={x * 1000} cy={y * 600} r={6} fill="#38BDF8" />
            ))}
          </svg>

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#A0A8B4] font-mono-num">
              Draft vertices: {points.length} (minimum 3)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPoints([])}
                className="px-3 py-1.5 rounded border border-[#283340] text-[#C8CFD8]"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={points.length < 3 || saveMut.isPending}
                onClick={() =>
                  saveMut.mutate({
                    zone_id: `zone-${Date.now()}`,
                    camera_id: cameraId,
                    name: zoneName || 'Restricted Zone',
                    polygon: points,
                    enabled: true,
                    cooldown_seconds: cooldown,
                  })
                }
                className="px-4 py-1.5 rounded bg-[#38BDF8] text-[#080B10] font-semibold disabled:opacity-40"
              >
                Save Zone
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3">
          <div className="text-sm font-semibold text-white">Configured Zones</div>
          <div className="space-y-2 text-xs">
            {(zonesQ.data || []).map((z: any) => (
              <div
                key={z.zone_id}
                className="p-3 rounded bg-[#080B10] border border-[#283340] flex items-center justify-between"
              >
                <div>
                  <div className="text-slate-200 font-medium">{z.name}</div>
                  <div className="text-[#A0A8B4] font-mono-num">
                    {z.camera_id} · {(z.polygon || []).length} pts · {z.cooldown_seconds}s cooldown
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => delMut.mutate(z.zone_id)}
                  className="p-1.5 text-[#A0A8B4] hover:text-[#EF4444]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {(zonesQ.data || []).length === 0 && (
              <div className="text-[#A0A8B4]">No restricted zones configured yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
