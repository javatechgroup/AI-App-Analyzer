import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Play, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import type { ProjectRecord } from '../types/api';

const SAMPLE_TICKETS = ['DEMO-101', 'DEMO-102', 'DEMO-103'];

export function NewRunPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [projectId, setProjectId] = useState<number | ''>('');
  const [jiraId, setJiraId] = useState('DEMO-101');
  const [localRepoPathOverride, setLocalRepoPathOverride] = useState('');
  const [customJiraTitle, setCustomJiraTitle] = useState('');
  const [customJiraDescription, setCustomJiraDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const requestedId = Number(searchParams.get('projectId'));
    api.listProjects().then((list) => {
      setProjects(list);
      if (list.length > 0) {
        const picked = list.find((p) => p.id === requestedId) || list[0];
        setProjectId(picked.id);
        setLocalRepoPathOverride(picked.localRepoPath);
      }
    }).catch((err) => {
      setError(err instanceof Error ? err.message : 'Unable to load projects');
    }).finally(() => {
      setProjectsLoaded(true);
    });
  }, [searchParams]);

  const selectedProject = projects.find((p) => p.id === projectId);

  const handleProjectChange = (newId: number) => {
    setProjectId(newId);
    const proj = projects.find((p) => p.id === newId);
    if (proj) {
      setLocalRepoPathOverride(proj.localRepoPath);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!projectId) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.startRun({
        projectId: Number(projectId),
        jiraId,
        localRepoPathOverride: localRepoPathOverride.trim() || undefined,
        customJiraTitle: customJiraTitle.trim() || undefined,
        customJiraDescription: customJiraDescription.trim() || undefined,
      });
      navigate(`/runs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start run');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Start New Analysis Run</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Select a configured project, confirm the local codebase folder, and enter the Jira Ticket ID.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-6 space-y-5 shadow-xs">
        {projectsLoaded && projects.length === 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 flex items-center justify-between gap-3">
            <span>No projects configured yet. Configure a project folder &amp; Jira mode first.</span>
            <Link to="/projects" className="font-semibold text-indigo-700 hover:underline shrink-0">
              Create Project →
            </Link>
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Project
            </label>
            <select
              required
              value={projectId}
              onChange={(e) => handleProjectChange(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.jiraMode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Jira Ticket ID
            </label>
            <input
              required
              value={jiraId}
              onChange={(e) => setJiraId(e.target.value)}
              placeholder="PROJ-142"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono uppercase focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
            />
            {selectedProject?.jiraMode === 'MOCK' && (
              <div className="flex items-center gap-1.5 mt-2">
                <span className="text-[11px] text-slate-500">Quick sample:</span>
                {SAMPLE_TICKETS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setJiraId(id)}
                    className="rounded border border-slate-200 bg-slate-50 hover:bg-indigo-50 px-2 py-0.5 text-[11px] font-mono text-slate-700 cursor-pointer"
                  >
                    {id}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
            Local Source Code Folder Path
          </label>
          <input
            required
            value={localRepoPathOverride}
            onChange={(e) => setLocalRepoPathOverride(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
          />
          <p className="text-xs text-slate-500 mt-1">
            Pre-filled from project settings. Agents read this folder for code-grounded tests &amp; RCA without touching Git.
          </p>
        </div>

        <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800">
            <Sparkles className="h-4 w-4" />
            {selectedProject?.jiraMode === 'MOCK'
              ? 'Optional Custom Mock Ticket Override (Since Jira Mode is MOCK)'
              : 'Additional Acceptance Criteria / Context (Optional — helpful if Jira ticket is empty)'}
          </div>
          {selectedProject?.jiraMode === 'MOCK' && (
            <input
              value={customJiraTitle}
              onChange={(e) => setCustomJiraTitle(e.target.value)}
              placeholder="Optional custom story title (leave blank to use built-in mock ticket)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          )}
          <textarea
            rows={3}
            value={customJiraDescription}
            onChange={(e) => setCustomJiraDescription(e.target.value)}
            placeholder="Paste extra acceptance criteria, API rules, or Slack/design notes..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={submitting || !projectId}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Play className="h-4 w-4" />
            {submitting ? 'Initiating...' : 'Initiate Analysis'}
          </button>
        </div>
      </form>
    </div>
  );
}
