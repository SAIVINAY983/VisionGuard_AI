import { useState } from 'react';

interface PipelineNode {
  id: string;
  step: string;
  label: string;
  sub: string;
  role: string;
  detail: string;
  protocol: string;
}

const NODES: PipelineNode[] = [
  {
    id: 'cameras',
    step: '01',
    label: 'Camera Sources',
    sub: 'Webcam · RTSP · Sim',
    role: 'Edge Ingestion',
    detail:
      'Browser webcam via binary WebSockets, RTSP/IP streams with DNS-resolved IPv4/IPv6 SSRF guards, and explicitly labelled simulated MP4 feeds.',
    protocol: 'WS / RTSP / MP4',
  },
  {
    id: 'fastapi',
    step: '02',
    label: 'FastAPI',
    sub: 'Async Inference API',
    role: 'Computer Vision Gateway',
    detail:
      'Bounded queue with backpressure, frame-stride video processing, HS256 JWT evidence authorization, and single-model atomic hot-swapping.',
    protocol: 'HTTP / WS',
  },
  {
    id: 'yolo',
    step: '03',
    label: 'YOLO11 + ONNX',
    sub: 'FP32 Runtime (6T)',
    role: 'Object Detection Engine',
    detail:
      'Runs v1 (Performance), v2 (Balanced default), or v3 (Accuracy) models via tuned ONNX Runtime (intra_op_num_threads=6, ORT_SEQUENTIAL).',
    protocol: 'ONNX Runtime CPU',
  },
  {
    id: 'track',
    step: '04',
    label: 'ByteTrack + Rules',
    sub: 'Tracking & Zones',
    role: 'Spatial & Temporal Logic',
    detail:
      'Assigns anonymous per-camera tracking IDs, associates PPE to workers, evaluates polygon exclusion zones, and enforces temporal confirmation + 30s cooldown.',
    protocol: 'In-Process Engine',
  },
  {
    id: 'kafka',
    step: '05',
    label: 'Apache Kafka',
    sub: 'KRaft · 4 Topics',
    role: 'Event Backbone',
    detail:
      'Decouples inference from persistence using versioned JSON schemas across detections, violations, system-events, and dead-letter topics.',
    protocol: 'At-Least-Once',
  },
  {
    id: 'nestjs',
    step: '06',
    label: 'NestJS + PG 16',
    sub: 'RBAC & Storage',
    role: 'API Gateway & Storage',
    detail:
      'Consumes Kafka events idempotently into PostgreSQL 16, enforces ADMIN/SAFETY_OFFICER/OPERATOR JWT RBAC, records immutable audit logs, and emits Socket.IO alerts.',
    protocol: 'REST / Socket.IO',
  },
  {
    id: 'react',
    step: '07',
    label: 'React UI',
    sub: '21-Route Console',
    role: 'Command Center',
    detail:
      'Real-time monitoring grid, SVG restricted zone editor, rolling evidence replay, HITL Annotation Studio, shift CSV/PDF reports, and telemetry.',
    protocol: 'TypeScript / Vite',
  },
];

export function ArchitecturePipeline() {
  const [selectedId, setSelectedId] = useState<string>('yolo');
  const active = NODES.find((n) => n.id === selectedId) || NODES[2];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#A0A8B4]">
          Click or focus any component to inspect its responsibility
        </span>
        <span className="vg-mono border border-[#F1F3F5]/15 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
          Conceptual Data-Flow Animation — Not Live Telemetry
        </span>
      </div>

      {/* Accessible Interactive Pipeline + Animated SVG Connectors */}
      <div className="overflow-x-auto border border-[#F1F3F5]/10 bg-[#151C26]/70 p-4 sm:p-6">
        <div className="flex min-w-[980px] items-center justify-between gap-0">
          {NODES.map((node, idx) => {
            const isSelected = node.id === selectedId;
            return (
              <div key={node.id} className="flex flex-1 items-center">
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(node.id)}
                  className={`relative flex h-28 w-full min-w-[122px] flex-col justify-between border p-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                    isSelected
                      ? 'border-[#C5F467] bg-[#080B10]'
                      : 'border-[#F1F3F5]/15 bg-[#0E141D] hover:border-[#F1F3F5]/35'
                  }`}
                >
                  <span
                    className={`vg-mono text-[10px] ${
                      isSelected ? 'text-[#C5F467]' : 'text-[#A0A8B4]'
                    }`}
                  >
                    {node.step}
                  </span>
                  <div className="space-y-1">
                    <div className="vg-display text-[13px] font-semibold leading-tight text-[#F1F3F5]">
                      {node.label}
                    </div>
                    <div className="vg-mono text-[10px] leading-tight text-[#A0A8B4]">
                      {node.sub}
                    </div>
                  </div>
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-[#C5F467]"
                    />
                  )}
                </button>

                {idx < NODES.length - 1 && (
                  <svg
                    width="28"
                    height="16"
                    viewBox="0 0 28 16"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <line
                      x1="0"
                      y1="8"
                      x2="24"
                      y2="8"
                      stroke="#F1F3F5"
                      strokeOpacity="0.2"
                      strokeWidth="1.5"
                    />
                    <line
                      x1="0"
                      y1="8"
                      x2="24"
                      y2="8"
                      stroke="#C5F467"
                      strokeWidth="2"
                      className="vg-packet-line"
                    />
                    <polygon points="20,4 27,8 20,12" fill="#C5F467" />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Component Inspector */}
      <div className="grid gap-6 border border-[#F1F3F5]/10 bg-[#151C26] p-6 md:grid-cols-12 md:items-center">
        <div className="space-y-1 md:col-span-4">
          <div className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#C5F467]">
            Node {active.step} / {active.role}
          </div>
          <h3 className="vg-display text-2xl font-semibold text-[#F1F3F5]">{active.label}</h3>
          <div className="vg-mono text-[11px] text-[#A0A8B4]">{active.protocol}</div>
        </div>
        <p className="text-sm leading-relaxed text-[#A0A8B4] md:col-span-8">{active.detail}</p>
      </div>
    </div>
  );
}
