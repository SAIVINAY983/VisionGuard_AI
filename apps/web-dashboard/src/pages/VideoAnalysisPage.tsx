import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, RefreshCw, Upload, Video } from 'lucide-react';
import {
  fetchJobStatus,
  fetchViolations,
  getEvidenceUrl,
  submitVideoJob,
} from '../lib/api';

export function VideoAnalysisPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState('video-upload-01');
  const [frameStride, setFrameStride] = useState(5);
  const [jobId, setJobId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitMut = useMutation({
    mutationFn: submitVideoJob,
    onSuccess: (data) => {
      setJobId(data.job_id);
      setErrorMsg(null);
    },
    onError: (err: any) => {
      setErrorMsg(err?.response?.data?.detail || err?.message || 'Video submission failed');
    },
  });

  const jobQ = useQuery({
    queryKey: ['video-job', jobId],
    queryFn: () => fetchJobStatus(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'COMPLETED' || status === 'FAILED' ? false : 1000;
    },
  });

  const violQ = useQuery({
    queryKey: ['violations', 'video-source', sourceId, jobQ.data?.status],
    queryFn: () => fetchViolations({ source_id: sourceId, limit: 20 }),
    enabled: jobQ.data?.status === 'COMPLETED',
  });

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = (selected: File | null) => {
    setErrorMsg(null);
    setJobId(null);
    if (!selected) return;
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-white">Video Analysis</h1>
        <p className="text-xs text-slate-400">
          Asynchronous sampled-frame batch processing (not a continuous live CCTV stream)
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-[#38BDF8] rounded-lg p-5 cursor-pointer text-center">
            <Upload className="w-6 h-6 text-[#38BDF8] mb-2" />
            <span className="text-sm text-slate-200 font-medium">
              {file ? file.name : 'Select MP4 video file'}
            </span>
            <span className="text-xs text-slate-400 mt-1">MP4 / AVI / MOV up to 50 MB</span>
            <input
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0] || null)}
            />
          </label>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Source ID</label>
            <input
              type="text"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="w-full bg-[#0B1120] border border-slate-700 rounded px-3 py-1.5 text-sm font-mono-num"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>Frame Stride (Sample every N frames)</span>
              <span className="font-mono-num text-[#38BDF8]">{frameStride}</span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              value={frameStride}
              onChange={(e) => setFrameStride(Number(e.target.value))}
              className="w-full accent-[#38BDF8]"
            />
          </div>

          <button
            type="button"
            disabled={!file || submitMut.isPending}
            onClick={() =>
              file &&
              submitMut.mutate({
                file,
                sourceId: sourceId || 'video-upload-01',
                frameStride,
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 bg-[#38BDF8] text-[#0B1120] font-semibold py-2 rounded disabled:opacity-50 hover:bg-sky-300"
          >
            {submitMut.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Submitting...
              </>
            ) : (
              <>
                <Video className="w-4 h-4" /> Submit Video Job
              </>
            )}
          </button>

          {errorMsg && (
            <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444] flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              {file && (
                <button
                  type="button"
                  onClick={() => submitMut.mutate({ file, sourceId, frameStride })}
                  className="inline-flex items-center gap-1 underline shrink-0"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-4">
          {previewUrl && (
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4">
              <div className="text-xs uppercase text-slate-400 mb-2">Video Preview</div>
              <video src={previewUrl} controls className="w-full max-h-72 rounded bg-black" />
            </div>
          )}

          {jobQ.data && (
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Job Status: <span className="font-mono-num text-[#38BDF8]">{jobQ.data.status}</span>
                </span>
                <span className="text-xs font-mono-num text-slate-400">{jobQ.data.job_id}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-num">
                <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Sampled Frames</div>
                  <div className="text-base text-white mt-0.5">{jobQ.data.frames_processed}</div>
                </div>
                <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Detections</div>
                  <div className="text-base text-white mt-0.5">{jobQ.data.detections_total}</div>
                </div>
                <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Violations</div>
                  <div className="text-base text-[#EF4444] mt-0.5">{jobQ.data.violations_total}</div>
                </div>
                <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                  <div className="text-slate-400">Mean Inference</div>
                  <div className="text-base text-[#38BDF8] mt-0.5">
                    {jobQ.data.mean_inference_ms.toFixed(1)} ms
                  </div>
                </div>
              </div>
            </div>
          )}

          {violQ.data && violQ.data.data.length > 0 && (
            <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Persisted Violations for {sourceId}
              </h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {violQ.data.data.slice(0, 4).map((v) => {
                  const evUrl = getEvidenceUrl(v.evidence_image_path);
                  return (
                    <div
                      key={v.id}
                      className="bg-[#0B1120] border border-slate-800 rounded p-3 space-y-2"
                    >
                      <div className="flex justify-between text-xs font-mono-num">
                        <span className="text-[#EF4444]">{v.violation_class}</span>
                        <span className="text-slate-400">
                          {(v.confidence * 100).toFixed(1)}% · frame {v.frame_index}
                        </span>
                      </div>
                      {evUrl && (
                        <img
                          src={evUrl}
                          alt={`Evidence ${v.event_id}`}
                          className="w-full h-32 object-cover rounded border border-slate-800"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
