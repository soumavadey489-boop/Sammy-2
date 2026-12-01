import React from 'react';
import {CheckCircle2, Cpu, Wrench} from 'lucide-react';
import {PLATFORM_METADATA} from '../services/platformClassifier';
import type {NokiaPlatform} from '../types/nokia';

interface HardwareMatrixViewProps {
  onGoToWizard: () => void;
}

const SUPPORTED_PLATFORMS: Array<{
  platform: Exclude<NokiaPlatform, 'UNKNOWN'>;
  designators: string;
  examples: string;
  transport: string;
}> = [
  {
    platform: 'DCT-3',
    designators: 'NHM-*, NSM-*, NSE-*, NPM-*',
    examples: 'Nokia 3310 (NHM-5), 8210 (NSM-3), 6210 (NPE-3), 3410 (NHM-2)',
    transport: 'Web Serial (115200 bps FTDI/CH340 F-Bus)',
  },
  {
    platform: 'DCT-4',
    designators: 'NHL-*, RH-*, NPL-*, Early RM-* (e.g. RM-72)',
    examples: 'Nokia 1100 (RH-18), 6600 (NHL-10), 6230i (RM-72), 3100 (RH-19)',
    transport: 'WebUSB (DKU-2 / CA-53) or Web Serial F-Bus',
  },
  {
    platform: 'BB5',
    designators: 'RM-* (2005–2010), RA-*, RX-*',
    examples: 'Nokia N73 (RM-133), N95 8GB (RM-320), E71 (RM-346), 5800 XM (RM-356)',
    transport: 'WebUSB (Nokia VID 0x0421 · Desktop & Android OTG)',
  },
];

const SOFTWARE_VERIFIED_ITEMS = [
  '4-Step Responsive Servicing Wizard (Desktop 1440px, Tablet, Android Phone)',
  'Nokia Platform Classifier (DCT-3 / DCT-4 / BB5 including early DCT-4 RM-72 exceptions)',
  'Device Ownership & Authorization mandatory lock before recovery or reflash',
  'Pre-Recovery Metadata Snapshot persistence in localStorage + JSON report download',
  'Smart Major-Issue Detector (boot-loop, firmware corruption, lock-state error auto-pause)',
  'Pre-Flash Safety Gates (Battery >50% check & Cable Stability check)',
  'Genuine Web Crypto SHA-256 Firmware Checksum Verification (blocks corrupted/tampered files)',
  'Mandatory Reflash Consequences & Confirmation Modal (cancel leaves device untouched)',
  'Mid-operation Cable Disconnect Safe Abort handling',
  'PWA Manifest, Offline Service Worker, and In-App Install Prompt',
];

const PHYSICAL_HARDWARE_ITEMS = [
  'Live electrical F-Bus / M-Bus pin handshake on physical DCT-3 handsets (e.g., 3310 battery service pads)',
  'Windows WinUSB / Zadig interface claim and Nokia Connectivity Cable Driver binding on a physical PC',
  'Physical Android USB OTG Host permission dialog and bus power stability with a real Nokia CA-101 / CA-53 cable',
  'Low-level BB5 / DCT-4 flash loader binary transfer (MCU/PPM/CNT write cycles) to live NAND/NOR flash chips',
];

export const HardwareMatrixView: React.FC<HardwareMatrixViewProps> = ({onGoToWizard}) => {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Nokia 2000–2010 Compatibility &amp; Verification Scope
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Supported legacy architectures alongside an explicit, transparent boundary between automated software
            verification and physical cable/handset testing.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToWizard}
          className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#124191] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d3170] whitespace-nowrap shrink-0"
        >
          Open Servicing Wizard
        </button>
      </div>

      {/* Platform Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-5 py-3.5">Platform</th>
              <th className="px-5 py-3.5">Type Designators</th>
              <th className="px-5 py-3.5">Representative Models</th>
              <th className="px-5 py-3.5">Transport &amp; Servicing Scope</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {SUPPORTED_PLATFORMS.map((row) => (
              <tr key={row.platform} className="align-top">
                <td className="px-5 py-4">
                  <div className="font-mono text-sm font-semibold text-[#124191]">{row.platform}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{PLATFORM_METADATA[row.platform].era}</div>
                </td>
                <td className="px-5 py-4 font-mono text-xs text-slate-800">{row.designators}</td>
                <td className="px-5 py-4 text-slate-700">{row.examples}</td>
                <td className="px-5 py-4">
                  <div className="font-medium text-slate-900">{row.transport}</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {PLATFORM_METADATA[row.platform].servicingFlow}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Honest Verification Boundary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Verified in Software &amp; Automated Tests
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            Fully implemented, runnable in Simulation Mode, and covered by Vitest unit tests plus TypeScript/Vite build
            verification.
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
            {SOFTWARE_VERIFIED_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-700" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Requires Physical Nokia Hardware + Cable to Test
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            Real browser WebUSB / Web Serial calls are implemented in code, but physical signal verification cannot be
            simulated without a real phone and adapter.
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
            {PHYSICAL_HARDWARE_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Cpu className="mt-1 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
