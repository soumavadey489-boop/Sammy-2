/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useMemo, useReducer, useRef, useState} from 'react';
import {Archive, Cpu, HelpCircle, Terminal, Wrench} from 'lucide-react';
import {AdvancedLogsDrawer} from './components/AdvancedLogsDrawer';
import {HardwareMatrixView} from './components/HardwareMatrixView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {ReflashConfirmModal} from './components/ReflashConfirmModal';
import {SnapshotsView} from './components/SnapshotsView';
import {TroubleshooterView} from './components/TroubleshooterView';
import {WizardWorkbench} from './components/WizardWorkbench';
import {verifyFirmwarePackage, verifyUploadedFirmwareFile} from './services/checksumVerifier';
import {
  detectHostEnvironment,
  probeNokiaWebSerial,
  probeNokiaWebUSB,
} from './services/hardwareTransport';
import {
  createInitialSessionState,
  wizardSessionReducer,
} from './services/recoveryEngine';
import {SIMULATION_PRESETS} from './services/simulationPresets';
import {
  clearSnapshots,
  deleteSnapshot,
  loadSnapshots,
  saveSnapshot,
} from './services/snapshotStore';
import type {AppSection, DeviceSnapshot} from './types/nokia';

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  mobileLabel: string;
  icon: typeof Wrench;
}> = [
  {id: 'wizard', label: 'Wizard', mobileLabel: 'Wizard', icon: Wrench},
  {id: 'snapshots', label: 'Snapshots', mobileLabel: 'Snapshots', icon: Archive},
  {id: 'troubleshooter', label: 'Troubleshooter', mobileLabel: 'Drivers', icon: HelpCircle},
  {id: 'matrix', label: 'Compatibility', mobileLabel: 'Matrix', icon: Cpu},
];

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>('wizard');
  const [logsDrawerOpen, setLogsDrawerOpen] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [policyBlockedFeature, setPolicyBlockedFeature] = useState<'usb' | 'serial' | null>(null);
  const [snapshots, setSnapshots] = useState<DeviceSnapshot[]>(() => loadSnapshots());
  const hostEnv = useMemo(() => detectHostEnvironment(), []);

  const [state, dispatch] = useReducer(
    wizardSessionReducer,
    SIMULATION_PRESETS[0].id,
    createInitialSessionState
  );

  const timerRef = useRef<number | null>(null);

  const stopOperationTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopOperationTimer();
  }, []);

  // Deterministic progression engine for recovery / reflash execution
  useEffect(() => {
    if (state.reflashGate !== 'flashing' || !state.activeDevice) {
      stopOperationTimer();
      return;
    }

    const isReflash = Boolean(state.assessment?.requiresReflash);
    const activePreset = SIMULATION_PRESETS.find((p) => p.id === state.selectedPresetId);
    const shouldInjectDisconnect =
      state.simulationMode &&
      isReflash &&
      Boolean(activePreset?.injectDisconnectDuringFlash) &&
      state.activeDevice.cableStability !== 'stable';

    let currentPercent = state.operationProgress || 10;

    timerRef.current = window.setInterval(() => {
      currentPercent += isReflash ? 14 : 22;

      if (shouldInjectDisconnect && currentPercent >= 45) {
        stopOperationTimer();
        dispatch({
          type: 'ABORT_DUE_TO_DISCONNECT',
          reason:
            'Cable signal lost mid-operation. Write halted immediately to protect flash sectors.',
        });
        return;
      }

      if (currentPercent >= 100) {
        stopOperationTimer();
        const summary = isReflash
          ? `Verified firmware (${state.activeFirmware?.fileName ?? 'factory image'}) successfully written to ${state.activeDevice?.modelName} (${state.activeDevice?.typeDesignator}). Handset rebooted cleanly to factory defaults.`
          : `Authorized ${state.activeDevice?.platform} security-code and factory settings recovery completed on ${state.activeDevice?.modelName} (${state.activeDevice?.typeDesignator}).`;
        dispatch({type: 'COMPLETE_OPERATION', summary});
        return;
      }

      let stageText = 'Running servicing sequence…';
      if (isReflash) {
        if (currentPercent < 30) stageText = 'Backing up security headers & entering Local Flash Mode…';
        else if (currentPercent < 55) stageText = 'Erasing corrupted MCU / PPM flash blocks…';
        else if (currentPercent < 82) stageText = 'Writing SHA-256 verified firmware image blocks…';
        else stageText = 'Verifying post-flash checksum & rebooting handset…';
      } else {
        if (currentPercent < 45) stageText = 'Opening authorized Local Mode servicing session…';
        else if (currentPercent < 80) stageText = 'Resetting user security code & restoring factory defaults…';
        else stageText = 'Confirming normal startup boot sequence…';
      }

      dispatch({type: 'UPDATE_PROGRESS', percent: currentPercent, statusText: stageText});
    }, 420);

    return () => stopOperationTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.reflashGate]);

  const handleConnectSimulated = () => {
    if (!state.ownershipAuthorized) return;
    setIsConnecting(true);
    const preset =
      SIMULATION_PRESETS.find((p) => p.id === state.selectedPresetId) ?? SIMULATION_PRESETS[0];

    dispatch({
      type: 'APPEND_LOG',
      entry: {
        level: 'protocol',
        category: 'transport',
        message: `Starting simulated handshake with ${preset.device.modelName} (${preset.device.typeDesignator}).`,
        rawFrame:
          preset.device.platform === 'DCT-3'
            ? 'TX: 1E 00 0C D1 00 07 00 01 00 03 00 01 60 00 72 D5 (F-Bus v2 GetVersion)\nRX: 1E 0C 00 D2 00 26 V 06.33 28-11-03 NHM-5 (c) NMP.'
            : `TX: AT+CGMM / Phonet_ReadInfo (${preset.device.usbVid ?? '0x0421'}:${preset.device.usbPid ?? '0x0070'})\nRX: ${preset.device.modelName} ${preset.device.typeDesignator} ${preset.device.firmwareVersion}`,
      },
    });

    window.setTimeout(() => {
      const snapshot = saveSnapshot(preset.device, state.ownershipAuthorized);
      setSnapshots(loadSnapshots());
      dispatch({
        type: 'APPEND_LOG',
        entry: {
          level: 'info',
          category: 'snapshot',
          message: `Saved pre-recovery metadata snapshot ${snapshot.snapshotId} to localStorage.`,
        },
      });
      dispatch({
        type: 'DEVICE_CONNECTED',
        device: {...preset.device},
        firmware: {...preset.firmware},
        snapshot,
      });
      setIsConnecting(false);
    }, 350);
  };

  const handleConnectWebUSB = async () => {
    if (!state.ownershipAuthorized) return;
    setIsConnecting(true);
    setPolicyBlockedFeature(null);
    const result = await probeNokiaWebUSB();
    result.logs.forEach((entry) => dispatch({type: 'APPEND_LOG', entry}));
    setIsConnecting(false);

    if (!result.success || !result.device) {
      if (result.policyBlocked) {
        setPolicyBlockedFeature(result.blockedFeature ?? 'usb');
      }
      dispatch({type: 'SET_ERROR', message: result.errorMessage ?? 'WebUSB connection failed.'});
      return;
    }

    const snapshot = saveSnapshot(result.device, state.ownershipAuthorized);
    setSnapshots(loadSnapshots());
    dispatch({
      type: 'DEVICE_CONNECTED',
      device: result.device,
      firmware: null,
      snapshot,
    });
  };

  const handleConnectWebSerial = async () => {
    if (!state.ownershipAuthorized) return;
    setIsConnecting(true);
    setPolicyBlockedFeature(null);
    const result = await probeNokiaWebSerial();
    result.logs.forEach((entry) => dispatch({type: 'APPEND_LOG', entry}));
    setIsConnecting(false);

    if (!result.success || !result.device) {
      if (result.policyBlocked) {
        setPolicyBlockedFeature(result.blockedFeature ?? 'serial');
      }
      dispatch({type: 'SET_ERROR', message: result.errorMessage ?? 'Web Serial connection failed.'});
      return;
    }

    const snapshot = saveSnapshot(result.device, state.ownershipAuthorized);
    setSnapshots(loadSnapshots());
    dispatch({
      type: 'DEVICE_CONNECTED',
      device: result.device,
      firmware: null,
      snapshot,
    });
  };

  const handleVerifyPackageChecksum = async (useCleanMirror = false) => {
    if (!state.activeFirmware) {
      dispatch({
        type: 'SET_ERROR',
        message: 'No bundled firmware package selected. Choose a local firmware file below to verify its SHA-256 digest.',
      });
      return;
    }
    const simulateCorruption = Boolean(state.activeFirmware.tamperedPayload) && !useCleanMirror;
    const result = await verifyFirmwarePackage(state.activeFirmware, {simulateCorruption});
    dispatch({type: 'SET_CHECKSUM_RESULT', result});
  };

  const handleVerifyCustomFile = async (file: File, expectedSha256: string) => {
    const result = await verifyUploadedFirmwareFile(file, expectedSha256);
    dispatch({type: 'SET_CHECKSUM_RESULT', result});
  };

  const handleResetSession = () => {
    stopOperationTimer();
    dispatch({type: 'RESET_SESSION'});
    setActiveSection('wizard');
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20 text-slate-900 md:pb-10">
      {/* Top Navigation Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('wizard')}
            className="text-lg font-bold tracking-tight text-[#124191] whitespace-nowrap shrink-0"
          >
            NordicService
          </button>

          {/* Zone 2: 4 clean single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#124191]' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#124191]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (PWA Install or New Session) */}
          <div className="shrink-0">
            <PWAInstallButton onFallbackAction={handleResetSession} fallbackLabel="New Session" />
          </div>
        </div>
      </header>

      {/* Workspace Control Strip (Below Header) */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Simulation / Hardware Segmented Control */}
            <div
              role="group"
              aria-label="Connection mode"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => dispatch({type: 'SET_SIMULATION_MODE', enabled: true})}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  state.simulationMode
                    ? 'bg-white text-[#124191] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simulation Mode
              </button>
              <button
                type="button"
                onClick={() => dispatch({type: 'SET_SIMULATION_MODE', enabled: false})}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !state.simulationMode
                    ? 'bg-white text-[#124191] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live USB / Serial
              </button>
            </div>

            {/* Quiet Unboxed Host Metadata */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500">
              <span>{hostEnv.os}</span>
              <span aria-hidden="true">·</span>
              <span>{hostEnv.formFactor}</span>
              <span aria-hidden="true">·</span>
              <span>
                {hostEnv.usbPolicyAllowed
                  ? 'WebUSB Ready'
                  : hostEnv.supportsWebUSB && hostEnv.isInIframe
                    ? 'WebUSB Needs Standalone Tab'
                    : 'WebUSB Unavailable'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLogsDrawerOpen(true)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Terminal className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            <span>Advanced Logs</span>
            <span className="font-mono text-slate-500 tabular-nums">({state.logs.length})</span>
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {activeSection === 'wizard' && (
          <WizardWorkbench
            state={state}
            hostEnv={hostEnv}
            isBusy={isConnecting}
            policyBlockedFeature={policyBlockedFeature}
            onSwitchToSimulation={() => {
              setPolicyBlockedFeature(null);
              dispatch({type: 'SET_SIMULATION_MODE', enabled: true});
            }}
            onSelectPreset={(presetId) => dispatch({type: 'SELECT_PRESET', presetId})}
            onToggleAuthorization={(authorized) =>
              dispatch({type: 'SET_OWNERSHIP_AUTHORIZED', authorized})
            }
            onConnectSimulated={handleConnectSimulated}
            onConnectWebUSB={() => void handleConnectWebUSB()}
            onConnectWebSerial={() => void handleConnectWebSerial()}
            onProceedToDiagnose={() => dispatch({type: 'PROCEED_TO_DIAGNOSE'})}
            onVerifyPackageChecksum={(useCleanMirror) =>
              void handleVerifyPackageChecksum(useCleanMirror)
            }
            onVerifyCustomFile={(file, expected) => void handleVerifyCustomFile(file, expected)}
            onOpenReflashModal={() => dispatch({type: 'OPEN_REFLASH_MODAL'})}
            onStartStandardRecovery={() => dispatch({type: 'START_STANDARD_RECOVERY'})}
            onSimulateChargeBattery={() => {
              dispatch({
                type: 'UPDATE_DEVICE_TELEMETRY',
                patch: {batteryPercent: 78, voltageMv: 3940},
              });
              dispatch({
                type: 'APPEND_LOG',
                entry: {
                  level: 'info',
                  category: 'diagnostics',
                  message: 'Simulated battery charged to 78% (3.94 V). Battery safety check now passes.',
                },
              });
            }}
            onSimulateReseatCable={() => {
              dispatch({
                type: 'UPDATE_DEVICE_TELEMETRY',
                patch: {cableStability: 'stable'},
              });
              dispatch({
                type: 'APPEND_LOG',
                entry: {
                  level: 'info',
                  category: 'transport',
                  message: 'Simulated F-Bus / USB connector reseated. Link stability is now stable.',
                },
              });
            }}
            onSimulateDisconnectNow={() => {
              stopOperationTimer();
              dispatch({
                type: 'ABORT_DUE_TO_DISCONNECT',
                reason:
                  'Simulated cable disconnect triggered during write cycle. Flashing halted immediately.',
              });
            }}
            onOpenTroubleshooter={() => setActiveSection('troubleshooter')}
            onOpenLogs={() => setLogsDrawerOpen(true)}
            onResetSession={handleResetSession}
          />
        )}

        {activeSection === 'snapshots' && (
          <SnapshotsView
            snapshots={snapshots}
            onDeleteSnapshot={(id) => setSnapshots(deleteSnapshot(id))}
            onClearAll={() => {
              clearSnapshots();
              setSnapshots([]);
            }}
            onGoToWizard={() => setActiveSection('wizard')}
          />
        )}

        {activeSection === 'troubleshooter' && (
          <TroubleshooterView
            hostEnv={hostEnv}
            onGoToWizard={() => setActiveSection('wizard')}
          />
        )}

        {activeSection === 'matrix' && (
          <HardwareMatrixView onGoToWizard={() => setActiveSection('wizard')} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Compact 56px — respects 15% aggregate sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-[#124191]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Mandatory Reflash Confirmation Modal */}
      {state.activeDevice && (
        <ReflashConfirmModal
          open={state.reflashModalOpen}
          device={state.activeDevice}
          firmware={state.activeFirmware}
          checksumResult={state.checksumResult}
          onCancel={() => dispatch({type: 'CANCEL_REFLASH_MODAL'})}
          onConfirm={() => dispatch({type: 'CONFIRM_AND_START_REFLASH'})}
        />
      )}

      {/* Optional Advanced Logs Drawer */}
      <AdvancedLogsDrawer
        open={logsDrawerOpen}
        logs={state.logs}
        onClose={() => setLogsDrawerOpen(false)}
        onClear={() => dispatch({type: 'CLEAR_LOGS'})}
      />

      {/* PWA Offline Banner */}
      <OfflineIndicator />
    </div>
  );
}
