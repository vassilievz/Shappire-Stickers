import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { AppError } from '@/shared/errors';
import { uint8ArrayToBase64 } from '@/services/audio/opusEncoder';
import { encodeAnimatedWebp, type FrameInput } from './animatedWebpEncoder';
import { createSurface, disposeCanvas } from './canvas';
import { createBrowserImageEncoder } from './encoder';
import { encodeWithinLimit, type ExportedStickerArtwork } from './exportSticker';

export type VideoStickerMode = 'animated' | 'static';
export type VideoStickerFit = 'cover' | 'contain';

export interface ExtractVideoStickerOptions {
  mode: VideoStickerMode;
  startSec: number;
  endSec: number;
  staticTimeSec?: number;
  fit?: VideoStickerFit;
  onProgress?: (ratio: number) => void;
}

export interface ExtractedVideoSticker {
  artwork: ExportedStickerArtwork;
  isAnimated: boolean;
  durationMs?: number;
}

const TARGET_ANIMATED_FPS = 10;
const MAX_ANIMATED_FRAMES = 36;
const MIN_ANIMATED_FRAMES = 3;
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
      reject(new AppError('IMAGE_ENCODE_FAILED', 'Não foi possível ler o quadro do vídeo.'));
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

function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  size: number,
  fit: VideoStickerFit,
): void {
  const vw = video.videoWidth || size;
  const vh = video.videoHeight || size;
  ctx.clearRect(0, 0, size, size);

  if (fit === 'cover') {
    const scale = Math.max(size / vw, size / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (size - drawW) / 2;
    const offsetY = (size - drawH) / 2;
    ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
  } else {
    const scale = Math.min(size / vw, size / vh);
    const drawW = vw * scale;
    const drawH = vh * scale;
    const offsetX = (size - drawW) / 2;
    const offsetY = (size - drawH) / 2;
    ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
  }
}

export async function extractStickerFromVideo(
  video: HTMLVideoElement,
  options: ExtractVideoStickerOptions,
): Promise<ExtractedVideoSticker> {
  const dimension = WHATSAPP_LIMITS.STICKER_DIMENSION;
  const fit = options.fit ?? 'cover';

  if (!video.videoWidth || !video.videoHeight) {
    throw new AppError('INVALID_INPUT', 'Aguarde o vídeo carregar antes de criar a figurinha.');
  }

  video.pause();

  if (options.mode === 'static') {
    const { canvas, ctx } = createSurface(dimension, dimension);
    try {
      await seekVideo(video, options.staticTimeSec ?? options.startSec);
      drawVideoFrame(ctx, video, dimension, fit);
      options.onProgress?.(0.6);

      const encoder = createBrowserImageEncoder();
      const encoded = await encodeWithinLimit(
        canvas,
        encoder,
        WHATSAPP_LIMITS.STATIC_STICKER_MAX_BYTES,
        'image/webp',
      );
      options.onProgress?.(1);

      return {
        isAnimated: false,
        artwork: {
          base64: encoded.base64,
          sizeBytes: encoded.sizeBytes,
          width: dimension,
          height: dimension,
          quality: encoded.quality,
          mimeType: 'image/webp',
          warnings: [],
        },
      };
    } finally {
      disposeCanvas(canvas);
    }
  }

  // Animated WebP mode
  const totalDuration = Math.min(
    SAFE_MAX_DURATION_SEC,
    Math.max(0.3, options.endSec - options.startSec),
  );
  const frameCount = Math.max(
    MIN_ANIMATED_FRAMES,
    Math.min(MAX_ANIMATED_FRAMES, Math.round(totalDuration * TARGET_ANIMATED_FPS)),
  );
  const stepSec = totalDuration / frameCount;
  const delayMs = Math.max(40, Math.round(stepSec * 1000));

  const frames: FrameInput[] = [];
  try {
    for (let i = 0; i < frameCount; i += 1) {
      const targetTime = options.startSec + i * stepSec;
      await seekVideo(video, targetTime);
      const { canvas, ctx } = createSurface(dimension, dimension);
      drawVideoFrame(ctx, video, dimension, fit);
      frames.push({ canvas, delayMs });
      options.onProgress?.(((i + 1) / frameCount) * 0.75);
    }

    const encoded = await encodeAnimatedWebp(frames, {
      width: dimension,
      height: dimension,
      initialQuality: 0.72,
      maxBytes: WHATSAPP_LIMITS.ANIMATED_STICKER_MAX_BYTES,
    });
    options.onProgress?.(1);

    return {
      isAnimated: true,
      durationMs: encoded.durationMs,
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
