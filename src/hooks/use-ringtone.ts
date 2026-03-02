import { useEffect, useRef } from "react";
import { getRingtonePreference, startRingtoneLoop, type RingtoneId } from "@/lib/ringtone";

/**
 * Plays a repeating phone-style ringtone using the Web Audio API.
 * Starts when `active` is true, stops when false or on unmount.
 */
export function useRingtone(active: boolean, ringtoneId?: RingtoneId) {
  const ctxRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!active) return;

    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const selectedRingtone = ringtoneId || getRingtonePreference();
    stopRef.current = startRingtoneLoop(ctx, selectedRingtone);

    return () => {
      stopRef.current?.();
      stopRef.current = null;
      ctx.close().catch(() => {});
      ctxRef.current = null;
    };
  }, [active, ringtoneId]);
}
