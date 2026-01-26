"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

interface TimerChipProps {
  seconds: number;
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function TimerChip({ seconds }: TimerChipProps) {
  const [remaining, setRemaining] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  return (
    <div className="flex items-center gap-3 rounded-full bg-amber-100 px-4 py-2">
      <span className="text-sm font-semibold text-amber-900">{formatTime(remaining)}</span>
      <Button size="sm" variant="ghost" onClick={() => setRunning((prev) => !prev)}>
        {running ? "Pause" : "Start"}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setRemaining(seconds)}>
        Reset
      </Button>
    </div>
  );
}
