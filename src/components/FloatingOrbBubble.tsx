import React, { useRef, useState } from 'react';
import { Mic, Send, Sparkles, X } from 'lucide-react';
import { THEME_PALETTES } from '../services/deviceControlService';
import { ThemeReactorKey } from '../services/types';

interface FloatingOrbBubbleProps {
  visible: boolean;
  themeKey: ThemeReactorKey;
  liveConnected: boolean;
  onToggleLive: () => void;
  onQuickSend: (text: string) => Promise<string>;
  onCloseOverlay: () => void;
}

export const FloatingOrbBubble: React.FC<FloatingOrbBubbleProps> = ({
  visible,
  themeKey,
  liveConnected,
  onToggleLive,
  onQuickSend,
  onCloseOverlay,
}) => {
  const [pos, setPos] = useState({ x: 24, y: 120 });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(false);
  const dragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number; moved: boolean }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 24,
    origY: 120,
    moved: false,
  });

  if (!visible) return null;

  const palette = THEME_PALETTES[themeKey];

  const handlePointerDown = (e: React.PointerEvent) => {
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPos({
      x: Math.max(12, Math.min(window.innerWidth - 68, dragRef.current.origX + dx)),
      y: Math.max(72, Math.min(window.innerHeight - 100, dragRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasMoved) {
      setSheetOpen((s) => !s);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    try {
      const res = await onQuickSend(prompt.trim());
      setReply(res);
      setPrompt('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Draggable Always-on-Top Floating Edge Orb */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          left: pos.x,
          top: pos.y,
          boxShadow: `0 0 24px ${palette.glowRgba}`,
          borderColor: palette.primaryHex,
        }}
        role="button"
        tabIndex={0}
        aria-label="Sofia Floating Overlay Orb"
        className="fixed z-50 w-14 h-14 rounded-full bg-[#0D111A]/95 border-2 flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center"
          style={{
            background: `radial-gradient(circle at 35% 35%, #FFFFFF, ${palette.primaryHex}, ${palette.secondaryHex})`,
          }}
        >
          <Sparkles className="w-3.5 h-3.5 text-slate-950" />
        </div>
      </div>

      {/* Compact Quick-Summon Command Sheet */}
      {sheetOpen && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-50 w-[min(92vw,360px)] rounded-2xl bg-[#0D111A]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-100">
              Sofia Overlay Bubble
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCloseOverlay}
                className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Dock Off
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLive}
              className="flex-1 min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: liveConnected ? '#EF4444' : palette.primaryHex, color: liveConnected ? '#FFFFFF' : '#07090E' }}
            >
              <Mic className="w-3.5 h-3.5" />
              {liveConnected ? 'Stop Live Voice' : 'Summon Live Voice'}
            </button>
          </div>

          {reply && (
            <div className="p-3 rounded-xl bg-[#07090E] border border-white/8 text-xs text-slate-200 max-h-36 overflow-y-auto whitespace-pre-wrap">
              {reply}
            </div>
          )}

          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Quick command over app…"
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-100"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="min-h-[38px] px-3 rounded-xl bg-white/12 text-white disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
