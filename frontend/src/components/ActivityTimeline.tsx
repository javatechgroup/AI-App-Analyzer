import { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, Sparkles } from 'lucide-react';
import type { RunEventRecord, RunStatus } from '../types/api';

const STAGE_LABELS: Record<string, string> = {
  FETCHING_JIRA: 'Jira Issue Fetched',
  QUEUED: 'Queued for Agent',
  MANAGER_DISPATCHED: 'AI Manager Started',
  SCANNING_CODEBASE: 'Codebase Scanned',
  TEST_CASES_READY: 'Test Cases Generated',
  EXECUTION_CONFIRMED: 'Execution Started',
  PARALLEL_EXECUTION: 'Running Suites in Parallel',
  REPORT_READY: 'Execution Report Ready',
  RCA_REQUESTED: 'RCA Analysis Requested',
  ANALYZING_FAILURES: 'Inspecting Failed Tests',
  RCA_READY: 'RCA & Fix Plan Ready',
  FIX_APPROVED: 'Local Fix Applied',
  FIX_REJECTED: 'Fix Plan Rejected',
  REVERIFY_TRIGGERED: 'Targeted Re-verify Started',
  REVERIFY_CREATED: 'Re-verify Run Created',
  AGENT_ERROR: 'Agent Error',
  EXECUTION_ERROR: 'Execution Error',
  RCA_ERROR: 'RCA Generation Error',
};

const MILESTONE_STAGES = new Set([
  'FETCHING_JIRA',
  'SCANNING_CODEBASE',
  'TEST_CASES_READY',
  'EXECUTION_CONFIRMED',
  'REPORT_READY',
  'RCA_REQUESTED',
  'RCA_READY',
  'FIX_APPROVED',
  'FIX_REJECTED',
  'REVERIFY_TRIGGERED',
]);

export function formatStageLabel(stage: string): string {
  if (STAGE_LABELS[stage]) return STAGE_LABELS[stage];
  if (stage.startsWith('TEST_')) {
    return `Test ${stage.slice(5).replace(/_/g, '-')}`;
  }
  return stage
    .toLowerCase()
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export function ActivityTimeline({
  events,
  runStatus,
}: {
  events: RunEventRecord[];
  runStatus: RunStatus;
}) {
  const [filter, setFilter] = useState<'KEY' | 'ALL' | 'ERRORS'>('KEY');

  const isRunActive = ['QUEUED', 'ANALYZING', 'RUNNING', 'FIXING'].includes(runStatus);
  const newestFirst = [...events].reverse();

  const isErrorEvent = (ev: RunEventRecord) =>
    ev.status === 'ERROR' || ev.status === 'FAILED' || ev.stage.endsWith('_ERROR');

  const visibleEvents = newestFirst.filter((ev, idx) => {
    if (filter === 'ERRORS') return isErrorEvent(ev);
    if (filter === 'KEY') {
      return idx === 0 || isErrorEvent(ev) || MILESTONE_STAGES.has(ev.stage);
    }
    return true;
  });

  const errorCount = newestFirst.filter(isErrorEvent).length;

  return (
    <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Execution Activity</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Milestone history, failures, and fix verifications in chronological order (newest first).
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
          <button
            type="button"
            onClick={() => setFilter('KEY')}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
              filter === 'KEY' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Key Milestones
          </button>
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
              filter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({events.length})
          </button>
          {errorCount > 0 && (
            <button
              type="button"
              onClick={() => setFilter('ERRORS')}
              className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                filter === 'ERRORS' ? 'bg-rose-600 text-white shadow-2xs' : 'text-rose-700 hover:bg-rose-50'
              }`}
            >
              Errors ({errorCount})
            </button>
          )}
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
          No matching activity events yet.
        </div>
      ) : (
        <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {visibleEvents.map((event, idx) => {
            const isNewest = idx === 0 && filter !== 'ERRORS';
            const hasError = isErrorEvent(event);
            const stillInProgress =
              !hasError &&
              isNewest &&
              isRunActive &&
              (event.status === 'IN_PROGRESS' || event.status === 'RUNNING' || event.status === 'PENDING');
            const isHighlight =
              event.stage === 'REPORT_READY' ||
              event.stage === 'RCA_READY' ||
              event.stage === 'FIX_APPROVED';

            return (
              <div key={event.id} className="relative">
                <span
                  className={`absolute -left-6 top-2.5 h-5 w-5 rounded-full flex items-center justify-center ring-4 ring-white ${
                    hasError
                      ? 'bg-rose-100 text-rose-600'
                      : stillInProgress
                        ? 'bg-indigo-100 text-indigo-600'
                        : isHighlight
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-emerald-600'
                  }`}
                >
                  {hasError ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : stillInProgress ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isHighlight ? (
                    <Sparkles className="h-3 w-3" />
                  ) : event.status === 'DONE' || event.status === 'PASSED' || !isNewest ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                  )}
                </span>

                <div
                  className={`rounded-lg border px-3.5 py-2.5 ${
                    hasError
                      ? 'border-rose-200 bg-rose-50/70'
                      : stillInProgress
                        ? 'border-indigo-200 bg-indigo-50/50'
                        : isHighlight
                          ? 'border-emerald-200/80 bg-emerald-50/40'
                          : 'border-slate-200/80 bg-slate-50/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        hasError
                          ? 'text-rose-900'
                          : stillInProgress
                            ? 'text-indigo-950'
                            : 'text-slate-900'
                      }`}
                    >
                      {formatStageLabel(event.stage)}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                      {new Date(event.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-0.5 leading-relaxed ${
                      hasError ? 'text-rose-800' : 'text-slate-600'
                    }`}
                  >
                    {event.message}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
