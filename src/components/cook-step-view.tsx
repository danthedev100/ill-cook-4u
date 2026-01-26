"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

interface CookStep {
  content: string;
  timer_seconds: number | null;
}

interface CookStepViewProps {
  steps: CookStep[];
  title: string;
  exitHref: string;
}

export function CookStepView({ steps, title, exitHref }: CookStepViewProps) {
  const [index, setIndex] = useState(0);
  const current = steps[index];
  const [doneSteps, setDoneSteps] = useState<number[]>([]);
  const [timers, setTimers] = useState<
    Array<{
      id: string;
      label: string;
      remaining: number;
      duration: number;
      running: boolean;
      stepIndex: number;
    }>
  >([]);
  const [toast, setToast] = useState<string | null>(null);
  const [keepAwake, setKeepAwake] = useState(false);
  const [tapToAdvance, setTapToAdvance] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const goNext = () => setIndex((prev) => Math.min(prev + 1, steps.length - 1));
  const goBack = () => setIndex((prev) => Math.max(prev - 1, 0));
  const markDone = () => {
    setDoneSteps((prev) =>
      prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index]
    );
  };

  const progressLabel = useMemo(() => {
    return `Step ${index + 1} of ${steps.length}`;
  }, [index, steps.length]);

  const snippet = (text: string) =>
    text.length > 42 ? `${text.slice(0, 42).trim()}…` : text;

  const formatTimerLabel = (seconds: number | null) => {
    if (!seconds) return "Start timer";
    const minutes = Math.round(seconds / 60);
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;
      return mins > 0 ? `Start ${hours}h ${mins}m timer` : `Start ${hours}h timer`;
    }
    return `Start ${minutes} min timer`;
  };

  const parseDurationFromText = (text: string) => {
    const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
    const rangeRegex = /(\d+(?:\.\d+)?)[^0-9]{0,12}(?:-|–|to)[^0-9]{0,12}(\d+(?:\.\d+)?)/i;
    const rangeMatch = normalized.match(rangeRegex);

    const resolveUnitMultiplier = (value: string) => {
      if (/hours?|hrs?|h\b/.test(value)) return 3600;
      if (/minutes?|mins?|m\b/.test(value)) return 60;
      if (/seconds?|secs?|s\b/.test(value)) return 1;
      return null;
    };

    if (rangeMatch) {
      const minVal = Number(rangeMatch[1]);
      const maxVal = Number(rangeMatch[2]);
      if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return null;
      const matchIndex = normalized.indexOf(rangeMatch[0]);
      const after = normalized.slice(matchIndex + rangeMatch[0].length, matchIndex + rangeMatch[0].length + 20);
      const before = normalized.slice(Math.max(0, matchIndex - 10), matchIndex);
      const unitMultiplier =
        resolveUnitMultiplier(after) ?? resolveUnitMultiplier(before) ?? null;
      if (!unitMultiplier) return null;
      return {
        minSeconds: Math.round(minVal * unitMultiplier),
        maxSeconds: Math.round(maxVal * unitMultiplier),
      };
    }

    const singleMatch = normalized.match(
      /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/
    );
    if (singleMatch) {
      const value = Number(singleMatch[1]);
      const unitMultiplier = resolveUnitMultiplier(singleMatch[2]) ?? null;
      if (!unitMultiplier || !Number.isFinite(value)) return null;
      const totalSeconds = Math.round(value * unitMultiplier);
      return totalSeconds > 0 ? { minSeconds: totalSeconds, maxSeconds: totalSeconds } : null;
    }

    return null;
  };

  const suggestedRange = useMemo(() => {
    if (!current) return null;
    const fromText = parseDurationFromText(current.content);
    if (fromText) return fromText;
    if (current.timer_seconds && current.timer_seconds > 0) {
      return { minSeconds: current.timer_seconds, maxSeconds: current.timer_seconds };
    }
    return null;
  }, [current]);

  const [selectedSeconds, setSelectedSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (!suggestedRange) {
      setSelectedSeconds(null);
      return;
    }
    const avg = Math.round((suggestedRange.minSeconds + suggestedRange.maxSeconds) / 2);
    setSelectedSeconds(avg);
  }, [suggestedRange]);

  const formatRangeLabel = (range: { minSeconds: number; maxSeconds: number } | null) => {
    if (!range) return "Start timer";
    const toLabel = (seconds: number) => {
      const minutes = Math.round(seconds / 60);
      if (minutes >= 60) {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
      }
      return `${minutes} min`;
    };
    if (range.minSeconds === range.maxSeconds) {
      return `Start ${toLabel(range.minSeconds)} timer`;
    }
    return `Start ${toLabel(range.minSeconds)}–${toLabel(range.maxSeconds)} timer`;
  };

  useEffect(() => {
    if (timers.length === 0) return;
    const interval = setInterval(() => {
      setTimers((prev) =>
        prev.map((timer) => {
          if (!timer.running || timer.remaining <= 0) return timer;
          const nextRemaining = timer.remaining - 1;
          if (nextRemaining === 0) {
            setToast(`Timer done: ${timer.label}`);
            if (typeof window !== "undefined" && "Notification" in window) {
              if (Notification.permission === "granted") {
                new Notification("Timer done", { body: timer.label });
              }
            }
          }
          return { ...timer, remaining: Math.max(nextRemaining, 0) };
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [timers.length]);

  useEffect(() => {
    if (!keepAwake) {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => null);
        wakeLockRef.current = null;
      }
      return;
    }

    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator) {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
          wakeLockRef.current.addEventListener("release", () => {
            setKeepAwake(false);
          });
        } else {
          setToast("Wake lock not supported on this device.");
          setKeepAwake(false);
        }
      } catch {
        setToast("Unable to keep screen awake.");
        setKeepAwake(false);
      }
    };

    requestWakeLock();

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => null);
        wakeLockRef.current = null;
      }
    };
  }, [keepAwake]);

  const startTimerForStep = () => {
    if (!selectedSeconds || selectedSeconds <= 0 || !current) {
      setToast("No timer for this step.");
      return;
    }
    const timerId = `step-${index}`;
    setTimers((prev) => {
      const existing = prev.find((timer) => timer.id === timerId);
      if (existing) {
        return prev.map((timer) =>
          timer.id === timerId ? { ...timer, running: true } : timer
        );
      }
      return [
        ...prev,
        {
          id: timerId,
          label: `Step ${index + 1}: ${snippet(current.content)}`,
          remaining: selectedSeconds,
          duration: selectedSeconds,
          running: true,
          stepIndex: index,
        },
      ];
    });
  };

  const toggleTimer = (id: string) => {
    setTimers((prev) =>
      prev.map((timer) =>
        timer.id === id ? { ...timer, running: !timer.running } : timer
      )
    );
  };

  const stopTimer = (id: string) => {
    setTimers((prev) => prev.filter((timer) => timer.id !== id));
  };

  const resetTimer = (id: string) => {
    setTimers((prev) =>
      prev.map((timer) =>
        timer.id === id ? { ...timer, remaining: timer.duration } : timer
      )
    );
  };

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(timeout);
  }, [toast]);

  return (
    <div
      className="flex min-h-screen flex-col items-center bg-amber-50 px-6 pb-24 pt-12 text-center"
      onClick={(event) => {
        if (!tapToAdvance) return;
        if (index >= steps.length - 1) return;
        const target = event.target as HTMLElement;
        if (target.closest("button, a, input, select, textarea, summary, details")) {
          return;
        }
        goNext();
      }}
    >
      <div className="w-full max-w-4xl">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-amber-700">
            {title}
          </p>
          <Button variant="secondary" size="sm" asChild>
            <a href={exitHref}>Exit cooking mode</a>
          </Button>
        </div>
      </div>

      <div className="mt-8 w-full max-w-2xl">
        <div className="animate-fade-in rounded-[32px] border border-amber-100 bg-white/90 p-8 shadow-lg">
          {current ? (
            <p className="text-2xl font-semibold text-amber-950 sm:text-3xl">
              {current.content}
            </p>
          ) : (
            <p className="text-lg font-semibold text-amber-950">
              No steps yet for this recipe.
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <div className="flex w-full flex-col items-center gap-3">
              <Button variant="secondary" onClick={startTimerForStep} disabled={!current}>
                {formatRangeLabel(suggestedRange)}
              </Button>
              {suggestedRange && suggestedRange.minSeconds !== suggestedRange.maxSeconds ? (
                <div className="w-full max-w-sm">
                  <div className="flex items-center justify-between text-xs text-amber-700">
                    <span>
                      {Math.round(suggestedRange.minSeconds / 60)} min
                    </span>
                    <span>
                      {Math.round(suggestedRange.maxSeconds / 60)} min
                    </span>
                  </div>
                  <input
                    type="range"
                    min={suggestedRange.minSeconds}
                    max={suggestedRange.maxSeconds}
                    step={30}
                    value={selectedSeconds ?? suggestedRange.minSeconds}
                    onChange={(event) => setSelectedSeconds(Number(event.target.value))}
                    className="mt-2 w-full accent-amber-600"
                  />
                  <p className="mt-2 text-center text-xs text-amber-700">
                    Selected {Math.round((selectedSeconds ?? suggestedRange.minSeconds) / 60)} min
                  </p>
                </div>
              ) : null}
            </div>
            <Button
              variant={keepAwake ? "default" : "secondary"}
              onClick={() => setKeepAwake((prev) => !prev)}
            >
              {keepAwake ? "Screen awake" : "Keep screen awake"}
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-8 w-full max-w-3xl space-y-3">
        <div className="rounded-3xl border border-amber-100 bg-white/80 p-4 text-left shadow-sm">
          <p className="text-xs uppercase tracking-[0.3em] text-amber-600">Timers</p>
          {timers.length === 0 ? (
            <p className="mt-2 text-sm text-amber-700">No active timers yet.</p>
          ) : (
            <div className="mt-3 space-y-3">
              {timers.map((timer) => (
                <div
                  key={timer.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-white px-4 py-3"
                >
                  <div className="text-left">
                    <p className="text-sm font-semibold text-amber-900">{timer.label}</p>
                    <p className="text-xs text-amber-700">
                      Remaining {Math.floor(timer.remaining / 60)}:
                      {(timer.remaining % 60).toString().padStart(2, "0")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleTimer(timer.id)}
                    >
                      {timer.running ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => resetTimer(timer.id)}
                    >
                      Reset
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => stopTimer(timer.id)}>
                      Stop
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 border-t border-amber-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Button variant="secondary" onClick={goBack} disabled={index === 0}>
            Back
          </Button>
          <div className="flex flex-col items-center gap-1">
            <p className="text-sm font-semibold text-amber-700">{progressLabel}</p>
            <span className="text-xs text-amber-500">
              {doneSteps.includes(index) ? "Marked done" : "Not done"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={markDone}>
              {doneSteps.includes(index) ? "Undo" : "Mark done"}
            </Button>
            <Button
              variant={tapToAdvance ? "default" : "secondary"}
              onClick={() => setTapToAdvance((prev) => !prev)}
            >
              {tapToAdvance ? "Tap to advance on" : "Tap to advance off"}
            </Button>
            <Button onClick={goNext} disabled={index === steps.length - 1}>
              Next
            </Button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-amber-900 px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
