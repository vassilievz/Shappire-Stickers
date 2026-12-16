import { describe, expect, it } from 'vitest';
import { downsampleFramesPreservingDuration } from './animatedWebpEncoder';
import { pickOptimalFpsForDuration } from '@/features/creator/pipeline/exportAnimated';

describe('animatedWebpEncoder FPS & sincronia de duração', () => {
  it('preserva 100% da duração total ao reduzir quadros para caber em 500 KB', () => {
    const frames = Array.from({ length: 120 }, (_, i) => ({
      id: i,
      delayMs: 83,
    }));
    const originalTotal = frames.reduce((sum, f) => sum + f.delayMs, 0);

    const reduced = downsampleFramesPreservingDuration(frames, 80);
    const reducedTotal = reduced.reduce((sum, f) => sum + f.delayMs, 0);

    expect(reduced.length).toBeLessThanOrEqual(80);
    expect(reduced[0]?.id).toBe(0); // primeiro quadro sempre mantido (requisito WhatsApp)
    expect(reducedTotal).toBe(originalTotal);
  });

  it('escolhe FPS máximo adequado para vídeos curtos e de até 10 segundos', () => {
    const shortClip = pickOptimalFpsForDuration(2.5);
    expect(shortClip.fps).toBe(20);
    expect(shortClip.frameCount).toBe(50);

    const mediumClip = pickOptimalFpsForDuration(5);
    expect(mediumClip.fps).toBe(16);
    expect(mediumClip.frameCount).toBe(80);

    const longClip = pickOptimalFpsForDuration(10);
    expect(longClip.fps).toBe(12);
    expect(longClip.frameCount).toBeGreaterThanOrEqual(115);
    expect(longClip.intermediateVideoSize).toBe(320);
  });
});
