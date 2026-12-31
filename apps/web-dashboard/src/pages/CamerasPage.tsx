import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Grid2X2, Play, Plus, RotateCw, Square, Trash2 } from 'lucide-react';
import { controlCamera, createCamera, deleteCamera, fetchCameras } from '../lib/api';

export function CamerasPage() {
  const qc = useQueryClient();
  const [gridCols, setGridCols] = useState<1 | 2 | 4>(2);
  const [cameraId, setCameraId] = useState('cam-zone-a');
  const [name, setName] = useState('Zone A Gate');
  const [zone, setZone] = useState('Loading Dock');
  const [sourceType, setSourceType] = useState('webcam_ws');
  const [sourceUri, setSourceUri] = useState('');
  const [targetFps, setTargetFps] = useState(4);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const camsQ = useQuery({
    queryKey: ['cameras'],
    queryFn: fetchCameras,
    refetchInterval: 10000,
  });

  const createMut = useMutation({
    mutationFn: createCamera,
    onSuccess: () => {
      setErrMsg(null);
      qc.invalidateQueries({ queryKey: ['cameras'] });
    },
    onError: (err: any) => {
      setErrMsg(err?.response?.data?.message || err?.message || 'Failed to register camera');
    },
  });

  const ctrlMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'start' | 'stop' | 'restart' }) =>
      controlCamera(id, action),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cameras'] }),
  });

  const delMut = useMutation({
    mutationFn: deleteCamera,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cameras'] }),
  });

  const gridClass =
    gridCols === 1 ? 'grid-cols-1' : gridCols === 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Multi-Camera Management</h1>
          <p className="text-xs text-[#A0A8B4]">
            Persistent camera registry, stream lifecycle controls, and 1/2/4-camera layouts
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-[#111820] border border-[#283340] rounded p-1 text-xs font-mono-num">
          <Grid2X2 className="w-3.5 h-3.5 text-[#A0A8B4] mx-1.5" />
          {([1, 2, 4] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setGridCols(n)}
              className={`px-2.5 py-1 rounded ${
                gridCols === n ? 'bg-[#38BDF8] text-[#080B10] font-semibold' : 'text-[#C8CFD8]'
              }`}
            >
              {n}-Grid
            </button>
          ))}
        </div>
      </div>

      {/* Registration Form */}
      <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3">
        <div className="text-sm font-semibold text-white">Register Camera</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <input
            placeholder="Camera ID"
            value={cameraId}
            onChange={(e) => setCameraId(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
          />
          <input
            placeholder="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2"
          />
          <input
            placeholder="Industrial Zone"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2"
          />
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2"
          >
            <option value="webcam_ws">Browser Webcam (WS)</option>
            <option value="rtsp">RTSP / IP Camera</option>
            <option value="usb">USB Camera</option>
            <option value="simulated_video">Simulated Video</option>
          </select>
          <input
            placeholder="URI / Relative Path (optional)"
            value={sourceUri}
            onChange={(e) => setSourceUri(e.target.value)}
            className="bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
          />
          <button
            type="button"
            disabled={createMut.isPending}
            onClick={() =>
              createMut.mutate({
                camera_id: cameraId,
                name,
                industrial_zone: zone,
                source_type: sourceType,
                source_uri: sourceUri || undefined,
                target_fps: targetFps,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 bg-[#38BDF8] text-[#080B10] font-semibold rounded px-3 py-2 hover:bg-sky-300"
          >
            <Plus className="w-4 h-4" /> Register
          </button>
        </div>
        {errMsg && <div className="text-xs text-[#EF4444]">{errMsg}</div>}
      </div>

      {/* Camera Grid */}
      <div className={`grid gap-4 ${gridClass}`}>
        {(camsQ.data || []).map((c: any) => (
          <div
            key={c.camera_id}
            className="bg-[#111820] border border-[#283340] rounded-lg p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-white text-sm">{c.name}</div>
                <div className="text-xs font-mono-num text-[#A0A8B4]">
                  {c.camera_id} · {c.industrial_zone}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-mono-num border ${
                  c.connection_status === 'RUNNING'
                    ? 'bg-emerald-500/15 text-[#22C55E] border-emerald-500/30'
                    : 'bg-slate-800 text-[#C8CFD8] border-[#283340]'
                }`}
              >
                {c.connection_status}
              </span>
            </div>
            <div className="text-xs font-mono-num text-[#A0A8B4]">
              Type: {c.source_type} · Target FPS: {c.target_fps}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => ctrlMut.mutate({ id: c.camera_id, action: 'start' })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-[#080B10] border border-[#283340] hover:border-[#22C55E] text-slate-200"
              >
                <Play className="w-3 h-3 text-[#22C55E]" /> Start
              </button>
              <button
                type="button"
                onClick={() => ctrlMut.mutate({ id: c.camera_id, action: 'stop' })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-[#080B10] border border-[#283340] hover:border-[#F59E0B] text-slate-200"
              >
                <Square className="w-3 h-3 text-[#F59E0B]" /> Stop
              </button>
              <button
                type="button"
                onClick={() => ctrlMut.mutate({ id: c.camera_id, action: 'restart' })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-[#080B10] border border-[#283340] hover:border-[#C5F467] text-slate-200"
              >
                <RotateCw className="w-3 h-3 text-[#38BDF8]" /> Restart
              </button>
              <button
                type="button"
                onClick={() => delMut.mutate(c.camera_id)}
                className="ml-auto p-1.5 rounded text-[#A0A8B4] hover:text-[#EF4444]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        {!camsQ.isLoading && (camsQ.data || []).length === 0 && (
          <div className="col-span-full bg-[#111820] border border-[#283340] rounded-lg p-8 text-center text-xs text-[#A0A8B4]">
            No cameras registered yet. Use the form above to add a camera.
          </div>
        )}
      </div>
    </div>
  );
}
