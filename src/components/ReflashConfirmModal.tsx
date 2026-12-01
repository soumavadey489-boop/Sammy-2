import React, {useState} from 'react';
import {AlertTriangle, ShieldCheck, X} from 'lucide-react';
import {REFLASH_CONSEQUENCES} from '../services/recoveryEngine';
import type {ChecksumVerificationResult, DeviceProfile, FirmwarePackage} from '../types/nokia';

interface ReflashConfirmModalProps {
  open: boolean;
  device: DeviceProfile;
  firmware: FirmwarePackage | null;
  checksumResult: ChecksumVerificationResult | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ReflashConfirmModal: React.FC<ReflashConfirmModalProps> = ({
  open,
  device,
  firmware,
  checksumResult,
  onCancel,
  onConfirm,
}) => {
  const [acknowledged, setAcknowledged] = useState(false);

  if (!open) return null;

  const handleClose = () => {
    setAcknowledged(false);
    onCancel();
  };

  const handleProceed = () => {
    if (!acknowledged) return;
    setAcknowledged(false);
    onConfirm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reflash-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white sm:rounded-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="reflash-modal-title" className="text-lg font-semibold text-slate-900">
                Confirm Firmware Reflash Consequences
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {device.modelName} ({device.typeDesignator}) · {device.platform} · Battery{' '}
                <span className="font-mono tabular-nums">{device.batteryPercent}%</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cancel reflash"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-700">
            Before writing verified firmware to this handset, review and acknowledge each permanent consequence below.
            You may cancel now with zero changes made to the phone.
          </p>

          <ol className="space-y-3 border-y border-slate-200 py-4 text-sm text-slate-800">
            {REFLASH_CONSEQUENCES.map((item, idx) => (
              <li key={idx} className="flex gap-3 leading-relaxed">
                <span className="font-mono text-xs font-semibold text-rose-700 tabular-nums pt-0.5">
                  0{idx + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>

          {checksumResult && checksumResult.verified && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
              <div className="flex items-center gap-2 font-medium text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Verified Firmware Package: {checksumResult.fileName || firmware?.fileName}</span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-emerald-900/90 break-all tabular-nums">
                SHA-256: {checksumResult.computedSha256}
              </p>
            </div>
          )}

          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#124191]"
            />
            <span className="leading-snug">
              I confirm that I own or have written authorization to service this Nokia device, my pre-recovery
              snapshot is saved, and I accept the risks listed above.
            </span>
          </label>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
          >
            Cancel Reflash
          </button>
          <button
            type="button"
            disabled={!acknowledged}
            onClick={handleProceed}
            className="min-h-[44px] rounded-lg bg-rose-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap"
          >
            I understand the risks, proceed with reflash
          </button>
        </div>
      </div>
    </div>
  );
};
