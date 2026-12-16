import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { uint8ArrayToBase64 } from '@/services/audio/opusEncoder';
import { encodeAnimatedWebp, type FrameInput } from '@/services/imaging/animatedWebpEncoder';
import { disposeCanvas } from '@/services/imaging/canvas';
import type { ExportedStickerArtwork } from '@/services/imaging/exportSticker';
import { decodeGif } from '@/services/imaging/gifDecoder';
import { AppError } from '@/shared/errors';
import { renderCompositeFrame, type CompositeRenderOptions } from './renderComposite';

const TARGET_FPS = 10;
const MAX_FRAMES = 36;
const MIN_FRAMES = 3;
const MIN_WHATSAPP_FRAME_DELAY_MS = 10; // WhatsApp exige >= 8ms por quadro
const SAFE_MAX_DURATION_SEC = 9.95;

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (video.duration || 0) - 0.02)));
    if (Math.abs(video.currentTime - clamped) < 0.015 && video.readyState >= 2) {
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
    }, 2500);
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = clamped;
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
  const frames: FrameInput[] = [];

  try {
    if (input.sourceKind === 'gif') {
      const response = await fetch(input.sourceUrl);
      const buffer = new Uint8Array(await response.arrayBuffer());
      const decoded = decodeGif(buffer);

      // Seleciona quadros dentro do intervalo [startSec, endSec]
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
      const step = Math.max(1, Math.ceil(active.length / MAX_FRAMES));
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
      const video = document.createElement('video');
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
      const frameCount = Math.max(
        MIN_FRAMES,
        Math.min(MAX_FRAMES, Math.round(totalDuration * TARGET_FPS)),
      );
      const stepSec = totalDuration / frameCount;
      const delayMs = Math.max(40, Math.round(stepSec * 1000));

      for (let i = 0; i < frameCount; i += 1) {
        const targetTime = input.startSec + i * stepSec;
        await seekVideo(video, targetTime);
        const composited = renderCompositeFrame(
          video,
          video.videoWidth || dimension,
          video.videoHeight || dimension,
          { ...input.render, size: dimension },
        );
        frames.push({ canvas: composited, delayMs });
        input.onProgress?.(((i + 1) / frameCount) * 0.72);
      }
      video.src = '';
    }

    const encoded = await encodeAnimatedWebp(frames, {
      width: dimension,
      height: dimension,
      initialQuality: 0.72,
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
        quality: 0.72,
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
