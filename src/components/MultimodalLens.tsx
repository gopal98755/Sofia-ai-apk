import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Headphones,
  Monitor,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { THEME_PALETTES } from '../services/deviceControlService';
import { geminiLiveService } from '../services/geminiLiveService';
import { ThemeReactorKey } from '../services/types';

interface MultimodalLensProps {
  themeKey: ThemeReactorKey;
  initialSubMode?: 'camera' | 'screen' | 'translator';
  onSpeakText: (text: string) => void;
}

export const MultimodalLens: React.FC<MultimodalLensProps> = ({
  themeKey,
  initialSubMode = 'camera',
  onSpeakText,
}) => {
  const [subMode, setSubMode] = useState<'camera' | 'screen' | 'translator'>(initialSubMode);
  const [streamActive, setStreamActive] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>('');
  const [question, setQuestion] = useState('');
  const [responseLang, setResponseLang] = useState('Bengali + English');
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [lensError, setLensError] = useState('');

  // Live Earphone Translator state
  const [targetLang, setTargetLang] = useState('bn');
  const [translating, setTranslating] = useState(false);
  const [translatorLogs, setTranslatorLogs] = useState<
    Array<{ id: string; source: string; translated: string }>
  >([]);
  const stopTranslatorRef = useRef<(() => void) | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const palette = THEME_PALETTES[themeKey];

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  useEffect(() => {
    return () => {
      stopMediaStream();
      stopTranslatorRef.current?.();
    };
  }, []);

  const stopMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  };

  const startCamera = async () => {
    stopMediaStream();
    setLensError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setStreamActive(true);
    } catch (err) {
      setLensError(
        err instanceof Error
          ? `${err.message}. You can upload a photo below to analyze.`
          : 'Camera permission unavailable. Upload an image instead.'
      );
    }
  };

  const startScreenShare = async () => {
    stopMediaStream();
    setLensError('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setStreamActive(false);
      });
      setStreamActive(true);
    } catch (err) {
      setLensError(
        err instanceof Error
          ? `${err.message}. You can upload a screenshot below to troubleshoot.`
          : 'Screen capture blocked by browser. Upload a screenshot below.'
      );
    }
  };

  const captureAndAnalyze = async (overrideQuestion?: string) => {
    setLensError('');
    let dataUrl = capturedDataUrl;

    if (streamActive && videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1280, video.videoWidth || 1280);
      canvas.height = Math.min(720, video.videoHeight || 720);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedDataUrl(dataUrl);
      }
    }

    if (!dataUrl) {
      setLensError('Start the camera/screen feed or upload an image first.');
      return;
    }

    setAnalyzing(true);
    try {
      const result = await geminiLiveService.analyzeVision({
        imageBase64: dataUrl,
        mode: subMode === 'screen' ? 'screen' : 'camera',
        question: (overrideQuestion ?? question).trim(),
        language: responseLang,
      });
      setAnalysis(result);
    } catch (err) {
      setLensError(err instanceof Error ? err.message : 'Vision analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopMediaStream();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedDataUrl(reader.result);
        setLensError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleLiveTranslator = async () => {
    if (translating) {
      stopTranslatorRef.current?.();
      stopTranslatorRef.current = null;
      setTranslating(false);
      return;
    }

    setLensError('');
    setTranslating(true);
    let currentSource = '';
    try {
      const stopFn = await geminiLiveService.connectTranslator({
        targetLanguageCode: targetLang,
        onReady: () => {},
        onInputTranscript: (txt) => {
          currentSource = txt;
        },
        onOutputTranscript: (txt) => {
          setTranslatorLogs((prev) => [
            {
              id: `tr-${Date.now()}-${Math.random()}`,
              source: currentSource || 'Spoken input',
              translated: txt,
            },
            ...prev.slice(0, 19),
          ]);
        },
        onError: (err) => {
          setLensError(err);
          setTranslating(false);
        },
        onClose: () => setTranslating(false),
      });
      stopTranslatorRef.current = stopFn;
    } catch (err) {
      setLensError(err instanceof Error ? err.message : 'Could not start Live Translator');
      setTranslating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-mode Segmented Bar */}
      <div className="rounded-2xl bg-[#0D111A] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-slate-100">
            Multimodal Vision & Earphone Translator
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time Camera Lens, OCR Text Reader, Screen Troubleshooter, and Live Earphone Translation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
          <button
            type="button"
            onClick={() => setSubMode('camera')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              subMode === 'camera' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Camera className="w-4 h-4" />
            Camera Lens
          </button>
          <button
            type="button"
            onClick={() => setSubMode('screen')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              subMode === 'screen' ? 'bg-white/12 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="w-4 h-4" />
            Screen Reader
          </button>
          <button
            type="button"
            onClick={() => setSubMode('translator')}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              subMode === 'translator'
                ? 'bg-white/12 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Headphones className="w-4 h-4" />
            Live Translator
          </button>
        </div>
      </div>

      {lensError && (
        <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/25 text-xs text-rose-300">
          {lensError}
        </div>
      )}

      {subMode === 'translator' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-2xl bg-[#0D111A] border border-white/10 p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Earphone Live Translator
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Speaks real-time translated audio directly to your earphones using Gemini Live Translate.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Translate Spoken Audio Into
              </label>
              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                disabled={translating}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100"
              >
                <option value="bn">Bengali (বাংলা)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">English</option>
                <option value="ja">Japanese</option>
                <option value="es">Spanish</option>
                <option value="ar">Arabic</option>
              </select>
            </div>

            <button
              type="button"
              onClick={toggleLiveTranslator}
              className="w-full min-h-[46px] px-5 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
              style={
                translating
                  ? { backgroundColor: '#EF4444', color: '#FFFFFF' }
                  : { backgroundColor: palette.primaryHex, color: '#07090E' }
              }
            >
              {translating ? (
                <>
                  <Square className="w-4 h-4" />
                  Stop Earphone Interpreter
                </>
              ) : (
                <>
                  <Headphones className="w-4 h-4" />
                  Start Live Earphone Translation
                </>
              )}
            </button>
          </section>

          <section className="lg:col-span-7 rounded-2xl bg-[#0D111A] border border-white/10 p-6">
            <h3 className="text-base font-semibold text-slate-100 mb-3">
              Live Translation Transcript
            </h3>
            {translatorLogs.length === 0 ? (
              <p className="text-sm text-slate-400 py-10 text-center">
                Start Live Earphone Translation and speak naturally in any language.
              </p>
            ) : (
              <div className="space-y-3 max-h-[380px] overflow-y-auto">
                {translatorLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-xl bg-[#07090E] border border-white/8 space-y-1"
                  >
                    <div className="text-xs text-slate-400">Heard: {log.source}</div>
                    <div className="text-sm text-slate-100 font-medium">{log.translated}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Feed & Capture Column */}
          <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-5 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {subMode === 'camera' ? (
                  <button
                    type="button"
                    onClick={streamActive ? stopMediaStream : startCamera}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-slate-950 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: palette.primaryHex }}
                  >
                    <Camera className="w-4 h-4" />
                    {streamActive ? 'Stop Camera' : 'Start Camera Feed'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={streamActive ? stopMediaStream : startScreenShare}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-slate-950 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: palette.primaryHex }}
                  >
                    <Monitor className="w-4 h-4" />
                    {streamActive ? 'Stop Screen Share' : 'Share Screen Window'}
                  </button>
                )}

                <label className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#07090E] border border-white/12 hover:border-white/25 text-xs font-medium text-slate-200 flex items-center gap-2 cursor-pointer whitespace-nowrap">
                  <Upload className="w-4 h-4" />
                  Upload Frame
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="relative aspect-video rounded-xl bg-[#07090E] border border-white/8 overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-contain ${streamActive ? 'block' : 'hidden'}`}
              />
              {!streamActive && capturedDataUrl && (
                <img
                  src={capturedDataUrl}
                  alt="Captured frame for Sofia vision analysis"
                  className="w-full h-full object-contain"
                />
              )}
              {!streamActive && !capturedDataUrl && (
                <div className="text-center px-6">
                  <p className="text-sm text-slate-400">
                    {subMode === 'camera'
                      ? 'Start live Camera Lens or upload any photo of objects, notes, or code.'
                      : 'Share your screen or upload a screenshot of an editor, timeline, or error log.'}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask Sofia about this view…"
                className="sm:col-span-2 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#07090E] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <select
                value={responseLang}
                onChange={(e) => setResponseLang(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl bg-[#07090E] border border-white/10 text-xs text-slate-200"
              >
                <option value="Bengali + English">Bengali + English</option>
                <option value="Bengali">Pure Bengali</option>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => captureAndAnalyze()}
                disabled={analyzing}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/18 disabled:opacity-40 text-sm font-medium text-white flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-sky-400" />
                {analyzing
                  ? 'Analyzing…'
                  : subMode === 'screen'
                    ? 'Analyze Screen'
                    : 'Explain View'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const ocrPrompt =
                    'Perform accurate OCR: extract and transcribe all printed or handwritten text visible in this image cleanly, then briefly translate or summarize if needed.';
                  setQuestion('Extract text (OCR)');
                  captureAndAnalyze(ocrPrompt);
                }}
                disabled={analyzing}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#07090E] border border-white/15 hover:border-white/30 disabled:opacity-40 text-sm font-medium text-slate-100 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                Read Text (OCR)
              </button>
            </div>
          </section>

          {/* Analysis Result Column */}
          <section className="lg:col-span-6 rounded-2xl bg-[#0D111A] border border-white/10 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-slate-100">
                  Sofia Vision Output
                </h3>
                {analysis && (
                  <button
                    type="button"
                    onClick={() => onSpeakText(analysis)}
                    className="px-3 py-1.5 rounded-lg bg-[#07090E] border border-white/12 hover:border-white/25 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                    Read Aloud
                  </button>
                )}
              </div>

              <div className="min-h-[320px] p-4 rounded-xl bg-[#07090E] border border-white/8 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {analyzing
                  ? 'Inspecting visual context with Gemini Vision…'
                  : analysis ||
                    'Sofia will explain detected objects, translate printed text, or troubleshoot visible code/UI errors here.'}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
