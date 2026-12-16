import { WHATSAPP_LIMITS } from '@/config/whatsapp';

export const TRIM_MAX_DURATION_SEC = WHATSAPP_LIMITS.STICKER_SOUND_MAX_DURATION_MS / 1000;
export const TRIM_MIN_DURATION_SEC = 0.3;

export interface TrimRange {
  startSec: number;
  endSec: number;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function createInitialTrimRange(
  durationSec: number,
  maxDurationSec = TRIM_MAX_DURATION_SEC,
): TrimRange {
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (safeDuration <= 0) return { startSec: 0, endSec: 0 };
  return {
    startSec: 0,
    endSec: round2(Math.min(safeDuration, maxDurationSec)),
  };
}

export function clampTrimStart(
  range: TrimRange,
  nextStart: number,
  totalDurationSec: number,
  options: { minDurationSec?: number; maxDurationSec?: number } = {},
): TrimRange {
  const minDur = Math.min(options.minDurationSec ?? TRIM_MIN_DURATION_SEC, totalDurationSec);
  const maxDur = options.maxDurationSec ?? TRIM_MAX_DURATION_SEC;

  const clampedStart = Math.max(0, Math.min(nextStart, Math.max(0, totalDurationSec - minDur)));
  let nextEnd = Math.min(totalDurationSec, range.endSec);

  if (nextEnd - clampedStart < minDur) {
    nextEnd = Math.min(totalDurationSec, clampedStart + minDur);
  }
  if (nextEnd - clampedStart > maxDur) {
    nextEnd = Math.min(totalDurationSec, clampedStart + maxDur);
  }

  return {
    startSec: round2(clampedStart),
    endSec: round2(nextEnd),
  };
}

export function clampTrimEnd(
  range: TrimRange,
  nextEnd: number,
  totalDurationSec: number,
  options: { minDurationSec?: number; maxDurationSec?: number } = {},
): TrimRange {
  const minDur = Math.min(options.minDurationSec ?? TRIM_MIN_DURATION_SEC, totalDurationSec);
  const maxDur = options.maxDurationSec ?? TRIM_MAX_DURATION_SEC;

  const clampedEnd = Math.max(minDur, Math.min(nextEnd, totalDurationSec));
  let nextStart = Math.max(0, range.startSec);

  if (clampedEnd - nextStart < minDur) {
    nextStart = Math.max(0, clampedEnd - minDur);
  }
  if (clampedEnd - nextStart > maxDur) {
    nextStart = Math.max(0, clampedEnd - maxDur);
  }

  return {
    startSec: round2(nextStart),
    endSec: round2(clampedEnd),
  };
}

export function shiftTrimWindow(
  range: TrimRange,
  deltaSec: number,
  totalDurationSec: number,
  options: { minDurationSec?: number; maxDurationSec?: number } = {},
): TrimRange {
  const minDur = Math.min(options.minDurationSec ?? TRIM_MIN_DURATION_SEC, totalDurationSec);
  const maxDur = options.maxDurationSec ?? TRIM_MAX_DURATION_SEC;
  const windowLength = Math.max(minDur, Math.min(maxDur, range.endSec - range.startSec));

  const maxStart = Math.max(0, totalDurationSec - windowLength);
  const nextStart = Math.max(0, Math.min(maxStart, range.startSec + deltaSec));
  const nextEnd = Math.min(totalDurationSec, nextStart + windowLength);

  return {
    startSec: round2(nextStart),
    endSec: round2(nextEnd),
  };
}

export function clampStaticFrameTime(timeSec: number, range: TrimRange): number {
  return round2(Math.max(range.startSec, Math.min(range.endSec, timeSec)));
}
