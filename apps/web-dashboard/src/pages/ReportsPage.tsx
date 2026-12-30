import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { ENV } from '../config/env';
import { gatewayApi } from '../lib/api';

export function ReportsPage() {
  const repQ = useQuery({
    queryKey: ['reports', 'summary'],
    queryFn: async () => (await gatewayApi.get('/reports/summary')).data,
  });

  const rep = repQ.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Shift &amp; Safety Reports</h1>
          <p className="text-xs text-slate-400">
            Shift-wise incident counts, average ack/resolution times, and CSV/PDF exports
          </p>
        </div>
        <div className="flex gap-2 text-xs font-mono-num">
          <a
            href={`${ENV.apiBaseUrl}/reports/export/csv`}
            className="inline-flex items-center gap-1.5 bg-[#111C2E] border border-slate-700 hover:border-[#38BDF8] px-3 py-1.5 rounded text-slate-200"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <a
            href={`${ENV.apiBaseUrl}/reports/export/pdf`}
            className="inline-flex items-center gap-1.5 bg-[#38BDF8] text-[#0B1120] font-semibold px-3 py-1.5 rounded hover:bg-sky-300"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </a>
        </div>
      </div>

      {rep && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-400">Total Incidents</div>
              <div className="text-2xl font-mono-num text-white mt-1">{rep.total_incidents}</div>
            </div>
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-400">Avg Acknowledgment Time</div>
              <div className="text-2xl font-mono-num text-[#F59E0B] mt-1">
                {rep.avg_acknowledgment_seconds !== null
                  ? `${rep.avg_acknowledgment_seconds}s`
                  : 'N/A'}
              </div>
            </div>
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
              <div className="text-xs text-slate-400">Avg Resolution Time</div>
              <div className="text-2xl font-mono-num text-[#22C55E] mt-1">
                {rep.avg_resolution_seconds !== null
                  ? `${rep.avg_resolution_seconds}s`
                  : 'N/A'}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-2 text-xs font-mono-num">
              <div className="text-sm font-sans font-semibold text-white mb-2">
                Shift-Wise Incident Breakdown
              </div>
              {rep.shift_summary.map((s: any) => (
                <div
                  key={s.shift_id}
                  className="flex justify-between p-2 rounded bg-[#0B1120] border border-slate-800"
                >
                  <span>
                    {s.name} ({s.start_hour}:00–{s.end_hour}:00 UTC)
                  </span>
                  <span className="text-[#38BDF8]">{s.incident_count}</span>
                </div>
              ))}
            </div>

            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-2 text-xs font-mono-num">
              <div className="text-sm font-sans font-semibold text-white mb-2">
                Camera-Wise Incident Summary
              </div>
              {rep.by_camera.map((c: any) => (
                <div
                  key={c.source_id}
                  className="flex justify-between p-2 rounded bg-[#0B1120] border border-slate-800"
                >
                  <span>{c.source_id}</span>
                  <span className="text-[#EF4444]">{c.count}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
