import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, ExternalLink, Layers, ShieldAlert, ShieldCheck } from 'lucide-react';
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

const STACK = [
  'Python',
  'YOLO11n',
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
              INDUSTRIAL SAFETY MONITORING & VIOLATION DETECTION
            </div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white">
              Real-Time PPE Compliance &amp; Event-Driven Safety Telemetry
            </h1>
            <p className="text-slate-300 leading-relaxed">
              Construction and industrial sites rely on manual supervision that cannot scale across
              active work zones. VisionGuard AI combines a fine-tuned YOLO11n computer vision model,
              CPU-optimized ONNX Runtime inference, temporal violation confirmation, and an
              event-driven Kafka + NestJS + PostgreSQL pipeline to detect and track missing PPE
              (<span className="font-mono-num text-red-400">no_helmet</span>,{' '}
              <span className="font-mono-num text-red-400">no_vest</span>) in real time.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 bg-[#38BDF8] text-[#0B1120] font-semibold px-5 py-2.5 rounded hover:bg-sky-300 transition-colors"
              >
                Launch Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/detect"
                className="inline-flex items-center gap-2 bg-[#111C2E] text-slate-200 border border-slate-700 font-medium px-5 py-2.5 rounded hover:border-slate-500 transition-colors"
              >
                Open Detection Studio
              </Link>
            </div>
          </div>

          {/* Verified Model Metrics */}
          <div className="lg:col-span-5 bg-[#111C2E] border border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-sm font-semibold text-white">
                Verified Validation Metrics (YOLO11n)
              </span>
              <span className="text-xs font-mono-num text-slate-400">val (200 imgs)</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">mAP@50</div>
                <div className="text-xl font-mono-num font-semibold text-[#38BDF8]">74.40%</div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">mAP@50-95</div>
                <div className="text-xl font-mono-num font-semibold text-slate-100">52.75%</div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Precision</div>
                <div className="text-xl font-mono-num font-semibold text-[#22C55E]">86.33%</div>
              </div>
              <div className="bg-[#0B1120] border border-slate-800 rounded p-3">
                <div className="text-xs text-slate-400">Recall</div>
                <div className="text-xl font-mono-num font-semibold text-[#F59E0B]">67.99%</div>
              </div>
            </div>
            <div className="text-xs text-slate-400 font-mono-num">
              CPU Benchmark (i5-1240P): Optimized ONNX 33.58 ms e2e (29.78 FPS) vs 172.28 ms baseline (5.13x speedup)
            </div>
          </div>
        </section>

        {/* Actual Detection Samples */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">
              Actual Model Validation Predictions
            </h2>
            <Link to="/model-insights" className="text-xs text-[#38BDF8] hover:underline">
              View Full Model Insights →
            </Link>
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
                  className="w-full h-48 object-cover bg-slate-900"
                />
                <div className="p-3 text-xs text-slate-300 border-t border-slate-800">
                  {item.caption}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture & Stack */}
        <section className="grid md:grid-cols-2 gap-6">
          <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="w-4 h-4 text-[#38BDF8]" />
              Event-Driven Pipeline Architecture
            </div>
            <div className="text-xs font-mono-num bg-[#0B1120] border border-slate-800 rounded p-3 text-slate-300 leading-6">
              Image / Video → FastAPI + ONNX Runtime (33.58 ms) → ViolationDetector (Temporal Confirm + 30s Cooldown) → Apache Kafka (KRaft) → NestJS Consumer (Idempotent Upsert) → PostgreSQL + Socket.IO
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-[#EF4444]" />
                At-least-once Kafka + Idempotent DB
              </span>
              <span className="inline-flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5 text-[#38BDF8]" />
                12 Construction-PPE Classes
              </span>
            </div>
          </div>

          <div className="bg-[#111C2E] border border-slate-800 rounded-lg p-5 space-y-3">
            <div className="text-sm font-semibold text-white">Technology Stack</div>
            <div className="flex flex-wrap gap-2">
              {STACK.map((tech) => (
                <span
                  key={tech}
                  className="px-2.5 py-1 text-xs font-mono-num bg-[#0B1120] border border-slate-800 rounded text-slate-300"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
