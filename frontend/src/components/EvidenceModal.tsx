import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, Image as ImageIcon, Terminal, Video, X } from 'lucide-react';
import { getStoredToken } from '../lib/api';
import type { TestCaseRecord } from '../types/api';

type ArtifactKind = 'screenshot' | 'video' | 'log';

export function EvidenceModal({
  testCase,
  initialKind,
  onClose,
}: {
  testCase: TestCaseRecord;
  initialKind: ArtifactKind;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<ArtifactKind>(initialKind);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [logText, setLogText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'curl' | 'log' | null>(null);

  const activePath =
    kind === 'screenshot'
      ? testCase.screenshotPath
      : kind === 'video'
        ? testCase.videoPath
        : testCase.logPath;

  useEffect(() => {
    if (!activePath) {
      setMediaUrl(null);
      setLogText(null);
      return;
    }

    let objectUrl: string | null = null;
    const controller = new AbortController();
    const token = getStoredToken();

    setLoading(true);
    setError(null);
    setMediaUrl(null);
    setLogText(null);

    fetch(`/api/artifacts/${activePath}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed loading artifact (${res.status})`);
        if (kind === 'log') {
          setLogText(await res.text());
        } else {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          setMediaUrl(objectUrl);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Unable to load artifact');
        }
      })
      .finally(() => setLoading(false));

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activePath, kind]);

  const downloadTrace = async () => {
    if (!testCase.tracePath) return;
    const token = getStoredToken();
    const res = await fetch(`/api/artifacts/${testCase.tracePath}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${testCase.code}-trace.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold bg-slate-100 text-slate-800 px-2 py-0.5 rounded">
                {testCase.code}
              </span>
              <h3 className="text-sm font-semibold text-slate-900 truncate">{testCase.title}</h3>
            </div>
            {testCase.errorMessage && (
              <p className="text-xs text-rose-600 mt-1 truncate">{testCase.errorMessage}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {testCase.screenshotPath && (
              <button
                type="button"
                onClick={() => setKind('screenshot')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  kind === 'screenshot' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Screenshot
              </button>
            )}
            {testCase.videoPath && (
              <button
                type="button"
                onClick={() => setKind('video')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  kind === 'video' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Video Recording
              </button>
            )}
            {testCase.logPath && (
              <button
                type="button"
                onClick={() => setKind('log')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  kind === 'log' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                {testCase.category === 'BACKEND' ? 'HTTP Trace' : 'Execution Log'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {kind === 'log' && logText && (() => {
              const curlLine = logText.split('\n').filter((line) => line.startsWith('curl ')).pop();
              return (
                <>
                  {curlLine && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(curlLine);
                        setCopied('curl');
                        setTimeout(() => setCopied(null), 1500);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {copied === 'curl' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Terminal className="h-3.5 w-3.5" />}
                      {copied === 'curl' ? 'Copied cURL' : 'Copy cURL'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(logText);
                      setCopied('log');
                      setTimeout(() => setCopied(null), 1500);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {copied === 'log' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'log' ? 'Copied' : 'Copy Trace'}
                  </button>
                </>
              );
            })()}
            {testCase.tracePath && (
              <button
                type="button"
                onClick={downloadTrace}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Playwright Trace (.zip)
              </button>
            )}
          </div>
        </div>

        {/* Viewer Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-100/60 flex items-center justify-center">
          {loading && <div className="text-sm text-slate-500">Loading evidence...</div>}
          {error && <div className="text-sm text-rose-600">{error}</div>}
          {!loading && !error && kind === 'screenshot' && mediaUrl && (
            <img
              src={mediaUrl}
              alt={`${testCase.code} screenshot`}
              className="max-w-full rounded-lg border border-slate-300 shadow-sm bg-white"
            />
          )}
          {!loading && !error && kind === 'video' && mediaUrl && (
            <video
              src={mediaUrl}
              controls
              autoPlay
              className="w-full max-h-[65vh] rounded-lg border border-slate-300 bg-black shadow-sm"
            />
          )}
          {!loading && !error && kind === 'log' && logText !== null && (
            <pre className="w-full rounded-xl bg-slate-950 text-slate-100 p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
              {logText}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
