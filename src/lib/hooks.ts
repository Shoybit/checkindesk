"use client";

import { useEffect, useState } from "react";

/** Ticking clock for countdowns and relative timestamps. */
export function useNow(intervalMs = 15_000): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return now;
}
