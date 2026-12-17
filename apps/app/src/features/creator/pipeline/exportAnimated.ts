import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { uint8ArrayToBase64 } from '@/services/audio/opusEncoder';
import { encodeAnimatedWebp, type FrameInput } from '@/services/imaging/animatedWebpEncoder';
import { createSurface, disposeCanvas } from '@/services/imaging/canvas';
import type { ExportedStickerArtwork } from '@/services/imaging/exportSticker';
import { decodeGif } from '@/services/imaging/gifDecoder';
import { AppError } from '@/shared/errors';
import { renderCompositeFrame, type CompositeRenderOptions } from './renderComposite';

const MIN_FRAMES = 4;
const MAX_FRAMES_LONG = 130;
const MIN_WHATSAPP_FRAME_DELAY_MS = 10; // WhatsApp exige >= 8ms por quadro
const SAFE_MAX_DURATION_SEC = 9.95;

/**
 * Com compressão inter-frame (dirty-rect + coalescência de quadros iguais),
 * conseguimos extrair o máximo FPS dentro do limite de 500 KB do WhatsApp:
 * - <= 2.5s → 24 FPS (até 60 quadros)
 * - <= 4.5s → 18 FPS (até 81 quadros)
 * - <= 7.0s → 15 FPS (até 105 quadros)
 * - <= 10.0s → 13 FPS (até 130 quadros)
 */
export function pickOptimalFpsForDuration(durationSec: number): {
  fps: number;
  frameCount: number;
  intermediateVideoSize: number | null;
} {
  const safe = Math.min(SAFE_MAX_DURATION_SEC, Math.max(0.3, durationSec));
  let fps: number;
  let intermediateVideoSize: number | null;

  if (safe <= 2.5) {
    fps = 24;
    intermediateVideoSize = null; // 512x512 nativo
  } else if (safe <= 4.5) {
    fps = 18;
    intermediateVideoSize = 420;
  } else if (safe <= 7.0) {
    fps = 15;
    intermediateVideoSize = 360;
  } else {
    fps = 13;
    intermediateVideoSize = 320;
  }

  const frameCount = Math.max(
    MIN_FRAMES,
    Math.min(MAX_FRAMES_LONG, Math.round(safe * fps)),
  );
  return { fps, frameCount, intermediateVideoSize };
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (video.duration || 0) - 0.02)));
    if (Math.abs(video.currentTime - clamped) < 0.012 && video.readyState >= 2) {
      resolve();
      return;
    }
    let settled = false;
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      window.clearTimeout(timer);
    };
    const onSeeked = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new AppError('IMAGE_ENCODE_FAILED', 'Falha ao ler quadro do vídeo.'));
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    }, 1800);
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = clamped;
  });
}

function renderVideoFrameWithOptionalDenoise(
  video: HTMLVideoElement,
  intermediateSize: number | null,
  render: CompositeRenderOptions,
  dimension: number,
): HTMLCanvasElement {
  const vw = video.videoWidth || dimension;
  const vh = video.videoHeight || dimension;

  if (!intermediateSize || intermediateSize >= dimension) {
    return renderCompositeFrame(video, vw, vh, { ...render, size: dimension });
  }

  // Suaviza ruído de alta frequência em vídeos longos (6–10s) mantendo 512x512 final
  // e preservando textos/contornos nítidos em 512x512.
  const aspect = vw / Math.max(1, vh);
  const iw = aspect >= 1 ? intermediateSize : Math.max(64, Math.round(intermediateSize * aspect));
  const ih = aspect >= 1 ? Math.max(64, Math.round(intermediateSize / aspect)) : intermediateSize;
  const { canvas: tmp, ctx: tmpCtx } = createSurface(iw, ih);
  try {
    tmpCtx.imageSmoothingEnabled = true;
    tmpCtx.imageSmoothingQuality = 'high';
    tmpCtx.drawImage(video, 0, 0, iw, ih);
    return renderCompositeFrame(tmp, iw, ih, { ...render, size: dimension });
  } finally {
    disposeCanvas(tmp);
  }
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    cb: (now: number, metadata: { mediaTime: number }) => void,
  ) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Captura contínua de quadros via `requestVideoFrameCallback` (muito mais rápida
 * que seek quadro a quadro no decodificador H.264 do Android).
 */
async function captureFramesViaPlayback(
  video: VideoWithFrameCallback,
  startSec: number,
  endSec: number,
  frameCount: number,
  delayMs: number,
  intermediateSize: number | null,
  render: CompositeRenderOptions,
  dimension: number,
  onProgress?: (ratio: number) => void,
): Promise<FrameInput[] | null> {
  if (typeof video.requestVideoFrameCallback !== 'function') {
    return null;
  }

  const totalDuration = Math.max(0.3, endSec - startSec);
  const stepSec = totalDuration / frameCount;
  const captured: FrameInput[] = [];

  await seekVideo(video, startSec);
  video.muted = true;
  video.playbackRate = 1.5;

  try {
    await video.play();
  } catch {
    return null;
  }

  return new Promise<FrameInput[] | null>((resolve) => {
    let finished = false;
    let nextTargetSec = startSec;
    let handle: number | null = null;

    const finish = (result: FrameInput[] | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeoutId);
      if (handle !== null && typeof video.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(handle);
      }
      video.pause();
      video.playbackRate = 1;
      resolve(result);
    };

    // Timeout de segurança caso o vídeo trave
    const timeoutId = window.setTimeout(() => {
      finish(captured.length >= MIN_FRAMES ? captured : null);
    }, Math.max(8000, Math.round(totalDuration * 2200)));

    const onFrame = (_now: number, meta: { mediaTime: number }) => {
      if (finished) return;
      const t = meta.mediaTime;

      if (t >= nextTargetSec - 0.008 && captured.length < frameCount) {
        const canvas = renderVideoFrameWithOptionalDenoise(video, intermediateSize, render, dimension);
        captured.push({ canvas, delayMs });
        nextTargetSec = startSec + captured.length * stepSec;
        onProgress?.((captured.length / frameCount) * 0.72);
      }

      if (captured.length >= frameCount || t >= endSec - 0.015 || video.ended) {
        finish(captured.length >= MIN_FRAMES ? captured : null);
        return;
      }

      handle = video.requestVideoFrameCallback!(onFrame);
    };

    handle = video.requestVideoFrameCallback!(onFrame);
  });
}

export async function exportAnimatedSticker(input: {
  sourceUrl: string;
  sourceKind: 'gif' | 'video';
  sourceFile: File | null;
  startSec: number;
  endSec: number;
  render: CompositeRenderOptions;
  onProgress?: (ratio: number) => void;
}): Promise<{ artwork: ExportedStickerArtwork; durationMs: number }> {
  const dimension = WHATSAPP_LIMITS.STICKER_DIMENSION;
  let frames: FrameInput[] = [];

  try {
    if (input.sourceKind === 'gif') {
      const response = await fetch(input.sourceUrl);
      const buffer = new Uint8Array(await response.arrayBuffer());
      const decoded = decodeGif(buffer);

      let cursorMs = 0;
      const startMs = input.startSec * 1000;
      const endMs = Math.min(startMs + SAFE_MAX_DURATION_SEC * 1000, input.endSec * 1000);
      const selected = decoded.frames.filter((frame) => {
        const frameStart = cursorMs;
        const delay = Math.max(MIN_WHATSAPP_FRAME_DELAY_MS, frame.delayMs);
        cursorMs += delay;
        return frameStart >= startMs - 10 && frameStart <= endMs + 10;
      });

      const active = selected.length > 0 ? selected : decoded.frames;
      const step = Math.max(1, Math.ceil(active.length / MAX_FRAMES_LONG));
      try {
        for (let i = 0; i < active.length; i += step) {
          const frame = active[i]!;
          const composited = renderCompositeFrame(frame.canvas, decoded.width, decoded.height, {
            ...input.render,
            size: dimension,
          });
          frames.push({
            canvas: composited,
            delayMs: Math.max(MIN_WHATSAPP_FRAME_DELAY_MS, frame.delayMs * step),
          });
          input.onProgress?.(((i + 1) / active.length) * 0.72);
        }
      } finally {
        for (const frame of decoded.frames) disposeCanvas(frame.canvas);
      }
    } else {
      const video = document.createElement('video') as VideoWithFrameCallback;
      video.src = input.sourceUrl;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () =>
          reject(new AppError('IMAGE_ENCODE_FAILED', 'Não foi possível carregar o vídeo.'));
      });

      const totalDuration = Math.min(
        SAFE_MAX_DURATION_SEC,
        Math.max(0.3, input.endSec - input.startSec),
      );
      const { frameCount, intermediateVideoSize } = pickOptimalFpsForDuration(totalDuration);
      const stepSec = totalDuration / frameCount;
      const delayMs = Math.max(MIN_WHATSAPP_FRAME_DELAY_MS, Math.round(stepSec * 1000));

      // Tenta captura contínua rápida primeiro (requestVideoFrameCallback)
      const fastCaptured = await captureFramesViaPlayback(
        video,
        input.startSec,
        input.startSec + totalDuration,
        frameCount,
        delayMs,
        intermediateVideoSize,
        input.render,
        dimension,
        input.onProgress,
      );

      if (fastCaptured && fastCaptured.length >= MIN_FRAMES) {
        // Recalcula delayMs exato para manter duração total 100% sincronizada com o som
        const exactDelay = Math.max(
          MIN_WHATSAPP_FRAME_DELAY_MS,
          Math.round((totalDuration * 1000) / fastCaptured.length),
        );
        frames = fastCaptured.map((f) => ({ ...f, delayMs: exactDelay }));
      } else {
        if (fastCaptured) {
          for (const f of fastCaptured) disposeCanvas(f.canvas);
        }
        // Fallback determinístico por seek
        for (let i = 0; i < frameCount; i += 1) {
          const targetTime = input.startSec + i * stepSec;
          await seekVideo(video, targetTime);
          const composited = renderVideoFrameWithOptionalDenoise(
            video,
            intermediateVideoSize,
            input.render,
            dimension,
          );
          frames.push({ canvas: composited, delayMs });
          input.onProgress?.(((i + 1) / frameCount) * 0.72);
        }
      }
      video.src = '';
    }

    const encoded = await encodeAnimatedWebp(frames, {
      width: dimension,
      height: dimension,
      maxBytes: WHATSAPP_LIMITS.ANIMATED_STICKER_MAX_BYTES,
    });
    input.onProgress?.(1);

    return {
      durationMs: Math.min(WHATSAPP_LIMITS.STICKER_SOUND_MAX_DURATION_MS, encoded.durationMs),
      artwork: {
        base64: uint8ArrayToBase64(encoded.uint8Array),
        sizeBytes: encoded.sizeBytes,
        width: dimension,
        height: dimension,
        quality: 0.36,
        mimeType: 'image/webp',
        warnings: [],
      },
    };
  } finally {
    for (const frame of frames) {
      disposeCanvas(frame.canvas);
    }
  }
}
