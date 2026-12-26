import { apiUrl, wsUrl } from './apiConfig';
import { audioService } from './audioService';
import {
  ChatMessage,
  DeviceDiagnostics,
  GeneratedPromptResult,
  PersonaMode,
  StudioScriptResult,
  ToolActionPayload,
  UserMood,
  VoiceId,
  VoiceMixerSettings,
} from './types';
import { getVoiceProfile } from './voiceRouterService';

export interface LiveSessionHandlers {
  onStatusChange: (status: 'connecting' | 'connected' | 'disconnected' | 'error', detail?: string) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onInterrupted: () => void;
  onTurnComplete: () => void;
  onToolAction: (action: ToolActionPayload) => void;
  onSilenceCheckIn: () => void;
  onWhisperDetected: (whispering: boolean) => void;
}

class GeminiLiveClientService {
  private ws: WebSocket | null = null;
  private silenceTimer: number | null = null;
  private silenceLimitMs = 15000;
  private lastActivityAt = Date.now();
  private mixer: Partial<VoiceMixerSettings> = {};

  updateMixer(mixer: VoiceMixerSettings): void {
    this.mixer = mixer;
  }

  async connectLive(params: {
    personaMode: PersonaMode;
    roastMode: boolean;
    whisperMode: boolean;
    voiceId: VoiceId;
    silenceSeconds: number;
    handlers: LiveSessionHandlers;
  }): Promise<void> {
    this.disconnect();
    this.silenceLimitMs = Math.max(5, params.silenceSeconds) * 1000;
    this.lastActivityAt = Date.now();
    params.handlers.onStatusChange('connecting');

    const profile = getVoiceProfile(params.voiceId);
    const qs = new URLSearchParams({
      persona: params.personaMode,
      roast: String(params.roastMode),
      whisper: String(params.whisperMode),
      voice: profile.geminiVoice,
    });

    const ws = new WebSocket(wsUrl(`/ws/live?${qs.toString()}`));
    this.ws = ws;

    ws.onopen = async () => {
      try {
        await audioService.startMicCapture({
          onPcmChunk: (base64Pcm) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ audio: base64Pcm }));
            }
          },
          onVadLevel: (_rms, isSpeech, isWhisper) => {
            if (isSpeech) {
              this.lastActivityAt = Date.now();
              // Barge-In: immediately stop Sofia output if user starts speaking
              if (audioService.getIsPlaying()) {
                audioService.stopOutputPlayback();
                params.handlers.onInterrupted();
              }
            }
            if (isWhisper) {
              params.handlers.onWhisperDetected(true);
            }
          },
        });
        this.startSilenceWatcher(params.handlers);
      } catch (err) {
        params.handlers.onStatusChange(
          'error',
          err instanceof Error ? err.message : 'Microphone permission required'
        );
        this.disconnect();
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') {
          params.handlers.onStatusChange('connected');
        } else if (msg.type === 'audio' && msg.audio) {
          this.lastActivityAt = Date.now();
          audioService.enqueuePcm24k(msg.audio, this.mixer);
        } else if (msg.type === 'input_transcript' && msg.text) {
          this.lastActivityAt = Date.now();
          params.handlers.onInputTranscript(msg.text);
        } else if (msg.type === 'output_transcript' && msg.text) {
          this.lastActivityAt = Date.now();
          params.handlers.onOutputTranscript(msg.text);
        } else if (msg.type === 'interrupted') {
          audioService.stopOutputPlayback();
          params.handlers.onInterrupted();
        } else if (msg.type === 'turn_complete') {
          this.lastActivityAt = Date.now();
          params.handlers.onTurnComplete();
        } else if (msg.type === 'tool_action' && msg.action) {
          params.handlers.onToolAction(msg.action);
        } else if (msg.type === 'error') {
          params.handlers.onStatusChange('error', msg.error || 'Live session error');
        } else if (msg.type === 'closed') {
          params.handlers.onStatusChange('disconnected');
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      params.handlers.onStatusChange('error', 'WebSocket connection failed');
    };

    ws.onclose = () => {
      this.cleanupTimersAndMic();
      params.handlers.onStatusChange('disconnected');
    };
  }

  sendContextUpdate(update: {
    personaMode: PersonaMode;
    roastMode: boolean;
    whisperMode: boolean;
    voiceName: string;
  }): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ contextUpdate: update }));
    }
  }

  sendTextPrompt(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.lastActivityAt = Date.now();
      this.ws.send(JSON.stringify({ text }));
    }
  }

  sendVideoFrame(base64Jpeg: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const clean = base64Jpeg.replace(/^data:[^;]+;base64,/, '');
      this.ws.send(JSON.stringify({ video: clean }));
    }
  }

  private startSilenceWatcher(handlers: LiveSessionHandlers): void {
    if (this.silenceTimer) window.clearInterval(this.silenceTimer);
    this.silenceTimer = window.setInterval(() => {
      if (
        this.ws?.readyState === WebSocket.OPEN &&
        !audioService.getIsPlaying() &&
        Date.now() - this.lastActivityAt > this.silenceLimitMs
      ) {
        this.lastActivityAt = Date.now();
        handlers.onSilenceCheckIn();
        this.sendTextPrompt(
          '(The user has been quiet for a while. Gently check in naturally, e.g., "কী হলো, চুপ হয়ে গেলে কেন? সব ঠিক আছে তো?")'
        );
      }
    }, 2000);
  }

  private cleanupTimersAndMic(): void {
    if (this.silenceTimer) {
      window.clearInterval(this.silenceTimer);
      this.silenceTimer = null;
    }
    audioService.stopMicCapture();
    audioService.stopOutputPlayback();
  }

  disconnect(): void {
    this.cleanupTimersAndMic();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  // --- Live Earphone Translator Session ---
  async connectTranslator(params: {
    targetLanguageCode: string;
    onReady: () => void;
    onInputTranscript: (text: string) => void;
    onOutputTranscript: (text: string) => void;
    onError: (err: string) => void;
    onClose: () => void;
  }): Promise<() => void> {
    const ws = new WebSocket(
      wsUrl(`/ws/translate?target=${encodeURIComponent(params.targetLanguageCode)}&voice=Kore`)
    );

    ws.onopen = async () => {
      try {
        await audioService.startMicCapture({
          onPcmChunk: (base64) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ audio: base64 }));
            }
          },
          onVadLevel: () => {},
        });
      } catch (err) {
        params.onError(err instanceof Error ? err.message : 'Mic access denied');
        ws.close();
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ready') params.onReady();
        else if (msg.type === 'audio' && msg.audio) audioService.enqueuePcm24k(msg.audio);
        else if (msg.type === 'input_transcript') params.onInputTranscript(msg.text);
        else if (msg.type === 'output_transcript') params.onOutputTranscript(msg.text);
        else if (msg.type === 'interrupted') audioService.stopOutputPlayback();
        else if (msg.type === 'error') params.onError(msg.error || 'Translator error');
      } catch {
        // ignore
      }
    };

    ws.onerror = () => params.onError('Translator WebSocket error');
    ws.onclose = () => {
      audioService.stopMicCapture();
      audioService.stopOutputPlayback();
      params.onClose();
    };

    return () => {
      audioService.stopMicCapture();
      audioService.stopOutputPlayback();
      ws.close();
    };
  }

  // --- Standard Smart-Routed Chat + Tools ---
  async sendChat(params: {
    message: string;
    history: ChatMessage[];
    personaMode: PersonaMode;
    roastMode: boolean;
    whisperMode: boolean;
    voiceName: string;
    forceModel: 'auto' | 'gemini-helium' | 'gemini-4-hydrogen';
    deviceSnapshot: DeviceDiagnostics;
    recentNotesSummary: string;
    userMemory?: { userName: string; preferredLanguage: string; facts: string[] };
  }): Promise<{
    reply: string;
    modelUsed: string;
    routingReason: string;
    detectedMood: UserMood;
    sources?: Array<{ url: string; title?: string }>;
    actions?: ToolActionPayload[];
  }> {
    const res = await fetch(apiUrl('/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        history: params.history.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        personaMode: params.personaMode,
        roastMode: params.roastMode,
        whisperMode: params.whisperMode,
        voiceName: params.voiceName,
        forceModel: params.forceModel,
        deviceSnapshot: params.deviceSnapshot,
        recentNotesSummary: params.recentNotesSummary,
        userMemory: params.userMemory,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Chat HTTP ${res.status}`);
    }
    return data;
  }

  async streamChat(
    params: {
      message: string;
      history: ChatMessage[];
      personaMode: PersonaMode;
      roastMode: boolean;
      whisperMode: boolean;
      voiceName: string;
      userMemory?: { userName: string; preferredLanguage: string; facts: string[] };
    },
    onDelta: (chunk: string) => void
  ): Promise<string> {
    const res = await fetch(apiUrl('/api/chat/stream'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        history: params.history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        personaMode: params.personaMode,
        roastMode: params.roastMode,
        whisperMode: params.whisperMode,
        voiceName: params.voiceName,
        userMemory: params.userMemory,
      }),
    });
    if (!res.ok || !res.body) {
      throw new Error(`Stream HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunkText = decoder.decode(value, { stream: true });
      for (const line of chunkText.split('\n')) {
        if (line.startsWith('data: ')) {
          const payload = line.slice(6).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.delta) {
              full += parsed.delta;
              onDelta(full);
            }
          } catch {
            // ignore partial SSE line
          }
        }
      }
    }
    return full;
  }

  async analyzeVision(params: {
    imageBase64: string;
    mode: 'camera' | 'screen';
    question?: string;
    language?: string;
  }): Promise<string> {
    const res = await fetch(apiUrl('/api/vision/analyze'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Vision analysis failed');
    return data.analysis;
  }

  async generateCinematicPrompt(
    description: string,
    stylePreset: string
  ): Promise<GeneratedPromptResult> {
    const res = await fetch(apiUrl('/api/creator/prompt'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description, stylePreset }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Prompt generation failed');
    return data;
  }

  async formatStudioScript(rawIdea: string, format: string): Promise<StudioScriptResult> {
    const res = await fetch(apiUrl('/api/creator/script'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawIdea, format }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Script formatting failed');
    return data;
  }

  async generateBriefing(params: {
    type: 'morning' | 'night';
    deviceSnapshot: DeviceDiagnostics;
    notesSummary: string;
    eventsSummary: string;
  }): Promise<string> {
    const res = await fetch(apiUrl('/api/briefing'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Briefing failed');
    return data.briefing;
  }
}

export const geminiLiveService = new GeminiLiveClientService();
