import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEV_ACCOUNTS = [
  { label: 'System Admin', email: 'admin@local', role: 'ADMIN' },
  { label: 'QA Manager', email: 'qa.mgr@local', role: 'MANAGER · QA' },
  { label: 'UI Manager', email: 'ui.mgr@local', role: 'MANAGER · UI' },
  { label: 'DEV Manager', email: 'dev.mgr@local', role: 'MANAGER · DEV' },
  { label: 'Security Manager', email: 'sec.mgr@local', role: 'MANAGER · SEC' },
  { label: 'QA Tester', email: 'qa@local', role: 'QA_TESTER' },
  { label: 'UI Developer', email: 'ui.dev@local', role: 'UI_DEVELOPER' },
  { label: 'Backend Dev', email: 'be.dev@local', role: 'BACKEND_DEV' },
  { label: 'Security Eng', email: 'sec.eng@local', role: 'SECURITY_ENG' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('qa@local');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('Email and password are required.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-950">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight">AI-App-Analyzer</div>
            <div className="text-xs text-slate-400">Enterprise QA Automation &amp; RCA Platform</div>
          </div>
        </div>

        <div className="space-y-6 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Local Antigravity Orchestration · Java 21 Virtual Threads
          </div>
          <h1 className="text-3xl font-semibold tracking-tight leading-snug">
            From Jira acceptance criteria to verified fixes — with full Playwright proof.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Generate source-grounded Backend, Frontend, and Security tests, inspect live execution progress and failure
            videos, and govern code fixes through role-based Engineer approval with zero autonomous Git commits.
          </p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-800/80">
            <div>
              <div className="text-xs text-slate-400">Test Coverage</div>
              <div className="text-sm font-semibold mt-0.5">BE · UI · Security</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Governance</div>
              <div className="text-sm font-semibold mt-0.5">3-Tier RBAC</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Git Safety</div>
              <div className="text-sm font-semibold mt-0.5">Manual Commits</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Terminal className="h-4 w-4 text-slate-500" />
          <span>Jira Mock &amp; Live REST modes supported · Encrypted token storage</span>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex items-center justify-center p-6 sm:p-12 bg-slate-50">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
            <div className="mb-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 mb-3">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold text-slate-900">Sign in to your workspace</h2>
              <p className="text-sm text-slate-500 mt-1">
                Authenticate with your assigned discipline role account.
              </p>
            </div>

            {error && (
              <div role="alert" data-testid="login-error" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                  placeholder="qa@local"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </div>

          {/* Dev Quick-Fill Panel */}
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Dev Seed Accounts (Password123!)
              </span>
              <span className="text-[11px] font-mono text-slate-400">H2 Dev Profile</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {DEV_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Password123!');
                  }}
                  className="text-left rounded-md border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 px-2 py-1.5 transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-semibold text-slate-800 truncate">{acc.label}</div>
                  <div className="text-[10px] font-mono text-slate-500 truncate">{acc.role}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
