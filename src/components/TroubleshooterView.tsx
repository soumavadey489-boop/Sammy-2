import React, {useState} from 'react';
import {CheckCircle2, HelpCircle, Laptop, Smartphone, Usb} from 'lucide-react';
import type {HostEnvironment} from '../types/nokia';

interface TroubleshooterViewProps {
  hostEnv: HostEnvironment;
  onGoToWizard: () => void;
}

type GuideOS = 'Windows' | 'macOS' | 'Android';

export const TroubleshooterView: React.FC<TroubleshooterViewProps> = ({hostEnv, onGoToWizard}) => {
  const defaultTab: GuideOS =
    hostEnv.os === 'macOS' ? 'macOS' : hostEnv.os === 'Android' ? 'Android' : 'Windows';
  const [selectedOS, setSelectedOS] = useState<GuideOS>(defaultTab);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const toggleStep = (id: string) => {
    setCheckedSteps((prev) => ({...prev, [id]: !prev[id]}));
  };

  const guides: Record<
    GuideOS,
    {
      title: string;
      summary: string;
      checklist: Array<{id: string; title: string; detail: string}>;
    }
  > = {
    Windows: {
      title: 'Windows 10 / 11 Driver & WinUSB Setup',
      summary:
        'Legacy Nokia phones need a data-capable driver (WinUSB for WebUSB, or FTDI/CH340 COM driver for F-Bus serial cables).',
      checklist: [
        {
          id: 'win-1',
          title: 'Use a direct motherboard USB 2.0/3.0 port',
          detail:
            'Avoid unpowered USB hubs. Legacy Nokia Pop-Port (DKU-2 / CA-53) and CA-101 cables are sensitive to USB voltage drops.',
        },
        {
          id: 'win-2',
          title: 'Install Nokia Connectivity Cable Driver or bind WinUSB via Zadig',
          detail:
            'For WebUSB access (VID 0x0421), ensure no legacy PC Suite service is locking the interface. If Windows shows an unknown device, bind the WinUSB driver using Zadig.',
        },
        {
          id: 'win-3',
          title: 'Verify USB-to-F-Bus COM port in Device Manager (DCT-3 / DCT-4)',
          detail:
            'For FTDI, CH340, or CP2102 F-Bus adapters, confirm a COM port appears under Ports (COM & LPT) with no yellow warning triangle, then use Web Serial in Chrome or Edge.',
        },
        {
          id: 'win-4',
          title: 'Charge battery above 50% and clean service pins',
          detail:
            'Wipe oxidized battery contacts or F-Bus service pads gently with isopropyl alcohol so the connection remains stable.',
        },
      ],
    },
    macOS: {
      title: 'macOS USB & F-Bus Serial Permissions',
      summary:
        'macOS includes built-in FTDI/CDC serial support on recent versions, while CH340 adapters and USB accessories require user approval.',
      checklist: [
        {
          id: 'mac-1',
          title: 'Approve "Allow accessory to connect" prompt on Apple Silicon Macs',
          detail:
            'Open System Settings → Privacy & Security → Allow accessories to connect and confirm your USB-C adapter or Nokia cable is permitted.',
        },
        {
          id: 'mac-2',
          title: 'Use Chrome or Edge (Safari does not expose WebUSB or Web Serial)',
          detail:
            'Chromium-based browsers provide native WebUSB and Web Serial device pickers required for hardware communication.',
        },
        {
          id: 'mac-3',
          title: 'Check FTDI / CH340 driver availability for DCT-3 F-Bus cables',
          detail:
            'Verify the adapter enumerates under /dev/cu.usbserial-* (Apple includes FTDI/CP210x drivers; CH340 cables may need the WCH macOS DriverKit extension).',
        },
        {
          id: 'mac-4',
          title: 'Close conflicting serial monitors or virtual machines',
          detail:
            'Only one application can hold an exclusive handle to a USB interface or serial port at a time.',
        },
      ],
    },
    Android: {
      title: 'Android Phone & Tablet USB OTG Setup',
      summary:
        'Android supports WebUSB directly in Chrome over a USB-C / Micro-USB OTG adapter — no root access required.',
      checklist: [
        {
          id: 'and-1',
          title: 'Enable OTG Connection in Android System Settings (if applicable)',
          detail:
            'Some manufacturers (OnePlus, OPPO, Xiaomi, Vivo) automatically disable USB OTG after 10 minutes of inactivity. Re-enable OTG Storage / USB Host in Settings.',
        },
        {
          id: 'and-2',
          title: 'Use a verified data-capable USB OTG adapter',
          detail:
            'Charge-only cables will power the phone without exposing USB data lines (D+ / D-). Use a proper USB-C OTG adapter with your Nokia CA-101 / CA-53 cable.',
        },
        {
          id: 'and-3',
          title: 'Grant the Android USB Host permission popup',
          detail:
            'When you tap "Connect via WebUSB", accept both Chrome’s device chooser and Android’s system prompt allowing Chrome to access the Nokia USB device.',
        },
        {
          id: 'and-4',
          title: 'Keep Android device battery above 40% to sustain OTG bus power',
          detail:
            'Android phones power the OTG bus from their own battery; disable battery saver mode during servicing.',
        },
      ],
    },
  };

  const activeGuide = guides[selectedOS];

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Driver &amp; USB OTG Troubleshooting Assistant
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Step-by-step setup checks for Windows WinUSB/COM drivers, macOS USB accessory permissions, and Android
            USB OTG Host access.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToWizard}
          className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#124191] px-4 py-2 text-sm font-medium text-white hover:bg-[#0d3170] whitespace-nowrap shrink-0"
        >
          Return to Wizard
        </button>
      </div>

      {/* Live Browser Capability Diagnostics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Detected Host Platform</div>
          <div className="mt-1.5 font-mono text-base font-semibold text-slate-900">
            {hostEnv.os} · {hostEnv.formFactor}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {hostEnv.isSecureContext ? 'HTTPS secure context active' : 'Requires HTTPS or localhost for USB APIs'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">WebUSB API (Desktop + Android OTG)</div>
          <div
            className={`mt-1.5 font-mono text-base font-semibold ${
              hostEnv.usbPolicyAllowed
                ? 'text-emerald-700'
                : hostEnv.supportsWebUSB
                  ? 'text-amber-700'
                  : 'text-amber-700'
            }`}
          >
            {hostEnv.usbPolicyAllowed
              ? '● Ready'
              : hostEnv.supportsWebUSB && hostEnv.isInIframe
                ? '▲ Blocked in Preview Frame'
                : '▲ Not Detected'}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {hostEnv.usbPolicyAllowed
              ? 'Ready to request Nokia VID 0x0421 devices.'
              : hostEnv.supportsWebUSB && hostEnv.isInIframe
                ? 'Embedded preview frames disallow "usb". Open in a standalone browser tab to connect.'
                : 'Use Chrome/Edge on Windows, macOS, or Android.'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Web Serial API (F-Bus Adapters)</div>
          <div
            className={`mt-1.5 font-mono text-base font-semibold ${
              hostEnv.serialPolicyAllowed
                ? 'text-emerald-700'
                : hostEnv.supportsWebSerial && hostEnv.isInIframe
                  ? 'text-amber-700'
                  : 'text-slate-700'
            }`}
          >
            {hostEnv.serialPolicyAllowed
              ? '● Ready'
              : hostEnv.supportsWebSerial && hostEnv.isInIframe
                ? '▲ Blocked in Preview Frame'
                : '○ Desktop Chromium Only'}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {hostEnv.serialPolicyAllowed
              ? 'Supports FTDI, CH340, CP2102, and PL2303 F-Bus cables.'
              : hostEnv.supportsWebSerial && hostEnv.isInIframe
                ? 'Open in a standalone browser tab to enable Web Serial port selection.'
                : 'On Android tablets/phones, connect via WebUSB OTG.'}
          </p>
        </div>
      </div>

      {/* OS Selector Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
          {(
            [
              ['Windows', Laptop],
              ['macOS', Usb],
              ['Android', Smartphone],
            ] as Array<[GuideOS, React.ComponentType<{className?: string}>]>
          ).map(([osKey, Icon]) => (
            <button
              key={osKey}
              type="button"
              onClick={() => setSelectedOS(osKey)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                selectedOS === osKey
                  ? 'bg-[#124191] text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {osKey}
            </button>
          ))}
        </div>

        <div className="p-6">
          <div className="flex items-start gap-3">
            <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#124191]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{activeGuide.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{activeGuide.summary}</p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-200 border-t border-slate-200">
            {activeGuide.checklist.map((step, index) => {
              const checked = Boolean(checkedSteps[step.id]);
              return (
                <label
                  key={step.id}
                  className="flex min-h-[56px] cursor-pointer items-start gap-3.5 py-4"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStep(step.id)}
                    className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 accent-[#124191]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400 tabular-nums">0{index + 1}.</span>
                      <span
                        className={`text-sm font-semibold ${
                          checked ? 'text-emerald-800 line-through' : 'text-slate-900'
                        }`}
                      >
                        {step.title}
                      </span>
                      {checked && <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.detail}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
