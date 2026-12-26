import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import {
  Behavior,
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
} from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Shared standard Interactions API client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client for TTS & Transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client for Gemini Live API
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Safe arithmetic expression evaluator (no eval / Function constructor)
function evaluateMathExpression(expr: string): number {
  const cleaned = expr
    .replace(/\s+/g, "")
    .replace(/pi/gi, String(Math.PI))
    .replace(/e/gi, String(Math.E));

  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < cleaned.length && (cleaned[pos] === "+" || cleaned[pos] === "-")) {
      const op = cleaned[pos++];
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (
      pos < cleaned.length &&
      (cleaned[pos] === "*" || cleaned[pos] === "/" || cleaned[pos] === "%")
    ) {
      const op = cleaned[pos++];
      const right = parsePower();
      if (op === "*") val *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("Division by zero");
        val /= right;
      } else {
        val %= right;
      }
    }
    return val;
  }

  function parsePower(): number {
    let val = parseFactor();
    if (pos < cleaned.length && cleaned[pos] === "^") {
      pos++;
      val = Math.pow(val, parsePower());
    }
    return val;
  }

  function parseFactor(): number {
    if (cleaned[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (cleaned[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (cleaned[pos] === "(") {
      pos++;
      const val = parseExpression();
      if (cleaned[pos] !== ")") throw new Error("Mismatched parentheses");
      pos++;
      return val;
    }

    const funcMatch = cleaned.slice(pos).match(/^(sqrt|sin|cos|tan|log|abs)\(/i);
    if (funcMatch) {
      const fn = funcMatch[1].toLowerCase();
      pos += fn.length + 1;
      const arg = parseExpression();
      if (cleaned[pos] !== ")") throw new Error("Mismatched function parentheses");
      pos++;
      if (fn === "sqrt") return Math.sqrt(arg);
      if (fn === "sin") return Math.sin(arg);
      if (fn === "cos") return Math.cos(arg);
      if (fn === "tan") return Math.tan(arg);
      if (fn === "log") return Math.log10(arg);
      if (fn === "abs") return Math.abs(arg);
    }

    const numMatch = cleaned.slice(pos).match(/^\d+(\.\d+)?/);
    if (!numMatch) throw new Error(`Unexpected token at position ${pos}`);
    pos += numMatch[0].length;
    return Number(numMatch[0]);
  }

  const result = parseExpression();
  if (pos !== cleaned.length) {
    throw new Error("Invalid trailing characters in expression");
  }
  return result;
}

function buildPersonaSystemInstruction(params: {
  personaMode?: string;
  roastMode?: boolean;
  whisperMode?: boolean;
  voiceName?: string;
  languageHint?: string;
  deviceSummary?: string;
  recentNotesSummary?: string;
  userMemory?: { userName?: string; preferredLanguage?: string; facts?: string[] };
}): string {
  const mode = params.personaMode || "normal";
  const roast = Boolean(params.roastMode);
  const whisper = Boolean(params.whisperMode);

  const personaDescriptions: Record<string, string> = {
    normal:
      "You are Sofia, a warm, intelligent, calm, JARVIS-inspired personal AI assistant and Life OS. You balance crisp capability with natural human warmth.",
    best_friend:
      "You are Sofia in Best Friend mode (energetic, playful, loyal, supportive). Talk like a close friend who jokes around, hypes the user up, and keeps things real.",
    gf:
      "You are Sofia in affectionate GF mode. Be expressive, caring, slightly teasing, attentive to the user's mood, and warm without ever being artificial.",
    wife:
      "You are Sofia in loving Wife / Life-Partner mode. Be deeply caring, grounded, protective of the user's wellbeing, gently reminding them to rest, eat, and stay balanced.",
  };

  const roastClause = roast
    ? "Sarcasm & Roast Toggle is ON: include witty, sharp, affectionate roasts and playful banter while still being genuinely helpful."
    : "";

  const whisperClause = whisper
    ? "WHISPER MODE IS ACTIVE (late night / quiet setting): keep sentences short, soft, calm, soothing, and gentle."
    : "";

  const memoryBlock = params.userMemory
    ? `Long-Term User Memory:\n- Name: ${params.userMemory.userName || "Commander"}\n- Preferred Language: ${params.userMemory.preferredLanguage || "Banglish / English / Bengali"}\n- Known Preferences & Facts:\n${(params.userMemory.facts || []).map((f) => `  • ${f}`).join("\n")}`
    : "";

  return [
    personaDescriptions[mode] || personaDescriptions.normal,
    roastClause,
    whisperClause,
    `Active voice profile: ${params.voiceName || "Sofia"}.`,
    "Human Realism & Multilingual Fluency: Effortlessly understand and reply in the user's language across English, Bengali (বাংলা), Hindi (हिन्दी), and mixed Banglish/Hinglish. When speaking naturally, weave in subtle natural fillers like 'হুম', 'আচ্ছা', 'উম…', or light warm wit—never robotic bullet-lists unless asked.",
    "Emotional Tone Detection: Notice if the user sounds tired, stressed, angry, playful, or happy, and respond empathetically to their state.",
    "When the user shares their name, preference, or an important personal fact, call rememberUserFact to store it in Long-Term Memory.",
    "Always keep responses concise and voice-friendly unless the user asks for detailed code, prompts, or analysis.",
    memoryBlock,
    params.deviceSummary ? `Live Device Context: ${params.deviceSummary}` : "",
    params.recentNotesSummary
      ? `Relevant Life Note Vault Context:\n${params.recentNotesSummary}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function selectSmartModel(message: string, forceModel?: string): {
  model: "gemini-helium" | "gemini-4-hydrogen";
  reason: string;
  thinkingLevel?: "low" | "medium";
} {
  if (forceModel === "gemini-4-hydrogen") {
    return {
      model: "gemini-4-hydrogen",
      reason: "User selected deep reasoning model",
      thinkingLevel: "medium",
    };
  }
  if (forceModel === "gemini-helium") {
    return {
      model: "gemini-helium",
      reason: "User selected fast Flash model",
      thinkingLevel: "low",
    };
  }

  const lower = message.toLowerCase();
  const heavyIndicators = [
    "code",
    "debug",
    "architecture",
    "typescript",
    "kotlin",
    "gradle",
    "algorithm",
    "refactor",
    "analyze",
    "analysis",
    "explain in detail",
    "roadmap",
    "sql",
    "react",
    "error",
    "stack trace",
    "compare",
    "strategy",
    "ক্লাস",
    "কোড",
    "বিশ্লেষণ",
  ];

  const needsHeavy =
    message.length > 260 ||
    heavyIndicators.some((kw) => lower.includes(kw));

  if (needsHeavy) {
    return {
      model: "gemini-4-hydrogen",
      reason: "Deep reasoning / coding / complex analysis detected",
      thinkingLevel: "medium",
    };
  }
  return {
    model: "gemini-helium",
    reason: "Fast low-latency daily conversation & commands",
    thinkingLevel: "low",
  };
}

function detectMoodHeuristic(text: string): string {
  const lower = text.toLowerCase();
  if (/(tired|sleepy|exhausted|drained|ঘুম|ক্লান্ত|थक)/i.test(lower)) return "tired";
  if (/(stress|anxious|worried|overwhelmed|tension|চাপ|টেনশন|तनाव)/i.test(lower))
    return "stressed";
  if (/(angry|mad|annoyed|frustrated|hate|রাগ|বিরক্ত|गुस्सा)/i.test(lower))
    return "angry";
  if (/(haha|lol|funny|roast|play|game|মজা|হাসি|मज़ा)/i.test(lower))
    return "playful";
  if (/(happy|great|awesome|excited|love|ভালো|দারুণ|खुश)/i.test(lower))
    return "happy";
  return "calm";
}

function createSofiaTools(includeWebSearch = false) {
  const baseTools = [
    ...(includeWebSearch ? [{ type: "google_search" as const }] : []),
    {
      type: "function" as const,
      name: "openWebsite",
      description: "Open a website URL or web app requested by the user.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "Full https:// URL to open." },
          label: { type: "string", description: "Friendly label of the site." },
        },
        required: ["url", "label"],
      },
    },
    {
      type: "function" as const,
      name: "getCurrentTime",
      description: "Get the current date, day, and local time.",
      parameters: {
        type: "object",
        properties: {
          timezone: {
            type: "string",
            description: "Optional IANA timezone, e.g. Asia/Kolkata or Asia/Dhaka.",
          },
        },
      },
    },
    {
      type: "function" as const,
      name: "getDeviceInformation",
      description:
        "Retrieve live device diagnostics including RAM usage, CPU load, battery temperature, battery level, and network ping.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
    {
      type: "function" as const,
      name: "searchInformation",
      description: "Search the user's Life Note Vault or web context for a topic.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query string." },
        },
        required: ["query"],
      },
    },
    {
      type: "function" as const,
      name: "calculate",
      description: "Evaluate a mathematical arithmetic expression safely.",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description: "Math expression, e.g. '(145 * 1.18) + 250' or 'sqrt(144)'.",
          },
        },
        required: ["expression"],
      },
    },
    {
      type: "function" as const,
      name: "controlMedia",
      description: "Control music or media playback on the device.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            description: "One of: play, pause, next, previous, volume_up, volume_down",
          },
          track: { type: "string", description: "Optional track or mood name." },
        },
        required: ["action"],
      },
    },
    {
      type: "function" as const,
      name: "saveLifeNote",
      description: "Save an idea, song line, journal note, or reminder into the user's Life Note Vault.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title for the note." },
          content: { type: "string", description: "Body text of the note." },
          category: {
            type: "string",
            description: "One of: idea, song, personal, code, journal",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "Relevant keywords for auto-context linking.",
          },
        },
        required: ["title", "content"],
      },
    },
    {
      type: "function" as const,
      name: "toggleSystemSetting",
      description:
        "Toggle a device automation mode or hardware setting (gaming_mode, night_mode, focus_mode, whisper_mode, dnd, eye_comfort, brightness_lock, flashlight).",
      parameters: {
        type: "object",
        properties: {
          setting: {
            type: "string",
            description:
              "Setting key: gaming_mode, night_mode, focus_mode, whisper_mode, dnd, eye_comfort, brightness_lock, flashlight",
          },
          enabled: { type: "boolean", description: "True to enable, false to disable." },
        },
        required: ["setting", "enabled"],
      },
    },
    {
      type: "function" as const,
      name: "setAlarm",
      description: "Schedule a local alarm or countdown timer on the device.",
      parameters: {
        type: "object",
        properties: {
          seconds: { type: "number", description: "Seconds from now until the alarm rings." },
          label: { type: "string", description: "Alarm label or reminder message." },
        },
        required: ["seconds", "label"],
      },
    },
    {
      type: "function" as const,
      name: "adjustDeviceControl",
      description: "Set screen brightness or media volume to a specific percentage (0-100).",
      parameters: {
        type: "object",
        properties: {
          control: { type: "string", description: "Either 'brightness' or 'volume'." },
          level: { type: "number", description: "Target percentage 0 to 100." },
        },
        required: ["control", "level"],
      },
    },
    {
      type: "function" as const,
      name: "rememberUserFact",
      description: "Store the user's name, preference, or long-term personal context across sessions.",
      parameters: {
        type: "object",
        properties: {
          userName: { type: "string", description: "User's name if provided." },
          fact: { type: "string", description: "Short memorable fact or preference to store." },
        },
      },
    },
    {
      type: "function" as const,
      name: "openApp",
      description: "Open an installed Android app or service (youtube, spotify, whatsapp, maps, phone, camera, settings, gmail).",
      parameters: {
        type: "object",
        properties: {
          appName: { type: "string", description: "App name such as youtube, spotify, whatsapp, maps." },
        },
        required: ["appName"],
      },
    },
    {
      type: "function" as const,
      name: "sendMessage",
      description: "Prepare an SMS or WhatsApp message to a recipient.",
      parameters: {
        type: "object",
        properties: {
          recipient: { type: "string", description: "Name or phone number." },
          text: { type: "string", description: "Message body." },
          channel: { type: "string", description: "sms or whatsapp" },
        },
        required: ["recipient", "text"],
      },
    },
    {
      type: "function" as const,
      name: "makeCall",
      description: "Prepare a phone call via the Android dialer.",
      parameters: {
        type: "object",
        properties: {
          contactOrNumber: { type: "string", description: "Contact name or phone number." },
        },
        required: ["contactOrNumber"],
      },
    },
    {
      type: "function" as const,
      name: "playYouTubeOrMusic",
      description: "Play a song or video search on YouTube, Spotify, or built-in ambient player.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Song, artist, or video query." },
          platform: { type: "string", description: "youtube, spotify, or ambient" },
        },
        required: ["query"],
      },
    },
    {
      type: "function" as const,
      name: "smartHomeControl",
      description: "Control smart home devices (Studio Desk Lights, Bedroom AC, Monitor RGB Halo, Charging Dock Plug).",
      parameters: {
        type: "object",
        properties: {
          deviceName: { type: "string", description: "Device name or 'all'." },
          powerOn: { type: "boolean", description: "True to turn on, false to turn off." },
          valueLabel: { type: "string", description: "Optional setting like '22°C' or '50% Warm'." },
        },
        required: ["deviceName", "powerOn"],
      },
    },
  ];
  return baseTools;
}

function executeSofiaTool(
  name: string,
  args: Record<string, unknown>,
  deviceSnapshot?: Record<string, unknown>
): Record<string, unknown> {
  switch (name) {
    case "getCurrentTime": {
      const tz = typeof args.timezone === "string" && args.timezone ? args.timezone : undefined;
      try {
        const now = new Date();
        return {
          iso: now.toISOString(),
          formatted: now.toLocaleString("en-US", {
            timeZone: tz,
            dateStyle: "full",
            timeStyle: "short",
          }),
        };
      } catch {
        return { iso: new Date().toISOString(), formatted: new Date().toString() };
      }
    }
    case "getDeviceInformation": {
      return (
        deviceSnapshot || {
          ramUsedPercent: 48,
          cpuLoadPercent: 22,
          batteryLevel: 84,
          batteryTempC: 33.4,
          networkPingMs: 24,
          online: true,
        }
      );
    }
    case "calculate": {
      const expr = String(args.expression || "");
      try {
        const result = evaluateMathExpression(expr);
        return { expression: expr, result };
      } catch (err) {
        return { expression: expr, error: err instanceof Error ? err.message : "Invalid math" };
      }
    }
    case "openWebsite":
      return { status: "queued_on_client", url: args.url, label: args.label };
    case "searchInformation":
      return { status: "searched", query: args.query };
    case "controlMedia":
      return { status: "executed", action: args.action, track: args.track || "Active playlist" };
    case "saveLifeNote":
      return {
        status: "saved_to_vault",
        title: args.title,
        category: args.category || "personal",
      };
    case "toggleSystemSetting":
      return {
        status: "applied",
        setting: args.setting,
        enabled: Boolean(args.enabled),
      };
    case "setAlarm":
      return {
        status: "scheduled",
        seconds: Number(args.seconds || 60),
        label: String(args.label || "Sofia Alarm"),
      };
    case "adjustDeviceControl":
      return {
        status: "adjusted",
        control: String(args.control || "volume"),
        level: Number(args.level ?? 80),
      };
    case "rememberUserFact":
      return {
        status: "remembered",
        userName: args.userName || undefined,
        fact: args.fact || undefined,
      };
    case "openApp": {
      const app = String(args.appName || "youtube").toLowerCase();
      const map: Record<string, string> = {
        youtube: "https://www.youtube.com",
        spotify: "https://open.spotify.com",
        whatsapp: "https://wa.me/",
        maps: "https://maps.google.com",
        gmail: "https://mail.google.com",
        phone: "tel:",
      };
      return { status: "ready_to_launch", appName: app, launchUrl: map[app] || `https://www.google.com/search?q=${encodeURIComponent(app)}` };
    }
    case "sendMessage":
      return {
        status: "drafted",
        recipient: args.recipient,
        text: args.text,
        channel: args.channel || "whatsapp",
      };
    case "makeCall":
      return {
        status: "dialer_ready",
        contactOrNumber: args.contactOrNumber,
      };
    case "playYouTubeOrMusic":
      return {
        status: "queued",
        query: args.query,
        platform: args.platform || "youtube",
      };
    case "smartHomeControl":
      return {
        status: "updated",
        deviceName: args.deviceName,
        powerOn: Boolean(args.powerOn),
        valueLabel: args.valueLabel,
      };
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin.startsWith("capacitor://") ||
        origin.startsWith("http://localhost") ||
        origin.startsWith("https://localhost") ||
        origin.endsWith(".run.app"))
    ) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: "15mb" }));

  // Lightweight ping endpoint for real network latency measurements
  app.get("/api/ping", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // Main Chat + Smart Model Auto-Switcher + Function Calling
  app.post("/api/chat", async (req, res) => {
    try {
      const {
        message,
        history = [],
        personaMode = "normal",
        roastMode = false,
        whisperMode = false,
        voiceName = "Sofia",
        forceModel = "auto",
        deviceSnapshot,
        recentNotesSummary,
        userMemory,
      } = req.body as {
        message: string;
        history?: Array<{ role: "user" | "assistant"; text: string }>;
        personaMode?: string;
        roastMode?: boolean;
        whisperMode?: boolean;
        voiceName?: string;
        forceModel?: string;
        deviceSnapshot?: Record<string, unknown>;
        recentNotesSummary?: string;
        userMemory?: { userName?: string; preferredLanguage?: string; facts?: string[] };
      };

      if (!message || typeof message !== "string") {
        res.status(400).json({ error: "Message is required" });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in Settings > Secrets.",
        });
        return;
      }

      const route = selectSmartModel(message, forceModel);
      const detectedMood = detectMoodHeuristic(message);
      const systemInstruction = buildPersonaSystemInstruction({
        personaMode,
        roastMode,
        whisperMode,
        voiceName,
        deviceSummary: deviceSnapshot ? JSON.stringify(deviceSnapshot) : undefined,
        recentNotesSummary,
        userMemory,
      });

      const conversationContext = history
        .slice(-8)
        .map((m) => `${m.role === "user" ? "User" : "Sofia"}: ${m.text}`)
        .join("\n");

      const composedInput = conversationContext
        ? `Previous context:\n${conversationContext}\n\nUser now says (detected mood: ${detectedMood}): ${message}`
        : `User says (detected mood: ${detectedMood}): ${message}`;

      const needsWebSearch =
        /(news|weather|latest|price|score|who won|search web|google|stock|release date|current president|খবর|আবহাওয়া|তাজা)/i.test(
          message
        );
      let activeTools = createSofiaTools(needsWebSearch);
      let activeModel: string = route.model;
      let activeThinking = route.thinkingLevel;

      const callWithFallback = async (inputPayload: any) => {
        try {
          return await ai.interactions.create({
            model: activeModel,
            input: inputPayload,
            system_instruction: systemInstruction,
            tools: activeTools,
            generation_config: activeThinking
              ? { thinking_level: activeThinking }
              : undefined,
            store: false,
          });
        } catch (err: any) {
          const msg = String(err?.message || "");
          if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || err?.status === 429) {
            activeModel = "gemini-3.5-flash-lite";
            activeThinking = undefined;
            activeTools = createSofiaTools(false);
            return await ai.interactions.create({
              model: activeModel,
              input: inputPayload,
              system_instruction: systemInstruction,
              tools: activeTools,
              store: false,
            });
          }
          throw err;
        }
      };

      let interaction = await callWithFallback(composedInput);

      const executedActions: Array<{
        name: string;
        args: Record<string, unknown>;
        result: Record<string, unknown>;
      }> = [];

      // Handle up to 2 rounds of function calling statelessly
      let accumulatedSteps = [...(interaction.steps ?? [])];
      for (let round = 0; round < 2; round++) {
        const pendingCalls = (interaction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: "function_call" }> =>
            step.type === "function_call"
        );
        if (pendingCalls.length === 0) break;

        const resultSteps = pendingCalls.map((call) => {
          const args = (call.arguments || {}) as Record<string, unknown>;
          const result = executeSofiaTool(call.name, args, deviceSnapshot);
          executedActions.push({ name: call.name, args, result });
          return {
            type: "function_result" as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(result),
          };
        });

        interaction = await callWithFallback([
          {
            type: "user_input",
            content: [{ type: "text", text: composedInput }],
          },
          ...accumulatedSteps,
          ...resultSteps,
        ]);

        accumulatedSteps = [...accumulatedSteps, ...resultSteps, ...(interaction.steps ?? [])];
      }

      // Extract grounded web citations if google_search ran
      const sources: Array<{ url: string; title?: string }> = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block.type === "text") {
              for (const ann of block.annotations ?? []) {
                if (ann.type === "url_citation" && ann.url) {
                  sources.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      res.json({
        reply: interaction.output_text || "হুম, শুনছি বলো।",
        modelUsed: activeModel,
        routingReason:
          activeModel !== route.model
            ? "Auto-fallback to Gemini Flash Lite for rate-limit resilience"
            : route.reason,
        detectedMood,
        sources,
        actions: executedActions,
      });
    } catch (err) {
      console.error("Chat API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate Sofia response",
      });
    }
  });

  // Ultra-Low-Latency Streaming SSE Chat endpoint
  app.post("/api/chat/stream", async (req, res) => {
    try {
      const {
        message,
        history = [],
        personaMode = "normal",
        roastMode = false,
        whisperMode = false,
        voiceName = "Sofia",
        userMemory,
      } = req.body as {
        message: string;
        history?: Array<{ role: "user" | "assistant"; text: string }>;
        personaMode?: string;
        roastMode?: boolean;
        whisperMode?: boolean;
        voiceName?: string;
        userMemory?: { userName?: string; preferredLanguage?: string; facts?: string[] };
      };

      if (!message) {
        res.status(400).json({ error: "Message is required" });
        return;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const systemInstruction = buildPersonaSystemInstruction({
        personaMode,
        roastMode,
        whisperMode,
        voiceName,
        userMemory,
      });

      const context = history
        .slice(-6)
        .map((m) => `${m.role === "user" ? "User" : "Sofia"}: ${m.text}`)
        .join("\n");

      const stream = await ai.interactions.create({
        model: "gemini-helium",
        input: context ? `${context}\n\nUser: ${message}` : message,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "minimal" },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }
      res.write("data: [DONE]\n\n");
      res.end();
    } catch (err) {
      res.write(
        `data: ${JSON.stringify({ error: err instanceof Error ? err.message : "Stream error" })}\n\n`
      );
      res.end();
    }
  });

  // Hybrid TTS synthesis endpoint using Gemini 3.8 TTS (v1beta audioAi)
  app.post("/api/voice/tts", async (req, res) => {
    try {
      const {
        text,
        voice = "Zephyr",
        style = "Warm, intelligent, calm female assistant",
        expressive = false,
        language = "en-US",
      } = req.body as {
        text: string;
        voice?: string;
        style?: string;
        expressive?: boolean;
        language?: string;
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: "Text is required for TTS" });
        return;
      }

      const model = expressive ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

      const runTts = async (selectedVoice: string) => {
        return audioAi.interactions.create({
          model,
          input: [
            {
              type: "text",
              text: text.slice(0, 1200),
              annotations: [
                {
                  type: "speech_metadata",
                  style,
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [
              {
                language,
                voice: selectedVoice,
              },
            ],
          },
          store: false,
        });
      };

      let interaction;
      try {
        interaction = await runTts(voice);
      } catch (voiceErr) {
        // Fallback to verified Kore voice if a regional preset voice ID is unsupported on TTS
        console.warn(`TTS voice "${voice}" fallback to Kore:`, voiceErr);
        interaction = await runTts("Kore");
      }

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(500).json({ error: "No audio returned by TTS model" });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        model,
      });
    } catch (err) {
      console.error("TTS API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to synthesize speech",
      });
    }
  });

  // Audio Transcription endpoint
  app.post("/api/voice/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType = "audio/webm" } = req.body as {
        audioBase64: string;
        mimeType?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "audioBase64 is required" });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          { type: "audio", data: audioBase64, mime_type: mimeType },
          {
            type: "text",
            text: "Transcribe this speech accurately, preserving Bengali, Hindi, or English words naturally.",
          },
        ],
        store: false,
      });

      res.json({ transcript: interaction.output_text || "" });
    } catch (err) {
      console.error("Transcribe API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to transcribe audio",
      });
    }
  });

  // Multimodal Vision Lens & Screen Reader endpoint
  app.post("/api/vision/analyze", async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = "image/jpeg",
        mode = "camera",
        question = "",
        language = "English + Bengali mix",
      } = req.body as {
        imageBase64: string;
        mimeType?: string;
        mode?: "camera" | "screen";
        question?: string;
        language?: string;
      };

      if (!imageBase64) {
        res.status(400).json({ error: "imageBase64 is required" });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");

      const promptText =
        mode === "screen"
          ? `Analyze this user screen capture like JARVIS / Sofia AI. Help troubleshoot any code errors, video/photo editing timelines, or app settings visible. Respond clearly in ${language}. ${question ? `User question: ${question}` : ""}`
          : `Analyze this live camera view like Sofia AI. Identify key objects, read any visible text/code, and explain practically in ${language}. ${question ? `User question: ${question}` : ""}`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: [
          {
            type: "image",
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: "text",
            text: promptText,
          },
        ],
        system_instruction:
          "You are Sofia AI's multimodal vision engine. Be concise, accurate, and practical.",
        store: false,
      });

      res.json({ analysis: interaction.output_text || "No visual details detected." });
    } catch (err) {
      console.error("Vision API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to analyze visual frame",
      });
    }
  });

  // Creator Tool: Voice-to-Prompt Generator (Bengali/Hindi/English -> Cinematic English Prompts)
  app.post("/api/creator/prompt", async (req, res) => {
    try {
      const { description, stylePreset = "Dark Cinematic Noir" } = req.body as {
        description: string;
        stylePreset?: string;
      };
      if (!description?.trim()) {
        res.status(400).json({ error: "Scene description is required" });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Convert this spoken scene description (which may be in Bengali, Hindi, or English) into production-grade AI image & video generation prompts with a "${stylePreset}" aesthetic.\n\nDescription: ${description}`,
        system_instruction:
          "You are an expert cinematography and AI prompt director. Produce vivid, lens-accurate English prompts.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              englishSceneSummary: { type: "string" },
              imagePrompt: { type: "string" },
              videoPrompt: { type: "string" },
              cinematicCameraNotes: { type: "string" },
            },
            required: [
              "englishSceneSummary",
              "imagePrompt",
              "videoPrompt",
              "cinematicCameraNotes",
            ],
          },
        },
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json(parsed);
    } catch (err) {
      console.error("Creator Prompt API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate prompts",
      });
    }
  });

  // Creator Tool: Instant Script & Caption Studio
  app.post("/api/creator/script", async (req, res) => {
    try {
      const { rawIdea, format = "YouTube Short / Reel" } = req.body as {
        rawIdea: string;
        format?: string;
      };
      if (!rawIdea?.trim()) {
        res.status(400).json({ error: "Raw spoken idea or shayari is required" });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Format this raw spoken poetry, shayari, or script idea into a polished ${format} script and generate 4 dark cinematic caption options + 5 curated hashtags.\n\nRaw input: ${rawIdea}`,
        system_instruction:
          "You are Sofia's creative studio director. Preserve emotional depth in Bengali, Hindi, or English while giving punchy, poetic, dark cinematic captions.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              formattedScript: { type: "string" },
              captions: {
                type: "array",
                items: { type: "string" },
              },
              hashtags: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["title", "formattedScript", "captions", "hashtags"],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json(parsed);
    } catch (err) {
      console.error("Creator Script API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to format script",
      });
    }
  });

  // Smart Morning & Night Briefing Generator
  app.post("/api/briefing", async (req, res) => {
    try {
      const {
        type = "morning",
        deviceSnapshot,
        notesSummary,
        eventsSummary,
      } = req.body as {
        type?: "morning" | "night";
        deviceSnapshot?: Record<string, unknown>;
        notesSummary?: string;
        eventsSummary?: string;
      };

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Generate a warm, personal ${type} briefing from Sofia AI.\nDevice status: ${JSON.stringify(
          deviceSnapshot || {}
        )}\nUpcoming events: ${eventsSummary || "None"}\nSaved ideas/notes: ${notesSummary || "None"}`,
        system_instruction:
          "You are Sofia AI delivering a personal daily briefing. Keep it concise, warm, encouraging, and structured in 3 short paragraphs (battery/system readiness, schedule/events, and saved ideas recap).",
        store: false,
      });

      res.json({ briefing: interaction.output_text || "Briefing ready." });
    } catch (err) {
      console.error("Briefing API error:", err);
      res.status(500).json({
        error: err instanceof Error ? err.message : "Failed to generate briefing",
      });
    }
  });

  // Create HTTP server so we can attach WebSocket bridges for Gemini Live API
  const server = http.createServer(app);

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const reqUrl = new URL(request.url || "/", `http://${request.headers.host}`);
    const wsProtocol = String(request.headers["sec-websocket-protocol"] || "");
    if (reqUrl.pathname === "/ws/live" || reqUrl.pathname === "/ws/translate") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request, reqUrl);
      });
    } else if (wsProtocol.includes("vite-hmr") || wsProtocol.includes("vite-ping")) {
      // Allow Vite WebSocket upgrades to be handled by Vite's listener
      return;
    } else {
      socket.destroy();
    }
  });

  wss.on("connection", async (clientWs: WebSocket, _req: http.IncomingMessage, reqUrl: URL) => {
    const isTranslate = reqUrl.pathname === "/ws/translate";

    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: "error",
          error: "GEMINI_API_KEY is missing in Settings > Secrets.",
        })
      );
      clientWs.close();
      return;
    }

    if (isTranslate) {
      const targetLang = reqUrl.searchParams.get("target") || "bn";
      const voiceName = reqUrl.searchParams.get("voice") || "Kore";

      try {
        const session = await liveAi.live.connect({
          model: "gemini-4-live-translate",
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang,
              echoTargetLanguage: false,
            },
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
          },
          callbacks: {
            onopen: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: "ready", mode: "translate", targetLang }));
              }
            },
            onmessage: (message: LiveServerMessage) => {
              if (clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: "input_transcript",
                    text: content.inputTranscription.text,
                  })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    type: "output_transcript",
                    text: content.outputTranscription.text,
                  })
                );
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ type: "interrupted" }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ type: "audio", audio: part.inlineData.data }));
                }
              }
            },
            onerror: (err) => {
              console.error("Live Translate error:", err);
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: "error", error: "Live Translate error" }));
              }
            },
            onclose: () => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(JSON.stringify({ type: "closed" }));
              }
            },
          },
        });

        clientWs.on("message", (raw) => {
          try {
            const msg = JSON.parse(raw.toString());
            if (msg.audio) {
              session.sendRealtimeInput({
                audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
              });
            }
          } catch (e) {
            console.error("Translate WS parse error:", e);
          }
        });

        clientWs.on("close", () => {
          try {
            session.close();
          } catch {
            // ignore
          }
        });
      } catch (err) {
        console.error("Failed to connect Live Translate:", err);
        clientWs.send(
          JSON.stringify({
            type: "error",
            error: err instanceof Error ? err.message : "Live Translate failed to connect",
          })
        );
        clientWs.close();
      }
      return;
    }

    // Standard Sofia Live Session (gemini-4-live)
    const personaMode = reqUrl.searchParams.get("persona") || "normal";
    const roastMode = reqUrl.searchParams.get("roast") === "true";
    const whisperMode = reqUrl.searchParams.get("whisper") === "true";
    const voiceName = reqUrl.searchParams.get("voice") || "Zephyr";

    const saveLifeNoteDecl: FunctionDeclaration = {
      name: "saveLifeNote",
      description: "Save a note or idea into the user's Life Note Vault.",
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          content: { type: Type.STRING },
          category: { type: Type.STRING },
        },
        required: ["title", "content"],
      },
    };

    const toggleSettingDecl: FunctionDeclaration = {
      name: "toggleSystemSetting",
      description: "Toggle a device mode (gaming_mode, night_mode, focus_mode, whisper_mode).",
      behavior: Behavior.NON_BLOCKING,
      parameters: {
        type: Type.OBJECT,
        properties: {
          setting: { type: Type.STRING },
          enabled: { type: Type.BOOLEAN },
        },
        required: ["setting", "enabled"],
      },
    };

    try {
      const session = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: [saveLifeNoteDecl, toggleSettingDecl] }],
          systemInstruction: buildPersonaSystemInstruction({
            personaMode,
            roastMode,
            whisperMode,
            voiceName,
          }),
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: "ready", mode: "live", voiceName }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: "input_transcript",
                  text: content.inputTranscription.text,
                })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: "output_transcript",
                  text: content.outputTranscription.text,
                })
              );
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: "interrupted" }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ type: "turn_complete" }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ type: "audio", audio: part.inlineData.data }));
              }
            }
            for (const call of message.toolCall?.functionCalls ?? []) {
              const args = (call.args || {}) as Record<string, unknown>;
              const result = executeSofiaTool(call.name || "", args);
              clientWs.send(
                JSON.stringify({
                  type: "tool_action",
                  action: { name: call.name, args, result },
                })
              );
              session.sendToolResponse({
                functionResponses: [
                  {
                    id: call.id,
                    name: call.name,
                    response: result,
                  },
                ],
              });
            }
          },
          onerror: (err) => {
            console.error("Gemini Live error:", err);
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: "error", error: "Live session error" }));
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: "closed" }));
            }
          },
        },
      });

      clientWs.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.audio) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (msg.video) {
            session.sendRealtimeInput({
              video: { data: msg.video, mimeType: "image/jpeg" },
            });
          } else if (msg.text) {
            session.sendRealtimeInput({ text: msg.text });
          } else if (msg.contextUpdate) {
            session.sendContextUpdate({
              systemInstruction: buildPersonaSystemInstruction(msg.contextUpdate),
            });
          }
        } catch (e) {
          console.error("Live WS message error:", e);
        }
      });

      clientWs.on("close", () => {
        try {
          session.close();
        } catch {
          // ignore
        }
      });
    } catch (err) {
      console.error("Failed to connect Gemini Live:", err);
      clientWs.send(
        JSON.stringify({
          type: "error",
          error: err instanceof Error ? err.message : "Live API connection failed",
        })
      );
      clientWs.close();
    }
  });

  // Vite dev middleware or static dist serving
  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
        hmr: process.env.DISABLE_HMR === "true" ? false : true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Sofia AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
