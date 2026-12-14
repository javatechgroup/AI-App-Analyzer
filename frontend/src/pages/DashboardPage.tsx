import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bug, CheckCircle2, FolderGit2, Layers, Loader2, PlayCircle, RotateCw, Timer } from 'lucide-react';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    setError(null);
    Promise.all([api.listProjects(), api.listRuns()])
      .then(([projList, runList]) => {
        setProjects(projList);
        setRuns(runList);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard data'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRerunFullSuite = async (run: RunSummaryRecord) => {
    setRerunningId(run.id);
    setError(null);
    try {
      const created = await api.startRun({
        projectId: run.projectId,
        jiraId: run.jiraId,
        localRepoPathOverride: run.localRepoPath,
        customJiraTitle: run.jiraTitle || undefined,
      });
      navigate(`/runs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to re-run suite');
    } finally {
      setRerunningId(null);
    }
  };

  const totalReverifies = runs.reduce((sum, r) => sum + (r.fixRollup?.totalReverifies ?? 0), 0);
  const openBugsCount = runs.reduce((sum, r) => sum + (r.fixRollup?.openFailedCases ?? r.failedCount), 0);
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
            Configure Jira, generate &amp; execute tests, inspect failures, and fix bugs locally with RCA.
          </p>
        </div>
        <Link
          to="/runs/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
        >
          <PlayCircle className="h-4 w-4" />
          New Analysis Run
        </Link>
      </div>

      {/* Compact KPI Strip */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}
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
              Total Runs{' '}
              {totalReverifies > 0
                ? `(${totalReverifies} ${totalReverifies === 1 ? 'fix' : 'fixes'})`
                : ''}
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
            <div className="text-[11px] font-medium text-slate-500">Open Failed Bugs</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : openBugsCount}
            </div>
          </div>
          {openBugsCount > 0 ? (
            <Bug className="h-5 w-5 text-rose-600/80 shrink-0" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-600/80 shrink-0" />
          )}
        </div>
      </div>

      {/* Runs (75%) + Saved Projects (25%) */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4 items-start">
        <div className="xl:col-span-3 rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Analysis Runs</h2>
            <Link to="/runs" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              View all history →
            </Link>
          </div>
          {runs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No runs yet.{' '}
              <Link to="/runs/new" className="text-indigo-600 font-medium hover:underline">
                Start your first Jira analysis
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {runs.slice(0, 8).map((run) => {
                const rollup = run.fixRollup;
                const reverifyCount = rollup?.totalReverifies ?? 0;
                const openFailed = rollup?.openFailedCases ?? run.failedCount;
                const allFailedFixed = run.failedCount > 0 && openFailed === 0;
                const finished = ['COMPLETED', 'REPORT_READY', 'RCA_PENDING'].includes(run.status);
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
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                        <span className="font-mono text-slate-400">#{run.id}</span>
                        <span>·</span>
                        <span>{run.projectName}</span>
                        <span>·</span>
                        <span>{formattedTime}</span>
                        {run.triggeredByName && (
                          <>
                            <span>·</span>
                            <span>{run.triggeredByName}</span>
                          </>
                        )}
                        {run.totalCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              <span className="text-emerald-700">{run.passedCount} passed</span>
                              {run.failedCount > 0 && (
                                <span
                                  className={
                                    allFailedFixed
                                      ? 'text-emerald-700 font-medium'
                                      : 'text-rose-600 font-medium'
                                  }
                                >
                                  , {run.failedCount} {allFailedFixed ? 'fixed' : 'failed'}
                                </span>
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
                      {progress.tone !== 'none' && (reverifyCount > 0 || run.failedCount > 0) && (
                        <Link
                          to={`/runs/${run.id}${reverifyCount > 0 ? '?tab=REVERIFY' : ''}`}
                          className={`h-7 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            progress.tone === 'ready'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : progress.tone === 'partial'
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              progress.tone === 'ready'
                                ? 'text-emerald-600'
                                : progress.tone === 'partial'
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                            }`}
                          />
                          {progress.label}
                        </Link>
                      )}
                      {finished && (reverifyCount > 0 || run.failedCount > 0) && (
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
              <div key={p.id} className="p-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 leading-snug">{p.name}</span>
                  <JiraModeBadge mode={p.jiraMode} />
                </div>
                <div className="text-[11px] font-mono text-slate-500 truncate">{p.localRepoPath}</div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-500 truncate">{p.appBaseUrl}</span>
                  <Link
                    to={`/runs/new?projectId=${p.id}`}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 shrink-0"
                  >
                    Run →
                  </Link>
                </div>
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
