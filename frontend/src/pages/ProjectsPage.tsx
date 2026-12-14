import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FolderGit2, Plus, PlugZap, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import type { JiraConnectionResult, JiraMode, ProjectRecord } from '../types/api';
import { JiraModeBadge } from '../components/Badge';

export function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [jiraMode, setJiraMode] = useState<JiraMode>('MOCK');
  const [jiraBaseUrl, setJiraBaseUrl] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [jiraApiToken, setJiraApiToken] = useState('');
  const [localRepoPath, setLocalRepoPath] = useState('');
  const [appBaseUrl, setAppBaseUrl] = useState('http://localhost:5173');

  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<JiraConnectionResult | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProjects = () => api.listProjects().then(setProjects);

  useEffect(() => {
    loadProjects();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setJiraMode('MOCK');
    setJiraBaseUrl('');
    setJiraEmail('');
    setJiraApiToken('');
    setLocalRepoPath('');
    setAppBaseUrl('http://localhost:5173');
    setError(null);
    setTestResult(null);
  };

  const openEdit = (p: ProjectRecord) => {
    setEditingId(p.id);
    setName(p.name);
    setJiraMode(p.jiraMode);
    setJiraBaseUrl(p.jiraBaseUrl ?? '');
    setJiraEmail(p.jiraEmail ?? '');
    setJiraApiToken('');
    setLocalRepoPath(p.localRepoPath);
    setAppBaseUrl(p.appBaseUrl);
    setError(null);
    setTestResult(null);
    setShowForm(true);
  };

  const handleTestConnection = async () => {
    setTestResult(null);
    setError(null);
    try {
      const res = await api.testRawJira({ jiraMode, jiraBaseUrl, jiraEmail, jiraApiToken });
      setTestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name,
        jiraMode,
        jiraBaseUrl: jiraMode === 'LIVE' ? jiraBaseUrl : undefined,
        jiraEmail: jiraMode === 'LIVE' ? jiraEmail : undefined,
        jiraApiToken: jiraMode === 'LIVE' && jiraApiToken ? jiraApiToken : undefined,
        localRepoPath,
        appBaseUrl,
      };
      if (editingId) {
        await api.updateProject(editingId, payload);
      } else {
        await api.createProject(payload);
      }
      await loadProjects();
      setShowForm(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Projects &amp; Jira Setup</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure Jira connections (Mock or Live), mandatory local source code folders, and target app URLs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'New Project'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl bg-white border border-slate-200 p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              {editingId ? 'Edit Project Configuration' : 'Configure New Project'}
            </h2>
            <span className="text-xs text-slate-500">Zero Git credentials required</span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {testResult && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-sm flex items-center gap-2 ${
                testResult.connected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {testResult.connected ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
              <span>{testResult.message}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Project Name
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Checkout Service"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Jira Mode
              </label>
              <select
                value={jiraMode}
                onChange={(e) => setJiraMode(e.target.value as JiraMode)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              >
                <option value="MOCK">MOCK — Use Built-in &amp; Custom Mock Tickets (No Jira Needed)</option>
                <option value="LIVE">LIVE — Connect to Real Jira Cloud REST API</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Local Source Code Folder Path (Mandatory)
              </label>
              <input
                required
                value={localRepoPath}
                onChange={(e) => setLocalRepoPath(e.target.value)}
                placeholder="E:\projects\my-app"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                Target App URL (for Playwright)
              </label>
              <input
                required
                value={appBaseUrl}
                onChange={(e) => setAppBaseUrl(e.target.value)}
                placeholder="http://localhost:3000"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
            </div>
          </div>

          {jiraMode === 'LIVE' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Jira Base URL
                </label>
                <input
                  required
                  value={jiraBaseUrl}
                  onChange={(e) => setJiraBaseUrl(e.target.value)}
                  placeholder="https://company.atlassian.net"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Jira Email
                </label>
                <input
                  type="email"
                  required
                  value={jiraEmail}
                  onChange={(e) => setJiraEmail(e.target.value)}
                  placeholder="qa-bot@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Jira API Token {editingId ? '(Leave blank to keep existing)' : ''}
                </label>
                <input
                  type="password"
                  required={!editingId}
                  value={jiraApiToken}
                  onChange={(e) => setJiraApiToken(e.target.value)}
                  placeholder="Encrypted via AES-GCM"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <PlugZap className="h-4 w-4 text-indigo-600" />
              Test Jira Connection
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Update Project' : 'Save Project'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((project) => (
          <div key={project.id} className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  <FolderGit2 className="h-4 w-4 text-slate-700" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{project.name}</h3>
                  <div className="text-xs text-slate-500 truncate">{project.appBaseUrl}</div>
                </div>
              </div>
              <JiraModeBadge mode={project.jiraMode} />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs font-mono text-slate-700 truncate">
              {project.localRepoPath}
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-slate-500">
                {project.jiraMode === 'LIVE'
                  ? `${project.jiraEmail} · ${project.hasJiraToken ? 'Token encrypted' : 'No token'}`
                  : 'Mock Jira ready (DEMO-101..103 or custom)'}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(project)}
                  className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Edit
                </button>
                <Link
                  to={`/runs/new?projectId=${project.id}`}
                  className="font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Run →
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
