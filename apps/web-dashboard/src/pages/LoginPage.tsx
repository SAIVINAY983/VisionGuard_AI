import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { gatewayApi } from '../lib/api';

interface DemoAccount {
  role: string;
  email: string;
  password: string;
  scope: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@visionguard.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    gatewayApi
      .get('/demo/status')
      .then((res) => {
        if (res.data?.demo_mode_enabled && Array.isArray(res.data?.demo_accounts)) {
          setDemoAccounts(res.data.demo_accounts);
        }
      })
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111C2E] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-4">
          <ShieldCheck className="w-6 h-6 text-[#38BDF8]" />
          <div>
            <h1 className="font-semibold text-white">VisionGuard AI Sign In</h1>
            <p className="text-xs text-slate-400">Role-Based Industrial Safety Access</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0B1120] border border-slate-700 rounded px-3 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0B1120] border border-slate-700 rounded px-3 py-2 font-mono-num"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#38BDF8] text-[#0B1120] font-semibold py-2 rounded hover:bg-sky-300 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        {demoAccounts.length > 0 && (
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Local Demo Accounts (Click to Autofill)
            </div>
            <div className="grid gap-1.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                  className="text-left bg-[#0B1120] border border-slate-800 hover:border-[#38BDF8] rounded px-2.5 py-1.5 text-[11px] transition-colors"
                >
                  <div className="flex items-center justify-between font-mono-num">
                    <span className="text-[#38BDF8] font-semibold">{acc.role}</span>
                    <span className="text-slate-300">{acc.email}</span>
                  </div>
                  <div className="text-slate-400 text-[10px] mt-0.5">{acc.scope}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-[11px] text-slate-400 border-t border-slate-800 pt-3">
          Roles: <span className="font-mono-num text-slate-300">ADMIN</span>,{' '}
          <span className="font-mono-num text-slate-300">SAFETY_OFFICER</span>,{' '}
          <span className="font-mono-num text-slate-300">OPERATOR</span>.
        </div>
      </div>
    </div>
  );
}
