import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileCode2,
  FileText,
  GitCommitHorizontal,
  Image as ImageIcon,
  Minimize2,
  RotateCw,
  Search,
  SearchCheck,
  Video,
  XCircle,
} from 'lucide-react';
import type { ApprovalStatus, RcaPlanRecord, TestCaseRecord } from '../types/api';

function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const styles: Record<ApprovalStatus, string> = {
    PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    REJECTED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  };
  const label = status === 'APPROVED' ? 'FIX APPLIED' : status;
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}>
      {label}
    </span>
  );
}

export function RcaPlanCard({
  plan,
  linkedCase,
  expanded,
  inlineMode = false,
  busy,
  onToggleExpand,
  onApprovePlan,
  onRejectPlan,
  onOpenEvidence,
  onRequestCaseRca,
  onReverifyCase,
}: {
  plan: RcaPlanRecord;
  linkedCase?: TestCaseRecord;
  expanded: boolean;
  inlineMode?: boolean;
  busy: boolean;
  onToggleExpand: () => void;
  onApprovePlan: (planId: number) => void;
  onRejectPlan: (planId: number, reason: string) => void;
  onOpenEvidence: (tc: TestCaseRecord, kind: 'screenshot' | 'video' | 'log') => void;
  onRequestCaseRca?: (testCaseId: number) => void;
  onReverifyCase?: (testCaseId: number) => void;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        inlineMode
          ? 'border-indigo-200 bg-indigo-50/30 shadow-sm'
          : 'border-slate-200 bg-slate-50/50'
      }`}
    >
      <button
        type="button"
        onClick={onToggleExpand}
        className={`w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
          inlineMode
            ? 'bg-indigo-50/70 hover:bg-indigo-100/70'
            : 'hover:bg-slate-100/70'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
          )}
          <span className="font-mono text-xs font-semibold text-slate-700">
            {inlineMode ? `RCA Plan #${plan.id}` : `#${plan.id}`}
          </span>
          {!inlineMode && plan.testCaseCode && (
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
              {plan.testCaseCode}
              {plan.testCategory ? ` · ${plan.testCategory}` : ''}
            </span>
          )}
          <ApprovalBadge status={plan.approvalStatus} />
          {linkedCase?.reverifyStatus === 'PASSED' && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              Verified Fixed
            </span>
          )}
          {linkedCase?.reverifyStatus === 'FAILED' && (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
              <XCircle className="h-3 w-3 text-rose-600" />
              Re-verify Failed
            </span>
          )}
          {!expanded && (
            <span className="text-xs text-slate-600 truncate max-w-md">{plan.rootCauseSummary}</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700">
            {expanded ? (
              <>
                <Minimize2 className="h-3 w-3 text-slate-500" />
                Minimize
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3 text-slate-500" />
                Expand
              </>
            )}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-200/80 space-y-3 bg-white">
          <p className="text-sm text-slate-800 leading-relaxed">{plan.rootCauseSummary}</p>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <FileCode2 className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold text-slate-600">Affected Files:</span>
            {plan.affectedFiles.map((f) => (
              <span key={f} className="font-mono bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-700">
                {f}
              </span>
            ))}
          </div>

          {linkedCase && (linkedCase.videoPath || linkedCase.screenshotPath || linkedCase.logPath) && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-600 mr-1">Failure Evidence:</span>
              {linkedCase.videoPath && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(linkedCase, 'video')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100 cursor-pointer"
                >
                  <Video className="h-3.5 w-3.5" />
                  Watch Video
                </button>
              )}
              {linkedCase.screenshotPath && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(linkedCase, 'screenshot')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Screenshot
                </button>
              )}
              {linkedCase.logPath && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(linkedCase, 'log')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600" />
                  {linkedCase.category === 'BACKEND' ? 'HTTP Trace' : 'Execution Log'}
                </button>
              )}
            </div>
          )}

          <pre className="rounded-lg bg-slate-950 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
            {plan.proposedDiff.split('\n').map((line, i) => {
              const cls = line.startsWith('+')
                ? 'text-emerald-400'
                : line.startsWith('-')
                  ? 'text-rose-400'
                  : 'text-slate-300';
              return (
                <div key={i} className={cls}>
                  {line}
                </div>
              );
            })}
          </pre>

          {plan.approvalStatus === 'PENDING' ? (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <GitCommitHorizontal className="h-3.5 w-3.5" />
                Patches local workspace only — commit to Git manually after verifying.
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onApprovePlan(plan.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Apply Fix &amp; Re-verify
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject
                </button>
                {linkedCase && onRequestCaseRca && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestCaseRca(linkedCase.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <SearchCheck className="h-3.5 w-3.5" />
                    Regenerate RCA
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleExpand}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  Minimize
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div>
                  {plan.approvalStatus === 'APPROVED' ? 'Fix applied' : 'Rejected'}
                  {plan.approvedByName ? ` by ${plan.approvedByName}` : ''}
                  {plan.rejectionReason ? ` — "${plan.rejectionReason}"` : ''}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {linkedCase && onRequestCaseRca && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRequestCaseRca(linkedCase.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      <SearchCheck className="h-3 w-3" />
                      Regenerate RCA
                    </button>
                  )}
                  {linkedCase && onReverifyCase && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onReverifyCase(linkedCase.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      <RotateCw className="h-3 w-3" />
                      Re-verify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggleExpand}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                    Minimize
                  </button>
                </div>
              </div>
            </div>
          )}

          {rejectOpen && (
            <div className="flex gap-2 pt-1">
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this fix..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={!rejectReason.trim() || busy}
                onClick={() => {
                  onRejectPlan(plan.id, rejectReason);
                  setRejectOpen(false);
                  setRejectReason('');
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RcaPanel({
  rcaPlans,
  testCases,
  canRequestRca,
  busy,
  onRequestRca,
  onApprovePlan,
  onRejectPlan,
  onOpenEvidence,
  onRequestCaseRca,
  onReverifyCase,
}: {
  rcaPlans: RcaPlanRecord[];
  testCases: TestCaseRecord[];
  canRequestRca: boolean;
  busy: boolean;
  onRequestRca: (extraGuidance: string) => void;
  onApprovePlan: (planId: number) => void;
  onRejectPlan: (planId: number, reason: string) => void;
  onOpenEvidence: (tc: TestCaseRecord, kind: 'screenshot' | 'video' | 'log') => void;
  onRequestCaseRca?: (testCaseId: number) => void;
  onReverifyCase?: (testCaseId: number) => void;
}) {
  const [guidance, setGuidance] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | 'ALL'>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const autoExpandedSingleIdRef = useRef<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(20);

  // Deduplicate defensively so each testCaseCode shows at most 1 active card (newest first)
  const uniquePlans: RcaPlanRecord[] = [];
  const seenCodes = new Set<string>();
  for (const plan of rcaPlans) {
    const key = plan.testCaseCode ? plan.testCaseCode.trim().toUpperCase() : `RUN_${plan.id}`;
    if (!seenCodes.has(key)) {
      seenCodes.add(key);
      uniquePlans.push(plan);
    }
  }

  useEffect(() => {
    if (uniquePlans.length === 1 && autoExpandedSingleIdRef.current !== uniquePlans[0].id) {
      autoExpandedSingleIdRef.current = uniquePlans[0].id;
      setExpandedIds(new Set([uniquePlans[0].id]));
    }
  }, [uniquePlans]);

  const q = search.trim().toLowerCase();
  const filteredPlans = uniquePlans.filter((plan) => {
    if (statusFilter !== 'ALL' && plan.approvalStatus !== statusFilter) return false;
    if (!q) return true;
    return (
      (plan.testCaseCode ?? '').toLowerCase().includes(q) ||
      plan.rootCauseSummary.toLowerCase().includes(q) ||
      plan.affectedFiles.some((f) => f.toLowerCase().includes(q))
    );
  });

  const shownPlans = filteredPlans.slice(0, visibleLimit);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="rounded-b-xl bg-white border border-t-0 border-slate-200 p-5 space-y-4">
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <SearchCheck className="h-4 w-4 text-indigo-600" />
          Root Cause Analysis (RCA) &amp; Local Fix Plans
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Inspect the root cause and diff for each failed test, then apply the fix locally and re-verify.
        </p>
      </div>

      {canRequestRca && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={guidance}
            onChange={(e) => setGuidance(e.target.value)}
            placeholder="Optional RCA hint (e.g., check DTO validation or inline form alert)..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onRequestRca(guidance);
              setGuidance('');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <SearchCheck className="h-3.5 w-3.5" />
            {uniquePlans.length > 0 ? 'Re-generate RCA' : 'Generate RCA & Fix Plans'}
          </button>
        </div>
      )}

      {uniquePlans.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleLimit(20);
              }}
              placeholder="Filter bugs by code (TC-) or file..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-2.5 py-1 text-xs focus:border-indigo-600 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ApprovalStatus | 'ALL')}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="ALL">All Status</option>
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">FIX APPLIED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <span className="text-[11px] font-mono text-slate-500 px-1">
            {filteredPlans.length} of {uniquePlans.length}
          </span>
          <button
            type="button"
            onClick={() => {
              const allShownExpanded = shownPlans.every((p) => expandedIds.has(p.id));
              if (allShownExpanded) {
                setExpandedIds(new Set());
              } else {
                setExpandedIds(new Set(shownPlans.map((p) => p.id)));
              }
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {shownPlans.length > 0 && shownPlans.every((p) => expandedIds.has(p.id))
              ? 'Minimize All'
              : 'Expand All'}
          </button>
        </div>
      )}

      {uniquePlans.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
          No RCA generated for this run yet. Click <strong>Generate RCA &amp; Fix Plans</strong> after execution completes.
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
          No bug plans match your current search/filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {shownPlans.map((plan) => {
            const linkedCase = testCases.find(
              (tc) =>
                tc.id === plan.testCaseId ||
                (plan.testCaseCode != null && tc.code.toUpperCase() === plan.testCaseCode.toUpperCase())
            );
            return (
              <RcaPlanCard
                key={plan.id}
                plan={plan}
                linkedCase={linkedCase}
                expanded={expandedIds.has(plan.id)}
                busy={busy}
                onToggleExpand={() => toggleExpand(plan.id)}
                onApprovePlan={onApprovePlan}
                onRejectPlan={onRejectPlan}
                onOpenEvidence={onOpenEvidence}
                onRequestCaseRca={onRequestCaseRca}
                onReverifyCase={onReverifyCase}
              />
            );
          })}

          {filteredPlans.length > visibleLimit && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 20)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Show {Math.min(20, filteredPlans.length - visibleLimit)} more ({filteredPlans.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
