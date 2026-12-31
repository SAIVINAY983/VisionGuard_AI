import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { fetchCameras, fetchRules, upsertRule } from '../lib/api';

export function RulesPage() {
  const qc = useQueryClient();
  const [cameraId, setCameraId] = useState('browser-webcam-01');
  const [helmetRequired, setHelmetRequired] = useState(true);
  const [vestRequired, setVestRequired] = useState(true);
  const [zoneEnabled, setZoneEnabled] = useState(true);
  const [maxOccupancy, setMaxOccupancy] = useState<string>('');
  const [confThreshold, setConfThreshold] = useState(0.35);
  const [cooldownSec, setCooldownSec] = useState(30);
  const [severity, setSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');

  const camsQ = useQuery({ queryKey: ['cameras'], queryFn: fetchCameras });
  const rulesQ = useQuery({ queryKey: ['rules'], queryFn: fetchRules });

  const saveMut = useMutation({
    mutationFn: () =>
      upsertRule(cameraId, {
        helmet_required: helmetRequired,
        vest_required: vestRequired,
        restricted_zone_enabled: zoneEnabled,
        max_occupancy: maxOccupancy ? Number(maxOccupancy) : null,
        confidence_threshold: confThreshold,
        cooldown_seconds: cooldownSec,
        severity,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rules'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Configurable Safety Rules</h1>
        <p className="text-xs text-[#A0A8B4]">
          Per-camera PPE &amp; zone policies synced to PostgreSQL and FastAPI
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#111820] border border-[#283340] rounded-lg p-5 space-y-4 text-sm">
          <div>
            <label className="block text-xs text-[#A0A8B4] mb-1">Target Camera</label>
            <select
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-2 font-mono-num"
            >
              <option value="browser-webcam-01">browser-webcam-01</option>
              {(camsQ.data || []).map((c: any) => (
                <option key={c.camera_id} value={c.camera_id}>
                  {c.camera_id}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={helmetRequired}
                onChange={(e) => setHelmetRequired(e.target.checked)}
                className="accent-[#38BDF8]"
              />
              <span>Helmet Required (`no_helmet` alerts)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={vestRequired}
                onChange={(e) => setVestRequired(e.target.checked)}
                className="accent-[#38BDF8]"
              />
              <span>Safety Vest Required (`no_vest` alerts)</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={zoneEnabled}
                onChange={(e) => setZoneEnabled(e.target.checked)}
                className="accent-[#38BDF8]"
              />
              <span>Restricted Zone Entry Detection</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#A0A8B4] mb-1">Confidence Threshold</label>
              <input
                type="number"
                step={0.05}
                min={0.1}
                max={0.95}
                value={confThreshold}
                onChange={(e) => setConfThreshold(Number(e.target.value))}
                className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[#A0A8B4] mb-1">Cooldown (seconds)</label>
              <input
                type="number"
                min={1}
                value={cooldownSec}
                onChange={(e) => setCooldownSec(Number(e.target.value))}
                className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[#A0A8B4] mb-1">
                Max Occupancy (Experimental Tracked Count)
              </label>
              <input
                type="number"
                min={1}
                placeholder="Optional"
                value={maxOccupancy}
                onChange={(e) => setMaxOccupancy(e.target.value)}
                className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[#A0A8B4] mb-1">Alert Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 font-mono-num"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={saveMut.isPending}
            onClick={() => saveMut.mutate()}
            className="inline-flex items-center gap-2 bg-[#38BDF8] text-[#080B10] font-semibold px-4 py-2 rounded hover:bg-sky-300"
          >
            <Save className="w-4 h-4" /> Save &amp; Sync Rule
          </button>

          <div className="text-[11px] text-[#A0A8B4] border-t border-[#283340] pt-3">
            Note: `no_goggle` remains experimental due to low validation recall (`20.73%`), and
            occupancy limits are tracked-person estimates rather than certified headcounts.
          </div>
        </div>

        <div className="lg:col-span-6 bg-[#111820] border border-[#283340] rounded-lg p-5 space-y-3">
          <div className="text-sm font-semibold text-white">Active Camera Rules</div>
          <div className="space-y-2 text-xs font-mono-num">
            {(rulesQ.data || []).map((r: any) => (
              <div
                key={r.rule_id}
                className="p-3 rounded bg-[#080B10] border border-[#283340] space-y-1"
              >
                <div className="flex justify-between text-slate-200">
                  <span>{r.camera_id}</span>
                  <span className="text-[#F59E0B]">{r.severity}</span>
                </div>
                <div className="text-[#A0A8B4]">
                  helmet={String(r.helmet_required)} · vest={String(r.vest_required)} · zone=
                  {String(r.restricted_zone_enabled)} · conf={r.confidence_threshold} · cooldown=
                  {r.cooldown_seconds}s
                </div>
              </div>
            ))}
            {(rulesQ.data || []).length === 0 && (
              <div className="text-[#A0A8B4]">Using default global safety policy.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
