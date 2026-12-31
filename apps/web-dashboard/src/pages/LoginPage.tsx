import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  HardHat,
  Lock,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { gatewayApi } from '../lib/api';
import { VisionGuardWordmark } from '../components/landing/LandingNav';
import type { DetectionsManifest } from '../components/landing/DetectionShowcase';

interface DemoAccount {
  role: 'ADMIN' | 'SAFETY_OFFICER' | 'OPERATOR';
  email: string;
  password: string;
  scope: string;
}

const ROLE_META: Record<
  DemoAccount['role'],
  { label: string; desc: string; icon: typeof ShieldCheck }
> = {
  ADMIN: {
    label: 'Administrator',
    desc: 'Infrastructure, model profiles, users & audit logs',
    icon: ShieldCheck,
  },
  SAFETY_OFFICER: {
    label: 'Safety Officer',
    desc: 'Incident investigation, annotations & shift reports',
    icon: HardHat,
  },
  OPERATOR: {
    label: 'Operator',
    desc: 'Live camera monitoring, tracking & quick alerts',
    icon: Radio,
  },
};

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [hero, setHero] = useState<DetectionsManifest['hero']>();

  useEffect(() => {
    gatewayApi
      .get('/demo/status')
      .then((res) => {
        if (res.data?.demo_mode_enabled && Array.isArray(res.data?.demo_accounts)) {
          setDemoAccounts(res.data.demo_accounts);
        }
      })
      .catch(() => null);

    fetch('/landing/detections_manifest.json')
      .then((r) => r.json())
      .then((d: DetectionsManifest) => setHero(d.hero))
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid work email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await login(trimmedEmail, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Invalid credentials or service unavailable.');
    } finally {
      setLoading(false);
    }
  };

  const overlayBoxes = (hero?.detections || [])
    .filter(
      (d) =>
        d.class_name === 'no_helmet' ||
        d.class_name === 'no_vest' ||
        d.class_name === 'Person',
    )
    .slice(0, 8);

  return (
    <div className="min-h-screen bg-[#080B10] text-[#F1F3F5] lg:grid lg:grid-cols-12">
      {/* Left Cinematic Visual Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[#283340] bg-[#0B0F16] p-10 lg:col-span-7 lg:flex">
        <div className="relative z-10 flex items-center justify-between">
          <Link
            to="/"
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            <VisionGuardWordmark />
          </Link>
          <span className="vg-mono border border-[#283340] bg-[#111820]/90 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[#C5F467]">
            Simulated Replay — Not Live Feed
          </span>
        </div>

        {/* Genuine Industrial Image + v2_yolo11n_60ep Overlay */}
        <div className="relative my-4 overflow-hidden border border-[#283340] bg-[#080B10]">
          <div className="relative aspect-[16/9.2] w-full overflow-hidden">
            <img
              src={hero?.image || '/landing/hero.webp'}
              alt="Industrial safety monitoring frame with genuine VisionGuard detections"
              className="h-full w-full object-cover brightness-[0.82] contrast-[1.06]"
            />
            <div
              aria-hidden="true"
              className="vg-animate-scan pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-transparent via-[#C5F467]/12 to-[#C5F467]/35"
            />
            <svg
              viewBox="0 0 1000 664"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {overlayBoxes.map((d, idx) => {
                const [x1, y1, x2, y2] = d.bbox;
                const isAlert = d.class_name === 'no_helmet' || d.class_name === 'no_vest';
                const color = isAlert ? '#EF4444' : '#C5F467';
                const label = isAlert
                  ? `${d.class_name} ${Math.round(d.confidence * 100)}%`
                  : `T-0${idx + 1} ${Math.round(d.confidence * 100)}%`;
                return (
                  <g key={d.id}>
                    <rect
                      x={x1 * 1000}
                      y={y1 * 664}
                      width={Math.max(8, (x2 - x1) * 1000)}
                      height={Math.max(8, (y2 - y1) * 664)}
                      fill={isAlert ? 'rgba(239,68,68,0.12)' : 'none'}
                      stroke={color}
                      strokeWidth={isAlert ? 2.2 : 1.3}
                    />
                    <rect
                      x={x1 * 1000}
                      y={Math.max(0, y1 * 664 - 15)}
                      width={Math.min(165, label.length * 6.5)}
                      height={15}
                      fill={color}
                    />
                    <text
                      x={x1 * 1000 + 4}
                      y={Math.max(11, y1 * 664 - 4)}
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
          <div className="vg-mono flex items-center justify-between border-t border-[#283340] bg-[#111820] px-4 py-2 text-[10px] text-[#A0A8B4]">
            <span>CAM-01 / VAL-SAMPLE-022</span>
            <span>MODEL: v2_yolo11n_60ep (ONNX FP32)</span>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-3">
          <h1 className="vg-display text-4xl font-semibold leading-[1.06] text-[#F1F3F5]">
            Intelligence in <span className="text-[#C5F467]">every frame.</span>
          </h1>
          <p className="text-sm leading-relaxed text-[#A0A8B4]">
            Role-based access to live PPE monitoring, restricted zone alerts, Kafka-backed incident
            investigation, and model lifecycle management.
          </p>
        </div>
      </aside>

      {/* Right Authentication Panel */}
      <main className="flex min-h-screen flex-col justify-between px-5 py-8 sm:px-10 lg:col-span-5 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="lg:hidden">
            <VisionGuardWordmark />
          </Link>
          <Link
            to="/"
            className="vg-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#A0A8B4] transition-colors hover:text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Homepage
          </Link>
        </div>

        <div className="mx-auto my-4 w-full max-w-md space-y-5">
          <div className="space-y-2">
            <div className="vg-mono inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#C5F467]">
              <Lock className="h-3 w-3" aria-hidden="true" /> Operations Suite Access
            </div>
            <h2 className="vg-display text-3xl font-semibold text-[#F1F3F5]">Welcome back</h2>
            <p className="text-sm text-[#A0A8B4]">
              Sign in to access your role-specific VisionGuard AI command center.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="vg-login-email"
                className="vg-mono block text-[11px] uppercase tracking-[0.12em] text-[#A0A8B4]"
              >
                Work Email
              </label>
              <input
                id="vg-login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@visionguard.local"
                className="w-full border border-[#283340] bg-[#111820] px-3.5 py-2.5 text-sm text-[#F1F3F5] placeholder-[#6B7685] focus:border-[#C5F467] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C5F467]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vg-login-password"
                className="vg-mono block text-[11px] uppercase tracking-[0.12em] text-[#A0A8B4]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="vg-login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full border border-[#283340] bg-[#111820] px-3.5 py-2.5 pr-11 text-sm text-[#F1F3F5] placeholder-[#6B7685] focus:border-[#C5F467] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C5F467]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#A0A8B4] hover:text-[#F1F3F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[#EF4444]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="vg-mono inline-flex w-full items-center justify-center gap-2 bg-[#C5F467] px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#080B10] transition-colors hover:bg-[#d4f98a] disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F1F3F5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B10]"
            >
              {loading ? 'Authenticating...' : 'Sign In to Platform'}
              {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>

          {/* Clearly Separated Recruiter Demo Access Section */}
          {demoAccounts.length > 0 && (
            <section
              aria-label="Recruiter demo access"
              className="space-y-3 border-t border-[#283340] pt-6"
            >
              <div className="flex items-center justify-between">
                <span className="vg-mono text-[10px] uppercase tracking-[0.16em] text-[#A0A8B4]">
                  Recruiter Demo Access
                </span>
                <span className="vg-mono border border-[#283340] px-2 py-0.5 text-[9px] uppercase tracking-wider text-[#C5F467]">
                  Local Env
                </span>
              </div>

              <div className="grid gap-2.5">
                {demoAccounts.map((acc) => {
                  const meta = ROLE_META[acc.role] || ROLE_META.OPERATOR;
                  const Icon = meta.icon;
                  const selected = email === acc.email;
                  return (
                    <button
                      key={acc.role}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword(acc.password);
                        setError(null);
                      }}
                      className={`flex items-start gap-3 border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C5F467] ${
                        selected
                          ? 'border-[#C5F467] bg-[#151C26]'
                          : 'border-[#283340] bg-[#111820] hover:border-[#3d4d61] hover:bg-[#151C26]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border ${
                          selected
                            ? 'border-[#C5F467] text-[#C5F467]'
                            : 'border-[#283340] text-[#A0A8B4]'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="vg-display text-sm font-semibold text-[#F1F3F5]">
                            {meta.label}
                          </span>
                          <span className="vg-mono truncate text-[10px] text-[#A0A8B4]">
                            {acc.email}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#A0A8B4]">{meta.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <footer className="vg-mono text-[10px] text-[#6B7685]">
          Backend-enforced JWT RBAC • WebSocket &amp; evidence authorization enabled
        </footer>
      </main>
    </div>
  );
}
