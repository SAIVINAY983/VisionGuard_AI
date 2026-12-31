import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import {
  fetchViolationDetail,
  fetchViolations,
  getEvidenceUrl,
  updateViolationStatus,
} from '../lib/api';
import type { ViolationStatus } from '../types/api';

export function ViolationsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<ViolationStatus | ''>('');
  const [classFilter, setClassFilter] = useState('');
  const [sourceQuery, setSourceQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [note, setNote] = useState('');

  const listQ = useQuery({
    queryKey: ['violations', 'list', page, statusFilter, classFilter, sourceQuery],
    queryFn: () =>
      fetchViolations({
        page,
        limit: 12,
        status: statusFilter,
        violation_class: classFilter,
        source_id: sourceQuery.trim(),
      }),
  });

  const detailQ = useQuery({
    queryKey: ['violations', 'detail', selectedId],
    queryFn: () => fetchViolationDetail(selectedId!),
    enabled: selectedId !== null,
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ViolationStatus }) =>
      updateViolationStatus(id, {
        status,
        changed_by: 'dashboard-operator',
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      setNote('');
      queryClient.invalidateQueries({ queryKey: ['violations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });

  const pagination = listQ.data?.pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Violation Management</h1>
        <p className="text-xs text-[#A0A8B4]">
          Searchable safety incident ledger with OPEN → ACKNOWLEDGED → RESOLVED workflow
        </p>
      </div>

      {/* Filters */}
      <div className="bg-[#111820] border border-[#283340] rounded-lg p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#A0A8B4] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Filter by source_id..."
            value={sourceQuery}
            onChange={(e) => {
              setSourceQuery(e.target.value);
              setPage(1);
            }}
            className="w-full bg-[#080B10] border border-[#283340] rounded pl-9 pr-3 py-1.5 text-sm font-mono-num"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ViolationStatus | '');
            setPage(1);
          }}
          className="bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 text-sm text-slate-200"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>

        <select
          value={classFilter}
          onChange={(e) => {
            setClassFilter(e.target.value);
            setPage(1);
          }}
          className="bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 text-sm text-slate-200"
        >
          <option value="">All Violation Classes</option>
          <option value="no_helmet">no_helmet</option>
          <option value="no_vest">no_vest</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-[#111820] border border-[#283340] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-[#A0A8B4] bg-[#080B10] border-b border-[#283340]">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Confidence</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Evidence</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#283340]">
              {(listQ.data?.data || []).map((v) => {
                const evUrl = getEvidenceUrl(v.evidence_image_path);
                return (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedId(v.id)}
                    className="hover:bg-slate-800/50 cursor-pointer"
                  >
                    <td className="px-4 py-2.5 font-mono-num text-[#A0A8B4]">#{v.id}</td>
                    <td className="px-4 py-2.5 font-mono-num text-[#EF4444]">
                      {v.violation_class}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num">
                      {(v.confidence * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-[#C8CFD8]">{v.source_id}</td>
                    <td className="px-4 py-2.5">
                      {evUrl ? (
                        <img
                          src={evUrl}
                          alt={`Evidence #${v.id}`}
                          className="w-12 h-8 object-cover rounded border border-[#283340]"
                        />
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={v.status} />
                    </td>
                    <td className="px-4 py-2.5 text-xs font-mono-num text-[#A0A8B4]">
                      {new Date(v.detected_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {!listQ.isLoading && (listQ.data?.data.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#A0A8B4]">
                    No matching violations found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pagination && pagination.total_pages > 1 && (
          <div className="px-4 py-3 border-t border-[#283340] flex items-center justify-between text-xs text-[#A0A8B4]">
            <span className="font-mono-num">
              Page {pagination.page} of {pagination.total_pages} ({pagination.total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded border border-[#283340] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded border border-[#283340] disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedId !== null && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-[#111820] border border-[#283340] rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#283340] pb-3">
              <h2 className="text-base font-semibold text-white font-mono-num">
                Violation #{selectedId}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1 text-[#A0A8B4] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailQ.isLoading && (
              <div className="text-xs text-[#A0A8B4] py-6 text-center">Loading details...</div>
            )}

            {detailQ.data && (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs font-mono-num">
                  <div>
                    <span className="text-[#A0A8B4] block">Class</span>
                    <span className="text-[#EF4444] text-sm">{detailQ.data.violation_class}</span>
                  </div>
                  <div>
                    <span className="text-[#A0A8B4] block">Status</span>
                    <StatusBadge status={detailQ.data.status} />
                  </div>
                  <div>
                    <span className="text-[#A0A8B4] block">Source</span>
                    <span className="text-slate-200">{detailQ.data.source_id}</span>
                  </div>
                  <div>
                    <span className="text-[#A0A8B4] block">Confidence</span>
                    <span className="text-slate-200">
                      {(detailQ.data.confidence * 100).toFixed(2)}%
                    </span>
                  </div>
                </div>

                {getEvidenceUrl(detailQ.data.evidence_image_path) && (
                  <img
                    src={getEvidenceUrl(detailQ.data.evidence_image_path)!}
                    alt={`Evidence #${detailQ.data.id}`}
                    className="w-full max-h-64 object-contain bg-[#080B10] rounded border border-[#283340]"
                  />
                )}

                <div className="space-y-2 border-t border-[#283340] pt-3">
                  <div className="text-xs uppercase text-[#A0A8B4]">Update Status</div>
                  <input
                    type="text"
                    placeholder="Optional operator note..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full bg-[#080B10] border border-[#283340] rounded px-3 py-1.5 text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    {(['OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as ViolationStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={statusMut.isPending || detailQ.data.status === st}
                        onClick={() => statusMut.mutate({ id: detailQ.data.id, status: st })}
                        className="px-3 py-1.5 rounded text-xs font-mono-num border border-[#283340] bg-[#080B10] hover:border-[#C5F467] disabled:opacity-40"
                      >
                        Set {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#283340] pt-3">
                  <div className="text-xs uppercase text-[#A0A8B4]">Status History</div>
                  <div className="space-y-1.5 text-xs font-mono-num">
                    {detailQ.data.history.map((h) => (
                      <div
                        key={h.id}
                        className="p-2 rounded bg-[#080B10] border border-[#283340] flex justify-between gap-2"
                      >
                        <span>
                          {h.from_status || 'NEW'} →{' '}
                          <span className="text-[#38BDF8]">{h.to_status}</span> ({h.changed_by})
                          {h.note ? ` — ${h.note}` : ''}
                        </span>
                        <span className="text-[#A0A8B4] shrink-0">
                          {new Date(h.changed_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
