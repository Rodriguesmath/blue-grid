import { useCallback, useEffect, useRef, useState } from "react";
import type { MultimodalAlert } from "../types";

export type SpeechPriority = "nav" | "warning" | "critical";

const PRIORITY_RANK: Record<SpeechPriority, number> = {
  nav: 1,
  warning: 2,
  critical: 3,
};

interface QueuedSpeech {
  text: string;
  priority: SpeechPriority;
  enqueuedAt: number;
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
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const blobCacheRef = useRef<Map<string, string>>(new Map());

  // Controle estrito de canal único + prioridade (impede qualquer sobreposição)
  const playbackIdRef = useRef<number>(0);
  const currentRankRef = useRef<number>(0);
  const pendingRef = useRef<QueuedSpeech | null>(null);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  const playNowRef = useRef<(cleanText: string, priority: SpeechPriority) => Promise<void>>(
    async () => {}
  );

  const flushPending = useCallback(() => {
    currentRankRef.current = 0;
    const next = pendingRef.current;
    pendingRef.current = null;
    if (!next || !voiceEnabledRef.current) return;
    // Descarta fila obsoleta (> 4.5s esperando)
    if (Date.now() - next.enqueuedAt > 4500) return;
    void playNowRef.current(next.text, next.priority);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio();
    audio.preload = "auto";
    audio.onended = () => flushPending();
    audio.onerror = () => flushPending();
    audioElRef.current = audio;

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    return () => {
      playbackIdRef.current += 1;
      abortRef.current?.abort();
      audio.pause();
      blobCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobCacheRef.current.clear();
    };
  }, [flushPending]);

  const stopAll = useCallback(() => {
    playbackIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = null;
    currentRankRef.current = 0;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
  }, []);

  useEffect(() => {
    if (!voiceEnabled) {
      stopAll();
    }
  }, [voiceEnabled, stopAll]);

  const playNow = useCallback(
    async (cleanText: string, priority: SpeechPriority) => {
      const audio = audioElRef.current;
      if (!audio || !voiceEnabledRef.current) {
        currentRankRef.current = 0;
        return;
      }

      const myId = ++playbackIdRef.current;
      abortRef.current?.abort();
      abortRef.current = null;
      audio.pause();
      audio.currentTime = 0;
      currentRankRef.current = PRIORITY_RANK[priority];

      // 1. Cache local instantâneo (0 ms)
      const cachedUrl = blobCacheRef.current.get(cleanText);
      if (cachedUrl) {
        if (myId !== playbackIdRef.current) return;
        audio.src = cachedUrl;
        try {
          await audio.play();
        } catch {
          if (myId === playbackIdRef.current) flushPending();
        }
        return;
      }

      // 2. Busca no backend com timeout rígido e cancelamento seguro
      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);

      try {
        const res = await fetch(`/api/tts?text=${encodeURIComponent(cleanText)}`, {
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        if (myId !== playbackIdRef.current || controller.signal.aborted) return;

        if (!res.ok) {
          flushPending();
          return;
        }

        const blob = await res.blob();
        if (myId !== playbackIdRef.current || controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        if (blobCacheRef.current.size < 120) {
          blobCacheRef.current.set(cleanText, url);
        }

        audio.src = url;
        await audio.play();
      } catch {
        window.clearTimeout(timeoutId);
        if (myId === playbackIdRef.current) {
          flushPending();
        }
      }
    },
    [flushPending]
  );

  playNowRef.current = playNow;

  const speak = useCallback(
    (text: string, priority: SpeechPriority = "nav") => {
      if (!voiceEnabledRef.current || typeof window === "undefined") return;
      const cleanText = normalizeSpeechText(text);
      if (!cleanText) return;

      const incomingRank = PRIORITY_RANK[priority];
      const activeRank = currentRankRef.current;

      // Canal livre -> toca imediatamente
      if (activeRank === 0) {
        void playNow(cleanText, priority);
        return;
      }

      // Prioridade estritamente maior (ex: alerta crítico interrompe curva/aviso) -> interrompe e toca já
      if (incomingRank > activeRank) {
        pendingRef.current = null;
        void playNow(cleanText, priority);
        return;
      }

      // Prioridade igual ou menor -> enfileira apenas 1 próximo item (mantendo o mais prioritário), nunca sobrepõe
      const existing = pendingRef.current;
      if (!existing || incomingRank >= PRIORITY_RANK[existing.priority]) {
        pendingRef.current = { text: cleanText, priority, enqueuedAt: Date.now() };
      }
    },
    [playNow]
  );

  const triggerAlert = useCallback(
    (alert: MultimodalAlert, speakText?: string) => {
      setActiveAlert(alert);
      if (!spokenIdsRef.current.has(alert.id)) {
        spokenIdsRef.current.add(alert.id);
        const priority: SpeechPriority =
          alert.severity === "critical"
            ? "critical"
            : alert.severity === "warning"
              ? "warning"
              : "nav";
        speak(speakText || `${alert.title}. ${alert.message}`, priority);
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
    stopAll();
  }, [stopAll]);

  const prefetch = useCallback((texts: string[]) => {
    if (!voiceEnabledRef.current || typeof window === "undefined") return;
    const unique = Array.from(new Set(texts.map(normalizeSpeechText).filter(Boolean)));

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
  }, []);

  return { activeAlert, triggerAlert, clearAlert, resetSpoken, speak, prefetch };
}
