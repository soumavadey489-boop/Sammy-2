import React, {useRef, useState} from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Cable,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Plug,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Usb,
  Wrench,
} from 'lucide-react';
import {classifyNokiaPlatform} from '../services/platformClassifier';
import {
  evaluateReflashGate,
  MIN_BATTERY_FIRMWARE_REFLASH,
  type WizardSessionState,
} from '../services/recoveryEngine';
import {SIMULATION_PRESETS} from '../services/simulationPresets';
import {downloadSnapshotJson} from '../services/snapshotStore';
import type {HostEnvironment, WizardStep} from '../types/nokia';

interface WizardWorkbenchProps {
  state: WizardSessionState;
  hostEnv: HostEnvironment;
  isBusy: boolean;
  policyBlockedFeature: 'usb' | 'serial' | null;
  onSwitchToSimulation: () => void;
  onSelectPreset: (presetId: string) => void;
  onToggleAuthorization: (authorized: boolean) => void;
  onConnectSimulated: () => void;
  onConnectWebUSB: () => void;
  onConnectWebSerial: () => void;
  onProceedToDiagnose: () => void;
  onVerifyPackageChecksum: (useCleanMirror?: boolean) => void;
  onVerifyCustomFile: (file: File, expectedSha256: string) => void;
  onOpenReflashModal: () => void;
  onStartStandardRecovery: () => void;
  onSimulateChargeBattery: () => void;
  onSimulateReseatCable: () => void;
  onSimulateDisconnectNow: () => void;
  onOpenTroubleshooter: () => void;
  onOpenLogs: () => void;
  onResetSession: () => void;
}

const WIZARD_STEPS: Array<{step: WizardStep; title: string; shortLabel: string; caption: string}> = [
  {step: 1, title: '01. Connect', shortLabel: 'Connect', caption: 'Authorize & link handset'},
  {step: 2, title: '02. Detect', shortLabel: 'Detect', caption: 'Classify & save snapshot'},
  {step: 3, title: '03. Diagnose & Recover', shortLabel: 'Recover', caption: 'Safety checks & servicing'},
  {step: 4, title: '04. Complete', shortLabel: 'Complete', caption: 'Verify & export report'},
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const WizardWorkbench: React.FC<WizardWorkbenchProps> = ({
  state,
  hostEnv,
  isBusy,
  policyBlockedFeature,
  onSwitchToSimulation,
  onSelectPreset,
  onToggleAuthorization,
  onConnectSimulated,
  onConnectWebUSB,
  onConnectWebSerial,
  onProceedToDiagnose,
  onVerifyPackageChecksum,
  onVerifyCustomFile,
  onOpenReflashModal,
  onStartStandardRecovery,
  onSimulateChargeBattery,
  onSimulateReseatCable,
  onSimulateDisconnectNow,
  onOpenTroubleshooter,
  onOpenLogs,
  onResetSession,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [customExpectedHash, setCustomExpectedHash] = useState('');
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyStandaloneUrl = async () => {
    if (!hostEnv.standaloneUrl || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(hostEnv.standaloneUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  };

  const showIframePolicyNotice =
    Boolean(policyBlockedFeature) ||
    (hostEnv.isInIframe &&
      ((hostEnv.supportsWebUSB && !hostEnv.usbPolicyAllowed) ||
        (hostEnv.supportsWebSerial && !hostEnv.serialPolicyAllowed)));

  const selectedPreset =
    SIMULATION_PRESETS.find((p) => p.id === state.selectedPresetId) ?? SIMULATION_PRESETS[0];

  const classification = state.activeDevice
    ? classifyNokiaPlatform({
        typeDesignator: state.activeDevice.typeDesignator,
        modelName: state.activeDevice.modelName,
        usbVid: state.activeDevice.usbVid,
      })
    : null;

  const reflashPreCheck = evaluateReflashGate({
    ownershipAuthorized: state.ownershipAuthorized,
    assessment: state.assessment,
    checksumResult: state.checksumResult,
    userConfirmedRisks: true,
    cableDisconnected: state.activeDevice?.cableStability === 'disconnected',
  });

  const isFlashingOrRunning = state.reflashGate === 'flashing';

  return (
    <div className="grid gap-6 lg:grid-cols-[296px_1fr] lg:items-start">
      {/* Left Rail (Desktop) / Compact Step Bar (Mobile & Tablet) */}
      <aside className="space-y-4">
        {/* Mobile/Tablet Horizontal Stepper */}
        <nav
          aria-label="Servicing wizard steps"
          className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200 bg-white p-2 lg:hidden"
        >
          {WIZARD_STEPS.map((item) => {
            const isActive = state.step === item.step;
            const isCompleted = state.step > item.step;
            return (
              <div
                key={item.step}
                className={`rounded-lg px-2 py-2 text-center ${
                  isActive
                    ? 'bg-[#eff4ff] text-[#124191]'
                    : isCompleted
                      ? 'text-emerald-800'
                      : 'text-slate-500'
                }`}
              >
                <div className="font-mono text-[11px] font-semibold tabular-nums">0{item.step}</div>
                <div className="mt-0.5 truncate text-xs font-medium">{item.shortLabel}</div>
              </div>
            );
          })}
        </nav>

        {/* Desktop Vertical Stepper */}
        <nav
          aria-label="Servicing wizard steps"
          className="hidden rounded-xl border border-slate-200 bg-white p-5 lg:block"
        >
          <div className="text-xs font-semibold text-slate-500">Servicing Workflow</div>
          <ol className="mt-4 space-y-2">
            {WIZARD_STEPS.map((item) => {
              const isActive = state.step === item.step;
              const isCompleted = state.step > item.step;
              return (
                <li
                  key={item.step}
                  aria-current={isActive ? 'step' : undefined}
                  className={`rounded-lg px-3.5 py-3 transition-colors ${
                    isActive
                      ? 'bg-[#eff4ff] text-[#124191]'
                      : isCompleted
                        ? 'text-slate-900'
                        : 'text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{item.title}</span>
                    {isCompleted && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.caption}</p>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Connected Device Telemetry Panel */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Handset Telemetry</span>
            <span className="font-mono text-xs text-slate-500">
              {state.activeDevice ? state.activeDevice.platform : 'Standby'}
            </span>
          </div>

          {!state.activeDevice ? (
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              No Nokia handset connected yet. Complete Step 1 to probe via USB/F-Bus or Simulation Mode.
            </p>
          ) : (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2.5">
                <dt className="text-xs text-slate-500">Model</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {state.activeDevice.modelName}{' '}
                  <span className="font-mono text-xs font-normal text-slate-500">
                    ({state.activeDevice.typeDesignator})
                  </span>
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2.5">
                <dt className="text-xs text-slate-500">Firmware</dt>
                <dd className="font-mono text-xs text-slate-800 text-right tabular-nums">
                  {state.activeDevice.firmwareVersion}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2.5">
                <dt className="text-xs text-slate-500">Product Code</dt>
                <dd className="font-mono text-xs text-slate-800 tabular-nums">
                  {state.activeDevice.productCode}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2.5">
                <dt className="text-xs text-slate-500">Battery</dt>
                <dd
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    state.activeDevice.batteryPercent > MIN_BATTERY_FIRMWARE_REFLASH
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {state.activeDevice.batteryPercent > 0
                    ? `${state.activeDevice.batteryPercent}% (${(state.activeDevice.voltageMv / 1000).toFixed(2)} V)`
                    : 'Not Reported'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-xs text-slate-500">Cable Link</dt>
                <dd
                  className={`font-mono text-xs font-semibold ${
                    state.activeDevice.cableStability === 'stable'
                      ? 'text-emerald-700'
                      : state.activeDevice.cableStability === 'intermittent'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {state.activeDevice.cableStability === 'stable'
                    ? '● Stable'
                    : state.activeDevice.cableStability === 'intermittent'
                      ? '▲ Intermittent'
                      : '✖ Disconnected'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </aside>

      {/* Main Wizard Stage */}
      <div className="min-w-0 space-y-5">
        {state.errorBanner && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-950"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="flex-1 leading-relaxed">{state.errorBanner}</div>
          </div>
        )}

        {/* STEP 1: CONNECT & AUTHORIZE */}
        {state.step === 1 && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
            <div className="border-b border-slate-200 pb-5">
              <div className="text-xs font-medium text-[#124191]">Step 1 of 4</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                Connect &amp; Authorize Your Legacy Nokia Handset
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                Supports 2000–2010 DCT-3, DCT-4, and BB5 Nokia devices over USB (DKU-2, CA-53, CA-101, Android OTG)
                or USB-to-F-Bus serial cables. Confirm ownership before linking a device.
              </p>
            </div>

            {/* Mandatory Ownership & Authorization Gate */}
            <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#124191]" aria-hidden="true" />
                <div className="flex-1">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Device Ownership &amp; Servicing Authorization (Required)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    NordicService performs authorized factory recovery and firmware maintenance only on phones you
                    personally own or have documented permission from the owner to service.
                  </p>
                  <label className="mt-3.5 flex min-h-[44px] cursor-pointer items-start gap-3 text-sm font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={state.ownershipAuthorized}
                      onChange={(e) => onToggleAuthorization(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#124191]"
                    />
                    <span className="leading-snug">
                      I confirm that I am the rightful owner (or authorized technician) of this Nokia device and
                      consent to local metadata capture and recovery diagnostics.
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* Branch: Simulation Mode vs Live USB/Serial Hardware */}
            {state.simulationMode ? (
              <div className="mt-6 space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Select a Simulated Nokia Device Preset
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Test the full wizard, platform classifier, SHA-256 verifier, and safety gates without a
                      physical cable.
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">6 scenarios · DCT-3, DCT-4 &amp; BB5</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {SIMULATION_PRESETS.map((preset) => {
                    const selected = preset.id === state.selectedPresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPreset(preset.id)}
                        className={`flex min-h-[92px] flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                          selected
                            ? 'border-[#124191] bg-[#eff4ff]/70'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">{preset.title}</span>
                            <span className="font-mono text-xs font-medium text-[#124191] shrink-0">
                              {preset.device.platform}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{preset.subtitle}</p>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          <span>Battery {preset.device.batteryPercent}%</span>
                          <span aria-hidden="true">·</span>
                          <span>{preset.scenarioTag}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-slate-600">
                    Selected: <span className="font-semibold text-slate-900">{selectedPreset.title}</span> ·{' '}
                    {selectedPreset.device.transportLabel}
                  </div>
                  <button
                    type="button"
                    disabled={!state.ownershipAuthorized || isBusy}
                    onClick={onConnectSimulated}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#124191] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0d3170] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap"
                  >
                    <Plug className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {isBusy ? 'Handshaking…' : 'Connect Simulated Device'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Connect a Physical Nokia Phone via Browser Hardware API
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Plug in your Nokia handset with a data-capable USB cable or USB-to-F-Bus adapter, then choose
                    your connection method below.
                  </p>
                </div>

                {showIframePolicyNotice && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-5">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                      <div className="flex-1 space-y-3">
                        <div>
                          <h3 className="text-sm font-semibold text-amber-950">
                            Open in a Standalone Tab for Direct USB &amp; Serial Access
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-amber-900">
                            Browsers block WebUSB and Web Serial inside embedded preview iframes via{' '}
                            <span className="font-mono">Permissions-Policy</span>. Opening NordicService directly in
                            its own browser tab (or installing it as a PWA) unlocks native USB/OTG and F-Bus Serial
                            hardware access immediately.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {hostEnv.standaloneUrl && (
                            <a
                              href={hostEnv.standaloneUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#124191] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0d3170] whitespace-nowrap"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Open Standalone Tab for Direct USB
                            </a>
                          )}
                          {hostEnv.standaloneUrl && (
                            <button
                              type="button"
                              onClick={() => void handleCopyStandaloneUrl()}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-medium text-amber-950 hover:bg-amber-50 whitespace-nowrap"
                            >
                              {copiedUrl ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                                  Copied URL
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  Copy Direct URL
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onSwitchToSimulation}
                            className="inline-flex min-h-[42px] items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Use Simulation Mode Instead
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">WebUSB (USB / Android OTG)</span>
                        <span
                          className={`font-mono text-xs font-medium ${
                            hostEnv.usbPolicyAllowed && policyBlockedFeature !== 'usb'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {hostEnv.usbPolicyAllowed && policyBlockedFeature !== 'usb'
                            ? '● Ready'
                            : hostEnv.supportsWebUSB
                              ? '▲ Standalone Tab'
                              : 'Unsupported'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        Best for DCT-4 &amp; BB5 handsets using Nokia CA-101, CA-53, or DKU-2 cables on Windows,
                        macOS, and Android phones/tablets with an OTG adapter.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!state.ownershipAuthorized || isBusy}
                      onClick={onConnectWebUSB}
                      className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#124191] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0d3170] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                    >
                      <Usb className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Connect via WebUSB
                    </button>
                  </div>

                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">Web Serial (F-Bus Cable)</span>
                        <span
                          className={`font-mono text-xs font-medium ${
                            hostEnv.serialPolicyAllowed && policyBlockedFeature !== 'serial'
                              ? 'text-emerald-700'
                              : hostEnv.supportsWebSerial
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {hostEnv.serialPolicyAllowed && policyBlockedFeature !== 'serial'
                            ? '● Ready'
                            : hostEnv.supportsWebSerial
                              ? '▲ Standalone Tab'
                              : 'Desktop Only'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        Best for DCT-3 &amp; DCT-4 handsets using FTDI, CH340, CP2102, or Prolific USB-to-F-Bus
                        serial cables at 115200 bps on Windows or macOS.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!state.ownershipAuthorized || isBusy}
                      onClick={onConnectWebSerial}
                      className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Cable className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Connect via Web Serial
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
                  <span>Phone not appearing in the browser picker?</span>
                  <button
                    type="button"
                    onClick={onOpenTroubleshooter}
                    className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#124191] hover:underline"
                  >
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Driver &amp; OTG Troubleshooting Assistant
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: DETECT & PRE-RECOVERY SNAPSHOT */}
        {state.step === 2 && state.activeDevice && classification && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
            <div className="border-b border-slate-200 pb-5">
              <div className="text-xs font-medium text-[#124191]">Step 2 of 4</div>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
                Device Detected &amp; Pre-Recovery Snapshot Saved
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                {state.activeDevice.modelName} ({state.activeDevice.typeDesignator}) · Classified as{' '}
                <span className="font-mono font-semibold text-slate-900">{classification.platform}</span> ·{' '}
                {classification.era}
              </p>
            </div>

            {/* Metadata Grid */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <div className="text-xs text-slate-500">Detected Platform</div>
                <div className="mt-1 font-mono text-lg font-semibold text-[#124191]">
                  {classification.platform}
                </div>
                <p className="mt-1 text-xs text-slate-600">{classification.matchedRule}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <div className="text-xs text-slate-500">Product Code &amp; Firmware</div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {state.activeDevice.productCode}
                </div>
                <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  {state.activeDevice.firmwareVersion}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:col-span-2 lg:col-span-1">
                <div className="text-xs text-slate-500">Connection Interface</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">
                  {state.activeDevice.transportLabel}
                </div>
                <p className="mt-1 text-xs text-slate-600">{classification.protocolSummary}</p>
              </div>
            </div>

            {/* Automatic Pre-Recovery Snapshot Confirmation */}
            {state.activeSnapshot && (
              <div className="mt-6 flex flex-col gap-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-semibold text-emerald-950">
                      Pre-Recovery Metadata Snapshot Captured Locally
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-emerald-900/80 tabular-nums">
                      ID: {state.activeSnapshot.snapshotId} · Saved to browser storage
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadSnapshotJson(state.activeSnapshot!)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Download JSON Snapshot
                </button>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={onResetSession}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Disconnect &amp; Choose Another Phone
              </button>
              <button
                type="button"
                onClick={onProceedToDiagnose}
                className="min-h-[48px] rounded-lg bg-[#124191] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0d3170] whitespace-nowrap"
              >
                Continue to Diagnostics &amp; Recovery
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: DIAGNOSE, SAFETY CHECKS & RECOVERY / SAFE REFLASH GATE */}
        {state.step === 3 && state.activeDevice && state.assessment && (
          <div className="space-y-5">
            {/* Diagnostic Finding Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
              <div className="border-b border-slate-200 pb-5">
                <div className="text-xs font-medium text-[#124191]">Step 3 of 4</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                    {state.assessment.headline}
                  </h1>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {state.assessment.plainEnglishSummary}
                </p>
              </div>

              {/* Pre-Action Safety Checks: Battery & Cable */}
              <div className="mt-6">
                <h2 className="text-sm font-semibold text-slate-900">
                  Pre-Action Safety Checks
                </h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  {/* Battery Check */}
                  <div className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <BatteryCharging className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        Battery Stability (&gt;50% for Reflash)
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          state.assessment.safety.batteryOkForReflash
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {state.assessment.safety.batteryOkForReflash ? '● Pass' : '✖ Blocked'}
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {state.activeDevice.batteryPercent}%
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {state.assessment.safety.batteryOkForReflash
                        ? 'Charge level meets the >50% threshold for safe servicing.'
                        : 'Charge the Nokia battery above 50% before reflashing to prevent power-loss bricking.'}
                    </p>
                    {state.simulationMode && !state.assessment.safety.batteryOkForReflash && (
                      <button
                        type="button"
                        onClick={onSimulateChargeBattery}
                        className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#124191]/30 bg-[#eff4ff] px-3 py-1.5 text-xs font-semibold text-[#124191] hover:bg-[#dfe9ff]"
                      >
                        Simulate Charging Battery to 78%
                      </button>
                    )}
                  </div>

                  {/* Cable Stability Check */}
                  <div className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <Cable className="h-4 w-4 text-slate-500" aria-hidden="true" />
                        USB / F-Bus Cable Stability
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          state.assessment.safety.cableOk ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {state.assessment.safety.cableOk ? '● Stable' : '✖ Unstable'}
                      </span>
                    </div>
                    <div className="mt-2 text-lg font-semibold capitalize text-slate-900">
                      {state.activeDevice.cableStability}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {state.assessment.safety.cableOk
                        ? 'Signal integrity verified with zero packet drops.'
                        : 'Intermittent or disconnected link detected. Reseat connector before continuing.'}
                    </p>
                    {state.simulationMode && !state.assessment.safety.cableOk && (
                      <button
                        type="button"
                        onClick={onSimulateReseatCable}
                        className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#124191]/30 bg-[#eff4ff] px-3 py-1.5 text-xs font-semibold text-[#124191] hover:bg-[#dfe9ff]"
                      >
                        Simulate Reseating Cable (Stabilize)
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Active Recovery / Reflash Progress Bar */}
              {isFlashingOrRunning && (
                <div className="mt-6 rounded-lg border border-[#124191]/25 bg-[#eff4ff]/70 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#124191]">
                      {state.operationStatusText || 'Servicing in progress…'}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#124191] tabular-nums">
                      {state.operationProgress}%
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#124191] transition-all duration-200"
                      style={{width: `${state.operationProgress}%`}}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-700">
                      Do not unplug the cable or remove the battery while writing to the phone.
                    </p>
                    {state.simulationMode && (
                      <button
                        type="button"
                        onClick={onSimulateDisconnectNow}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Simulate Cable Disconnect
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Aborted Recovery Banner */}
              {state.reflashGate === 'aborted' && (
                <div className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-5">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold text-rose-950">
                        Operation Safely Halted After Cable Disconnect
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-rose-900">
                        The write pipeline stopped immediately to protect flash memory. Reconnect or reseat your
                        cable, verify stability, and re-run safety checks before retrying.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* BRANCH A: STANDARD AUTHORIZED RECOVERY (NO REFLASH NEEDED) */}
              {!state.assessment.requiresReflash && !isFlashingOrRunning && (
                <div className="mt-6 border-t border-slate-200 pt-6">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recommended Platform Servicing Procedure ({state.activeDevice.platform})
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600">{state.assessment.platformProcedure}</p>
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={onOpenLogs}
                      className="text-left text-xs font-medium text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline"
                    >
                      Inspect raw AT / F-Bus trace in Advanced Logs
                    </button>
                    <button
                      type="button"
                      disabled={
                        !state.assessment.safety.cableOk || !state.assessment.safety.batteryOkForStandard
                      }
                      onClick={onStartStandardRecovery}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#124191] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0d3170] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap"
                    >
                      <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Run Authorized {state.activeDevice.platform} Recovery
                    </button>
                  </div>
                </div>
              )}

              {/* BRANCH B: MAJOR ISSUE DETECTED -> SHA-256 VERIFIER + MANDATORY REFLASH GATE */}
              {state.assessment.requiresReflash && !isFlashingOrRunning && (
                <div className="mt-6 space-y-5 border-t border-slate-200 pt-6">
                  <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                    <div className="text-sm text-amber-950">
                      <span className="font-semibold">Automatic Safety Pause:</span> A major firmware or
                      lock-state fault requires a verified factory firmware reflash. Verify the firmware SHA-256
                      checksum below before reviewing the risk confirmation prompt.
                    </div>
                  </div>

                  {/* Firmware SHA-256 Checksum Verifier */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Firmware Package Integrity Check (SHA-256)
                        </h3>
                        {state.activeFirmware && (
                          <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                            {state.activeFirmware.fileName} · v{state.activeFirmware.version} ·{' '}
                            {formatBytes(state.activeFirmware.byteSize)}
                          </p>
                        )}
                      </div>
                      {state.checksumResult && (
                        <span
                          className={`font-mono text-xs font-semibold ${
                            state.checksumResult.verified ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {state.checksumResult.verified ? '● SHA-256 Match' : '✖ Hash Mismatch'}
                        </span>
                      )}
                    </div>

                    {state.activeFirmware && (
                      <div className="mt-3 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-[11px] text-slate-700 break-all">
                        <span className="text-slate-500">Expected SHA-256: </span>
                        {state.activeFirmware.expectedSha256}
                      </div>
                    )}

                    {state.checksumResult && (
                      <div
                        className={`mt-3 rounded-md border px-3.5 py-2.5 font-mono text-[11px] break-all ${
                          state.checksumResult.verified
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                            : 'border-rose-200 bg-rose-50 text-rose-950'
                        }`}
                      >
                        <div>
                          <span className="opacity-75">Computed SHA-256: </span>
                          {state.checksumResult.computedSha256 || 'N/A'}
                        </div>
                        {state.checksumResult.errorMessage && (
                          <p className="mt-1.5 font-sans text-xs font-medium text-rose-800">
                            {state.checksumResult.errorMessage}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onVerifyPackageChecksum(false)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#124191] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d3170] whitespace-nowrap"
                      >
                        <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Verify Matched Firmware (SHA-256)
                      </button>

                      {state.activeFirmware?.tamperedPayload &&
                        state.checksumResult &&
                        !state.checksumResult.verified && (
                          <button
                            type="button"
                            onClick={() => onVerifyPackageChecksum(true)}
                            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-50 whitespace-nowrap"
                          >
                            Switch to Clean Verified Mirror &amp; Re-Verify
                          </button>
                        )}
                    </div>

                    {/* Optional Local Firmware File SHA-256 Verification */}
                    <details className="mt-4 border-t border-slate-200 pt-3">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-700 hover:text-[#124191]">
                        Verify a local firmware file from your device (.fls, .c0r, .fpsx, .bin)
                      </summary>
                      <div className="mt-3 space-y-3">
                        <input
                          type="text"
                          value={customExpectedHash}
                          onChange={(e) => setCustomExpectedHash(e.target.value)}
                          placeholder="Paste expected 64-character SHA-256 hex digest"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400"
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            ref={fileInputRef}
                            type="file"
                            className="hidden"
                            onChange={(e) => setSelectedUploadFile(e.target.files?.[0] ?? null)}
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                          >
                            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                            {selectedUploadFile ? selectedUploadFile.name : 'Choose Local File'}
                          </button>
                          <button
                            type="button"
                            disabled={!selectedUploadFile || !customExpectedHash.trim()}
                            onClick={() => {
                              if (selectedUploadFile) {
                                onVerifyCustomFile(selectedUploadFile, customExpectedHash);
                              }
                            }}
                            className="inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                          >
                            Compute &amp; Verify File
                          </button>
                        </div>
                      </div>
                    </details>
                  </div>

                  {/* Reflash Action Bar */}
                  <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-slate-600">
                      {reflashPreCheck.allowed
                        ? 'All pre-flash checks passed. Next: review consequences and confirm.'
                        : reflashPreCheck.reasons[0]}
                    </div>
                    <button
                      type="button"
                      disabled={!reflashPreCheck.allowed}
                      onClick={onOpenReflashModal}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-rose-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap shrink-0"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Review Risks &amp; Proceed to Reflash
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: COMPLETE & VERIFY */}
        {state.step === 4 && state.activeDevice && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
            <div className="flex items-start gap-3.5 border-b border-slate-200 pb-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-medium text-emerald-800">Step 4 of 4 · Complete</div>
                <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900">
                  Servicing Completed Successfully
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {state.outcomeSummary}
                </p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <dt className="text-xs text-slate-500">Serviced Handset</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {state.activeDevice.modelName} ({state.activeDevice.typeDesignator})
                </dd>
                <p className="mt-0.5 font-mono text-xs text-[#124191]">{state.activeDevice.platform}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <dt className="text-xs text-slate-500">Active Firmware</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {state.activeFirmware ? `V ${state.activeFirmware.version}` : state.activeDevice.firmwareVersion}
                </dd>
                <p className="mt-0.5 text-xs text-slate-600">
                  {state.checksumResult?.verified ? 'SHA-256 verified image' : 'Standard factory reset'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <dt className="text-xs text-slate-500">Pre-Recovery Snapshot</dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-slate-900">
                  {state.activeSnapshot?.snapshotId ?? 'Saved locally'}
                </dd>
                <p className="mt-0.5 text-xs text-slate-600">Stored in browser localStorage</p>
              </div>
            </dl>

            <div className="mt-6 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                {state.activeSnapshot && (
                  <button
                    type="button"
                    onClick={() => downloadSnapshotJson(state.activeSnapshot!)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4 text-[#124191]" aria-hidden="true" />
                    Download Pre-Recovery Snapshot (.json)
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenLogs}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  View Technical Logs
                </button>
              </div>

              <button
                type="button"
                onClick={onResetSession}
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-[#124191] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0d3170] whitespace-nowrap"
              >
                Start New Servicing Session
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
