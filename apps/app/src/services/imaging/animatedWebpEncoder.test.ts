import { describe, expect, it } from 'vitest';
import {
  computeDirtyRect,
  downsampleFramesPreservingDuration,
} from './animatedWebpEncoder';
import { pickOptimalFpsForDuration } from '@/features/creator/pipeline/exportAnimated';

describe('animatedWebpEncoder FPS, dirty-rect & sincronia de duração', () => {
  it('detecta quadros idênticos ou quase idênticos retornando null para mesclar delayMs', () => {
    const a = new Uint8ClampedArray(16 * 16 * 4).fill(120);
    const b = new Uint8ClampedArray(a);
    b[0] = 126; // diferença pequena dentro do threshold (ruído de compressão)
    expect(computeDirtyRect(a, b, 16, 16)).toBeNull();
  });

  it('calcula dirty rect alinhado a coordenadas pares (exigência WebP ANMF)', () => {
    const w = 32;
    const h = 32;
    const prev = new Uint8ClampedArray(w * h * 4).fill(0);
    const curr = new Uint8ClampedArray(prev);

    // Altera apenas um pequeno bloco em (11, 13)
    const idx = (13 * w + 11) * 4;
    curr[idx] = 255;
    curr[idx + 3] = 255;

    const rect = computeDirtyRect(prev, curr, w, h);
    expect(rect).not.toBeNull();
    expect(rect!.x % 2).toBe(0);
    expect(rect!.y % 2).toBe(0);
    expect(rect!.width).toBeLessThan(w);
    expect(rect!.height).toBeLessThan(h);
  });

  it('preserva 100% da duração total ao reduzir quadros para caber em 500 KB', () => {
    const frames = Array.from({ length: 130 }, (_, i) => ({
      id: i,
      delayMs: 77,
    }));
    const originalTotal = frames.reduce((sum, f) => sum + f.delayMs, 0);

    const reduced = downsampleFramesPreservingDuration(frames, 90);
    const reducedTotal = reduced.reduce((sum, f) => sum + f.delayMs, 0);

    expect(reduced.length).toBeLessThanOrEqual(90);
    expect(reduced[0]?.id).toBe(0); // primeiro quadro sempre mantido (requisito WhatsApp)
    expect(reducedTotal).toBe(originalTotal);
  });

  it('escolhe FPS máximo adequado para vídeos curtos e de até 10 segundos', () => {
    const shortClip = pickOptimalFpsForDuration(2.0);
    expect(shortClip.fps).toBe(24);
    expect(shortClip.frameCount).toBe(48);

    const mediumClip = pickOptimalFpsForDuration(4.0);
    expect(mediumClip.fps).toBe(18);
    expect(mediumClip.frameCount).toBe(72);

    const longClip = pickOptimalFpsForDuration(10);
    expect(longClip.fps).toBe(13);
    expect(longClip.frameCount).toBeGreaterThanOrEqual(125);
    expect(longClip.intermediateVideoSize).toBe(320);
  });
});
