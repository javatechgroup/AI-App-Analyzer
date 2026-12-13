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
  Search,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
  Video,
  XCircle,
} from 'lucide-react';
import type { ApprovalStatus, Department, RcaPlanRecord, Role, TestCaseRecord, UserRecord } from '../types/api';

function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const styles: Record<ApprovalStatus, string> = {
    PENDING: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    REJECTED: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}>
      {status}
    </span>
  );
}

function DeptBadge({ dept }: { dept: Department | null }) {
  if (!dept) return null;
  const styles: Record<Department, string> = {
    UI: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    DEV: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    SECURITY: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    QA: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    ALL: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${styles[dept]}`}>
      Team: {dept}
    </span>
  );
}

export function RcaPlanCard({
  plan,
  linkedCase,
  expanded,
  inlineMode = false,
  currentUserId,
  userRole,
  assignableUsers,
  busy,
  onToggleExpand,
  onApprovePlan,
  onRejectPlan,
  onAssignPlan,
  onOpenEvidence,
}: {
  plan: RcaPlanRecord;
  linkedCase?: TestCaseRecord;
  expanded: boolean;
  inlineMode?: boolean;
  currentUserId: number;
  userRole: Role;
  assignableUsers: UserRecord[];
  busy: boolean;
  onToggleExpand: () => void;
  onApprovePlan: (planId: number) => void;
  onRejectPlan: (planId: number, reason: string) => void;
  onAssignPlan: (planId: number, assignedToUserId: number | null, assignedDepartment?: Department | null) => void;
  onOpenEvidence: (tc: TestCaseRecord, kind: 'screenshot' | 'video' | 'log') => void;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [draftAssignee, setDraftAssignee] = useState<string>(
    plan.assignedToUserId ? String(plan.assignedToUserId) : ''
  );

  useEffect(() => {
    setDraftAssignee(plan.assignedToUserId ? String(plan.assignedToUserId) : '');
  }, [plan.assignedToUserId]);

  const isEngineer =
    userRole === 'UI_DEVELOPER' || userRole === 'BACKEND_DEVELOPER' || userRole === 'SECURITY_ENGINEER';
  const canReject = isEngineer || userRole === 'MANAGER';
  const canAssign = userRole !== 'ADMIN';
  const nonAdminUsers = assignableUsers.filter((u) => u.role !== 'ADMIN');
  const assignedToSomeoneElse =
    plan.assignedToUserId !== null && plan.assignedToUserId !== currentUserId;
  const sortedUsers = [...nonAdminUsers].sort((a, b) => {
    const aMatch = plan.assignedDepartment && a.department === plan.assignedDepartment ? 0 : 1;
    const bMatch = plan.assignedDepartment && b.department === plan.assignedDepartment ? 0 : 1;
    return aMatch - bMatch;
  });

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
          <DeptBadge dept={plan.assignedDepartment} />
          <ApprovalBadge status={plan.approvalStatus} />
          {!expanded && (
            <span className="text-xs text-slate-600 truncate max-w-md">{plan.rootCauseSummary}</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 shrink-0">
          {plan.assignedToName ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 font-medium text-slate-700">
              <UserCheck className="h-3 w-3 text-indigo-600" />
              {plan.assignedToName}
            </span>
          ) : (
            <span className="text-amber-700 font-medium">Unassigned</span>
          )}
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
          {canAssign && plan.approvalStatus === 'PENDING' && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50/70 border border-slate-200/80 px-3 py-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                <UserPlus className="h-3.5 w-3.5 text-indigo-600" />
                Assign Bug:
              </span>
              <select
                value={draftAssignee}
                onChange={(e) => setDraftAssignee(e.target.value)}
                className="flex-1 min-w-[200px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                <option value="">Unassigned ({plan.assignedDepartment || 'Team'} Queue)</option>
                {sortedUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role.replace(/_/g, ' ')} · {u.department})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const uid = draftAssignee ? Number(draftAssignee) : null;
                  const picked = nonAdminUsers.find((u) => u.id === uid);
                  onAssignPlan(plan.id, uid, picked ? picked.department : plan.assignedDepartment);
                }}
                className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                Assign Bug
              </button>
            </div>
          )}

          <p className="text-sm text-slate-800 leading-relaxed">{plan.rootCauseSummary}</p>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <FileCode2 className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold text-slate-600">Affected Files:</span>
            {plan.affectedFiles.map((f) => (
              <span key={f} className="font-mono bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-700">
                {f}
              </span>
            ))}
            <span className="ml-auto text-[11px] text-slate-500">
              Requested by {plan.requestedByName}
            </span>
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

          {plan.approvalStatus === 'PENDING' && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <GitCommitHorizontal className="h-3.5 w-3.5" />
                Patches local folder only — Developer commits to Git manually after re-verification.
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {isEngineer && !assignedToSomeoneElse ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApprovePlan(plan.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Execute Local Fix
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {assignedToSomeoneElse && plan.assignedToName
                      ? `Assigned to ${plan.assignedToName}`
                      : 'Awaiting Engineer approval'}
                  </span>
                )}
                {canReject && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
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
          )}

          {rejectOpen && (
            <div className="flex gap-2 pt-1">
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting resolution plan..."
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

          {plan.approvalStatus !== 'PENDING' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
              <div>
                {plan.approvalStatus} by <span className="font-semibold">{plan.approvedByName}</span>
                {plan.rejectionReason ? ` — "${plan.rejectionReason}"` : ''}
              </div>
              <button
                type="button"
                onClick={onToggleExpand}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                Minimize
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RcaPanel({
  currentUserId,
  userRole,
  rcaPlans,
  testCases,
  assignableUsers,
  canRequestRca,
  busy,
  onRequestRca,
  onApprovePlan,
  onRejectPlan,
  onAssignPlan,
  onAutoAssign,
  onOpenEvidence,
}: {
  currentUserId: number;
  userRole: Role;
  rcaPlans: RcaPlanRecord[];
  testCases: TestCaseRecord[];
  assignableUsers: UserRecord[];
  canRequestRca: boolean;
  busy: boolean;
  onRequestRca: (extraGuidance: string) => void;
  onApprovePlan: (planId: number) => void;
  onRejectPlan: (planId: number, reason: string) => void;
  onAssignPlan: (planId: number, assignedToUserId: number | null, assignedDepartment?: Department | null) => void;
  onAutoAssign: () => void;
  onOpenEvidence: (tc: TestCaseRecord, kind: 'screenshot' | 'video' | 'log') => void;
}) {
  const [guidance, setGuidance] = useState('');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<Department | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | 'ALL'>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const autoExpandedSingleIdRef = useRef<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(20);

  useEffect(() => {
    // Auto-expand only the first time a single plan appears so user minimize clicks persist
    if (rcaPlans.length === 1 && autoExpandedSingleIdRef.current !== rcaPlans[0].id) {
      autoExpandedSingleIdRef.current = rcaPlans[0].id;
      setExpandedIds(new Set([rcaPlans[0].id]));
    }
  }, [rcaPlans]);

  const isEngineer =
    userRole === 'UI_DEVELOPER' || userRole === 'BACKEND_DEVELOPER' || userRole === 'SECURITY_ENGINEER';
  const hasUnassignedPending = rcaPlans.some((p) => p.approvalStatus === 'PENDING' && !p.assignedToUserId);

  const q = search.trim().toLowerCase();
  const filteredPlans = rcaPlans.filter((plan) => {
    if (deptFilter !== 'ALL' && plan.assignedDepartment !== deptFilter) return false;
    if (statusFilter !== 'ALL' && plan.approvalStatus !== statusFilter) return false;
    if (!q) return true;
    return (
      (plan.testCaseCode ?? '').toLowerCase().includes(q) ||
      (plan.assignedToName ?? '').toLowerCase().includes(q) ||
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <SearchCheck className="h-4 w-4 text-indigo-600" />
            Root Cause Analysis (RCA) &amp; Per-Bug Resolution Plans
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Each failed test gets its own RCA card so QA can assign Frontend, Backend, and Security bugs to different developers.
          </p>
        </div>
        {(userRole === 'QA_TESTER' || userRole === 'MANAGER') && hasUnassignedPending && (
          <button
            type="button"
            disabled={busy}
            onClick={onAutoAssign}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Route Bugs by Team
          </button>
        )}
      </div>

      {canRequestRca && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={guidance}
            onChange={(e) => setGuidance(e.target.value)}
            placeholder={
              isEngineer
                ? 'Add a technical hint to refine your assigned bug RCA...'
                : 'Optional RCA hint (e.g., check DTO validation or inline form alert)...'
            }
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
            {isEngineer
              ? 'Refine RCA with Hint'
              : rcaPlans.length > 0
                ? 'Re-generate RCA'
                : 'Generate RCA & Fix Plans'}
          </button>
        </div>
      )}

      {rcaPlans.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 p-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleLimit(20);
              }}
              placeholder="Filter bugs by code (TC-), file, or developer..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-2.5 py-1 text-xs focus:border-indigo-600 focus:outline-none"
            />
          </div>
          {!isEngineer && (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value as Department | 'ALL')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
            >
              <option value="ALL">All Teams</option>
              <option value="UI">UI</option>
              <option value="DEV">DEV</option>
              <option value="SECURITY">SECURITY</option>
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ApprovalStatus | 'ALL')}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs"
          >
            <option value="ALL">All Status</option>
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <span className="text-[11px] font-mono text-slate-500 px-1">
            {filteredPlans.length} of {rcaPlans.length}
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

      {rcaPlans.length === 0 ? (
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
                currentUserId={currentUserId}
                userRole={userRole}
                assignableUsers={assignableUsers}
                busy={busy}
                onToggleExpand={() => toggleExpand(plan.id)}
                onApprovePlan={onApprovePlan}
                onRejectPlan={onRejectPlan}
                onAssignPlan={onAssignPlan}
                onOpenEvidence={onOpenEvidence}
              />
            );
          })}

          {filteredPlans.length > visibleLimit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + 20)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Show 20 more ({filteredPlans.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
