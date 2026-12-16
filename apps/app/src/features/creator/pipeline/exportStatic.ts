import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { disposeCanvas } from '@/services/imaging/canvas';
import { createBrowserImageEncoder } from '@/services/imaging/encoder';
import { encodeWithinLimit, type ExportedStickerArtwork } from '@/services/imaging/exportSticker';
import { loadImageElement } from '@/services/imaging/imageLoader';
import { AppError } from '@/shared/errors';
import { renderCompositeFrame, type CompositeRenderOptions } from './renderComposite';

function seekVideoElement(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (video.duration || 0) - 0.02)));
    if (Math.abs(video.currentTime - clamped) < 0.015 && video.readyState >= 2) {
      resolve();
      return;
    }
    let done = false;
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      window.clearTimeout(timer);
    };
    const onSeeked = () => {
      if (done) return;
      done = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (done) return;
      done = true;
      cleanup();
      reject(new AppError('IMAGE_ENCODE_FAILED', 'Não foi possível ler o quadro do vídeo.'));
    };
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      resolve();
    }, 2500);
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = clamped;
  });
}

export async function exportStaticSticker(input: {
  sourceUrl: string;
  sourceKind: 'image' | 'gif' | 'video';
  cutoutDataUrl: string | null;
  staticFrameSec: number;
  render: CompositeRenderOptions;
  onProgress?: (ratio: number) => void;
}): Promise<ExportedStickerArtwork> {
  const dimension = WHATSAPP_LIMITS.STICKER_DIMENSION;
  let canvas: HTMLCanvasElement;

  if (input.cutoutDataUrl || input.sourceKind !== 'video') {
    const img = await loadImageElement(input.cutoutDataUrl ?? input.sourceUrl);
    input.onProgress?.(0.4);
    canvas = renderCompositeFrame(
      img,
      img.naturalWidth || dimension,
      img.naturalHeight || dimension,
      { ...input.render, size: dimension },
    );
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
    await seekVideoElement(video, input.staticFrameSec);
    input.onProgress?.(0.4);
    canvas = renderCompositeFrame(
      video,
      video.videoWidth || dimension,
      video.videoHeight || dimension,
      { ...input.render, size: dimension },
    );
    video.src = '';
  }

  try {
    const encoder = createBrowserImageEncoder();
    const encoded = await encodeWithinLimit(
      canvas,
      encoder,
      WHATSAPP_LIMITS.STATIC_STICKER_MAX_BYTES,
      'image/webp',
    );
    input.onProgress?.(1);
    return {
      base64: encoded.base64,
      sizeBytes: encoded.sizeBytes,
      width: dimension,
      height: dimension,
      quality: encoded.quality,
      mimeType: 'image/webp',
      warnings: [],
    };
  } finally {
    disposeCanvas(canvas);
  }
}
