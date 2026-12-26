import React, { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Lock,
  Mic,
  ShieldCheck,
  Smartphone,
  Terminal,
  Unlock,
} from 'lucide-react';
import { audioService } from '../services/audioService';
import { deviceControlService, THEME_PALETTES } from '../services/deviceControlService';
import { SecurityConfig, ThemeReactorKey } from '../services/types';
import { PWAInstallButton } from './PWAInstallButton';

interface EngineSecurityProps {
  themeKey: ThemeReactorKey;
  forceModel: 'auto' | 'gemini-helium' | 'gemini-4-hydrogen';
  security: SecurityConfig;
  vaultUnlocked: boolean;
  onChangeForceModel: (mode: 'auto' | 'gemini-helium' | 'gemini-4-hydrogen') => void;
  onUpdateSecurity: (next: SecurityConfig) => void;
  onToggleVaultLock: () => void;
}

const CAPACITOR_SCRIPT = `#!/usr/bin/env bash
set -euo pipefail
echo "=== Sofia AI: Android APK & AAB Build Pipeline ==="
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android || true
npx cap sync android

cd android
chmod +x gradlew
./gradlew assembleDebug
./gradlew bundleRelease
mkdir -p ../src/android-outputs
cp app/build/outputs/apk/debug/app-debug.apk ../src/android-outputs/sofia-ai-debug.apk
cp app/build/outputs/bundle/release/app-release.aab ../src/android-outputs/sofia-ai-release.aab
echo "APK: src/android-outputs/sofia-ai-debug.apk"
echo "AAB: src/android-outputs/sofia-ai-release.aab"`;

export const EngineSecurity: React.FC<EngineSecurityProps> = ({
  themeKey,
  forceModel,
  security,
  vaultUnlocked,
  onChangeForceModel,
  onUpdateSecurity,
  onToggleVaultLock,
}) => {
  const [enrolling, setEnrolling] = useState(false);
  const [enrollStatus, setEnrollStatus] = useState('');
  const [offlineCmd, setOfflineCmd] = useState('');
  const [offlineOutput, setOfflineOutput] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const palette = THEME_PALETTES[themeKey];

  const handleEnrollVoicePrint = async () => {
    setEnrolling(true);
    setEnrollStatus('Speak clearly for 2 seconds: "Sofia, verify my voice profile."');
    try {
      const signature = await audioService.captureVoiceSignature(2200);
      onUpdateSecurity({
        ...security,
        voicePrintEnrolled: true,
        voicePrintSignature: signature,
      });
      setEnrollStatus(`Enrolled signature ${signature}`);
    } catch (err) {
      setEnrollStatus(
        err instanceof Error ? err.message : 'Microphone access required to enroll voiceprint'
      );
    } finally {
      setEnrolling(false);
    }
  };

  const handleTestOffline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineCmd.trim()) return;
    const res = deviceControlService.executeOfflineCommand(offlineCmd.trim());
    setOfflineOutput(
      res.handled
        ? `[${res.actionTag}] ${res.responseText}`
        : 'No local offline pattern matched. Try: "flashlight on", "set alarm", "volume up", or "time".'
    );
  };

  const copyBuildScript = () => {
    navigator.clipboard.writeText(CAPACITOR_SCRIPT);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Smart AI Router & Voice-Print Security Lock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-sky-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Multi-AI Auto-Switcher & Tools
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Routes lightweight daily chats to Flash (Gemini Helium) and heavy coding or deep analysis to Gemini 4 Hydrogen automatically.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'auto', label: 'Smart Auto-Router', desc: 'Optimizes speed & depth' },
                { id: 'gemini-helium', label: 'Fast Flash', desc: 'gemini-helium' },
                { id: 'gemini-4-hydrogen', label: 'Deep Reasoning', desc: 'gemini-4-hydrogen' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeForceModel(opt.id)}
                className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                  forceModel === opt.id
                    ? 'bg-[#131926] border-white/25'
                    : 'bg-[#07090E] border-white/8 hover:border-white/20'
                }`}
              >
                <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                <div className="text-[11px] font-mono text-slate-400 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-white/8">
            <div className="text-xs font-medium text-slate-400 mb-2">
              Active Function Calling & Android Device Tools
            </div>
            <div className="text-xs font-mono text-slate-300 leading-relaxed">
              google_search · openApp · sendMessage · makeCall · playYouTubeOrMusic · smartHomeControl · setAlarm · adjustDeviceControl · toggleSystemSetting · rememberUserFact · saveLifeNote · openWebsite · getCurrentTime · getDeviceInformation · calculate · controlMedia
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              <h2 className="text-lg font-semibold text-slate-100">
                Voice-Print Security Lock
              </h2>
            </div>
            <button
              type="button"
              onClick={onToggleVaultLock}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#07090E] border border-white/12 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {vaultUnlocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                  Vault Unlocked (Lock)
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  Vault Locked
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Owner Name</label>
              <input
                type="text"
                value={security.ownerName}
                onChange={(e) =>
                  onUpdateSecurity({ ...security, ownerName: e.target.value })
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Fallback PIN</label>
              <input
                type="text"
                maxLength={8}
                value={security.pinCode}
                onChange={(e) =>
                  onUpdateSecurity({ ...security, pinCode: e.target.value })
                }
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-sm font-mono text-slate-100"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-200">
                {security.voicePrintEnrolled
                  ? `Voice-Print Active (${security.voicePrintSignature})`
                  : 'No Voice-Print Enrolled Yet'}
              </div>
              {enrollStatus && (
                <div className="text-xs text-sky-400 mt-0.5">{enrollStatus}</div>
              )}
            </div>

            <button
              type="button"
              onClick={handleEnrollVoicePrint}
              disabled={enrolling}
              className="min-h-[40px] px-4 rounded-xl text-xs font-medium text-slate-950 flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: palette.primaryHex }}
            >
              <Mic className="w-3.5 h-3.5" />
              {enrolling ? 'Recording Sample…' : 'Enroll Voice-Print'}
            </button>
          </div>
        </section>
      </div>

      {/* Row 2: Offline Fallback Commands & Android APK/AAB Build Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Offline Fallback Command Tester
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Executes flashlight, alarm, volume, time, and call intents locally when internet is unavailable.
          </p>

          <form onSubmit={handleTestOffline} className="flex gap-2">
            <input
              type="text"
              value={offlineCmd}
              onChange={(e) => setOfflineCmd(e.target.value)}
              placeholder='Try "flashlight on" or "কয়টা বাজে"'
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-white/12 hover:bg-white/18 text-xs font-medium text-white cursor-pointer"
            >
              Run Local
            </button>
          </form>

          {offlineOutput && (
            <div className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 text-xs font-mono text-sky-300">
              {offlineOutput}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <h2 className="text-lg font-semibold text-slate-100">
                Android PWA, APK & AAB Packaging
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <PWAInstallButton />
              <button
                type="button"
                onClick={copyBuildScript}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedScript ? 'Copied Script' : 'Copy Build Script'}
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Install Sofia AI directly on Android Chrome via PWA, or compile native APK & AAB binaries into both <code className="text-slate-200">src/android-outputs/</code> and <code className="text-slate-200">sre/</code> using <code className="text-slate-200">android-build/build-android.sh</code> or the GitHub Actions workflow. Packaged APKs automatically route AI calls to your hosted Cloud Run backend.
          </p>

          <pre className="p-4 rounded-xl bg-[#07090E] border border-white/8 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
            {CAPACITOR_SCRIPT}
          </pre>
        </section>
      </div>
    </div>
  );
};
