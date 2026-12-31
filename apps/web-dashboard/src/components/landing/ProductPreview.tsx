import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

const PREVIEW_TABS = [
  {
    id: 'live',
    label: 'Live Monitoring',
    route: '/live-monitoring',
    url: 'visionguard.local/live-monitoring',
    image: '/landing/screens/live_monitoring.webp',
    alt: 'VisionGuard AI Live Monitoring multi-camera grid screenshot',
    caption: 'Multi-camera grid with browser webcam binary WebSockets, simulated feeds, and ByteTrack overlay controls.',
  },
  {
    id: 'incidents',
    label: 'Incident Center',
    route: '/incidents',
    url: 'visionguard.local/incidents',
    image: '/landing/screens/incidents.webp',
    alt: 'VisionGuard AI Incident Center screenshot showing seeded demo incidents',
    caption: 'Severity-filtered incident feed with OPEN → ACKNOWLEDGED → RESOLVED workflow and rolling evidence replay (demo records labelled).',
  },
  {
    id: 'annotation',
    label: 'Annotation Studio',
    route: '/annotation-studio',
    url: 'visionguard.local/annotation-studio',
    image: '/landing/screens/annotation_studio.webp',
    alt: 'VisionGuard AI Human-in-the-Loop Annotation Studio screenshot',
    caption: 'Review model predictions, draw or adjust bounding boxes across 12 classes, preserve provenance, and export YOLO labels.',
  },
  {
    id: 'models',
    label: 'Model Insights',
    route: '/model-insights',
    url: 'visionguard.local/model-insights',
    image: '/landing/screens/model_insights.webp',
    alt: 'VisionGuard AI Model Insights comparing v1, v2, and v3 models',
    caption: 'Side-by-side comparison of v1/v2/v3 validation metrics, FP32 vs INT8 benchmarks, epoch curves, and per-class precision/recall.',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    route: '/dashboard',
    url: 'visionguard.local/dashboard',
    image: '/landing/screens/dashboard.webp',
    alt: 'VisionGuard AI Operations Overview and Analytics screenshot',
    caption: 'Real-time operational telemetry backed by PostgreSQL, Kafka consumer status, and authenticated Socket.IO updates.',
  },
];

export function ProductPreview() {
  const [activeId, setActiveId] = useState(PREVIEW_TABS[0].id);
  const current = PREVIEW_TABS.find((t) => t.id === activeId) || PREVIEW_TABS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Product workspace preview">
        {PREVIEW_TABS.map((tab) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveId(tab.id)}
              className={`vg-mono px-4 py-2 text-[11px] uppercase tracking-[0.12em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                active
                  ? 'border border-[#C5F467] bg-[#C5F467]/10 text-[#C5F467]'
                  : 'border border-[#F1F3F5]/12 bg-[#151C26] text-[#A0A8B4] hover:border-[#F1F3F5]/30 hover:text-[#F1F3F5]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Browser Frame */}
      <div className="overflow-hidden border border-[#F1F3F5]/15 bg-[#0E141D]">
        <div className="flex items-center justify-between border-b border-[#F1F3F5]/10 bg-[#151C26] px-4 py-2.5">
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F1F3F5]/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#F1F3F5]/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#F1F3F5]/20" />
          </div>
          <span className="vg-mono text-[11px] text-[#A0A8B4]">{current.url}</span>
          <Link
            to={current.route}
            className="vg-mono inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-[#C5F467] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            Open Page <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        <div className="max-h-[540px] overflow-hidden bg-[#080B10]">
          <img
            src={current.image}
            alt={current.alt}
            width={1280}
            height={720}
            loading="lazy"
            className="w-full object-cover object-top"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F3F5]/10 bg-[#151C26] px-5 py-3">
          <p className="text-xs text-[#A0A8B4]">{current.caption}</p>
          <span className="vg-mono text-[10px] uppercase tracking-[0.14em] text-[#A0A8B4]">
            Actual Application Screenshot
          </span>
        </div>
      </div>
    </div>
  );
}
