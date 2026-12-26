import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Gamepad2,
  Moon,
  Play,
  Square,
  Sun,
  Terminal,
} from 'lucide-react';
import { deviceControlService, THEME_PALETTES } from '../services/deviceControlService';
import { geminiLiveService } from '../services/geminiLiveService';
import {
  DeviceDiagnostics,
  EventReminder,
  LifeNote,
  PersonaMode,
  ThemeReactorKey,
  VoiceRoutine,
} from '../services/types';

interface ModesRoutinesProps {
  themeKey: ThemeReactorKey;
  personaMode: PersonaMode;
  roastMode: boolean;
  routines: VoiceRoutine[];
  pomodoroSecondsLeft: number;
  pomodoroRunning: boolean;
  diagnostics: DeviceDiagnostics;
  notes: LifeNote[];
  events: EventReminder[];
  onChangePersona: (mode: PersonaMode) => void;
  onToggleRoast: () => void;
  onSelectTheme: (key: ThemeReactorKey) => void;
  onToggleRoutine: (routineId: string) => void;
  onResetPomodoro: () => void;
  onSpeakBriefing: (text: string) => void;
}

export const ModesRoutines: React.FC<ModesRoutinesProps> = ({
  themeKey,
  personaMode,
  roastMode,
  routines,
  pomodoroSecondsLeft,
  pomodoroRunning,
  diagnostics,
  notes,
  events,
  onChangePersona,
  onToggleRoast,
  onSelectTheme,
  onToggleRoutine,
  onResetPomodoro,
  onSpeakBriefing,
}) => {
  const [briefingType, setBriefingType] = useState<'morning' | 'night'>('morning');
  const [briefingText, setBriefingText] = useState('');
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [briefingError, setBriefingError] = useState('');
  const [copiedCmdId, setCopiedCmdId] = useState<string | null>(null);
  const [termuxOutput, setTermuxOutput] = useState('');

  const palette = THEME_PALETTES[themeKey];
  const termuxScripts = deviceControlService.getTermuxScriptTemplates();

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleGenerateBriefing = async (type: 'morning' | 'night') => {
    setBriefingType(type);
    setLoadingBriefing(true);
    setBriefingError('');
    try {
      const text = await geminiLiveService.generateBriefing({
        type,
        deviceSnapshot: diagnostics,
        notesSummary: notes
          .filter((n) => !n.locked)
          .slice(0, 4)
          .map((n) => `${n.title}: ${n.content}`)
          .join('\n'),
        eventsSummary: events
          .filter((e) => !e.completed)
          .map((e) => `${e.title} on ${e.dateIso}`)
          .join(', '),
      });
      setBriefingText(text);
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : 'Failed to generate briefing');
    } finally {
      setLoadingBriefing(false);
    }
  };

  const handleCopyTermux = (id: string, command: string) => {
    navigator.clipboard.writeText(command);
    setCopiedCmdId(id);
    setTimeout(() => setCopiedCmdId(null), 1800);
  };

  const handleSimulateTermux = (title: string, command: string) => {
    setTermuxOutput(
      `Queued in Termux Intent Bridge (${title}):\n$ ${command}\nStatus: Ready for Android Termux:Tasker execution`
    );
  };

  return (
    <div className="space-y-6">
      {/* Persona & Dynamic Theme Reactor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                Conversational Persona & Tone
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Switches Sofia’s emotional intelligence, fillers, and optional auto-voice profile.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleRoast}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                roastMode
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                  : 'bg-[#07090E] border-white/10 text-slate-300'
              }`}
            >
              <Flame className="w-4 h-4" />
              Sarcasm / Roast: {roastMode ? 'Active' : 'Off'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: 'normal' as PersonaMode,
                title: 'Normal / JARVIS Focus',
                desc: 'Calm, intelligent, crisp life & engineering assistant.',
              },
              {
                id: 'best_friend' as PersonaMode,
                title: 'Best Friend',
                desc: 'Energetic, playful banter, supportive hype & natural fillers.',
              },
              {
                id: 'gf' as PersonaMode,
                title: 'GF Mode',
                desc: 'Expressive, affectionate, teasing, attentive to your mood.',
              },
              {
                id: 'wife' as PersonaMode,
                title: 'Wife / Partner',
                desc: 'Deeply caring, grounded, watches your rest and late-night balance.',
              },
            ].map((item) => {
              const active = personaMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangePersona(item.id)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#131926] border-white/25'
                      : 'bg-[#07090E] border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-100">{item.title}</span>
                    {active && (
                      <span className="text-xs font-medium" style={{ color: palette.primaryHex }}>
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
          <h2 className="text-lg font-semibold text-slate-100">Dynamic Theme Reactor</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Orb and waveform colors react automatically to mode, or lock a reactor palette below.
          </p>

          <div className="space-y-2.5">
            {Object.values(THEME_PALETTES).map((p) => {
              const active = themeKey === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => onSelectTheme(p.key)}
                  className={`w-full p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#131926] border-white/25'
                      : 'bg-[#07090E] border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-4 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: p.primaryHex }}
                    />
                    <div className="text-left">
                      <div className="text-sm font-medium text-slate-100">{p.label}</div>
                      <div className="text-xs text-slate-400">{p.badgeText}</div>
                    </div>
                  </div>
                  {active && (
                    <span className="text-xs font-mono" style={{ color: p.primaryHex }}>
                      Selected
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Custom Voice Routines + Focus Pomodoro */}
      <section className="rounded-2xl bg-[#0D111A] border border-white/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Custom Voice Routines</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Trigger via voice command or toggle directly to configure device state and timers.
            </p>
          </div>
          <div className="flex items-center gap-3 px-4 py-2 rounded-xl bg-[#07090E] border border-white/10">
            <Clock className="w-4 h-4 text-sky-400" />
            <span className="text-xs text-slate-400">Focus Pomodoro</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
              {formatTimer(pomodoroSecondsLeft)}
            </span>
            {pomodoroRunning && (
              <button
                type="button"
                onClick={onResetPomodoro}
                className="text-xs text-sky-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {routines.map((routine) => {
            const Icon =
              routine.id === 'gaming'
                ? Gamepad2
                : routine.id === 'night'
                  ? Moon
                  : Clock;

            return (
              <div
                key={routine.id}
                className={`rounded-xl p-5 border flex flex-col justify-between gap-4 ${
                  routine.active
                    ? 'bg-[#131926] border-white/25'
                    : 'bg-[#07090E] border-white/8'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-sky-400" />
                      <h3 className="text-base font-semibold text-slate-100">{routine.name}</h3>
                    </div>
                    <span className="text-xs text-slate-400">
                      {routine.active ? 'Running' : 'Standby'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{routine.description}</p>
                  <ul className="mt-3 space-y-1.5">
                    {routine.steps.map((step) => (
                      <li
                        key={step}
                        className="text-xs text-slate-300 flex items-center gap-2"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleRoutine(routine.id)}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  style={
                    routine.active
                      ? { backgroundColor: '#EF4444', color: '#FFFFFF' }
                      : { backgroundColor: palette.primaryHex, color: '#07090E' }
                  }
                >
                  {routine.active ? (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      Deactivate {routine.name}
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Activate {routine.name}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Smart Briefings + Termux Script Bridge */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Smart Morning & Night Briefings
            </h2>
            <p className="text-xs text-slate-400 mt-1 mb-4">
              Combines live battery/network readiness, upcoming events, and your saved Vault ideas.
            </p>

            <div className="flex flex-wrap gap-2.5 mb-4">
              <button
                type="button"
                onClick={() => handleGenerateBriefing('morning')}
                disabled={loadingBriefing}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#07090E] border border-white/12 hover:border-white/30 text-xs font-medium text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Sun className="w-4 h-4 text-amber-400" />
                Morning Briefing
              </button>
              <button
                type="button"
                onClick={() => handleGenerateBriefing('night')}
                disabled={loadingBriefing}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#07090E] border border-white/12 hover:border-white/30 text-xs font-medium text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Moon className="w-4 h-4 text-violet-400" />
                Night Recap Briefing
              </button>
            </div>

            {briefingError && (
              <p className="text-xs text-rose-400 mb-3">{briefingError}</p>
            )}

            <div className="min-h-[160px] p-4 rounded-xl bg-[#07090E] border border-white/8 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
              {loadingBriefing
                ? `Synthesizing ${briefingType} briefing…`
                : briefingText ||
                  'Select Morning or Night Briefing to generate a live summary from your system status and Life Note Vault.'}
            </div>
          </div>

          {briefingText && (
            <button
              type="button"
              onClick={() => onSpeakBriefing(briefingText)}
              className="mt-4 min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-slate-950 self-start cursor-pointer"
              style={{ backgroundColor: palette.primaryHex }}
            >
              Read Briefing Aloud
            </button>
          )}
        </section>

        <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
          <div className="flex items-center gap-2 mb-1">
            <Terminal className="w-4 h-4 text-sky-400" />
            <h2 className="text-lg font-semibold text-slate-100">Termux Script Bridge</h2>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Authorized local Android Termux shell actions triggered by voice or one-tap dispatch.
          </p>

          <div className="space-y-3">
            {termuxScripts.map((script) => (
              <div
                key={script.id}
                className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-100">{script.title}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyTermux(script.id, script.command)}
                      className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedCmdId === script.id ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSimulateTermux(script.title, script.command)}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-xs text-sky-300 cursor-pointer"
                    >
                      Dispatch
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-400">{script.description}</p>
                <pre className="text-[11px] font-mono text-slate-300 bg-black/40 p-2 rounded-lg overflow-x-auto">
                  {script.command}
                </pre>
              </div>
            ))}
          </div>

          {termuxOutput && (
            <pre className="mt-3 p-3 rounded-xl bg-black/60 border border-sky-500/20 text-xs font-mono text-sky-300 whitespace-pre-wrap">
              {termuxOutput}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
};
