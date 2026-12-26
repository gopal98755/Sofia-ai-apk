import React, { useState } from 'react';
import { Check, Play, Save, Sliders, Square, Volume2 } from 'lucide-react';
import { audioService } from '../services/audioService';
import { THEME_PALETTES } from '../services/deviceControlService';
import {
  ThemeReactorKey,
  TtsEngine,
  VoiceId,
  VoiceMixerSettings,
  VoicePreset,
} from '../services/types';
import { VOICE_PROFILES, voiceRouterService } from '../services/voiceRouterService';

interface VoiceStudioProps {
  themeKey: ThemeReactorKey;
  activeVoiceId: VoiceId;
  mixer: VoiceMixerSettings;
  presets: VoicePreset[];
  whisperMode: boolean;
  onSelectVoice: (id: VoiceId) => void;
  onUpdateMixer: (next: VoiceMixerSettings) => void;
  onSavePreset: (name: string) => void;
  onApplyPreset: (preset: VoicePreset) => void;
}

export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  themeKey,
  activeVoiceId,
  mixer,
  presets,
  whisperMode,
  onSelectVoice,
  onUpdateMixer,
  onSavePreset,
  onApplyPreset,
}) => {
  const [playingVoiceId, setPlayingVoiceId] = useState<VoiceId | null>(null);
  const [engineNotice, setEngineNotice] = useState<string>('');
  const [presetName, setPresetName] = useState('');
  const palette = THEME_PALETTES[themeKey];

  const handlePlaySample = async (voiceId: VoiceId) => {
    if (playingVoiceId === voiceId) {
      audioService.stopOutputPlayback();
      setPlayingVoiceId(null);
      return;
    }

    const profile = VOICE_PROFILES.find((v) => v.id === voiceId);
    if (!profile) return;

    setPlayingVoiceId(voiceId);
    setEngineNotice('');
    try {
      const res = await voiceRouterService.speak(profile.sampleLine, voiceId, mixer, {
        whisperMode,
        onFallbackUsed: (reason) => setEngineNotice(`Fallback active: ${reason}`),
      });
      setEngineNotice(`Played via ${res.engineUsed}`);
    } finally {
      setPlayingVoiceId(null);
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    onSavePreset(presetName.trim());
    setPresetName('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Hybrid Engine Routing */}
      <div className="rounded-2xl bg-[#0D111A] border border-white/10 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">
            Multi-Voice Engine & Custom Voice Studio
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Six distinct Gemini female voice profiles with real-time Pitch, Speed, and Warmth DSP tuning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
            {(
              [
                { id: 'gemini_live', label: 'Gemini Live / 3.8 TTS' },
                { id: 'regional_accent', label: 'Regional Expressive' },
                { id: 'offline_neural', label: 'Offline Neural' },
              ] as Array<{ id: TtsEngine; label: string }>
            ).map((eng) => (
              <button
                key={eng.id}
                type="button"
                onClick={() => onUpdateMixer({ ...mixer, ttsEngine: eng.id })}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  mixer.ttsEngine === eng.id
                    ? 'bg-white/12 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {eng.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateMixer({ ...mixer, autoSwitchByMode: !mixer.autoSwitchByMode })
            }
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              mixer.autoSwitchByMode
                ? 'bg-white/10 border-white/25 text-white'
                : 'bg-[#07090E] border-white/10 text-slate-400'
            }`}
          >
            Smart Mode Auto-Switch: {mixer.autoSwitchByMode ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {engineNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[#0D111A] border border-white/10 text-xs text-slate-300 flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-sky-400" />
          <span>{engineNotice}</span>
        </div>
      )}

      {/* 6 Voice Profile Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {VOICE_PROFILES.map((voice) => {
          const isSelected = activeVoiceId === voice.id;
          const isPlaying = playingVoiceId === voice.id;
          return (
            <div
              key={voice.id}
              className={`rounded-2xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                isSelected
                  ? 'bg-[#131926] border-white/25'
                  : 'bg-[#0D111A] border-white/10 hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-100">{voice.name}</h3>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {voice.accentLabel} · Gemini Voice: {voice.geminiVoice}
                    </div>
                  </div>
                  {isSelected && (
                    <span
                      className="text-xs font-medium flex items-center gap-1"
                      style={{ color: palette.primaryHex }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      Active
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-300 mt-3 leading-relaxed">{voice.tagline}</p>

                <p className="mt-3 text-xs text-slate-400 italic leading-relaxed">
                  “{voice.sampleLine}”
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-3 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => handlePlaySample(voice.id)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#07090E] border border-white/12 hover:border-white/30 text-xs font-medium text-slate-100 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Square className="w-3.5 h-3.5 text-rose-400" />
                      Stop Sample
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-sky-400" />
                      Play Sample
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectVoice(voice.id)}
                  className="flex-1 min-h-[40px] px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  style={
                    isSelected
                      ? { backgroundColor: palette.primaryHex, color: '#07090E' }
                      : { backgroundColor: 'rgba(255,255,255,0.06)', color: '#E2E8F0' }
                  }
                >
                  {isSelected ? 'Selected' : 'Use Voice'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Voice Mixer & Saved Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <Sliders className="w-4 h-4 text-sky-400" />
              <h3 className="text-base font-semibold text-slate-100">Custom Voice Tuner</h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateMixer({ ...mixer, pitch: 1.0, speed: 1.0, warmth: 35 })
              }
              className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Reset Defaults
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Pitch</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {mixer.pitch.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.01}
                value={mixer.pitch}
                onChange={(e) => onUpdateMixer({ ...mixer, pitch: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Speaking Speed</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {mixer.speed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.01}
                value={mixer.speed}
                onChange={(e) => onUpdateMixer({ ...mixer, speed: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-300 font-medium">Warmth & Breathiness</span>
                <span className="font-mono tabular-nums text-slate-400">{mixer.warmth}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={mixer.warmth}
                onChange={(e) => onUpdateMixer({ ...mixer, warmth: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </div>

          <form onSubmit={handleSavePreset} className="mt-6 pt-5 border-t border-white/8 flex gap-2.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name (e.g., Late Night Ananya)"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
            <button
              type="submit"
              disabled={!presetName.trim()}
              className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Preset
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
          <h3 className="text-base font-semibold text-slate-100 mb-3">Saved Voice Presets</h3>
          {presets.length === 0 ? (
            <p className="text-sm text-slate-400">
              Adjust Pitch, Speed, and Warmth sliders on the left and save custom voice presets for quick switching.
            </p>
          ) : (
            <div className="space-y-2.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyPreset(p)}
                  className="w-full text-left p-3.5 rounded-xl bg-[#07090E] border border-white/8 hover:border-white/25 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-100">{p.name}</span>
                    <span className="text-xs font-mono text-sky-400 capitalize">{p.voiceId}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                    Pitch {p.pitch.toFixed(2)}x · Speed {p.speed.toFixed(2)}x · Warmth {p.warmth}%
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
