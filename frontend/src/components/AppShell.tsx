import {
  Activity,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  PlayCircle,
  ShieldCheck,
  Users,
  UserCog,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DepartmentBadge, RoleBadge } from './Badge';

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (!user) return null;

  const canStartRun = user.role !== 'ADMIN';
  const isAdmin = user.role === 'ADMIN';
  const isManager = user.role === 'MANAGER';
  const isHistoryRoute = pathname === '/runs' || /^\/runs\/\d+/.test(pathname);

  const itemClass = (active: boolean) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
      active
        ? 'bg-indigo-600 text-white font-semibold shadow-sm'
        : 'text-slate-300 font-medium hover:bg-slate-900 hover:text-white'
    }`;

  const navLinkClass = ({ isActive }: { isActive: boolean }) => itemClass(isActive);

  return (
    <div className="h-screen overflow-hidden flex bg-slate-50">
      {/* Executive Dark Slate Sidebar */}
      <aside className="w-56 shrink-0 h-full bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center shadow-sm">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-white truncate">
              AI-App-Analyzer
            </div>
            <div className="text-[11px] text-slate-400">Enterprise QA &amp; RCA</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Workspace
          </div>
          <NavLink to="/dashboard" className={navLinkClass}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            Overview
          </NavLink>
          {canStartRun && (
            <NavLink to="/runs/new" className={navLinkClass}>
              <PlayCircle className="h-4 w-4 shrink-0" />
              New Analysis Run
            </NavLink>
          )}
          <NavLink to="/runs" className={() => itemClass(isHistoryRoute)}>
            <History className="h-4 w-4 shrink-0" />
            Execution History
          </NavLink>
          <NavLink to="/projects" className={navLinkClass}>
            <FolderGit2 className="h-4 w-4 shrink-0" />
            Projects &amp; Jira
          </NavLink>

          {(isAdmin || isManager) && (
            <>
              <div className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Governance
              </div>
              {isAdmin && (
                <NavLink to="/admin/managers" className={navLinkClass}>
                  <UserCog className="h-4 w-4 shrink-0" />
                  Manage Managers
                </NavLink>
              )}
              {isManager && (
                <NavLink to="/manager/team" className={navLinkClass}>
                  <Users className="h-4 w-4 shrink-0" />
                  Manage Team
                </NavLink>
              )}
            </>
          )}
        </nav>

        <div className="p-3 border-t border-slate-800/80 bg-slate-900/50">
          <div className="rounded-lg p-2.5 bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user.name}</div>
                <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
              </div>
              <Activity className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <RoleBadge role={user.role} />
              <DepartmentBadge department={user.department} />
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="w-full mt-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <span>Local Antigravity Runtime Ready</span>
            <span className="text-slate-300">|</span>
            <span className="font-mono text-slate-600">Java 21 · Virtual Threads · H2 Dev</span>
          </div>
          <div className="text-xs font-medium text-slate-500">
            Git Commits: <span className="text-slate-800 font-semibold">Manual Engineer Control</span>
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
