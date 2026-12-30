import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Camera,
  Cpu,
  ExternalLink,
  Layers,
  PenTool,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ENV } from '../config/env';

const SAMPLE_IMAGES = [
  {
    src: '/artifacts/samples/source-00f1fbfd9c8193a3c5a071512cf8c0a7.jpg',
    caption: 'Validation Prediction — PPE & Violation Bounding Boxes',
  },
  {
    src: '/artifacts/samples/source-1bf1b490d2ff04f9db9bb55f74db9bd5.jpg',
    caption: 'Validation Prediction — Multi-Worker Site Detection',
  },
  {
    src: '/artifacts/samples/source-223442b1ecf2d156710f2b828bb05db2.jpg',
    caption: 'Validation Prediction — Helmet, Vest & Missing-PPE Classes',
  },
];

const CAPABILITIES = [
  {
    icon: ShieldAlert,
    title: 'Live PPE Detection',
    desc: 'Detects 12 construction safety classes including no_helmet and no_vest with temporal confirmation.',
  },
  {
    icon: Camera,
    title: 'Multi-Camera Monitoring',
    desc: 'Supports browser webcam binary WebSockets, RTSP streams (with SSRF guard), and labelled simulated video.',
  },
  {
    icon: Users,
    title: 'ByteTrack Worker Tracking',
    desc: 'Per-camera temporary tracking IDs with PPE-to-worker association (97.56% crowded-scene association) — no biometrics.',
  },
  {
    icon: Activity,
    title: 'Restricted Zone Detection',
    desc: 'Interactive SVG polygon editor with point-in-polygon entry, occupancy, and exit alerts.',
  },
  {
    icon: Layers,
    title: 'Incident Management & Replay',
    desc: 'Bounded rolling evidence clips, OPEN → ACKNOWLEDGED → RESOLVED workflow, and RBAC audit logs.',
  },
  {
    icon: PenTool,
    title: 'Human-in-the-Loop Annotation',
    desc: 'Review model predictions, correct bounding boxes, preserve provenance, and export YOLO datasets.',
  },
];

const STACK = [
  'Python',
  'YOLO11n / YOLO11s',
  'PyTorch',
  'ONNX Runtime',
  'OpenCV',
  'FastAPI',
  'NestJS',
  'Apache Kafka (KRaft)',
  'PostgreSQL',
  'React + TypeScript',
  'Tailwind CSS',
  'Docker',
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-slate-800 bg-[#111C2E]">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#38BDF8]" />
            <span className="font-semibold text-lg tracking-tight">VisionGuard AI</span>
          </div>
          <div className="flex items-center gap-3">
            <a
              href={ENV.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white px-3 py-1.5 rounded border border-slate-700"
            >
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium border border-slate-700 text-slate-200 px-3 py-1.5 rounded hover:border-[#38BDF8]"
            >
              Demo Sign In
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium bg-[#38BDF8] text-[#0B1120] px-4 py-1.5 rounded hover:bg-sky-300 transition-colors"
            >
              Launch Dashboard <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-12 space-y-14">
        {/* Hero & Problem Statement */}
        <section className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-slate-700 bg-[#111C2E] text-xs font-mono-num text-[#38BDF8]">
              INDUSTRIAL SAFETY MONITORING &amp; EVENT-DRIVEN CV PLATFORM
            </div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white">
              Real-Time PPE Compliance &amp; Safety Violation Telemetry
            </h1>
            <p className="text-slate-300 leading-relaxed">
              VisionGuard AI combines fine-tuned YOLO11 computer vision models, CPU-optimized ONNX
              Runtime inference, ByteTrack multi-object tracking, restricted polygon zones, and an
              event-driven Apache Kafka + NestJS + PostgreSQL pipeline to detect and manage missing
              PPE (<span className="font-mono-num text-red-400">no_helmet</span>,{' '}
              <span className="font-mono-num text-red-400">no_vest</span>) in real time.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 bg-[#38BDF8] text-[#0B1120] font-semibold px-5 py-2.5 rounded hover:bg-sky-300 transition-colors"
              >
                Open Command Center <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/detect"
                className="inline-flex items-center gap-2 border border-slate-700 bg-[#111C2E] text-slate-200 px-5 py-2.5 rounded hover:border-[#38BDF8] transition-colors"
              >
                Try Detection Studio
              </Link>
              <Link
                to="/model-insights"
                className="inline-flex items-center gap-2 border border-slate-700 bg-[#111C2E] text-slate-200 px-5 py-2.5 rounded hover:border-[#38BDF8] transition-colors"
              >
                Compare v1 / v2 / v3 Models
              </Link>
            </div>
          </div>

          {/* Verified Model & Optimization Metrics */}
          <div className="lg:col-span-5 bg-[#111C2E] border border-slate-800 rounded-lg p-5 space-y-4">
            <div className="text-xs font-mono-num uppercase tracking-wider text-slate-400">
              Active Model: v2_yolo11n_60ep (Balanced Profile)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">mAP@50 (val)</div>
                <div className="text-2xl font-mono-num font-semibold text-[#38BDF8]">76.53%</div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Precision / Recall</div>
                <div className="text-lg font-mono-num font-semibold text-[#22C55E]">
                  86.29% / 70.51%
                </div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">4-Stream CPU (v2)</div>
                <div className="text-xl font-mono-num font-semibold text-white">3.6 FPS/cam</div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">ONNX Tuning Gain</div>
                <div className="text-xl font-mono-num font-semibold text-[#F59E0B]">5.13x</div>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Three trained model profiles (<code className="text-slate-200">v1</code> Performance,{' '}
              <code className="text-[#38BDF8]">v2</code> Balanced,{' '}
              <code className="text-slate-200">v3</code> Accuracy) benchmarked on 12th Gen Intel
              i5-1240P CPU. FP32 ONNX retained over dynamic INT8 (47.53 ms vs 108.08 ms).
            </p>
          </div>
        </section>

        {/* Platform Capabilities */}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-white">Core Platform Capabilities</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="bg-[#111C2E] border border-slate-800 rounded-lg p-4 space-y-2"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Icon className="w-4 h-4 text-[#38BDF8]" /> {cap.title}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{cap.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Architecture Overview */}
        <section className="bg-[#111C2E] border border-slate-800 rounded-lg p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#38BDF8]" /> Event-Driven Microservices Architecture
          </h2>
          <div className="grid md:grid-cols-4 gap-4 text-sm">
            <div className="bg-[#0B1120] border border-slate-800 rounded p-4 space-y-1">
              <div className="font-mono-num text-xs text-[#38BDF8]">01 / EDGE &amp; CV</div>
              <div className="font-medium text-white">FastAPI + ONNX Runtime</div>
              <div className="text-xs text-slate-400">
                Atomic v1/v2/v3 profile switching, ByteTrack, zone polygons, rolling clip buffers
              </div>
            </div>
            <div className="bg-[#0B1120] border border-slate-800 rounded p-4 space-y-1">
              <div className="font-mono-num text-xs text-[#F59E0B]">02 / STREAMING</div>
              <div className="font-medium text-white">Apache Kafka (KRaft)</div>
              <div className="text-xs text-slate-400">
                Versioned JSON schemas, retries, dead-letter queue, at-least-once delivery
              </div>
            </div>
            <div className="bg-[#0B1120] border border-slate-800 rounded p-4 space-y-1">
              <div className="font-mono-num text-xs text-[#22C55E]">03 / GATEWAY &amp; DB</div>
              <div className="font-medium text-white">NestJS + PostgreSQL</div>
              <div className="text-xs text-slate-400">
                RBAC JWT auth, immutable audit logs, idempotent persistence, Socket.IO gateway
              </div>
            </div>
            <div className="bg-[#0B1120] border border-slate-800 rounded p-4 space-y-1">
              <div className="font-mono-num text-xs text-[#38BDF8]">04 / COMMAND UI</div>
              <div className="font-medium text-white">React + TypeScript</div>
              <div className="text-xs text-slate-400">
                21 routes: live monitoring, annotation studio, incident replay, shift PDF/CSV reports
              </div>
            </div>
          </div>
        </section>

        {/* Actual Validation Samples */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#F59E0B]" /> Actual Validation Detections
            </h2>
            <span className="text-xs font-mono-num text-slate-400">
              Construction-PPE Validation Split (CC BY 4.0)
            </span>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {SAMPLE_IMAGES.map((item) => (
              <div
                key={item.src}
                className="bg-[#111C2E] border border-slate-800 rounded-lg overflow-hidden"
              >
                <img
                  src={item.src}
                  alt={item.caption}
                  className="w-full h-48 object-cover border-b border-slate-800"
                />
                <div className="p-3 text-xs text-slate-300">{item.caption}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Technology Stack */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#38BDF8]" /> Technology Stack
          </h2>
          <div className="flex flex-wrap gap-2">
            {STACK.map((tech) => (
              <span
                key={tech}
                className="px-3 py-1 rounded bg-[#111C2E] border border-slate-800 text-xs font-mono-num text-slate-300"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
