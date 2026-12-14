import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronRight, History, Loader2, RotateCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import type { ProjectRecord, RunStatus, RunSummaryRecord } from '../types/api';
import { RunStatusBadge, getFixProgressMeta } from '../components/Badge';
import { AttemptsTable } from '../components/AttemptsTable';
import { ReverifyTable } from '../components/ReverifyTable';

export function RunsHistoryPage() {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<RunSummaryRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectId, setProjectId] = useState<string>('');
  const [jiraId, setJiraId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<RunStatus | ''>('');
  const [expandedDrawer, setExpandedDrawer] = useState<Record<number, 'FIXES' | 'ATTEMPTS' | null>>({});
  const [rerunningId, setRerunningId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => {});
  }, []);

  const loadRuns = () => {
    setLoading(true);
    setError(null);
    api
      .listRuns({
        projectId: projectId ? Number(projectId) : undefined,
        jiraId: jiraId.trim() || undefined,
        status: statusFilter || undefined,
      })
      .then(setRuns)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load execution history'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRuns();
  }, [projectId, jiraId, statusFilter]);

  const toggleDrawer = (runId: number, mode: 'FIXES' | 'ATTEMPTS') => {
    setExpandedDrawer((prev) => ({
      ...prev,
      [runId]: prev[runId] === mode ? null : mode,
    }));
  };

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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Execution History</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Search past Jira runs, review re-verification fixes, and trigger regression re-runs.
        </p>
      </div>

      {/* Filters */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}
      <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-wrap items-center gap-2.5 shadow-2xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={jiraId}
            onChange={(e) => setJiraId(e.target.value)}
            placeholder="Filter by Jira ID (e.g. DEMO-101)..."
            className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm font-mono focus:border-indigo-600 focus:outline-none"
          />
        </div>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as RunStatus | '')}
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="RCA_PENDING">RCA PENDING</option>
          <option value="REPORT_READY">REPORT READY</option>
          <option value="FAILED">FAILED</option>
        </select>
      </div>

      {/* Run List */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-200/80">
        {runs.map((run) => {
          const rollup = run.fixRollup;
          const reverifyCount = rollup?.totalReverifies ?? 0;
          const openFailed = rollup?.openFailedCases ?? run.failedCount;
          const allFailedFixed = run.failedCount > 0 && openFailed === 0;
          const progress = getFixProgressMeta(run.status, run.failedCount, run.totalCount, rollup);
          const drawerMode = expandedDrawer[run.id] ?? null;
          const showRerun =
            ['COMPLETED', 'REPORT_READY', 'RCA_PENDING'].includes(run.status) &&
            (reverifyCount > 0 || run.failedCount > 0);
          const formattedTime = new Date(run.startedAt).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          });

          return (
            <div key={run.id}>
              <div className="px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 hover:bg-slate-50/60 transition-colors">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      to={`/runs/${run.id}`}
                      className="font-mono text-xs font-semibold text-indigo-700 hover:underline shrink-0"
                    >
                      {run.jiraId}
                    </Link>
                    <span className="text-slate-300">/</span>
                    <Link
                      to={`/runs/${run.id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate"
                    >
                      {run.jiraTitle || 'Untitled Story'}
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

                <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                  <RunStatusBadge status={run.status} />

                  {run.attemptCount > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleDrawer(run.id, 'ATTEMPTS')}
                      className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        drawerMode === 'ATTEMPTS'
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <History className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{run.attemptCount} runs</span>
                      {drawerMode === 'ATTEMPTS' ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                  )}

                  {progress.tone !== 'none' && (reverifyCount > 0 || run.failedCount > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        reverifyCount > 0
                          ? toggleDrawer(run.id, 'FIXES')
                          : navigate(`/runs/${run.id}`)
                      }
                      className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        drawerMode === 'FIXES'
                          ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                          : progress.tone === 'ready'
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
                      <span>{progress.label}</span>
                      {reverifyCount > 0 &&
                        (drawerMode === 'FIXES' ? (
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        ))}
                    </button>
                  )}

                  {showRerun && (
                    <button
                      type="button"
                      disabled={rerunningId === run.id}
                      onClick={() => handleRerunFullSuite(run)}
                      className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
                    >
                      {rerunningId === run.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCw className="h-3.5 w-3.5" />
                      )}
                      Re-run
                    </button>
                  )}
                </div>
              </div>

              {drawerMode === 'FIXES' && (
                <div className="bg-slate-50/80 border-t border-slate-200/80 px-5 py-4">
                  <ReverifyTable parentRunId={run.id} pageSize={10} />
                </div>
              )}
              {drawerMode === 'ATTEMPTS' && (
                <div className="bg-slate-50/80 border-t border-slate-200/80 px-5 py-4">
                  <AttemptsTable runId={run.id} pageSize={10} />
                </div>
              )}
            </div>
          );
        })}

        {!loading && runs.length === 0 && (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            No matching execution runs found.
          </div>
        )}
        {loading && (
          <div className="px-5 py-10 text-center text-sm text-slate-400">Loading execution history...</div>
        )}
      </div>
    </div>
  );
}
