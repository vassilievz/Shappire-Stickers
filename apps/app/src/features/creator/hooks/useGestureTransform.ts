export type StageFitMode = 'cover' | 'contain';

export interface StageTransform {
  /** Offset horizontal normalizado em fração do tamanho do stage (-1..1). */
  x: number;
  /** Offset vertical normalizado em fração do tamanho do stage (-1..1). */
  y: number;
  /** Fator de escala (0.35..5). */
  scale: number;
  /** Rotação em graus (-180..180 ou contínuo). */
  rotation: number;
  fit: StageFitMode;
}

export const DEFAULT_STAGE_TRANSFORM: StageTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  fit: 'cover',
};

export const MIN_STAGE_SCALE = 0.35;
export const MAX_STAGE_SCALE = 5;
const ROTATION_SNAP_ANGLES = [0, 90, 180, 270, 360] as const;
const ROTATION_SNAP_TOLERANCE_DEG = 5.5;
const CENTER_SNAP_TOLERANCE = 0.028;

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(MIN_STAGE_SCALE, Math.min(MAX_STAGE_SCALE, scale));
}

export function normalizeDegrees(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  return mod > 180 ? mod - 360 : mod;
}

export function snapRotationAngle(rawDeg: number): { angle: number; snapped: boolean } {
  const normalized = ((rawDeg % 360) + 360) % 360;
  for (const target of ROTATION_SNAP_ANGLES) {
    if (Math.abs(normalized - target) <= ROTATION_SNAP_TOLERANCE_DEG) {
      return { angle: target === 360 ? 0 : normalizeDegrees(target), snapped: true };
    }
  }
  return { angle: normalizeDegrees(rawDeg), snapped: false };
}

export function snapAxisOffset(offset: number): { value: number; snapped: boolean } {
  const clamped = Math.max(-1.25, Math.min(1.25, offset));
  if (Math.abs(clamped) <= CENTER_SNAP_TOLERANCE) {
    return { value: 0, snapped: true };
  }
  return { value: clamped, snapped: false };
}
