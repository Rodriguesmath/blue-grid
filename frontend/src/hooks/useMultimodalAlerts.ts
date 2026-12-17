import { useCallback, useEffect, useRef, useState } from "react";
import type { MultimodalAlert } from "../types";

const PREFERRED_VOICE_KEYWORDS = [
  "natural",
  "neural",
  "google português",
  "francisca",
  "antonio",
  "thalita",
  "luciana",
];

function pickBestPtBrVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const ptVoices = voices.filter((v) => v.lang.toLowerCase().startsWith("pt"));
  if (ptVoices.length === 0) return null;
  const ptBrVoices = ptVoices.filter((v) => v.lang.toLowerCase() === "pt-br");
  const pool = ptBrVoices.length > 0 ? ptBrVoices : ptVoices;
  for (const kw of PREFERRED_VOICE_KEYWORDS) {
    const match = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }
  return pool[0];
}

function normalizeSpeechText(raw: string): string {
  return raw
    .replace(/\(<\s*(\d+)\s*cm\)/gi, "menor que $1 centímetros")
    .replace(/(\d+)\s*cm\b/gi, "$1 centímetros")
    .replace(/(\d+)\s*km\/h\b/gi, "$1 quilômetros por hora")
    .replace(/(\d+)\s*m\b/gi, "$1 metros")
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, "$1 por cento")
    .replace(/(\d+)\.(\d+)/g, "$1 vírgula $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function useMultimodalAlerts(voiceEnabled: boolean) {
  const [activeAlert, setActiveAlert] = useState<MultimodalAlert | null>(null);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const bestVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const lastSpokenAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) bestVoiceRef.current = pickBestPtBrVoice(voices);
    };
    updateVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", updateVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", updateVoices);
    };
  }, []);

  const stopCurrentAudio = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakFallback = useCallback((cleanText: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = "pt-BR";
      if (bestVoiceRef.current) utter.voice = bestVoiceRef.current;
      utter.rate = 0.98;
      utter.pitch = 1.02;
      synth.speak(utter);
    } catch {
      // Ignora bloqueio de áudio
    }
  }, []);

  const speak = useCallback(
    async (text: string, priority: "normal" | "critical" = "normal") => {
      if (!voiceEnabled || typeof window === "undefined") return;

      const now = Date.now();
      const isPlaying = activeAudioRef.current && !activeAudioRef.current.paused;
      if (isPlaying && priority !== "critical" && now - lastSpokenAtRef.current < 2800) {
        return;
      }

      const cleanText = normalizeSpeechText(text);
      lastSpokenAtRef.current = now;
      stopCurrentAudio();

      try {
        const res = await fetch(`/api/tts?text=${encodeURIComponent(cleanText)}`);
        if (!res.ok) throw new Error("TTS neural indisponível");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        activeAudioRef.current = audio;
        activeUrlRef.current = url;
        audio.onended = () => {
          if (activeUrlRef.current === url) {
            URL.revokeObjectURL(url);
            activeUrlRef.current = null;
          }
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
          }
        };
        await audio.play();
      } catch {
        speakFallback(cleanText);
      }
    },
    [voiceEnabled, stopCurrentAudio, speakFallback]
  );

  const triggerAlert = useCallback(
    (alert: MultimodalAlert, speakText?: string) => {
      setActiveAlert(alert);
      if (!spokenIdsRef.current.has(alert.id)) {
        spokenIdsRef.current.add(alert.id);
        void speak(
          speakText || `${alert.title}. ${alert.message}`,
          alert.severity === "critical" ? "critical" : "normal"
        );
      }
    },
    [speak]
  );

  const clearAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  const resetSpoken = useCallback(() => {
    spokenIdsRef.current.clear();
    setActiveAlert(null);
    stopCurrentAudio();
  }, [stopCurrentAudio]);

  return { activeAlert, triggerAlert, clearAlert, resetSpoken, speak };
}
