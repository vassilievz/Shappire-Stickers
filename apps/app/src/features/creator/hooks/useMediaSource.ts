import { createSurface, disposeCanvas } from '@/services/imaging/canvas';
import { decodeGif, isGifBuffer } from '@/services/imaging/gifDecoder';
import { loadImageElement } from '@/services/imaging/imageLoader';
import { AppError } from '@/shared/errors';
import type { CreatorMediaSource } from '../state/creatorStore';

export async function inspectMediaFile(file: File): Promise<CreatorMediaSource> {
  const mime = (file.type || '').toLowerCase();
  const nameLower = file.name.toLowerCase();

  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/.test(nameLower)) {
    const url = URL.createObjectURL(file);
    const meta = await readVideoMetadata(url);
    return {
      kind: 'video',
      file,
      url,
      fileName: file.name,
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      hasAudio: true,
    };
  }

  const isGif = mime === 'image/gif' || nameLower.endsWith('.gif');
  if (isGif) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const url = URL.createObjectURL(file);
    if (isGifBuffer(bytes)) {
      const decoded = decodeGif(bytes);
      const durationSec = Math.max(0.3, decoded.durationMs / 1000);
      return {
        kind: decoded.isAnimated ? 'gif' : 'image',
        file,
        url,
        fileName: file.name,
        width: decoded.width,
        height: decoded.height,
        durationSec: decoded.isAnimated ? durationSec : 0,
        hasAudio: false,
      };
    }
  }

  const url = URL.createObjectURL(file);
  const img = await loadImageElement(url);
  return {
    kind: 'image',
    file,
    url,
    fileName: file.name,
    width: img.naturalWidth || 512,
    height: img.naturalHeight || 512,
    durationSec: 0,
    hasAudio: false,
  };
}

function readVideoMetadata(
  url: string,
): Promise<{ width: number; height: number; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
    };

    video.onloadedmetadata = () => {
      cleanup();
      resolve({
        width: video.videoWidth || 512,
        height: video.videoHeight || 512,
        durationSec: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1,
      });
    };
    video.onerror = () => {
      cleanup();
      reject(new AppError('UNSUPPORTED_FORMAT', 'Não foi possível abrir este arquivo de vídeo.'));
    };
  });
}

export async function generateTimelineThumbnails(
  source: CreatorMediaSource,
  count = 8,
): Promise<string[]> {
  if (source.kind === 'gif') {
    try {
      const response = await fetch(source.url);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const decoded = decodeGif(bytes);
      const thumbs: string[] = [];
      const { canvas: thumbCanvas, ctx: thumbCtx } = createSurface(72, 72);
      try {
        const total = decoded.frames.length;
        for (let i = 0; i < count; i += 1) {
          const idx = Math.min(total - 1, Math.floor((i / Math.max(1, count - 1)) * (total - 1)));
          const frame = decoded.frames[idx];
          if (!frame) continue;
          thumbCtx.clearRect(0, 0, 72, 72);
          thumbCtx.drawImage(frame.canvas, 0, 0, 72, 72);
          thumbs.push(thumbCanvas.toDataURL('image/jpeg', 0.65));
        }
      } finally {
        disposeCanvas(thumbCanvas);
        for (const frame of decoded.frames) disposeCanvas(frame.canvas);
      }
      return thumbs;
    } catch {
      return [];
    }
  }

  if (source.kind !== 'video') return [];

  const video = document.createElement('video');
  video.src = source.url;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('video load failed'));
    });

    const duration = Math.max(0.2, video.duration || source.durationSec || 1);
    const { canvas, ctx } = createSurface(72, 72);
    const thumbs: string[] = [];
    try {
      for (let i = 0; i < count; i += 1) {
        const target = Math.min(duration - 0.05, (i / Math.max(1, count - 1)) * duration);
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 900);
          const onSeeked = () => {
            window.clearTimeout(timer);
            resolve();
          };
          video.addEventListener('seeked', onSeeked, { once: true });
          video.currentTime = Math.max(0, target);
        });
        ctx.clearRect(0, 0, 72, 72);
        const vw = video.videoWidth || 72;
        const vh = video.videoHeight || 72;
        const scale = Math.max(72 / vw, 72 / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        ctx.drawImage(video, (72 - dw) / 2, (72 - dh) / 2, dw, dh);
        thumbs.push(canvas.toDataURL('image/jpeg', 0.65));
      }
      return thumbs;
    } finally {
      disposeCanvas(canvas);
    }
  } catch {
    return [];
  } finally {
    video.src = '';
  }
}
