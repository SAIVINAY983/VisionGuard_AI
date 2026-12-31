import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ENV } from '../config/env';
import { ArchitecturePipeline } from '../components/landing/ArchitecturePipeline';
import {
  DetectionShowcase,
  type DetectionsManifest,
} from '../components/landing/DetectionShowcase';
import { LandingNav, VisionGuardWordmark } from '../components/landing/LandingNav';
import { ModelLab } from '../components/landing/ModelLab';
import { ProductPreview } from '../components/landing/ProductPreview';

const VERIFIED_METRICS = [
  { value: '46.34 ms', label: 'Mean sustained streaming latency' },
  { value: '12', label: 'Detection classes' },
  { value: '4', label: 'Concurrent streams tested' },
  { value: '3', label: 'Trained YOLO models' },
  { value: '76.53%', label: 'Default model validation mAP50' },
];

const CAPABILITIES = [
  {
    index: '01',
    verb: 'DETECT',
    title: 'Custom-trained YOLO11 models built for industrial PPE.',
    desc: 'Fine-tuned across 12 construction safety classes on Tesla T4 GPUs with reproducible Colab notebooks, validation threshold calibration (0.25), and CPU-optimized FP32 ONNX Runtime inference.',
    meta: 'v2_yolo11n_60ep • 10.10 MB ONNX • 57.24 ms single-image CPU',
    image: '/landing/screens/detect_studio.webp',
    alt: 'VisionGuard AI Detection Studio running ONNX inference',
    to: '/detect',
    cta: 'Open Detection Studio',
  },
  {
    index: '02',
    verb: 'TRACK',
    title: 'Anonymous worker tracking without biometric identification.',
    desc: 'Per-camera ByteTrack assigns temporary tracking IDs, associates PPE items to workers (97.56% crowded-scene association), and aggregates normalized movement heatmaps over configurable windows.',
    meta: 'ByteTrack • Temporary Track IDs • No Facial Recognition',
    image: '/landing/screens/heatmaps.webp',
    alt: 'VisionGuard AI anonymous worker movement heatmaps',
    to: '/heatmaps',
    cta: 'Inspect Movement Heatmaps',
  },
  {
    index: '03',
    verb: 'PROTECT',
    title: 'Restricted polygon zones and PPE violation monitoring.',
    desc: 'Draw normalized exclusion zones directly over camera feeds, configure helmet/vest rules per zone, and require multi-frame temporal confirmation plus cooldown periods before raising alerts.',
    meta: 'Point-in-Polygon • Temporal Confirm ≥ 2 Frames • 30s Cooldown',
    image: '/landing/screens/zones.webp',
    alt: 'VisionGuard AI interactive restricted polygon zone editor',
    to: '/zones',
    cta: 'Configure Restricted Zones',
  },
  {
    index: '04',
    verb: 'RESPOND',
    title: 'Real-time incident management with bounded evidence replay.',
    desc: 'Every confirmed violation flows through Apache Kafka to PostgreSQL with idempotent writes, Socket.IO notifications, short pre/post-event evidence clips, and an auditable OPEN → ACKNOWLEDGED → RESOLVED workflow.',
    meta: 'Kafka KRaft • Idempotent PG 16 • HS256 JWT Evidence Access',
    image: '/landing/screens/incidents.webp',
    alt: 'VisionGuard AI Incident Center showing investigation workflow',
    to: '/incidents',
    cta: 'Open Incident Center',
  },
  {
    index: '05',
    verb: 'IMPROVE',
    title: 'Human-in-the-loop annotation with full provenance.',
    desc: 'Review model predictions, draw or adjust bounding boxes across the 12-class taxonomy, keep human corrections separate from independent external test sets, and export ready-to-train YOLO datasets.',
    meta: '12-Class Taxonomy • Reviewer Provenance • YOLO Export',
    image: '/landing/screens/annotation_studio.webp',
    alt: 'VisionGuard AI Human-in-the-Loop Annotation Studio',
    to: '/annotation-studio',
    cta: 'Launch Annotation Studio',
  },
];

const USE_CASES = [
  {
    label: '01 / Construction Sites',
    title: 'High-activity multi-trade zones',
    desc: 'Monitor helmet and high-visibility vest absence across scaffolding, crane perimeters, and active pours without relying on raw person-minus-helmet counts.',
    image: '/landing/usecase_construction.webp',
    alt: 'Construction site scene illustrating intended PPE monitoring use case',
  },
  {
    label: '02 / Manufacturing Facilities',
    title: 'Assembly lines & machine cells',
    desc: 'Pair configurable per-zone safety rules with temporal confirmation to surface recurring PPE gaps across work shifts and generate CSV/PDF shift summaries.',
    image: '/landing/usecase_manufacturing.webp',
    alt: 'Industrial work scene illustrating intended manufacturing safety monitoring',
  },
  {
    label: '03 / Warehouses & Logistics',
    title: 'Mixed pedestrian & forklift aisles',
    desc: 'Track forklift and worker detections simultaneously with an explicitly labelled image-space proximity heuristic and temporary track-aware deduplication.',
    image: '/landing/usecase_warehouse.webp',
    alt: 'Industrial logistics scene illustrating intended warehouse proximity monitoring',
  },
  {
    label: '04 / Restricted Industrial Zones',
    title: 'Crane swing & exclusion perimeters',
    desc: 'Define normalized polygon zones on camera feeds to emit entry, persistent occupancy, and exit events with bounded rolling snapshot and clip evidence.',
    image: '/landing/usecase_restricted.webp',
    alt: 'Restricted work zone scene illustrating intended perimeter monitoring',
  },
];

const CREDIBILITY_ITEMS = [
  { idx: '01', title: 'Three GPU-Trained Models', detail: 'YOLO11n (25 ep), YOLO11n (60 ep, default), and YOLO11s (40 ep) trained on Tesla T4 GPUs with SHA-256 verified acquisition.' },
  { idx: '02', title: 'ONNX Inference Optimization', detail: 'Thread-tuned ONNX Runtime (6 intra-op threads, ORT_SEQUENTIAL) achieved 5.13× speedup over un-tuned baseline; FP32 retained over slower INT8.' },
  { idx: '03', title: 'Kafka Event-Driven Backbone', detail: 'Apache Kafka in KRaft mode with 4 versioned topics, producer retries, idempotent PostgreSQL persistence, and dead-letter queue handling.' },
  { idx: '04', title: 'Dockerized Microservices', detail: '5 Linux containers (FastAPI, NestJS, Kafka, PostgreSQL 16, Nginx + React) with health checks and isolated project-scoped deployments.' },
  { idx: '05', title: 'Role-Based Access Control', detail: 'scrypt password hashing, HS256 JWTs, ADMIN/SAFETY_OFFICER/OPERATOR permissions across REST, WebSockets, evidence, and model switching.' },
  { idx: '06', title: 'Automated Testing & CI Hygiene', detail: '27/27 Python pytest tests, 4/4 NestJS Jest tests, 4/4 React Vitest tests, plus DNS-resolved IPv4/IPv6 SSRF protection checks.' },
  { idx: '07', title: 'Clean-Clone Reproducibility', detail: 'Verified isolated git clone, acquire_models.py checksum verification, fresh-DB migrations, startup, inference, and WebSocket streaming.' },
];

export function LandingPage() {
  const [manifest, setManifest] = useState<DetectionsManifest>({});

  useEffect(() => {
    fetch('/landing/detections_manifest.json')
      .then((r) => r.json())
      .then(setManifest)
      .catch(() => setManifest({}));
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const els = document.querySelectorAll('.vg-reveal');
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  const heroScene = manifest.hero;
  const heroOverlayBoxes = (heroScene?.detections || []).filter(
    (d) =>
      d.class_name === 'no_helmet' ||
      d.class_name === 'no_vest' ||
      d.class_name === 'Person' ||
      d.class_name === 'forklift',
  ).slice(0, 12);

  return (
    <div id="top" className="vg-landing min-h-screen overflow-x-clip">
      <LandingNav />

      <main>
        {/* 1. CINEMATIC HERO */}
        <section className="vg-grid-bg relative border-b border-[#F1F3F5]/10">
          <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
            <div className="grid items-end gap-12 lg:grid-cols-12">
              <div className="vg-animate-enter space-y-7 lg:col-span-5">
                <div className="vg-mono inline-flex items-center gap-2 border border-[#F1F3F5]/15 bg-[#151C26]/80 px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] text-[#C5F467]">
                  <span className="h-1.5 w-1.5 bg-[#C5F467]" aria-hidden="true" />
                  Industrial Computer Vision
                </div>

                <h1 className="vg-display text-4xl font-semibold leading-[1.03] text-[#F1F3F5] sm:text-5xl lg:text-[58px]">
                  See the risk.
                  <br />
                  <span className="text-[#C5F467]">Before it becomes</span>
                  <br />
                  an incident.
                </h1>

                <p className="max-w-lg text-base leading-relaxed text-[#A0A8B4]">
                  Real-time visual intelligence for industrial safety, powered by custom-trained
                  Computer Vision and event-driven infrastructure.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    to="/dashboard"
                    className="vg-mono inline-flex items-center gap-2 bg-[#C5F467] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#080B10] transition-colors hover:bg-[#d4f98a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F1F3F5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B10]"
                  >
                    Explore Platform <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <a
                    href="#technology"
                    className="vg-mono inline-flex items-center gap-2 border border-[#F1F3F5]/20 bg-[#080B10]/80 px-6 py-3.5 text-xs uppercase tracking-[0.12em] text-[#F1F3F5] transition-colors hover:border-[#C5F467] hover:text-[#C5F467] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
                  >
                    View Architecture
                  </a>
                </div>
              </div>

              {/* Hero Live-Style Genuine Detection Frame */}
              <div className="vg-animate-enter lg:col-span-7" style={{ animationDelay: '120ms' }}>
                <div className="relative overflow-hidden border border-[#F1F3F5]/18 bg-[#0E141D]">
                  {/* Frame Top Metadata Bar */}
                  <div className="vg-mono flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F3F5]/10 bg-[#151C26] px-4 py-2 text-[10px] uppercase tracking-[0.14em]">
                    <span className="text-[#F1F3F5]">
                      CAM-01 <span className="text-[#A0A8B4]">/ VAL-SAMPLE-022</span>
                    </span>
                    <span className="inline-flex items-center gap-2 text-[#C5F467]">
                      <span className="h-1.5 w-1.5 bg-[#C5F467]" aria-hidden="true" />
                      Simulated Replay — Not Live Feed
                    </span>
                  </div>

                  {/* Genuine Hero Image + Real v2_yolo11n_60ep Bounding Boxes */}
                  <div className="relative aspect-[16/10.6] w-full overflow-hidden bg-[#080B10]">
                    <img
                      src={heroScene?.image || '/landing/hero.webp'}
                      alt="Industrial construction site analyzed with VisionGuard AI v2_yolo11n_60ep detections"
                      className="h-full w-full object-cover brightness-[0.92] contrast-[1.05]"
                    />

                    {/* Subtle Scanning Line */}
                    <div
                      aria-hidden="true"
                      className="vg-animate-scan pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-[#C5F467]/12 to-[#C5F467]/40"
                    />

                    {/* Genuine Model Overlay SVG */}
                    <svg
                      viewBox="0 0 1000 664"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      {heroOverlayBoxes.map((d, idx) => {
                        const [x1, y1, x2, y2] = d.bbox;
                        const rx = x1 * 1000;
                        const ry = y1 * 664;
                        const rw = Math.max(8, (x2 - x1) * 1000);
                        const rh = Math.max(8, (y2 - y1) * 664);
                        const isAlert = d.class_name === 'no_helmet' || d.class_name === 'no_vest';
                        const color = isAlert ? '#EF4444' : '#C5F467';
                        const label = isAlert
                          ? `${d.class_name} ${Math.round(d.confidence * 100)}%`
                          : `T-0${idx + 1} ${d.class_name} ${Math.round(d.confidence * 100)}%`;
                        return (
                          <g key={d.id}>
                            <rect
                              x={rx}
                              y={ry}
                              width={rw}
                              height={rh}
                              fill={isAlert ? 'rgba(239,68,68,0.12)' : 'rgba(197,244,103,0.04)'}
                              stroke={color}
                              strokeWidth={isAlert ? 2.2 : 1.4}
                            />
                            <rect
                              x={rx}
                              y={Math.max(0, ry - 15)}
                              width={Math.min(185, label.length * 6.4)}
                              height={15}
                              fill={color}
                            />
                            <text
                              x={rx + 4}
                              y={Math.max(11, ry - 4)}
                              fill={isAlert ? '#FFFFFF' : '#080B10'}
                              fontSize="9.5"
                              fontFamily="JetBrains Mono, monospace"
                              fontWeight="600"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Frame Bottom Metadata Bar */}
                  <div className="vg-mono flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F3F5]/10 bg-[#151C26] px-4 py-2.5 text-[10px] text-[#A0A8B4]">
                    <span>MODEL: v2_yolo11n_60ep (ONNX FP32)</span>
                    <span>
                      INFER:{' '}
                      <strong className="text-[#F1F3F5]">
                        {heroScene ? `${heroScene.inference_ms.toFixed(1)} ms` : '—'}
                      </strong>
                    </span>
                    <span>
                      DETS:{' '}
                      <strong className="text-[#C5F467]">
                        {heroScene ? heroScene.detections.length : '—'}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. VERIFIED PERFORMANCE STRIP */}
        <section
          aria-label="Verified project metrics"
          className="border-b border-[#F1F3F5]/10 bg-[#0B0F16]"
        >
          <div className="mx-auto grid max-w-[1440px] grid-cols-2 divide-x divide-y divide-[#F1F3F5]/10 sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
            {VERIFIED_METRICS.map((item) => (
              <div key={item.label} className="px-6 py-7 lg:px-8">
                <div className="vg-display text-3xl font-semibold tracking-tight text-[#F1F3F5] lg:text-4xl">
                  {item.value}
                </div>
                <div className="vg-mono mt-2 text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. INTERACTIVE COMPUTER VISION SHOWCASE */}
        <section id="platform" className="vg-reveal border-b border-[#F1F3F5]/10 py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-8 lg:px-12">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="space-y-3">
                <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                  01 / Interactive Inference Showcase
                </div>
                <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                  Raw frame to actionable detection.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#A0A8B4]">
                Drag the divider to compare untouched Construction-PPE validation images against
                genuine <code className="vg-mono text-[#F1F3F5]">v2_yolo11n_60ep</code> ONNX
                predictions and confidence scores.
              </p>
            </div>

            <DetectionShowcase manifest={manifest} />
          </div>
        </section>

        {/* 4. PRODUCT CAPABILITIES — ALTERNATING EDITORIAL */}
        <section id="capabilities" className="border-b border-[#F1F3F5]/10 py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] space-y-24 px-5 sm:px-8 lg:px-12">
            <div className="vg-reveal space-y-3">
              <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                02 / Platform Capabilities
              </div>
              <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                Built as a complete safety loop.
              </h2>
            </div>

            {CAPABILITIES.map((cap, idx) => {
              const reversed = idx % 2 === 1;
              return (
                <article
                  key={cap.verb}
                  className="vg-reveal grid items-center gap-10 border-t border-[#F1F3F5]/10 pt-14 lg:grid-cols-12 lg:gap-14"
                >
                  <div className={`space-y-5 lg:col-span-5 ${reversed ? 'lg:order-2' : ''}`}>
                    <div className="vg-mono flex items-center gap-3 text-xs uppercase tracking-[0.18em]">
                      <span className="text-[#A0A8B4]">{cap.index}</span>
                      <span className="h-px w-8 bg-[#C5F467]" aria-hidden="true" />
                      <span className="font-semibold text-[#C5F467]">{cap.verb}</span>
                    </div>
                    <h3 className="vg-display text-2xl font-semibold leading-tight text-[#F1F3F5] sm:text-3xl">
                      {cap.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#A0A8B4] sm:text-base">{cap.desc}</p>
                    <div className="vg-mono border-l-2 border-[#C5F467] pl-3 text-[11px] text-[#F1F3F5]/85">
                      {cap.meta}
                    </div>
                    <div className="pt-2">
                      <Link
                        to={cap.to}
                        className="vg-mono inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-[#C5F467] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
                      >
                        {cap.cta} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  <div className={`lg:col-span-7 ${reversed ? 'lg:order-1' : ''}`}>
                    <div className="overflow-hidden border border-[#F1F3F5]/12 bg-[#151C26]">
                      <div className="max-h-[420px] overflow-hidden">
                        <img
                          src={cap.image}
                          alt={cap.alt}
                          width={1280}
                          height={720}
                          loading="lazy"
                          className="w-full object-cover object-top"
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 5. INTERACTIVE PRODUCT PREVIEW */}
        <section className="vg-reveal border-b border-[#F1F3F5]/10 bg-[#0B0F16] py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-8 lg:px-12">
            <div className="space-y-3">
              <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                03 / Command Console Preview
              </div>
              <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                Twenty-one routes. One coherent interface.
              </h2>
            </div>

            <ProductPreview />
          </div>
        </section>

        {/* 6. ANIMATED TECHNICAL ARCHITECTURE */}
        <section id="technology" className="vg-reveal border-b border-[#F1F3F5]/10 py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-8 lg:px-12">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="space-y-3">
                <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                  04 / System Architecture
                </div>
                <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                  Event-driven from frame to database.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#A0A8B4]">
                Decouples CPU-intensive inference from persistent storage using Apache Kafka
                (KRaft), idempotent PostgreSQL writes, and authenticated Socket.IO updates.
              </p>
            </div>

            <ArchitecturePipeline />
          </div>
        </section>

        {/* 7. MODEL PERFORMANCE LAB */}
        <section
          id="performance"
          className="vg-reveal border-b border-[#F1F3F5]/10 bg-[#0B0F16] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-8 lg:px-12">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="space-y-3">
                <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                  05 / Model Performance Lab
                </div>
                <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                  Accuracy tuned to real CPU budgets.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#A0A8B4]">
                Compare all three GPU-trained profiles using genuine validation metrics and local
                12th Gen Intel Core i5-1240P ONNX Runtime benchmarks.
              </p>
            </div>

            <ModelLab />
          </div>
        </section>

        {/* 8. INDUSTRIAL USE CASES */}
        <section className="vg-reveal border-b border-[#F1F3F5]/10 py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] space-y-10 px-5 sm:px-8 lg:px-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-3">
                <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                  06 / Intended Applications
                </div>
                <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl lg:text-5xl">
                  Designed for high-risk environments.
                </h2>
              </div>
              <span className="vg-mono border border-[#F1F3F5]/15 px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
                Intended Use Cases — Not Customer Deployments
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {USE_CASES.map((uc) => (
                <div
                  key={uc.label}
                  className="group overflow-hidden border border-[#F1F3F5]/12 bg-[#151C26]"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-[#080B10]">
                    <img
                      src={uc.image}
                      alt={uc.alt}
                      width={960}
                      height={540}
                      loading="lazy"
                      className="h-full w-full object-cover brightness-90 transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080B10] via-[#080B10]/20 to-transparent" />
                    <span className="vg-mono absolute bottom-3 left-4 text-[10px] uppercase tracking-[0.16em] text-[#C5F467]">
                      {uc.label}
                    </span>
                  </div>
                  <div className="space-y-2 p-6">
                    <h3 className="vg-display text-xl font-semibold text-[#F1F3F5]">{uc.title}</h3>
                    <p className="text-sm leading-relaxed text-[#A0A8B4]">{uc.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 9. ENGINEERING CREDIBILITY */}
        <section className="vg-reveal border-b border-[#F1F3F5]/10 bg-[#0B0F16] py-20 lg:py-28">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
            <div className="grid gap-12 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-4">
                <div className="vg-mono text-[11px] uppercase tracking-[0.18em] text-[#C5F467]">
                  07 / Engineering Foundation
                </div>
                <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5] sm:text-4xl">
                  Verified code. Reproducible results.
                </h2>
                <p className="text-sm leading-relaxed text-[#A0A8B4]">
                  No fabricated testimonials, enterprise logos, or safety certifications. Every
                  metric, checkpoint, and pipeline guarantee is documented and reproducible from
                  GitHub.
                </p>
                <div className="pt-2">
                  <a
                    href={ENV.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="vg-mono inline-flex items-center gap-1.5 border border-[#F1F3F5]/20 px-4 py-2.5 text-xs uppercase tracking-[0.12em] text-[#F1F3F5] hover:border-[#C5F467] hover:text-[#C5F467]"
                  >
                    Inspect Source &amp; Docs <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="divide-y divide-[#F1F3F5]/10 border-y border-[#F1F3F5]/10 lg:col-span-8">
                {CREDIBILITY_ITEMS.map((item) => (
                  <div key={item.idx} className="grid gap-2 py-5 sm:grid-cols-12 sm:gap-6">
                    <div className="vg-mono text-xs text-[#C5F467] sm:col-span-1">{item.idx}</div>
                    <div className="vg-display text-base font-semibold text-[#F1F3F5] sm:col-span-4">
                      {item.title}
                    </div>
                    <p className="text-sm leading-relaxed text-[#A0A8B4] sm:col-span-7">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 10. FINAL CTA */}
        <section className="vg-grid-bg py-24 lg:py-32">
          <div className="mx-auto max-w-[1440px] px-5 text-left sm:px-8 lg:px-12">
            <div className="max-w-3xl space-y-8">
              <h2 className="vg-display text-4xl font-semibold leading-[1.04] text-[#F1F3F5] sm:text-6xl">
                Make industrial safety <span className="text-[#C5F467]">visible.</span>
              </h2>
              <div className="flex flex-wrap gap-4">
                <Link
                  to="/dashboard"
                  className="vg-mono inline-flex items-center gap-2 bg-[#C5F467] px-7 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#080B10] transition-colors hover:bg-[#d4f98a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F1F3F5]"
                >
                  Launch VisionGuard AI <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href={ENV.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="vg-mono inline-flex items-center gap-2 border border-[#F1F3F5]/20 bg-[#080B10] px-6 py-4 text-xs uppercase tracking-[0.12em] text-[#F1F3F5] hover:border-[#C5F467] hover:text-[#C5F467]"
                >
                  Explore GitHub <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href={`${ENV.githubUrl}/blob/main/docs/FINAL_VERIFICATION.md`}
                  target="_blank"
                  rel="noreferrer"
                  className="vg-mono inline-flex items-center gap-2 border border-[#F1F3F5]/20 bg-[#080B10] px-6 py-4 text-xs uppercase tracking-[0.12em] text-[#A0A8B4] hover:border-[#F1F3F5]/40 hover:text-[#F1F3F5]"
                >
                  View Documentation <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* MINIMAL FOOTER */}
      <footer className="border-t border-[#F1F3F5]/10 bg-[#080B10] py-10">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center sm:px-8 lg:px-12">
          <VisionGuardWordmark />
          <div className="vg-mono text-[11px] text-[#A0A8B4]">
            VisionGuard AI v1.0.0 • Construction-PPE (CC BY 4.0) • Ultralytics YOLO11 (AGPL-3.0)
          </div>
        </div>
      </footer>
    </div>
  );
}
