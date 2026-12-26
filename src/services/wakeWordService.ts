// Hands-free "Hey Sofia" Wake Word Engine (Web Speech continuous listener + Android native Porcupine/openWakeWord bridge)

type WakeCallback = (matchedPhrase: string) => void;
type StatusCallback = (state: 'off' | 'armed' | 'triggered' | 'unsupported', detail?: string) => void;

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const WAKE_PATTERNS = [
  /\bhey\s+sofia\b/i,
  /\bhi\s+sofia\b/i,
  /\bokay\s+sofia\b/i,
  /\bhello\s+sofia\b/i,
  /\bsofia\b/i,
  /হেই\s*সোফিয়া/i,
  /সোফিয়া/i,
];

class WakeWordService {
  private recognition: SpeechRecognitionLike | null = null;
  private armed = false;
  private cooldownUntil = 0;

  isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }

  start(onWake: WakeCallback, onStatus: StatusCallback): void {
    if (this.armed) return;
    if (!this.isSupported()) {
      onStatus(
        'unsupported',
        'Browser SpeechRecognition unavailable; use native Android Porcupine/openWakeWord service or tap the Orb.'
      );
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;

    this.armed = true;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onresult = (event) => {
      if (!this.armed || Date.now() < this.cooldownUntil) return;
      const idx = event.results.length - 1;
      if (idx < 0) return;
      const transcript = String(event.results[idx]?.[0]?.transcript || '').trim();
      if (!transcript) return;

      const matched = WAKE_PATTERNS.some((rx) => rx.test(transcript));
      if (matched) {
        this.cooldownUntil = Date.now() + 4000;
        onStatus('triggered', transcript);
        onWake(transcript);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        this.armed = false;
        onStatus('unsupported', 'Microphone permission denied for wake word.');
      }
    };

    rec.onend = () => {
      if (this.armed) {
        try {
          rec.start();
        } catch {
          // Wait briefly before restart
          setTimeout(() => {
            if (this.armed) {
              try {
                rec.start();
              } catch {
                // ignore
              }
            }
          }, 600);
        }
      }
    };

    try {
      rec.start();
      this.recognition = rec;
      onStatus('armed');
    } catch (err) {
      this.armed = false;
      onStatus(
        'unsupported',
        err instanceof Error ? err.message : 'Unable to arm wake word listener.'
      );
    }
  }

  stop(onStatus?: StatusCallback): void {
    this.armed = false;
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    onStatus?.('off');
  }
}

export const wakeWordService = new WakeWordService();
