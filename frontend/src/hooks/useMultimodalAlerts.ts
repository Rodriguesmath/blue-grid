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
  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const busyRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio();
    audio.preload = "auto";
    audio.onended = () => {
      busyRef.current = false;
    };
    audio.onerror = () => {
      busyRef.current = false;
    };
    audioElRef.current = audio;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    return () => {
      abortRef.current?.abort();
      audio.pause();
      blobCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobCacheRef.current.clear();
    };
  }, []);

  const stopCurrentAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    busyRef.current = false;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
  }, []);

  const speak = useCallback(
    async (text: string, priority: "normal" | "critical" = "normal") => {
      if (!voiceEnabled || typeof window === "undefined") return;
      const audio = audioElRef.current;
      if (!audio) return;

      // Não interrompe fala ou carregamento em andamento para alertas normais
      if (busyRef.current && priority !== "critical") {
        return;
      }

      const cleanText = normalizeSpeechText(text);
      if (priority === "critical") {
        stopCurrentAudio();
      }

      busyRef.current = true;

      // Cache local instantâneo (0 ms)
      const cachedUrl = blobCacheRef.current.get(cleanText);
      if (cachedUrl) {
        try {
          audio.src = cachedUrl;
          await audio.play();
        } catch {
          busyRef.current = false;
        }
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);

      try {
        const res = await fetch(`/api/tts?text=${encodeURIComponent(cleanText)}`, {
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        if (!res.ok) {
          busyRef.current = false;
          return;
        }

        const blob = await res.blob();
        if (controller.signal.aborted) {
          busyRef.current = false;
          return;
        }

        const url = URL.createObjectURL(blob);
        if (blobCacheRef.current.size < 100) {
          blobCacheRef.current.set(cleanText, url);
        }
        audio.src = url;
        await audio.play();
      } catch {
        window.clearTimeout(timeoutId);
        busyRef.current = false;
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

  const prefetch = useCallback(
    (texts: string[]) => {
      if (!voiceEnabled || typeof window === "undefined") return;
      const unique = Array.from(new Set(texts.map(normalizeSpeechText).filter(Boolean)));

      // Pré-carrega em segundo plano (concorrência baixa para não pesar)
      void (async () => {
        for (const cleanText of unique) {
          if (blobCacheRef.current.has(cleanText)) continue;
          try {
            const res = await fetch(`/api/tts?text=${encodeURIComponent(cleanText)}`);
            if (!res.ok) continue;
            const blob = await res.blob();
            if (!blobCacheRef.current.has(cleanText) && blobCacheRef.current.size < 120) {
              blobCacheRef.current.set(cleanText, URL.createObjectURL(blob));
            }
          } catch {
            // Ignora falha silenciosa no prefetch
          }
        }
      })();
    },
    [voiceEnabled]
  );

  return { activeAlert, triggerAlert, clearAlert, resetSpoken, speak, prefetch };
}
