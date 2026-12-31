import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronUp, Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const STEPS = [
  { label: '1. Sign in (Demo Role)', to: '/login', desc: 'Authenticate as Admin, Safety Officer, or Operator.' },
  { label: '2. Run Image Detection', to: '/detect', desc: 'Test real ONNX inference & thresholds on site images.' },
  { label: '3. Start Live Monitoring', to: '/live-monitoring', desc: 'Stream webcam or simulated video with ByteTrack.' },
  { label: '4. Configure Restricted Zone', to: '/zones', desc: 'Draw normalized polygon perimeters on camera feeds.' },
  { label: '5. Investigate Violation', to: '/incidents', desc: 'Acknowledge, replay clips, and resolve safety alerts.' },
  { label: '6. Review Annotation', to: '/annotation-studio', desc: 'Correct bounding boxes & export YOLO datasets.' },
  { label: '7. Generate Safety Report', to: '/reports', desc: 'Export shift-wise CSV and PDF safety summaries.' },
  { label: '8. Explore Model Insights', to: '/model-insights', desc: 'Compare v1/v2/v3 validation & CPU benchmarks.' },
];

export function GuidedOnboarding() {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="bg-[#111820] border border-[#283340] rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Compass className="w-4 h-4 text-[#38BDF8]" />
          Guided Platform Walkthrough
          <span className="text-[11px] font-mono-num text-[#A0A8B4] font-normal">
            (8-Step Evaluation Flow)
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="text-xs text-[#A0A8B4] hover:text-white inline-flex items-center gap-1"
        >
          {collapsed ? 'Expand' : 'Collapse'}
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
          {STEPS.map((s, idx) => {
            const done = idx === 0 && Boolean(user);
            return (
              <Link
                key={s.to}
                to={s.to}
                className="bg-[#080B10] border border-[#283340] hover:border-[#C5F467] rounded p-3 space-y-1 transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-medium text-white">
                  <span>{s.label}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />}
                </div>
                <p className="text-[11px] text-[#A0A8B4] leading-snug">{s.desc}</p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
