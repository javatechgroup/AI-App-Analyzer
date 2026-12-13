import type { Department, JiraMode, Role, RunStatus } from '../types/api';

const BASE_BADGE =
  'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap';

export function RoleBadge({ role }: { role: Role }) {
  const styles: Record<Role, string> = {
    ADMIN: 'bg-slate-900 text-white ring-slate-900',
    MANAGER: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    QA_TESTER: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    UI_DEVELOPER: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    BACKEND_DEVELOPER: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    SECURITY_ENGINEER: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  };
  return <span className={`${BASE_BADGE} ${styles[role]}`}>{role.replace('_', ' ')}</span>;
}

export function DepartmentBadge({ department }: { department: Department }) {
  const styles: Record<Department, string> = {
    ALL: 'bg-slate-100 text-slate-700 ring-slate-500/20',
    QA: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    UI: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    DEV: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    SECURITY: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  };
  return <span className={`${BASE_BADGE} ${styles[department]}`}>{department}</span>;
}

export function JiraModeBadge({ mode }: { mode: JiraMode }) {
  const cls =
    mode === 'LIVE'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
      : 'bg-slate-100 text-slate-700 ring-slate-500/20';
  return <span className={`${BASE_BADGE} ${cls}`}>{mode === 'LIVE' ? 'Live Jira' : 'Mock Jira'}</span>;
}

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const styles: Record<RunStatus, string> = {
    QUEUED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    ANALYZING: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    AWAITING_SELECTION: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    RUNNING: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    REPORT_READY: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    RCA_PENDING: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    FIXING: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    CLOSED: 'bg-emerald-700 text-white ring-emerald-700',
    FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  };
  return <span className={`${BASE_BADGE} ${styles[status]}`}>{status.replace('_', ' ')}</span>;
}

export function getFixProgressMeta(
  status: RunStatus,
  failedCount: number,
  totalCount: number,
  fixRollup?: {
    totalReverifies: number;
    passedReverifies: number;
    fixedFailedCases: number;
    openFailedCases: number;
  }
): {
  label: string;
  tone: 'ready' | 'partial' | 'open' | 'closed' | 'none';
  readyToClose: boolean;
} {
  const fixed = fixRollup?.fixedFailedCases ?? 0;
  const open = fixRollup?.openFailedCases ?? failedCount;
  const finished = ['COMPLETED', 'REPORT_READY', 'RCA_PENDING'].includes(status);

  if (status === 'CLOSED') {
    return {
      label: failedCount > 0 ? `All ${fixed}/${failedCount} Fixed · Closed` : 'Closed',
      tone: 'closed',
      readyToClose: false,
    };
  }
  if (!finished) {
    return { label: '', tone: 'none', readyToClose: false };
  }
  if (failedCount > 0 && open === 0) {
    return {
      label: `All ${fixed}/${failedCount} Fixed · Ready to Close`,
      tone: 'ready',
      readyToClose: true,
    };
  }
  if (failedCount > 0 && fixed > 0) {
    return {
      label: `${fixed}/${failedCount} Fixed · ${open} Open`,
      tone: 'partial',
      readyToClose: false,
    };
  }
  if (failedCount > 0) {
    return {
      label: `${open} Open`,
      tone: 'open',
      readyToClose: false,
    };
  }
  if (totalCount > 0) {
    return {
      label: 'All Passed · Ready to Close',
      tone: 'ready',
      readyToClose: true,
    };
  }
  return { label: '', tone: 'none', readyToClose: false };
}

export function ActiveBadge({ active }: { active: boolean }) {
  return active ? (
    <span className={`${BASE_BADGE} bg-emerald-50 text-emerald-700 ring-emerald-600/20`}>Active</span>
  ) : (
    <span className={`${BASE_BADGE} bg-rose-50 text-rose-700 ring-rose-600/20`}>Inactive</span>
  );
}
