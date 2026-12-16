import { describe, expect, it } from 'vitest';
import {
  clampStaticFrameTime,
  clampTrimEnd,
  clampTrimStart,
  createInitialTrimRange,
  shiftTrimWindow,
  TRIM_MAX_DURATION_SEC,
  TRIM_MIN_DURATION_SEC,
} from './useTrimRange';
import { snapAxisOffset, snapRotationAngle } from './useGestureTransform';

describe('useTrimRange (alças da timeline)', () => {
  it('limita a janela inicial a no máximo 10 segundos', () => {
    expect(createInitialTrimRange(25)).toEqual({ startSec: 0, endSec: TRIM_MAX_DURATION_SEC });
    expect(createInitialTrimRange(4.5)).toEqual({ startSec: 0, endSec: 4.5 });
  });

  it('mantém duração entre mínimo (0.3s) e máximo (10s) ao arrastar início e fim', () => {
    const r1 = clampTrimStart({ startSec: 0, endSec: 10 }, 9.9, 15);
    expect(Number((r1.endSec - r1.startSec).toFixed(2))).toBeGreaterThanOrEqual(TRIM_MIN_DURATION_SEC);

    const r2 = clampTrimEnd({ startSec: 1, endSec: 5 }, 14, 20);
    expect(r2.endSec - r2.startSec).toBeLessThanOrEqual(TRIM_MAX_DURATION_SEC);
    expect(r2.endSec).toBe(14);
    expect(r2.startSec).toBe(4);

    const r3 = clampTrimStart({ startSec: 5, endSec: 12 }, 0, 20);
    expect(r3.startSec).toBe(0);
    expect(r3.endSec).toBe(10);
  });

  it('desloca a janela inteira preservando o comprimento dentro dos limites do vídeo', () => {
    const shifted = shiftTrimWindow({ startSec: 2, endSec: 8 }, 5, 20);
    expect(shifted).toEqual({ startSec: 7, endSec: 13 });

    const clampedRight = shiftTrimWindow({ startSec: 14, endSec: 20 }, 10, 20);
    expect(clampedRight).toEqual({ startSec: 14, endSec: 20 });

    const clampedLeft = shiftTrimWindow({ startSec: 1, endSec: 6 }, -5, 20);
    expect(clampedLeft).toEqual({ startSec: 0, endSec: 5 });
  });

  it('mantém o quadro estático dentro do intervalo ativo', () => {
    expect(clampStaticFrameTime(12, { startSec: 2, endSec: 8 })).toBe(8);
    expect(clampStaticFrameTime(0.5, { startSec: 2, endSec: 8 })).toBe(2);
    expect(clampStaticFrameTime(4.25, { startSec: 2, endSec: 8 })).toBe(4.25);
  });
});

describe('useGestureTransform (encaixes magnéticos)', () => {
  it('encaixa rotação próxima de 0/90/180/270 graus', () => {
    expect(snapRotationAngle(88)).toEqual({ angle: 90, snapped: true });
    expect(snapRotationAngle(-3)).toEqual({ angle: 0, snapped: true });
    expect(snapRotationAngle(177)).toEqual({ angle: 180, snapped: true });
    expect(snapRotationAngle(45)).toEqual({ angle: 45, snapped: false });
  });

  it('encaixa deslocamento próximo do centro', () => {
    expect(snapAxisOffset(0.015)).toEqual({ value: 0, snapped: true });
    expect(snapAxisOffset(0.25)).toEqual({ value: 0.25, snapped: false });
  });
});
