import React, {useMemo, useState} from 'react';
import {Download, Trash2, X} from 'lucide-react';
import type {LogEntry} from '../types/nokia';

interface AdvancedLogsDrawerProps {
  open: boolean;
  logs: LogEntry[];
  onClose: () => void;
  onClear: () => void;
}

type FilterMode = 'all' | 'protocol' | 'issues';

export const AdvancedLogsDrawer: React.FC<AdvancedLogsDrawerProps> = ({
  open,
  logs,
  onClose,
  onClear,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const filteredLogs = useMemo(() => {
    if (filter === 'protocol') {
      return logs.filter((entry) => entry.level === 'protocol' || Boolean(entry.rawFrame));
    }
    if (filter === 'issues') {
      return logs.filter((entry) => entry.level === 'warn' || entry.level === 'error');
    }
    return logs;
  }, [logs, filter]);

  if (!open) return null;

  const handleExportLogs = () => {
    const lines = logs.map((l) => {
      const base = `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.category}] ${l.message}`;
      return l.rawFrame ? `${base}\n  RAW: ${l.rawFrame.replace(/\n/g, '\n  RAW: ')}` : base;
    });
    const blob = new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nordicservice-diagnostics-${Date.now()}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const levelTone = (level: LogEntry['level']): string => {
    switch (level) {
      case 'error':
        return 'text-rose-700';
      case 'warn':
        return 'text-amber-700';
      case 'protocol':
        return 'text-[#124191]';
      default:
        return 'text-slate-600';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="advanced-logs-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="advanced-logs-title" className="text-base font-semibold text-slate-900">
              Advanced Technical Logs
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Raw USB descriptors, F-Bus/AT frames, and SHA-256 verification traces
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close advanced logs"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                ['all', `All (${logs.length})`],
                ['protocol', 'Protocol Frames'],
                ['issues', 'Warnings & Errors'],
              ] as Array<[FilterMode, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportLogs}
              disabled={logs.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export
            </button>
            <button
              type="button"
              onClick={onClear}
              disabled={logs.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No log entries match this filter yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80">
              {filteredLogs.map((entry) => (
                <li key={entry.id} className="py-3 first:pt-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-500">
                    <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold uppercase ${levelTone(entry.level)}`}>
                      {entry.level}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.category}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{entry.message}</p>
                  {entry.rawFrame && (
                    <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-700">
                      {entry.rawFrame}
                    </pre>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
