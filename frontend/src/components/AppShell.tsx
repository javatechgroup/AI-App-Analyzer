import { useState } from 'react';
import {
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlayCircle,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!user) return null;

  const isAdmin = user.role === 'ADMIN';
  const isHistoryRoute = pathname === '/runs' || /^\/runs\/\d+/.test(pathname);

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
      active
        ? 'bg-indigo-600 text-white font-semibold shadow-sm'
        : 'text-slate-300 font-medium hover:bg-slate-900 hover:text-white'
    }`;

  const navLinkClass = ({ isActive }: { isActive: boolean }) => itemClass(isActive);

  const sidebarContent = (
    <>
      <div className="h-16 px-5 flex items-center justify-between gap-3 border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-white truncate">
              AI-App-Analyzer
            </div>
            <div className="text-[11px] text-slate-400">AI Bug Finder &amp; Fixer</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="md:hidden rounded-md p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" onClick={() => setMobileNavOpen(false)}>
        <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Workspace
        </div>
        <NavLink to="/dashboard" className={navLinkClass}>
          <LayoutDashboard className="h-4 w-4 shrink-0" />
          Overview
        </NavLink>
        <NavLink to="/runs/new" className={navLinkClass}>
          <PlayCircle className="h-4 w-4 shrink-0" />
          New Analysis Run
        </NavLink>
        <NavLink to="/runs" className={() => itemClass(isHistoryRoute)}>
          <History className="h-4 w-4 shrink-0" />
          Execution History
        </NavLink>
        <NavLink to="/projects" className={navLinkClass}>
          <FolderGit2 className="h-4 w-4 shrink-0" />
          Projects &amp; Jira
        </NavLink>

        {isAdmin && (
          <>
            <div className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Administration
            </div>
            <NavLink to="/admin/users" className={navLinkClass}>
              <Users className="h-4 w-4 shrink-0" />
              Manage Users
            </NavLink>
          </>
        )}
      </nav>

      <div className="p-3 border-t border-slate-800/80 bg-slate-900/50">
        <div className="rounded-lg p-2.5 bg-slate-900/90 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-xs font-semibold text-indigo-200 shrink-0">
              {(user.name.trim().charAt(0) || 'U').toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-white truncate">{user.name}</span>
                <span
                  className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset shrink-0 ${
                    isAdmin
                      ? 'bg-amber-500/15 text-amber-300 ring-amber-400/30'
                      : 'bg-indigo-500/15 text-indigo-300 ring-indigo-400/30'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-56 shrink-0 h-full bg-slate-950 text-slate-100 flex-col border-r border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 md:hidden flex"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-60 h-full bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="md:hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate">Local Antigravity Runtime Ready</span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="hidden sm:inline font-mono text-slate-600">Java 21 · Virtual Threads</span>
          </div>
          <div className="text-xs font-medium text-slate-500 shrink-0">
            Git Commits: <span className="text-slate-800 font-semibold">Manual Developer Control</span>
          </div>
        </header>

        <main className="flex-1 p-4 overflow-y-auto">
          <div className="max-w-[1600px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
