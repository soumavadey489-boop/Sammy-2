import {describe, expect, it} from 'vitest';
import {computeSha256Hex, verifyFirmwarePackage} from '../checksumVerifier';
import {
  assessDeviceDiagnostics,
  createInitialSessionState,
  evaluateReflashGate,
  wizardSessionReducer,
} from '../recoveryEngine';
import {SIMULATION_PRESETS} from '../simulationPresets';
import {createDeviceSnapshot} from '../snapshotStore';

describe('Recovery Workflow, SHA-256 Verifier & Reflash Safety Gate', () => {
  it('computes real SHA-256 digests and verifies all clean simulation firmware presets', async () => {
    for (const preset of SIMULATION_PRESETS) {
      const result = await verifyFirmwarePackage(preset.firmware, {simulateCorruption: false});
      expect(result.verified).toBe(true);
      expect(result.computedSha256).toBe(preset.firmware.expectedSha256);
      expect(result.computedSha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('blocks reflash when firmware SHA-256 checksum mismatches', async () => {
    const n73Preset = SIMULATION_PRESETS.find((p) => p.id === 'bb5-n73-checksum-mismatch')!;
    const badResult = await verifyFirmwarePackage(n73Preset.firmware, {simulateCorruption: true});
    expect(badResult.verified).toBe(false);
    expect(badResult.computedSha256).not.toBe(badResult.expectedSha256);
    expect(badResult.errorMessage).toContain('checksum mismatch');

    const assessment = assessDeviceDiagnostics(n73Preset.device);
    const gate = evaluateReflashGate({
      ownershipAuthorized: true,
      assessment,
      checksumResult: badResult,
      userConfirmedRisks: true,
    });
    expect(gate.allowed).toBe(false);
    expect(gate.reasons.some((r) => r.includes('SHA-256'))).toBe(true);
  });

  it('rejects malformed expected SHA-256 digests', async () => {
    const preset = SIMULATION_PRESETS[2];
    const invalidPkg = {...preset.firmware, expectedSha256: 'not-a-valid-hash'};
    const res = await verifyFirmwarePackage(invalidPkg);
    expect(res.verified).toBe(false);
    expect(res.errorMessage).toContain('malformed');
  });

  it('pauses recovery on boot-loop, firmware corruption, and lock-state errors', () => {
    const bootLoop = assessDeviceDiagnostics(SIMULATION_PRESETS[1].device);
    expect(bootLoop.requiresReflash).toBe(true);
    expect(bootLoop.severity).toBe('critical');

    const corrupted = assessDeviceDiagnostics(SIMULATION_PRESETS[2].device);
    expect(corrupted.requiresReflash).toBe(true);

    const lockError = assessDeviceDiagnostics(SIMULATION_PRESETS[3].device);
    expect(lockError.requiresReflash).toBe(true);

    const standardLocked = assessDeviceDiagnostics(SIMULATION_PRESETS[0].device);
    expect(standardLocked.requiresReflash).toBe(false);
    expect(standardLocked.severity).toBe('advisory');
  });

  it('enforces battery strictly > 50% before allowing firmware reflash', async () => {
    const lowBattPreset = SIMULATION_PRESETS.find((p) => p.id === 'bb5-5800-low-battery')!;
    const validChecksum = await verifyFirmwarePackage(lowBattPreset.firmware);

    // 31% battery must be blocked
    const assessment31 = assessDeviceDiagnostics(lowBattPreset.device);
    expect(assessment31.safety.batteryOkForReflash).toBe(false);
    expect(
      evaluateReflashGate({
        ownershipAuthorized: true,
        assessment: assessment31,
        checksumResult: validChecksum,
        userConfirmedRisks: true,
      }).allowed
    ).toBe(false);

    // Exactly 50% battery must also be blocked (strictly >50% required)
    const assessment50 = assessDeviceDiagnostics({...lowBattPreset.device, batteryPercent: 50});
    expect(assessment50.safety.batteryOkForReflash).toBe(false);

    // 51% battery passes
    const assessment51 = assessDeviceDiagnostics({...lowBattPreset.device, batteryPercent: 51});
    expect(assessment51.safety.batteryOkForReflash).toBe(true);
    expect(
      evaluateReflashGate({
        ownershipAuthorized: true,
        assessment: assessment51,
        checksumResult: validChecksum,
        userConfirmedRisks: true,
      }).allowed
    ).toBe(true);
  });

  it('blocks transitions if ownership authorization is not confirmed', () => {
    const preset = SIMULATION_PRESETS[0];
    let state = createInitialSessionState(preset.id);
    const snap = createDeviceSnapshot(preset.device, false);
    state = wizardSessionReducer(state, {
      type: 'DEVICE_CONNECTED',
      device: preset.device,
      firmware: preset.firmware,
      snapshot: snap,
    });
    // Attempt to advance without authorization
    const next = wizardSessionReducer(state, {type: 'PROCEED_TO_DIAGNOSE'});
    expect(next.step).toBe(2);
    expect(next.errorBanner).toContain('Ownership');
  });

  it('handles user cancelling the Reflash Confirmation Modal cleanly without starting flash', async () => {
    const n95 = SIMULATION_PRESETS.find((p) => p.id === 'bb5-n95-corrupted')!;
    let state = createInitialSessionState(n95.id);
    state = wizardSessionReducer(state, {type: 'SET_OWNERSHIP_AUTHORIZED', authorized: true});
    state = wizardSessionReducer(state, {
      type: 'DEVICE_CONNECTED',
      device: n95.device,
      firmware: n95.firmware,
      snapshot: createDeviceSnapshot(n95.device, true),
    });
    state = wizardSessionReducer(state, {type: 'PROCEED_TO_DIAGNOSE'});

    const checksum = await verifyFirmwarePackage(n95.firmware);
    state = wizardSessionReducer(state, {type: 'SET_CHECKSUM_RESULT', result: checksum});
    state = wizardSessionReducer(state, {type: 'OPEN_REFLASH_MODAL'});
    expect(state.reflashModalOpen).toBe(true);

    // User clicks Cancel Reflash
    state = wizardSessionReducer(state, {type: 'CANCEL_REFLASH_MODAL'});
    expect(state.reflashModalOpen).toBe(false);
    expect(state.reflashGate).toBe('awaiting_confirmation');
    expect(state.userConfirmedRisks).toBe(false);
    expect(state.step).toBe(3);
  });

  it('aborts safely when a cable disconnect occurs mid-flash', async () => {
    const n95 = SIMULATION_PRESETS.find((p) => p.id === 'bb5-n95-corrupted')!;
    let state = createInitialSessionState(n95.id);
    state = wizardSessionReducer(state, {type: 'SET_OWNERSHIP_AUTHORIZED', authorized: true});
    state = wizardSessionReducer(state, {
      type: 'DEVICE_CONNECTED',
      device: n95.device,
      firmware: n95.firmware,
      snapshot: createDeviceSnapshot(n95.device, true),
    });
    state = wizardSessionReducer(state, {type: 'PROCEED_TO_DIAGNOSE'});

    const checksum = await verifyFirmwarePackage(n95.firmware);
    state = wizardSessionReducer(state, {type: 'SET_CHECKSUM_RESULT', result: checksum});
    state = wizardSessionReducer(state, {type: 'OPEN_REFLASH_MODAL'});
    state = wizardSessionReducer(state, {type: 'CONFIRM_AND_START_REFLASH'});
    expect(state.reflashGate).toBe('flashing');

    state = wizardSessionReducer(state, {
      type: 'ABORT_DUE_TO_DISCONNECT',
      reason: 'USB cable disconnected during write cycle.',
    });
    expect(state.reflashGate).toBe('aborted');
    expect(state.activeDevice?.cableStability).toBe('disconnected');
    expect(state.errorBanner).toContain('disconnected');
  });

  it('computes known standard SHA-256 test vector accurately', async () => {
    const digest = await computeSha256Hex('abc');
    expect(digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
