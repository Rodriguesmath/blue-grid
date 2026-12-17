import { useCallback, useEffect, useRef, useState } from "react";
import type { MultimodalAlert } from "../types";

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
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const lastSpokenAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio();
    audio.preload = "auto";
    audioElRef.current = audio;

    // Garante que nenhuma voz robótica residual do navegador fique ativa
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    return () => {
      abortRef.current?.abort();
      audio.pause();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const stopCurrentAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const speak = useCallback(
    async (text: string, priority: "normal" | "critical" = "normal") => {
      if (!voiceEnabled || typeof window === "undefined") return;

      const now = Date.now();
      const audio = audioElRef.current;
      const isPlaying = Boolean(audio && !audio.paused && audio.currentTime > 0 && !audio.ended);
      if (isPlaying && priority !== "critical" && now - lastSpokenAtRef.current < 2800) {
        return;
      }

      const cleanText = normalizeSpeechText(text);
      lastSpokenAtRef.current = now;
      stopCurrentAudio();

      if (!audio) return;

      // Desbloqueia o elemento de áudio no contexto do gesto do usuário
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(`/api/tts?text=${encodeURIComponent(cleanText)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;

        const blob = await res.blob();
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        audio.src = url;
        await audio.play();
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      }
    },
    [voiceEnabled, stopCurrentAudio]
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
