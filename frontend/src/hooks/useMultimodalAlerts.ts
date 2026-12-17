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
  "maria",
  "daniel",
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
  const lastSpokenAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        bestVoiceRef.current = pickBestPtBrVoice(voices);
      }
    };

    updateVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", updateVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", updateVoices);
    };
  }, []);

  const speak = useCallback(
    (text: string, priority: "normal" | "critical" = "normal") => {
      if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        const synth = window.speechSynthesis;
        const now = Date.now();
        if (synth.speaking && priority !== "critical" && now - lastSpokenAtRef.current < 2800) {
          return;
        }
        if (priority === "critical" || now - lastSpokenAtRef.current >= 2800) {
          synth.cancel();
        }
        if (synth.paused) {
          synth.resume();
        }

        const utter = new SpeechSynthesisUtterance(normalizeSpeechText(text));
        utter.lang = "pt-BR";
        if (bestVoiceRef.current) {
          utter.voice = bestVoiceRef.current;
        }
        utter.rate = 0.98;
        utter.pitch = 1.02;
        utter.volume = 1.0;

        lastSpokenAtRef.current = now;
        synth.speak(utter);
      } catch {
        // Ignora caso navegador bloqueie áudio antes de interação
      }
    },
    [voiceEnabled]
  );

  const triggerAlert = useCallback(
    (alert: MultimodalAlert, speakText?: string) => {
      setActiveAlert(alert);
      if (!spokenIdsRef.current.has(alert.id)) {
        spokenIdsRef.current.add(alert.id);
        speak(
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
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  return { activeAlert, triggerAlert, clearAlert, resetSpoken, speak };
}
