import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { inferenceApi } from '../lib/api';

export function SettingsPage() {
  const [cleanupMsg, setCleanupMsg] = useState<string | null>(null);

  const runCleanup = async () => {
    try {
      const { data } = await inferenceApi.post('/evidence/cleanup');
      setCleanupMsg(`Retention enforced: removed ${data.removed_files} expired files.`);
    } catch {
      setCleanupMsg('Failed to trigger evidence cleanup.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">System Settings &amp; Retention</h1>
        <p className="text-xs text-slate-400">
          Evidence storage limits, retention enforcement, and local-first security posture
        </p>
      </div>

      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-5 space-y-4 max-w-2xl text-xs">
        <div className="text-sm font-semibold text-white">Evidence &amp; Clip Retention</div>
        <div className="grid grid-cols-2 gap-3 font-mono-num text-slate-300">
          <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
            <div className="text-slate-400">Rolling Buffer Capacity</div>
            <div className="text-white mt-0.5">24 frames / camera (~6s @ 4 FPS)</div>
          </div>
          <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
            <div className="text-slate-400">Storage &amp; Age Limit</div>
            <div className="text-white mt-0.5">256 MB / 24 hours</div>
          </div>
        </div>

        <button
          type="button"
          onClick={runCleanup}
          className="inline-flex items-center gap-2 bg-[#0B1120] border border-slate-700 hover:border-[#38BDF8] text-slate-200 px-3 py-2 rounded font-mono-num"
        >
          <Trash2 className="w-3.5 h-3.5 text-[#F59E0B]" /> Enforce Evidence Retention Now
        </button>

        {cleanupMsg && <div className="text-[#22C55E] font-mono-num">{cleanupMsg}</div>}
      </div>
    </div>
  );
}
