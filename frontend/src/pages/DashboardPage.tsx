import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FolderGit2, Layers, Loader2, PlayCircle, RotateCw, Timer } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { ProjectRecord, RunSummaryRecord } from '../types/api';
import { JiraModeBadge, RunStatusBadge, getFixProgressMeta } from '../components/Badge';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [runs, setRuns] = useState<RunSummaryRecord[]>([]);
  const [rerunningId, setRerunningId] = useState<number | null>(null);
  const [closingId, setClosingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const isEngineer =
    user?.role === 'UI_DEVELOPER' ||
    user?.role === 'BACKEND_DEVELOPER' ||
    user?.role === 'SECURITY_ENGINEER';
  const canRerun = user?.role === 'QA_TESTER' || user?.role === 'MANAGER';

  const loadData = () => {
    Promise.all([
      api.listProjects(),
      api.listRuns(isEngineer ? { assignedToMe: true } : undefined),
    ])
      .then(([projList, runList]) => {
        setProjects(projList);
        setRuns(runList);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, [isEngineer]);

  const handleRerunFullSuite = async (run: RunSummaryRecord) => {
    setRerunningId(run.id);
    try {
      const created = await api.startRun({
        projectId: run.projectId,
        jiraId: run.jiraId,
        localRepoPathOverride: run.localRepoPath,
        customJiraTitle: run.jiraTitle || undefined,
      });
      navigate(`/runs/${created.id}`);
    } finally {
      setRerunningId(null);
    }
  };

  const handleQuickClose = async (runId: number) => {
    setClosingId(runId);
    try {
      await api.closeRun(runId);
      loadData();
    } finally {
      setClosingId(null);
    }
  };

  const totalReverifies = runs.reduce((sum, r) => sum + (r.fixRollup?.totalReverifies ?? 0), 0);
  const assignedCount = isEngineer
    ? runs.length
    : runs.filter((r) => r.assignedToUserId === user?.id).length;
  const activeCount = runs.filter((r) =>
    ['QUEUED', 'ANALYZING', 'AWAITING_SELECTION', 'RUNNING', 'FIXING'].includes(r.status)
  ).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user?.name}
          </h1>
          <p className="text-xs text-slate-500">
            Jira-driven test orchestration, per-bug RCA triage, and local verification.
          </p>
        </div>
        {user?.role !== 'ADMIN' && (
          <Link
            to="/runs/new"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
          >
            <PlayCircle className="h-4 w-4" />
            New Analysis Run
          </Link>
        )}
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Configured Projects</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : projects.length}
            </div>
          </div>
          <FolderGit2 className="h-5 w-5 text-indigo-600/80 shrink-0" />
        </div>

        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Total Runs {totalReverifies > 0 ? `(${totalReverifies} fixes)` : ''}
            </div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : runs.length}
            </div>
          </div>
          <Layers className="h-5 w-5 text-sky-600/80 shrink-0" />
        </div>

        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">In Progress / Queued</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : activeCount}
            </div>
          </div>
          <Timer className="h-5 w-5 text-amber-600/80 shrink-0" />
        </div>

        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Assigned to You</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : assignedCount}
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-emerald-600/80 shrink-0" />
        </div>
      </div>

      {/* Runs (75%) + Saved Projects (25%) */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 items-start">
        <div className="xl:col-span-3 rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {isEngineer ? 'My Assigned Bugs & Runs' : 'Recent Analysis Runs'}
            </h2>
            <Link to="/runs" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              View all history →
            </Link>
          </div>
          {runs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No runs yet.{' '}
              {user?.role !== 'ADMIN' && (
                <Link to="/runs/new" className="text-indigo-600 font-medium hover:underline">
                  Start your first Jira analysis
                </Link>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {runs.slice(0, 8).map((run) => {
                const rollup = run.fixRollup;
                const reverifyCount = rollup?.totalReverifies ?? 0;
                const finished = ['COMPLETED', 'REPORT_READY', 'RCA_PENDING', 'CLOSED'].includes(run.status);
                const progress = getFixProgressMeta(run.status, run.failedCount, run.totalCount, rollup);
                const formattedTime = new Date(run.startedAt).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={run.id}
                    className="px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link
                          to={`/runs/${run.id}`}
                          className="font-mono text-xs font-semibold text-indigo-700 hover:underline shrink-0"
                        >
                          {run.jiraId}
                        </Link>
                        <span className="text-slate-300 shrink-0">/</span>
                        <Link
                          to={`/runs/${run.id}`}
                          className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate"
                        >
                          {run.jiraTitle || 'Untitled Jira Issue'}
                        </Link>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap overflow-hidden">
                        <span className="font-mono text-slate-400">#{run.id}</span>
                        <span>·</span>
                        <span className="truncate">{run.projectName}</span>
                        <span>·</span>
                        <span>{formattedTime}</span>
                        {run.totalCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              <span className="text-emerald-700">{run.passedCount} passed</span>
                              {run.failedCount > 0 && (
                                <span className="text-rose-600 font-medium">, {run.failedCount} failed</span>
                              )}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <RunStatusBadge status={run.status} />
                      {run.attemptCount > 1 && (
                        <Link
                          to={`/runs/${run.id}?tab=ATTEMPTS`}
                          className="h-7 inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          {run.attemptCount} runs
                        </Link>
                      )}
                      {progress.tone !== 'none' && (reverifyCount > 0 || run.failedCount > 0 || run.status === 'CLOSED') && (
                        <Link
                          to={`/runs/${run.id}${reverifyCount > 0 ? '?tab=REVERIFY' : ''}`}
                          className={`h-7 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            progress.tone === 'ready' || progress.tone === 'closed'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : progress.tone === 'partial'
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              progress.tone === 'ready' || progress.tone === 'closed'
                                ? 'text-emerald-600'
                                : progress.tone === 'partial'
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                            }`}
                          />
                          {progress.label}
                        </Link>
                      )}
                      {canRerun && progress.readyToClose && (
                        <button
                          type="button"
                          disabled={closingId === run.id}
                          onClick={() => handleQuickClose(run.id)}
                          className="h-7 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {closingId === run.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Mark Closed
                        </button>
                      )}
                      {canRerun && finished && (reverifyCount > 0 || run.failedCount > 0) && (
                        <button
                          type="button"
                          disabled={rerunningId === run.id}
                          onClick={() => handleRerunFullSuite(run)}
                          className="h-7 inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {rerunningId === run.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RotateCw className="h-3 w-3" />
                          )}
                          Re-run
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-1 rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Saved Projects</h2>
            <Link to="/projects" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              Configure
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {projects.map((p) => (
              <div key={p.id} className="p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 truncate">{p.name}</span>
                  <JiraModeBadge mode={p.jiraMode} />
                </div>
                <div className="text-[11px] font-mono text-slate-500 truncate">{p.localRepoPath}</div>
                <div className="text-[11px] text-slate-500 truncate">{p.appBaseUrl}</div>
              </div>
            ))}
            {projects.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">No projects configured yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
