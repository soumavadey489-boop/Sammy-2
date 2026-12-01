import type {
  ChecksumVerificationResult,
  DeviceProfile,
  DeviceSnapshot,
  DiagnosticAssessment,
  FirmwarePackage,
  LogEntry,
  ReflashGateState,
  SafetyCheckReport,
  WizardStep,
} from '../types/nokia';
import {classifyNokiaPlatform} from './platformClassifier';

export const MIN_BATTERY_STANDARD_RECOVERY = 25;
export const MIN_BATTERY_FIRMWARE_REFLASH = 50;

export const REFLASH_CONSEQUENCES: string[] = [
  'All personal data stored on the phone — including contacts, SMS messages, call logs, photos, and notes — will be permanently erased.',
  'Disconnecting the USB or F-Bus cable or losing power during flashing can permanently brick the handset.',
  'Battery charge must remain strictly above 50% (verified before flashing starts) to prevent mid-write voltage drop.',
  'The phone will revert completely to clean factory firmware settings and default configuration.',
];

export function evaluateSafetyChecks(device: DeviceProfile): SafetyCheckReport {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const batteryOkForStandard = device.batteryPercent >= MIN_BATTERY_STANDARD_RECOVERY;
  const batteryOkForReflash = device.batteryPercent > MIN_BATTERY_FIRMWARE_REFLASH;
  const cableOk = device.cableStability === 'stable';

  if (device.transport !== 'simulated' && device.batteryPercent === 0) {
    blockers.push(
      'Live battery telemetry has not been read from the handset yet. Confirm battery is >50% charged before proceeding.'
    );
  } else {
    if (!batteryOkForReflash) {
      blockers.push(
        `Battery level is ${device.batteryPercent}%. Firmware reflashing strictly requires more than ${MIN_BATTERY_FIRMWARE_REFLASH}% charge.`
      );
    }
    if (!batteryOkForStandard) {
      blockers.push(
        `Battery level is critically low (${device.batteryPercent}%). Charge to at least ${MIN_BATTERY_STANDARD_RECOVERY}% before standard servicing.`
      );
    }
  }

  if (device.cableStability === 'disconnected') {
    blockers.push('Device cable is disconnected. Reconnect securely before running any servicing operation.');
  } else if (device.cableStability === 'intermittent') {
    blockers.push(
      'Unstable USB / F-Bus cable signal detected. Reseat the connector or clean battery service pins to prevent data corruption.'
    );
  }

  if (device.batteryPercent > MIN_BATTERY_FIRMWARE_REFLASH && device.batteryPercent < 65) {
    warnings.push('Battery meets the >50% minimum, though 70%+ is ideal for longer BB5 firmware writes.');
  }

  return {
    batteryPercent: device.batteryPercent,
    batteryOkForStandard,
    batteryOkForReflash,
    cableStability: device.cableStability,
    cableOk,
    blockers,
    warnings,
  };
}

export function assessDeviceDiagnostics(device: DeviceProfile): DiagnosticAssessment {
  const classification = classifyNokiaPlatform({
    typeDesignator: device.typeDesignator,
    modelName: device.modelName,
    usbVid: device.usbVid,
  });

  const safety = evaluateSafetyChecks(device);

  switch (device.faultState) {
    case 'boot_loop':
      return {
        severity: 'critical',
        requiresReflash: true,
        headline: 'Major issue detected: Startup boot-loop',
        plainEnglishSummary:
          'Recovery has been paused automatically. The phone repeatedly restarts before reaching the home screen, indicating damaged system or language files that a simple reset cannot repair.',
        faultCode: 'boot_loop',
        recommendedAction: 'Verify official firmware SHA-256 checksum and perform a supervised clean reflash.',
        platformProcedure: classification.servicingFlow,
        safety,
      };
    case 'firmware_corrupted':
      return {
        severity: 'critical',
        requiresReflash: true,
        headline: 'Major issue detected: Firmware corruption',
        plainEnglishSummary:
          'Recovery has been paused automatically. Essential operating system blocks failed internal integrity validation. Reinstalling verified factory firmware is required.',
        faultCode: 'firmware_corrupted',
        recommendedAction: 'Run SHA-256 verification on a matching firmware package and review reflash risks.',
        platformProcedure: classification.servicingFlow,
        safety,
      };
    case 'lock_state_error':
      return {
        severity: 'critical',
        requiresReflash: true,
        headline: 'Major issue detected: Critical lock-state fault',
        plainEnglishSummary:
          'Recovery has been paused automatically. The handset security area reported an inconsistent lock state that prevents normal user reset.',
        faultCode: 'lock_state_error',
        recommendedAction: 'Ensure battery is above 50%, verify firmware integrity, and confirm full factory reflash.',
        platformProcedure: classification.servicingFlow,
        safety,
      };
    case 'security_locked':
      return {
        severity: 'advisory',
        requiresReflash: false,
        headline: 'Standard authorized recovery available',
        plainEnglishSummary:
          'The core firmware is healthy, but the phone is locked by a forgotten security code. An authorized platform reset can restore access without reflashing firmware.',
        faultCode: 'security_locked',
        recommendedAction: `Run authorized ${device.platform} security-code and factory settings reset.`,
        platformProcedure: classification.servicingFlow,
        safety,
      };
    case 'healthy':
    default:
      return {
        severity: 'nominal',
        requiresReflash: false,
        headline: 'Firmware integrity looks healthy',
        plainEnglishSummary:
          'No critical firmware corruption or boot-loop was found. You may proceed with standard factory settings servicing or keep your snapshot for safekeeping.',
        faultCode: 'healthy',
        recommendedAction: `Run authorized ${device.platform} standard servicing & factory reset.`,
        platformProcedure: classification.servicingFlow,
        safety,
      };
  }
}

export interface ReflashGateDecision {
  allowed: boolean;
  reasons: string[];
}

export function evaluateReflashGate(params: {
  ownershipAuthorized: boolean;
  assessment: DiagnosticAssessment | null;
  checksumResult: ChecksumVerificationResult | null;
  userConfirmedRisks: boolean;
  cableDisconnected?: boolean;
}): ReflashGateDecision {
  const reasons: string[] = [];

  if (!params.ownershipAuthorized) {
    reasons.push('Device ownership and servicing authorization has not been confirmed.');
  }
  if (!params.assessment) {
    reasons.push('Device diagnostic assessment has not completed yet.');
  } else {
    if (!params.assessment.safety.batteryOkForReflash) {
      reasons.push(
        `Battery charge (${params.assessment.safety.batteryPercent}%) must be strictly greater than ${MIN_BATTERY_FIRMWARE_REFLASH}%.`
      );
    }
    if (!params.assessment.safety.cableOk) {
      reasons.push(`Cable connection is ${params.assessment.safety.cableStability}; a stable link is mandatory.`);
    }
  }
  if (params.cableDisconnected) {
    reasons.push('Cable disconnect event detected — reflash is halted immediately.');
  }
  if (!params.checksumResult || !params.checksumResult.verified) {
    reasons.push('Firmware SHA-256 checksum has not passed verification.');
  }
  if (!params.userConfirmedRisks) {
    reasons.push('Explicit confirmation of reflash consequences is required before writing firmware.');
  }

  return {
    allowed: reasons.length === 0,
    reasons,
  };
}

export interface WizardSessionState {
  step: WizardStep;
  simulationMode: boolean;
  selectedPresetId: string;
  ownershipAuthorized: boolean;
  activeDevice: DeviceProfile | null;
  activeFirmware: FirmwarePackage | null;
  activeSnapshot: DeviceSnapshot | null;
  assessment: DiagnosticAssessment | null;
  checksumResult: ChecksumVerificationResult | null;
  reflashGate: ReflashGateState;
  reflashModalOpen: boolean;
  userConfirmedRisks: boolean;
  operationProgress: number;
  operationStatusText: string;
  outcomeSummary: string | null;
  errorBanner: string | null;
  logs: LogEntry[];
}

export type WizardAction =
  | {type: 'SET_SIMULATION_MODE'; enabled: boolean}
  | {type: 'SELECT_PRESET'; presetId: string}
  | {type: 'SET_OWNERSHIP_AUTHORIZED'; authorized: boolean}
  | {type: 'DEVICE_CONNECTED'; device: DeviceProfile; firmware: FirmwarePackage | null; snapshot: DeviceSnapshot}
  | {type: 'UPDATE_DEVICE_TELEMETRY'; patch: Partial<DeviceProfile>}
  | {type: 'PROCEED_TO_DIAGNOSE'}
  | {type: 'SET_CHECKSUM_RESULT'; result: ChecksumVerificationResult}
  | {type: 'OPEN_REFLASH_MODAL'}
  | {type: 'CANCEL_REFLASH_MODAL'}
  | {type: 'CONFIRM_AND_START_REFLASH'}
  | {type: 'START_STANDARD_RECOVERY'}
  | {type: 'UPDATE_PROGRESS'; percent: number; statusText: string}
  | {type: 'ABORT_DUE_TO_DISCONNECT'; reason: string}
  | {type: 'COMPLETE_OPERATION'; summary: string}
  | {type: 'SET_ERROR'; message: string | null}
  | {type: 'APPEND_LOG'; entry: Omit<LogEntry, 'id' | 'timestamp'>}
  | {type: 'CLEAR_LOGS'}
  | {type: 'RESET_SESSION'};

let logCounter = 1;

export function buildLogEntry(entry: Omit<LogEntry, 'id' | 'timestamp'>): LogEntry {
  return {
    ...entry,
    id: `log-${Date.now()}-${logCounter++}`,
    timestamp: new Date().toISOString(),
  };
}

export function createInitialSessionState(defaultPresetId: string): WizardSessionState {
  return {
    step: 1,
    simulationMode: true,
    selectedPresetId: defaultPresetId,
    ownershipAuthorized: false,
    activeDevice: null,
    activeFirmware: null,
    activeSnapshot: null,
    assessment: null,
    checksumResult: null,
    reflashGate: 'idle',
    reflashModalOpen: false,
    userConfirmedRisks: false,
    operationProgress: 0,
    operationStatusText: '',
    outcomeSummary: null,
    errorBanner: null,
    logs: [
      buildLogEntry({
        level: 'info',
        category: 'transport',
        message: 'NordicService workbench initialized. Simulation Mode active by default for safe testing.',
      }),
    ],
  };
}

export function wizardSessionReducer(state: WizardSessionState, action: WizardAction): WizardSessionState {
  switch (action.type) {
    case 'SET_SIMULATION_MODE':
      return {
        ...state,
        simulationMode: action.enabled,
        errorBanner: null,
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'info',
            category: 'transport',
            message: action.enabled
              ? 'Switched to Simulation / Demo Mode (no physical Nokia cable required).'
              : 'Switched to Live Hardware Mode (WebUSB / Web Serial enabled).',
          }),
        ],
      };

    case 'SELECT_PRESET':
      return {
        ...state,
        selectedPresetId: action.presetId,
        errorBanner: null,
      };

    case 'SET_OWNERSHIP_AUTHORIZED':
      return {
        ...state,
        ownershipAuthorized: action.authorized,
        errorBanner: null,
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'info',
            category: 'recovery',
            message: action.authorized
              ? 'Device ownership and servicing authorization confirmed by operator.'
              : 'Device ownership authorization unchecked.',
          }),
        ],
      };

    case 'DEVICE_CONNECTED': {
      const assessment = assessDeviceDiagnostics(action.device);
      return {
        ...state,
        step: 2,
        activeDevice: action.device,
        activeFirmware: action.firmware,
        activeSnapshot: action.snapshot,
        assessment,
        checksumResult: null,
        reflashGate: assessment.requiresReflash ? 'awaiting_checksum' : 'idle',
        reflashModalOpen: false,
        userConfirmedRisks: false,
        operationProgress: 0,
        operationStatusText: '',
        outcomeSummary: null,
        errorBanner: null,
      };
    }

    case 'UPDATE_DEVICE_TELEMETRY': {
      if (!state.activeDevice) return state;
      const updatedDevice: DeviceProfile = {...state.activeDevice, ...action.patch};
      const updatedAssessment = assessDeviceDiagnostics(updatedDevice);
      const nextGate: ReflashGateState =
        updatedDevice.cableStability === 'disconnected' && state.reflashGate === 'flashing'
          ? 'aborted'
          : state.reflashGate;
      return {
        ...state,
        activeDevice: updatedDevice,
        assessment: updatedAssessment,
        reflashGate: nextGate,
      };
    }

    case 'PROCEED_TO_DIAGNOSE': {
      if (!state.activeDevice || !state.ownershipAuthorized) {
        return {
          ...state,
          errorBanner: 'Please confirm Device Ownership & Authorization and connect a device before continuing.',
        };
      }
      const assessment = assessDeviceDiagnostics(state.activeDevice);
      return {
        ...state,
        step: 3,
        assessment,
        reflashGate: assessment.requiresReflash ? 'awaiting_checksum' : 'idle',
        errorBanner: null,
      };
    }

    case 'SET_CHECKSUM_RESULT': {
      const nextGate: ReflashGateState = action.result.verified ? 'awaiting_confirmation' : 'checksum_failed';
      return {
        ...state,
        checksumResult: action.result,
        reflashGate: nextGate,
        errorBanner: action.result.verified ? null : action.result.errorMessage ?? 'SHA-256 checksum mismatch.',
        logs: [
          ...state.logs,
          buildLogEntry({
            level: action.result.verified ? 'info' : 'error',
            category: 'crypto',
            message: action.result.verified
              ? `SHA-256 verified for ${action.result.fileName}.`
              : `SHA-256 verification failed for ${action.result.fileName}. Reflash blocked.`,
            rawFrame: `EXPECTED=${action.result.expectedSha256}\nCOMPUTED=${action.result.computedSha256}`,
          }),
        ],
      };
    }

    case 'OPEN_REFLASH_MODAL': {
      const preCheck = evaluateReflashGate({
        ownershipAuthorized: state.ownershipAuthorized,
        assessment: state.assessment,
        checksumResult: state.checksumResult,
        userConfirmedRisks: true, // evaluate all preconditions except final modal click
      });
      if (!preCheck.allowed) {
        return {
          ...state,
          reflashModalOpen: false,
          errorBanner: preCheck.reasons[0] ?? 'Safety preconditions are not met.',
        };
      }
      return {
        ...state,
        reflashModalOpen: true,
        errorBanner: null,
      };
    }

    case 'CANCEL_REFLASH_MODAL':
      return {
        ...state,
        reflashModalOpen: false,
        userConfirmedRisks: false,
        reflashGate: state.checksumResult?.verified ? 'awaiting_confirmation' : 'awaiting_checksum',
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'warn',
            category: 'recovery',
            message: 'Operator cancelled firmware reflash at confirmation modal. No changes were written.',
          }),
        ],
      };

    case 'CONFIRM_AND_START_REFLASH': {
      const gate = evaluateReflashGate({
        ownershipAuthorized: state.ownershipAuthorized,
        assessment: state.assessment,
        checksumResult: state.checksumResult,
        userConfirmedRisks: true,
      });
      if (!gate.allowed) {
        return {
          ...state,
          reflashModalOpen: false,
          errorBanner: gate.reasons.join(' '),
        };
      }
      return {
        ...state,
        reflashModalOpen: false,
        userConfirmedRisks: true,
        reflashGate: 'flashing',
        operationProgress: 8,
        operationStatusText: 'Entering safe flash loader mode and verifying write channel…',
        errorBanner: null,
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'info',
            category: 'recovery',
            message: 'Operator accepted reflash consequences. Starting verified firmware write sequence.',
          }),
        ],
      };
    }

    case 'START_STANDARD_RECOVERY': {
      if (!state.ownershipAuthorized || !state.assessment) {
        return {
          ...state,
          errorBanner: 'Authorization and device detection are required before running recovery.',
        };
      }
      if (!state.assessment.safety.cableOk || !state.assessment.safety.batteryOkForStandard) {
        return {
          ...state,
          errorBanner: state.assessment.safety.blockers[0] ?? 'Pre-action safety checks failed.',
        };
      }
      return {
        ...state,
        reflashGate: 'flashing',
        operationProgress: 12,
        operationStatusText: `Running authorized ${state.activeDevice?.platform ?? 'Nokia'} recovery reset…`,
        errorBanner: null,
      };
    }

    case 'UPDATE_PROGRESS':
      return {
        ...state,
        operationProgress: Math.max(0, Math.min(100, action.percent)),
        operationStatusText: action.statusText,
      };

    case 'ABORT_DUE_TO_DISCONNECT':
      return {
        ...state,
        reflashGate: 'aborted',
        reflashModalOpen: false,
        activeDevice: state.activeDevice
          ? {...state.activeDevice, cableStability: 'disconnected'}
          : state.activeDevice,
        assessment: state.activeDevice
          ? assessDeviceDiagnostics({...state.activeDevice, cableStability: 'disconnected'})
          : state.assessment,
        errorBanner: action.reason,
        operationStatusText: 'Operation aborted safely due to lost cable connection.',
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'error',
            category: 'transport',
            message: `ABORTED: ${action.reason}`,
            rawFrame: 'USB_LINK_LOSS_INTERRUPT -> HALT_FLASH_PIPELINE',
          }),
        ],
      };

    case 'COMPLETE_OPERATION':
      return {
        ...state,
        step: 4,
        reflashGate: 'completed',
        operationProgress: 100,
        operationStatusText: 'Servicing complete.',
        outcomeSummary: action.summary,
        errorBanner: null,
        logs: [
          ...state.logs,
          buildLogEntry({
            level: 'info',
            category: 'recovery',
            message: action.summary,
          }),
        ],
      };

    case 'SET_ERROR':
      return {
        ...state,
        errorBanner: action.message,
      };

    case 'APPEND_LOG':
      return {
        ...state,
        logs: [...state.logs, buildLogEntry(action.entry)],
      };

    case 'CLEAR_LOGS':
      return {
        ...state,
        logs: [],
      };

    case 'RESET_SESSION':
      return {
        ...createInitialSessionState(state.selectedPresetId),
        simulationMode: state.simulationMode,
        logs: state.logs,
      };

    default:
      return state;
  }
}
