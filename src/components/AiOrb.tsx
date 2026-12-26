import React, { useEffect, useRef } from 'react';
import { audioService } from '../services/audioService';
import { THEME_PALETTES } from '../services/deviceControlService';
import { OrbState, ThemeReactorKey } from '../services/types';

interface AiOrbProps {
  themeKey: ThemeReactorKey;
  orbState: OrbState;
  liveStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  whisperMode: boolean;
  wakeWordArmed?: boolean;
  onClick: () => void;
}

export const AiOrb: React.FC<AiOrbProps> = ({
  themeKey,
  orbState,
  liveStatus,
  whisperMode,
  wakeWordArmed = false,
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const palette = THEME_PALETTES[themeKey];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const size = 280;
      const targetPx = Math.round(size * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const { inputLevel, outputLevel, spectrum } = audioService.getOrbEnergy();

      const stateSynthetic =
        orbState === 'speaking'
          ? 0.28 + Math.sin(phase * 4.5) * 0.14
          : orbState === 'thinking'
            ? 0.18 + Math.cos(phase * 6) * 0.08
            : orbState === 'listening'
              ? 0.12 + Math.sin(phase * 2.5) * 0.06
              : 0.02;

      const energy = Math.min(
        1,
        Math.max(inputLevel * 1.9, outputLevel * 1.6, stateSynthetic)
      );

      const baseRadius = whisperMode ? 52 : 60;
      const dynamicRadius =
        orbState === 'listening'
          ? baseRadius + energy * 14 - Math.sin(phase * 3) * 3
          : baseRadius + energy * 18;

      // State accent ring tint
      const stateTint =
        orbState === 'thinking'
          ? '#A78BFA'
          : orbState === 'listening'
            ? '#38BDF8'
            : palette.primaryHex;

      // Ambient radial aura
      const aura = ctx.createRadialGradient(cx, cy, baseRadius * 0.2, cx, cy, size * 0.48);
      aura.addColorStop(0, `${stateTint}58`);
      aura.addColorStop(0.5, `${palette.secondaryHex}24`);
      aura.addColorStop(1, 'rgba(7, 9, 14, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Outer gyroscope ring 1 (accelerates during thinking)
      const gyroSpeed1 = orbState === 'thinking' ? 1.55 : orbState === 'speaking' ? 0.65 : 0.35;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase * gyroSpeed1);
      ctx.strokeStyle = `${stateTint}55`;
      ctx.lineWidth = orbState === 'thinking' ? 2 : 1.25;
      ctx.setLineDash(orbState === 'listening' ? [6, 6] : [18, 10, 5, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius + 38 + energy * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Outer gyroscope ring 2
      const gyroSpeed2 = orbState === 'thinking' ? -2.1 : orbState === 'listening' ? -0.9 : -0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase * gyroSpeed2);
      ctx.strokeStyle = `${palette.secondaryHex}66`;
      ctx.lineWidth = orbState === 'thinking' ? 1.75 : 1;
      ctx.setLineDash([8, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, baseRadius + 26 + energy * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Listening inward sonar ring
      if (orbState === 'listening') {
        const sonarProgress = (phase * 0.55) % 1;
        const sonarRadius = baseRadius + 46 * (1 - sonarProgress);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - sonarProgress) * 0.45})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, sonarRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Harmonic radial waveform filament
      ctx.beginPath();
      const points = 72;
      const harmonicFreq = orbState === 'speaking' ? 8 : orbState === 'thinking' ? 5 : 6;
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const specVal = spectrum[i % spectrum.length] || 0;
        const rippleAmp =
          orbState === 'speaking'
            ? 5 + energy * 14
            : orbState === 'listening'
              ? 3 + energy * 11
              : orbState === 'thinking'
                ? 4 + Math.sin(phase * 5) * 3
                : 1.5 + energy * 4;
        const ripple =
          Math.sin(angle * harmonicFreq + phase * 3.2) * rippleAmp +
          Math.cos(angle * 3 - phase * 2) * (1.5 + specVal * 16);
        const r = dynamicRadius + ripple;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = stateTint;
      ctx.lineWidth = orbState === 'speaking' ? 2.5 : 2;
      ctx.shadowColor = stateTint;
      ctx.shadowBlur = whisperMode ? 10 : orbState === 'speaking' ? 26 : 18;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Inner luminous plasma core
      const coreGrad = ctx.createRadialGradient(
        cx - 12,
        cy - 12,
        4,
        cx,
        cy,
        dynamicRadius * 0.85
      );
      coreGrad.addColorStop(0, '#FFFFFF');
      coreGrad.addColorStop(0.28, stateTint);
      coreGrad.addColorStop(0.75, `${palette.secondaryHex}CC`);
      coreGrad.addColorStop(1, 'rgba(7, 9, 14, 0.92)');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, dynamicRadius * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Live active ring pulse
      if (liveStatus === 'connected') {
        ctx.strokeStyle = '#FFFFFF88';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, dynamicRadius * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }

      const speedStep =
        reducedMotion
          ? 0.004
          : orbState === 'thinking'
            ? 0.055
            : orbState === 'speaking'
              ? 0.042 + energy * 0.03
              : orbState === 'listening'
                ? 0.032 + energy * 0.025
                : 0.018;

      phase += speedStep;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [palette, orbState, liveStatus, whisperMode]);

  const caption =
    liveStatus === 'connecting'
      ? 'Connecting Live Voice…'
      : orbState === 'thinking'
        ? 'Thinking · Processing Context'
        : orbState === 'speaking'
          ? 'Speaking · Speak or Tap to Interrupt'
          : orbState === 'listening'
            ? 'Listening · Smart Turn Detection Active'
            : wakeWordArmed
              ? 'Idle · Say "Hey Sofia" or Tap Core'
              : whisperMode
                ? 'Idle (Whisper) · Tap Core to Speak'
                : 'Idle · Tap Core to Start Live Voice';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        liveStatus === 'connected' ? 'Stop Live Voice Session' : 'Activate Sofia Live Voice'
      }
      className="group relative flex flex-col items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 transition-transform duration-200 active:scale-[0.98] cursor-pointer"
    >
      <canvas
        ref={canvasRef}
        className="w-[240px] h-[240px] sm:w-[280px] sm:h-[280px] pointer-events-none"
      />
      <span className="mt-1 text-xs font-medium text-slate-300 group-hover:text-white transition-colors">
        {caption}
      </span>
    </button>
  );
};
