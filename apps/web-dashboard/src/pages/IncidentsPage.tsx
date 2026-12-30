import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Volume2, VolumeX } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useViolationsSocket } from '../hooks/useViolationsSocket';
import {
  fetchViolationDetail,
  fetchViolations,
  getEvidenceUrl,
  updateViolationStatus,
} from '../lib/api';
import type { ViolationStatus } from '../types/api';

function playAlertBeep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // AudioContext blocked until user gesture
  }
}

export function IncidentsPage() {
  const qc = useQueryClient();
  const [muted, setMuted] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const { lastEvent } = useViolationsSocket();
  const prevIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (lastEvent && lastEvent.id !== prevIdRef.current) {
      prevIdRef.current = lastEvent.id;
      if (!muted && lastEvent.status === 'OPEN') {
        playAlertBeep();
      }
    }
  }, [lastEvent, muted]);

  const listQ = useQuery({
    queryKey: ['violations', 'incidents'],
    queryFn: () => fetchViolations({ page: 1, limit: 25 }),
  });

  const detailQ = useQuery({
    queryKey: ['violations', 'detail', selectedId],
    queryFn: () => fetchViolationDetail(selectedId!),
    enabled: selectedId !== null,
  });

  const mut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ViolationStatus }) =>
      updateViolationStatus(id, {
        status,
        changed_by: 'incident-commander',
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      setNote('');
      qc.invalidateQueries({ queryKey: ['violations'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Real-Time Incident Center</h1>
          <p className="text-xs text-slate-400">
            Live safety &amp; zone incident feed with severity, track IDs, evidence, and timeline
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMuted(!muted)}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border text-xs font-mono-num ${
            muted
              ? 'bg-[#111C2E] border-slate-700 text-slate-300'
              : 'bg-amber-500/15 border-amber-500/30 text-[#F59E0B]'
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          {muted ? 'AUDIO MUTED' : 'AUDIO ALERTS ON'}
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-2.5">
          {(listQ.data?.data || []).map((v: any) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedId(v.id)}
              className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                selectedId === v.id
                  ? 'bg-[#111C2E] border-[#38BDF8]'
                  : 'bg-[#111C2E] border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono-num text-xs">
                  <span className="text-[#EF4444] font-semibold">{v.violation_class}</span>
                  {v.severity && (
                    <span className="px-1.5 py-0.5 rounded bg-[#0B1120] border border-slate-700 text-slate-300">
                      {v.severity}
                    </span>
                  )}
                  {v.track_id && <span className="text-[#38BDF8]">T-{v.track_id}</span>}
                </div>
                <StatusBadge status={v.status} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs font-mono-num text-slate-400">
                <span>
                  {v.source_id}
                  {v.zone_id ? ` · zone:${v.zone_id}` : ''}
                </span>
                <span>{new Date(v.detected_at).toLocaleString()}</span>
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-5 bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-4 h-fit">
          {!detailQ.data ? (
            <div className="text-xs text-slate-400 py-12 text-center">
              Select an incident from the feed to inspect evidence and timeline.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="font-mono-num text-sm font-semibold text-white">
                  Incident #{detailQ.data.id}
                </span>
                <StatusBadge status={detailQ.data.status} />
              </div>

              {getEvidenceUrl(detailQ.data.evidence_image_path) && (
                <img
                  src={getEvidenceUrl(detailQ.data.evidence_image_path)!}
                  alt={`Evidence #${detailQ.data.id}`}
                  className="w-full max-h-56 object-contain bg-[#0B1120] rounded border border-slate-800"
                />
              )}

              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Operator note..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full bg-[#0B1120] border border-slate-700 rounded px-3 py-1.5 text-sm"
                />
                <div className="flex gap-2">
                  {(['ACKNOWLEDGED', 'RESOLVED'] as ViolationStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={mut.isPending || detailQ.data.status === st}
                      onClick={() => mut.mutate({ id: detailQ.data.id, status: st })}
                      className="px-3 py-1.5 rounded text-xs font-mono-num border border-slate-700 bg-[#0B1120] hover:border-[#38BDF8] disabled:opacity-40"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs font-mono-num">
                <div className="text-slate-400 uppercase">Timeline</div>
                {detailQ.data.history.map((h) => (
                  <div key={h.id} className="p-2 rounded bg-[#0B1120] border border-slate-800">
                    {h.from_status || 'NEW'} → {h.to_status} ({h.changed_by})
                    {h.note ? ` · ${h.note}` : ''}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
