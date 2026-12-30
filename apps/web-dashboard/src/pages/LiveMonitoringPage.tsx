import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Maximize2, Minimize2, Play, Square, Video } from 'lucide-react';
import { ENV } from '../config/env';
import type { DetectionDTO } from '../types/api';

interface StreamStats {
  input_fps: number;
  processing_fps: number;
  mean_latency_ms: number;
  dropped_frames: number;
  frames_processed: number;
  active_tracks?: number;
}

interface WsInferencePayload {
  camera_id: string;
  frame_seq: number;
  dropped: boolean;
  image_shape?: [number, number];
  inference_ms?: number;
  total_ms?: number;
  detections?: DetectionDTO[];
  violations?: Array<{
    event_id: string;
    violation_class: string;
    confidence: number;
  }>;
  stats?: StreamStats;
  error?: string;
}

export function LiveMonitoringPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [cameraId, setCameraId] = useState('browser-webcam-01');
  const [targetFps, setTargetFps] = useState(4);
  const [active, setActive] = useState(false);
  const [wsStatus, setWsStatus] = useState<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'>('DISCONNECTED');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectionDTO[]>([]);
  const [imageShape, setImageShape] = useState<[number, number]>([720, 1280]);
  const [stats, setStats] = useState<StreamStats | null>(null);
  const [recentViolations, setRecentViolations] = useState<
    Array<{ event_id: string; violation_class: string; confidence: number }>
  >([]);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stopMonitoring = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
    setWsStatus('DISCONNECTED');
  }, []);

  useEffect(() => {
    return () => stopMonitoring();
  }, [stopMonitoring]);

  const startWebcam = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Browser getUserMedia API is not available in this context.');
      return;
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const infBase = ENV.inferenceBaseUrl.startsWith('http')
        ? ENV.inferenceBaseUrl.replace(/^http/, 'ws')
        : `${proto}//${window.location.host}${ENV.inferenceBaseUrl}`;
      const wsUrl = `${infBase}/ws/stream/${encodeURIComponent(cameraId)}`;

      setWsStatus('CONNECTING');
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        setWsStatus('CONNECTED');
        setActive(true);
        const intervalMs = Math.round(1000 / Math.max(1, targetFps));
        timerRef.current = window.setInterval(() => {
          const vid = videoRef.current;
          const cvs = canvasRef.current;
          if (!vid || !cvs || ws.readyState !== WebSocket.OPEN || vid.videoWidth === 0) return;
          cvs.width = vid.videoWidth;
          cvs.height = vid.videoHeight;
          const ctx = cvs.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(vid, 0, 0, cvs.width, cvs.height);
          cvs.toBlob(
            (blob) => {
              if (blob && ws.readyState === WebSocket.OPEN) {
                blob.arrayBuffer().then((buf) => ws.send(buf));
              }
            },
            'image/jpeg',
            0.75,
          );
        }, intervalMs);
      };

      ws.onmessage = (evt) => {
        try {
          const payload: WsInferencePayload = JSON.parse(evt.data);
          if (payload.error) {
            setErrorMsg(payload.error);
            return;
          }
          if (payload.stats) setStats(payload.stats);
          if (!payload.dropped && payload.detections) {
            setDetections(payload.detections);
            if (payload.image_shape) setImageShape(payload.image_shape);
          }
          if (payload.violations && payload.violations.length > 0) {
            setRecentViolations((prev) => [...payload.violations!, ...prev].slice(0, 8));
          }
        } catch {
          // ignore malformed ws frame
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket stream connection error.');
      };

      ws.onclose = () => {
        setWsStatus('DISCONNECTED');
      };
    } catch (err: any) {
      stopMonitoring();
      setErrorMsg(err?.message || 'Camera permission denied or device unavailable.');
    }
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Live Camera Monitoring</h1>
          <p className="text-xs text-slate-400">
            Real-time browser webcam inference via binary WebSocket &amp; ONNX Runtime
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono-num">
          <span
            className={`px-2.5 py-1 rounded border ${
              wsStatus === 'CONNECTED'
                ? 'bg-emerald-500/15 text-[#22C55E] border-emerald-500/30'
                : 'bg-[#111C2E] text-slate-400 border-slate-700'
            }`}
          >
            STREAM WS: {wsStatus}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Camera ID</label>
          <input
            type="text"
            value={cameraId}
            disabled={active}
            onChange={(e) => setCameraId(e.target.value)}
            className="bg-[#0B1120] border border-slate-700 rounded px-3 py-1.5 text-sm font-mono-num disabled:opacity-50"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Target FPS (Conservative CPU default: 4)
          </label>
          <select
            value={targetFps}
            disabled={active}
            onChange={(e) => setTargetFps(Number(e.target.value))}
            className="bg-[#0B1120] border border-slate-700 rounded px-3 py-1.5 text-sm font-mono-num disabled:opacity-50"
          >
            <option value={1}>1 FPS</option>
            <option value={2}>2 FPS</option>
            <option value={4}>4 FPS (Recommended)</option>
            <option value={6}>6 FPS</option>
            <option value={10}>10 FPS</option>
          </select>
        </div>

        {!active ? (
          <button
            type="button"
            onClick={startWebcam}
            className="inline-flex items-center gap-2 bg-[#38BDF8] text-[#0B1120] font-semibold px-4 py-2 rounded text-sm hover:bg-sky-300"
          >
            <Play className="w-4 h-4" /> Enable Browser Webcam
          </button>
        ) : (
          <button
            type="button"
            onClick={stopMonitoring}
            className="inline-flex items-center gap-2 bg-[#EF4444] text-white font-semibold px-4 py-2 rounded text-sm hover:bg-red-600"
          >
            <Square className="w-4 h-4" /> Stop Stream
          </button>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1.5 bg-[#0B1120] border border-slate-700 text-slate-300 px-3 py-2 rounded text-sm hover:border-slate-500 ml-auto"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          Fullscreen
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444]">
          {errorMsg}
        </div>
      )}

      {/* Video Canvas + Overlay */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div
          ref={containerRef}
          className="lg:col-span-8 bg-[#111C2E] border border-slate-800 rounded-lg p-3"
        >
          <div className="relative w-full bg-[#0B1120] rounded overflow-hidden border border-slate-800 min-h-[320px] flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-auto block ${active ? '' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {!active && (
              <div className="text-center p-8 space-y-2">
                <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                <div className="text-sm text-slate-300">Webcam stream inactive</div>
                <div className="text-xs text-slate-500">
                  Click &quot;Enable Browser Webcam&quot; to grant camera permission and stream frames
                </div>
              </div>
            )}
            {active && detections.length > 0 && (
              <svg
                viewBox={`0 0 ${imageShape[1]} ${imageShape[0]}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
                preserveAspectRatio="none"
              >
                {detections.map((d, idx) => {
                  const isViol = d.class_name.startsWith('no_');
                  const stroke = isViol ? '#EF4444' : '#22C55E';
                  return (
                    <g key={`${d.class_id}-${idx}`}>
                      <rect
                        x={d.bbox.x1}
                        y={d.bbox.y1}
                        width={d.bbox.x2 - d.bbox.x1}
                        height={d.bbox.y2 - d.bbox.y1}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={Math.max(2, imageShape[1] / 400)}
                      />
                      <text
                        x={d.bbox.x1}
                        y={Math.max(16, d.bbox.y1 - 4)}
                        fill={stroke}
                        fontSize={Math.max(14, imageShape[1] / 55)}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="600"
                      >
                        {d.track_id ? `[T-${d.track_id}] ` : ''}
                        {d.class_name} {(d.confidence * 100).toFixed(0)}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        {/* Stream Stats & Live Violations */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Video className="w-4 h-4 text-[#38BDF8]" />
              Per-Camera Stream Telemetry
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-mono-num">
              <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                <div className="text-slate-400">Input / Proc FPS</div>
                <div className="text-sm text-[#38BDF8] mt-0.5">
                  {stats ? `${stats.input_fps} / ${stats.processing_fps}` : '—'}
                </div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                <div className="text-slate-400">Mean Latency</div>
                <div className="text-sm text-white mt-0.5">
                  {stats ? `${stats.mean_latency_ms} ms` : '—'}
                </div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                <div className="text-slate-400">Processed Frames</div>
                <div className="text-sm text-white mt-0.5">
                  {stats ? stats.frames_processed : 0}
                </div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-2.5">
                <div className="text-slate-400">Dropped / Tracks</div>
                <div className="text-sm text-[#F59E0B] mt-0.5">
                  {stats ? `${stats.dropped_frames} / ${stats.active_tracks ?? 0}` : '0 / 0'}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="text-sm font-semibold text-white">Live Stream Violations</div>
            {recentViolations.length === 0 ? (
              <div className="text-xs text-slate-400">No violations triggered on this stream.</div>
            ) : (
              <div className="space-y-2 text-xs font-mono-num">
                {recentViolations.map((v) => (
                  <div
                    key={v.event_id}
                    className="p-2 rounded bg-[#0B1120] border border-red-500/30 flex justify-between"
                  >
                    <span className="text-[#EF4444]">{v.violation_class}</span>
                    <span className="text-slate-300">{(v.confidence * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
