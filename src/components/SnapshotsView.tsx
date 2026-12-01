import React from 'react';
import {Download, FileJson, Trash2} from 'lucide-react';
import {downloadSnapshotJson} from '../services/snapshotStore';
import type {DeviceSnapshot} from '../types/nokia';

interface SnapshotsViewProps {
  snapshots: DeviceSnapshot[];
  onDeleteSnapshot: (snapshotId: string) => void;
  onClearAll: () => void;
  onGoToWizard: () => void;
}

export const SnapshotsView: React.FC<SnapshotsViewProps> = ({
  snapshots,
  onDeleteSnapshot,
  onClearAll,
  onGoToWizard,
}) => {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Pre-Recovery Device Snapshots
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Every handset detected in Step 2 has its model, product code, platform, and firmware metadata saved
            locally in your browser before any servicing operation begins.
          </p>
        </div>
        {snapshots.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear All Snapshots
          </button>
        )}
      </div>

      {snapshots.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <FileJson className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No snapshots recorded yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Connect a live or simulated Nokia handset in the servicing wizard to automatically capture and store a
            pre-recovery metadata backup.
          </p>
          <button
            type="button"
            onClick={onGoToWizard}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#124191] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0d3170]"
          >
            Open Servicing Wizard
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {snapshots.map((snap) => (
            <article
              key={snap.snapshotId}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h2 className="text-base font-semibold text-slate-900">{snap.device.modelName}</h2>
                  <span className="font-mono text-xs text-[#124191] font-medium">
                    {snap.device.typeDesignator} · {snap.device.platform}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                  <span>Product Code: {snap.device.productCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>Firmware: {snap.device.firmwareVersion}</span>
                  <span aria-hidden="true">·</span>
                  <span>Battery: {snap.device.batteryPercent}%</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="font-mono">{snap.snapshotId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Captured {new Date(snap.capturedAt).toLocaleString()}</span>
                  <span aria-hidden="true">·</span>
                  <span>{snap.device.transportLabel}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadSnapshotJson(snap)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-[#124191]" aria-hidden="true" />
                  Download JSON
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSnapshot(snap.snapshotId)}
                  aria-label={`Delete snapshot ${snap.snapshotId}`}
                  className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
