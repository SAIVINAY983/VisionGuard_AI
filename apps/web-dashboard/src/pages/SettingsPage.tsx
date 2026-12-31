import { useEffect, useState } from 'react';
import { Cpu, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { gatewayApi, getAuthToken, inferenceApi } from '../lib/api';

interface ProfileEntry {
  profile: string;
  model_id: string;
  architecture: string;
  epochs: number | null;
  available: boolean;
  onnx_size_mb: number | null;
  sha256: string | null;
  val_metrics: { mAP50?: number; recall?: number; no_helmet_recall?: number; no_vest_recall?: number };
  active: boolean;
}

interface ProfilesResponse {
  active_model: string;
  active_profile: string;
  previous_model: string | null;
  fallback_model: string;
  loaded_at: string;
  last_warmup_ms: number;
  profiles: ProfileEntry[];
}

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [profilesData, setProfilesData] = useState<ProfilesResponse | null>(null);
  const [modelMsg, setModelMsg] = useState<string | null>(null);
  const [modelErr, setModelErr] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  const [demoStatus, setDemoStatus] = useState<any>(null);
  const [demoMsg, setDemoMsg] = useState<string | null>(null);
  const [cleanupMsg, setCleanupMsg] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [pRes, dRes] = await Promise.all([
        gatewayApi.get('/models/profiles'),
        gatewayApi.get('/demo/status'),
      ]);
      setProfilesData(pRes.data);
      setDemoStatus(dRes.data);
    } catch {
      // ignore initial load error if unauthenticated or service starting
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSwitch = async (profileOrModel: string) => {
    setSwitching(true);
    setModelMsg(null);
    setModelErr(null);
    try {
      const { data } = await gatewayApi.post('/models/switch', {
        profile_or_model: profileOrModel,
      });
      setModelMsg(
        `Switched active model to ${data.active_model} (${data.active_profile}) — warm-up ${data.warmup_ms} ms`,
      );
      await loadAll();
    } catch (err: any) {
      setModelErr(err?.response?.data?.message || 'Model switch failed (requires ADMIN role)');
    } finally {
      setSwitching(false);
    }
  };

  const handleRollback = async () => {
    setSwitching(true);
    setModelMsg(null);
    setModelErr(null);
    try {
      const { data } = await gatewayApi.post('/models/rollback');
      setModelMsg(`Rolled back to ${data.active_model} — warm-up ${data.warmup_ms} ms`);
      await loadAll();
    } catch (err: any) {
      setModelErr(err?.response?.data?.message || 'Rollback failed');
    } finally {
      setSwitching(false);
    }
  };

  const handleDemoReset = async () => {
    setDemoMsg(null);
    try {
      const { data } = await gatewayApi.post('/demo/reset');
      setDemoStatus(data);
      setDemoMsg('Isolated demo environment reset (simulated cameras, zones, rules, and demo incidents restored).');
    } catch (err: any) {
      setDemoMsg(err?.response?.data?.message || 'Demo reset failed (requires ADMIN role).');
    }
  };

  const runCleanup = async () => {
    try {
      const token = getAuthToken();
      const { data } = await inferenceApi.post(
        '/evidence/cleanup',
        {},
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
      );
      setCleanupMsg(`Retention enforced: removed ${data.removed_files} expired files.`);
    } catch {
      setCleanupMsg('Failed to trigger evidence cleanup (sign in required).');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">System Settings, Model Profiles &amp; Demo</h1>
        <p className="text-xs text-[#A0A8B4]">
          Administrator-controlled inference profile switching, isolated demo reset, and evidence retention
        </p>
      </div>

      {/* Model Profile Management */}
      <div className="bg-[#111820] border border-[#283340] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#38BDF8]" />
            <h2 className="text-sm font-semibold text-white">
              Inference Profile Management (Single Active Model in Memory)
            </h2>
          </div>
          {isAdmin && profilesData?.previous_model && (
            <button
              type="button"
              disabled={switching}
              onClick={handleRollback}
              className="inline-flex items-center gap-1.5 text-xs bg-[#080B10] border border-[#283340] hover:border-[#F59E0B] text-slate-200 px-3 py-1.5 rounded font-mono-num"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#F59E0B]" /> Rollback ({profilesData.previous_model})
            </button>
          )}
        </div>

        {profilesData && (
          <div className="grid md:grid-cols-3 gap-4 text-xs">
            {profilesData.profiles.map((p) => (
              <div
                key={p.model_id}
                className={`rounded-lg border p-4 space-y-2 ${
                  p.active ? 'bg-[#38BDF8]/10 border-[#38BDF8]' : 'bg-[#080B10] border-[#283340]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="uppercase font-semibold text-white">{p.profile}</span>
                  {p.active && (
                    <span className="px-2 py-0.5 rounded bg-[#22C55E]/20 text-[#22C55E] font-mono-num text-[10px]">
                      ACTIVE
                    </span>
                  )}
                </div>
                <div className="font-mono-num text-[#C8CFD8]">{p.model_id}</div>
                <div className="text-[#A0A8B4] font-mono-num space-y-0.5">
                  <div>Arch: {p.architecture} • {p.onnx_size_mb ?? '—'} MB</div>
                  <div>mAP50 (val): {p.val_metrics?.mAP50 ? `${(p.val_metrics.mAP50 * 100).toFixed(2)}%` : '—'}</div>
                  <div>SHA256: {p.sha256 ? `${p.sha256.slice(0, 12)}...` : 'missing'}</div>
                </div>
                <button
                  type="button"
                  disabled={!isAdmin || p.active || !p.available || switching}
                  onClick={() => handleSwitch(p.profile)}
                  className="w-full mt-2 py-1.5 rounded border border-[#283340] hover:border-[#C5F467] disabled:opacity-40 text-slate-200 font-mono-num"
                >
                  {p.active ? 'Loaded' : !p.available ? 'Unavailable' : isAdmin ? `Activate ${p.profile}` : 'ADMIN only'}
                </button>
              </div>
            ))}
          </div>
        )}

        {modelMsg && <div className="text-xs text-[#22C55E] font-mono-num">{modelMsg}</div>}
        {modelErr && <div className="text-xs text-[#EF4444] font-mono-num">{modelErr}</div>}
      </div>

      {/* Isolated Demo Mode Reset */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-[#111820] border border-[#283340] rounded-lg p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-[#38BDF8]" /> Isolated Recruiter Demo Mode
          </div>
          <p className="text-[#A0A8B4]">
            {demoStatus?.notice ||
              'Seeded demonstration incidents and simulated cameras are clearly labelled and isolated from live camera streams.'}
          </p>
          {demoStatus?.seeded_counts && (
            <div className="grid grid-cols-2 gap-2 font-mono-num text-[#C8CFD8]">
              <span>Simulated Cameras: {demoStatus.seeded_counts.simulated_cameras}</span>
              <span>Restricted Zones: {demoStatus.seeded_counts.restricted_zones}</span>
              <span>Safety Rules: {demoStatus.seeded_counts.safety_rules}</span>
              <span>Demo Incidents: {demoStatus.seeded_counts.demo_incidents}</span>
            </div>
          )}
          <button
            type="button"
            disabled={!isAdmin}
            onClick={handleDemoReset}
            className="inline-flex items-center gap-2 bg-[#080B10] border border-[#283340] hover:border-[#C5F467] disabled:opacity-40 text-slate-200 px-3 py-2 rounded font-mono-num"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
            {isAdmin ? 'One-Click Reset Demo Environment' : 'Demo Reset (ADMIN only)'}
          </button>
          {demoMsg && <div className="text-[#22C55E] font-mono-num">{demoMsg}</div>}
        </div>

        <div className="bg-[#111820] border border-[#283340] rounded-lg p-5 space-y-4 text-xs">
          <div className="text-sm font-semibold text-white">Evidence &amp; Clip Retention</div>
          <div className="grid grid-cols-2 gap-3 font-mono-num text-[#C8CFD8]">
            <div className="bg-[#080B10] border border-[#283340] rounded p-3">
              <div className="text-[#A0A8B4]">Rolling Buffer Capacity</div>
              <div className="text-white mt-0.5">24 frames / camera (~6s @ 4 FPS)</div>
            </div>
            <div className="bg-[#080B10] border border-[#283340] rounded p-3">
              <div className="text-[#A0A8B4]">Storage &amp; Age Limit</div>
              <div className="text-white mt-0.5">256 MB / 24 hours</div>
            </div>
          </div>

          <button
            type="button"
            onClick={runCleanup}
            className="inline-flex items-center gap-2 bg-[#080B10] border border-[#283340] hover:border-[#F59E0B] text-slate-200 px-3 py-2 rounded font-mono-num"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#F59E0B]" /> Enforce Evidence Retention Now
          </button>

          {cleanupMsg && <div className="text-[#22C55E] font-mono-num">{cleanupMsg}</div>}
        </div>
      </div>
    </div>
  );
}
