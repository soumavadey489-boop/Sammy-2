import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  isPermissionsPolicyError,
  probeNokiaWebSerial,
  probeNokiaWebUSB,
} from '../hardwareTransport';

describe('Hardware Transport & Permissions-Policy Handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('recognizes Chromium Permissions-Policy SecurityError messages', () => {
    expect(
      isPermissionsPolicyError(
        new Error(
          "Failed to execute 'requestDevice' on 'USB': Access to the feature \"usb\" is disallowed by permissions policy."
        )
      )
    ).toBe(true);
    expect(isPermissionsPolicyError(new Error('No device selected.'))).toBe(false);
  });

  it('returns policyBlocked=true with actionable guidance when WebUSB is disallowed by iframe Permissions-Policy', async () => {
    vi.stubGlobal('navigator', {
      usb: {
        requestDevice: vi.fn().mockRejectedValue(
          new Error(
            "Failed to execute 'requestDevice' on 'USB': Access to the feature \"usb\" is disallowed by permissions policy."
          )
        ),
        getDevices: vi.fn().mockResolvedValue([]),
      },
    });

    const result = await probeNokiaWebUSB();
    expect(result.success).toBe(false);
    expect(result.policyBlocked).toBe(true);
    expect(result.blockedFeature).toBe('usb');
    expect(result.errorMessage).toContain('standalone browser tab');
  });

  it('returns policyBlocked=true when Web Serial is disallowed by iframe Permissions-Policy', async () => {
    vi.stubGlobal('navigator', {
      serial: {
        requestPort: vi.fn().mockRejectedValue(
          new Error(
            "Failed to execute 'requestPort' on 'Serial': Access to the feature \"serial\" is disallowed by permissions policy."
          )
        ),
      },
    });

    const result = await probeNokiaWebSerial();
    expect(result.success).toBe(false);
    expect(result.policyBlocked).toBe(true);
    expect(result.blockedFeature).toBe('serial');
    expect(result.errorMessage).toContain('standalone browser tab');
  });

  it('classifies a live Nokia WebUSB descriptor when browser permissions allow access', async () => {
    vi.stubGlobal('navigator', {
      usb: {
        requestDevice: vi.fn().mockResolvedValue({
          vendorId: 0x0421,
          productId: 0x0070,
          productName: 'Nokia N95 8GB RM-320',
          manufacturerName: 'Nokia',
          serialNumber: '35899801999999',
          opened: false,
          open: vi.fn(),
          close: vi.fn(),
        }),
        getDevices: vi.fn().mockResolvedValue([]),
      },
    });

    const result = await probeNokiaWebUSB();
    expect(result.success).toBe(true);
    expect(result.device?.platform).toBe('BB5');
    expect(result.device?.typeDesignator).toBe('RM-320');
    expect(result.device?.usbVid).toBe('0x0421');
  });
});
