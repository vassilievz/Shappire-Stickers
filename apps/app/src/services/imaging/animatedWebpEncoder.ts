import { AppError } from '@/shared/errors';
import { clamp } from '@/shared/utils/math';
import { createSurface, disposeCanvas } from './canvas';

export interface FrameInput {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

export interface AnimatedWebpResult {
  blob: Blob;
  uint8Array: Uint8Array;
  sizeBytes: number;
  frameCount: number;
  durationMs: number;
}

export interface DirtyRect {
  /** Sempre par (exigência do chunk ANMF do WebP). */
  x: number;
  /** Sempre par (exigência do chunk ANMF do WebP). */
  y: number;
  width: number;
  height: number;
}

interface PreparedFrame {
  canvas: HTMLCanvasElement;
  ownedCanvas: boolean;
  delayMs: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

const ENCODE_BATCH_SIZE = 12;
const MIN_WHATSAPP_FRAME_DELAY_MS = 10;
const DIRTY_RECT_AREA_RATIO_LIMIT = 0.72;
const PIXEL_DIFF_THRESHOLD = 14;

/**
 * Calcula o menor retângulo alterado entre dois quadros RGBA (com coordenadas X/Y pares,
 * exigência da especificação WebP ANMF).
 * Retorna `null` se os quadros forem visualmente idênticos (permite mesclar `delayMs`).
 */
export function computeDirtyRect(
  prev: Uint8ClampedArray,
  curr: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = PIXEL_DIFF_THRESHOLD,
): DirtyRect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x * 4;
      const dr = Math.abs((curr[idx] ?? 0) - (prev[idx] ?? 0));
      const dg = Math.abs((curr[idx + 1] ?? 0) - (prev[idx + 1] ?? 0));
      const db = Math.abs((curr[idx + 2] ?? 0) - (prev[idx + 2] ?? 0));
      const da = Math.abs((curr[idx + 3] ?? 0) - (prev[idx + 3] ?? 0));

      if (dr > threshold || dg > threshold || db > threshold || da > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  // Margem de 2px + alinhamento de X/Y para números pares (spec WebP ANMF)
  const paddedMinX = Math.max(0, minX - 2) & ~1;
  const paddedMinY = Math.max(0, minY - 2) & ~1;
  const paddedMaxX = Math.min(width - 1, maxX + 2);
  const paddedMaxY = Math.min(height - 1, maxY + 2);

  return {
    x: paddedMinX,
    y: paddedMinY,
    width: Math.max(2, paddedMaxX - paddedMinX + 1),
    height: Math.max(2, paddedMaxY - paddedMinY + 1),
  };
}

function readCanvasPixels(canvas: HTMLCanvasElement): Uint8ClampedArray | null {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return null;
  }
}

/**
 * Aplica otimização inter-frame:
 * - Quadro 0 sempre completo 512×512 (requisito do WhatsApp).
 * - Quadros idênticos ao anterior são mesclados somando `delayMs` (0 bytes gastos).
 * - Quadros com mudança localizada (< 72% da área) são recortados para o dirty rect exato.
 */
function prepareInterFrameDeltas(
  frames: readonly FrameInput[],
  width: number,
  height: number,
): PreparedFrame[] {
  const prepared: PreparedFrame[] = [];
  let prevPixels: Uint8ClampedArray | null = null;
  const fullArea = width * height;

  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i]!;
    const pixels = readCanvasPixels(frame.canvas);

    if (i === 0 || !pixels || !prevPixels) {
      prepared.push({
        canvas: frame.canvas,
        ownedCanvas: false,
        delayMs: frame.delayMs,
        x: 0,
        y: 0,
        width,
        height,
      });
      prevPixels = pixels;
      continue;
    }

    const dirty = computeDirtyRect(prevPixels, pixels, width, height);
    if (dirty === null) {
      // Quadro visualmente idêntico: soma o tempo no quadro anterior sem gastar bytes!
      const last = prepared[prepared.length - 1];
      if (last) {
        last.delayMs += frame.delayMs;
      }
      continue;
    }

    const dirtyArea = dirty.width * dirty.height;
    if (dirtyArea < fullArea * DIRTY_RECT_AREA_RATIO_LIMIT) {
      const { canvas: cropCanvas, ctx: cropCtx } = createSurface(dirty.width, dirty.height);
      cropCtx.drawImage(
        frame.canvas,
        dirty.x,
        dirty.y,
        dirty.width,
        dirty.height,
        0,
        0,
        dirty.width,
        dirty.height,
      );
      prepared.push({
        canvas: cropCanvas,
        ownedCanvas: true,
        delayMs: frame.delayMs,
        x: dirty.x,
        y: dirty.y,
        width: dirty.width,
        height: dirty.height,
      });
    } else {
      prepared.push({
        canvas: frame.canvas,
        ownedCanvas: false,
        delayMs: frame.delayMs,
        x: 0,
        y: 0,
        width,
        height,
      });
    }

    prevPixels = pixels;
  }

  return prepared;
}

function disposePreparedFrames(prepared: readonly PreparedFrame[]): void {
  for (const item of prepared) {
    if (item.ownedCanvas) {
      disposeCanvas(item.canvas);
    }
  }
}

async function canvasToWebpBuffer(canvas: HTMLCanvasElement, quality = 0.5): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/webp', clamp(quality, 0.08, 1));
  });
  if (!blob) {
    throw new AppError('IMAGE_ENCODE_FAILED', 'Falha ao codificar quadro para WebP.');
  }
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

function writeUint24LE(arr: Uint8Array, offset: number, value: number): void {
  arr[offset] = value & 0xff;
  arr[offset + 1] = (value >> 8) & 0xff;
  arr[offset + 2] = (value >> 16) & 0xff;
}

function writeUint32LE(arr: Uint8Array, offset: number, value: number): void {
  arr[offset] = value & 0xff;
  arr[offset + 1] = (value >> 8) & 0xff;
  arr[offset + 2] = (value >> 16) & 0xff;
  arr[offset + 3] = (value >> 24) & 0xff;
}

function writeUint16LE(arr: Uint8Array, offset: number, value: number): void {
  arr[offset] = value & 0xff;
  arr[offset + 1] = (value >> 8) & 0xff;
}

function writeString(arr: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    arr[offset + i] = str.charCodeAt(i);
  }
}

function extractFrameSubchunks(webpBytes: Uint8Array): Uint8Array {
  if (webpBytes.length < 12) return new Uint8Array(0);
  const riff = String.fromCharCode(...webpBytes.slice(0, 4));
  const webp = String.fromCharCode(...webpBytes.slice(8, 12));
  if (riff !== 'RIFF' || webp !== 'WEBP') return new Uint8Array(0);

  const subchunks: Uint8Array[] = [];
  let offset = 12;

  while (offset + 8 <= webpBytes.length) {
    const fourCC = String.fromCharCode(...webpBytes.slice(offset, offset + 4));
    const size =
      (webpBytes[offset + 4] ?? 0) |
      ((webpBytes[offset + 5] ?? 0) << 8) |
      ((webpBytes[offset + 6] ?? 0) << 16) |
      ((webpBytes[offset + 7] ?? 0) << 24);

    const paddedSize = size + (size % 2);
    const chunkTotalLength = 8 + paddedSize;

    if (offset + chunkTotalLength > webpBytes.length) {
      break;
    }

    if (fourCC === 'VP8L' || fourCC === 'VP8 ' || fourCC === 'ALPH') {
      subchunks.push(webpBytes.slice(offset, offset + chunkTotalLength));
    }

    offset += chunkTotalLength;
  }

  const totalLength = subchunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const chunk of subchunks) {
    result.set(chunk, pos);
    pos += chunk.length;
  }
  return result;
}

/**
 * Reduz a quantidade de quadros de forma uniforme acumulando o `delayMs`
 * dos quadros descartados no quadro mantido, preservando 100% a duração total
 * e a sincronia com o áudio.
 */
export function downsampleFramesPreservingDuration<T extends { delayMs: number }>(
  frames: readonly T[],
  targetCount: number,
): T[] {
  if (frames.length <= targetCount || targetCount < 2) {
    return frames.map((f) => ({ ...f }));
  }

  const keepSet = new Set<number>([0]);
  for (let i = 1; i < targetCount; i += 1) {
    const idx = Math.min(frames.length - 1, Math.round((i * (frames.length - 1)) / (targetCount - 1)));
    keepSet.add(idx);
  }

  const kept: T[] = [];
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i]!;
    if (keepSet.has(i)) {
      kept.push({ ...frame });
    } else if (kept.length > 0) {
      const prev = kept[kept.length - 1]!;
      prev.delayMs += frame.delayMs;
    }
  }
  return kept;
}

function pickInitialQuality(frameCount: number, maxBytes: number, requested?: number): number {
  const budgetPerFrame = (maxBytes - 4096) / Math.max(1, frameCount);
  let autoQuality = 0.28;
  if (budgetPerFrame >= 18_000) autoQuality = 0.68;
  else if (budgetPerFrame >= 11_000) autoQuality = 0.54;
  else if (budgetPerFrame >= 7_000) autoQuality = 0.4;
  else if (budgetPerFrame >= 4_500) autoQuality = 0.32;
  return requested !== undefined ? Math.min(requested, autoQuality) : autoQuality;
}

function buildQualityLadder(startQuality: number): number[] {
  const steps = [startQuality, 0.44, 0.34, 0.25, 0.18, 0.12];
  const unique: number[] = [];
  for (const q of steps) {
    if (q <= startQuality + 0.001 && !unique.some((u) => Math.abs(u - q) < 0.02)) {
      unique.push(q);
    }
  }
  return unique.length > 0 ? unique : [0.26, 0.14];
}

async function encodePreparedFramesInBatches(
  frames: readonly PreparedFrame[],
  quality: number,
): Promise<{
  delayMs: number;
  x: number;
  y: number;
  width: number;
  height: number;
  subchunks: Uint8Array;
}[]> {
  const encoded: {
    delayMs: number;
    x: number;
    y: number;
    width: number;
    height: number;
    subchunks: Uint8Array;
  }[] = [];

  for (let offset = 0; offset < frames.length; offset += ENCODE_BATCH_SIZE) {
    const slice = frames.slice(offset, offset + ENCODE_BATCH_SIZE);
    const batch = await Promise.all(
      slice.map(async (frame) => {
        const webp = await canvasToWebpBuffer(frame.canvas, quality);
        return {
          delayMs: frame.delayMs,
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height,
          subchunks: extractFrameSubchunks(webp),
        };
      }),
    );
    encoded.push(...batch);
  }
  return encoded;
}

function assembleAnimatedWebp(
  encodedFrames: readonly {
    delayMs: number;
    x: number;
    y: number;
    width: number;
    height: number;
    subchunks: Uint8Array;
  }[],
  canvasWidth: number,
  canvasHeight: number,
): Uint8Array {
  let totalAnmfLength = 0;
  const anmfChunks: Uint8Array[] = [];

  for (const frame of encodedFrames) {
    const anmfPayloadSize = 16 + frame.subchunks.length;
    const anmfPadding = anmfPayloadSize % 2;
    const anmfTotalSize = 8 + anmfPayloadSize + anmfPadding;

    const anmf = new Uint8Array(anmfTotalSize);
    writeString(anmf, 0, 'ANMF');
    writeUint32LE(anmf, 4, anmfPayloadSize);

    // Spec WebP ANMF: Frame X e Frame Y são armazenados divididos por 2
    writeUint24LE(anmf, 8, frame.x >> 1);
    writeUint24LE(anmf, 11, frame.y >> 1);
    writeUint24LE(anmf, 14, frame.width - 1);
    writeUint24LE(anmf, 17, frame.height - 1);
    writeUint24LE(
      anmf,
      20,
      clamp(Math.round(frame.delayMs), MIN_WHATSAPP_FRAME_DELAY_MS, 16777215),
    );

    // 0x02 = blending=1 (sobrescrever retângulo exato) + disposal=0 (manter canvas para próximo delta)
    anmf[23] = 0x02;
    anmf.set(frame.subchunks, 24);
    if (anmfPadding > 0) {
      anmf[anmfTotalSize - 1] = 0;
    }

    anmfChunks.push(anmf);
    totalAnmfLength += anmfTotalSize;
  }

  const vp8xLength = 8 + 10;
  const animLength = 8 + 6;
  const totalFileSize = 12 + vp8xLength + animLength + totalAnmfLength;
  const file = new Uint8Array(totalFileSize);

  writeString(file, 0, 'RIFF');
  writeUint32LE(file, 4, totalFileSize - 8);
  writeString(file, 8, 'WEBP');

  writeString(file, 12, 'VP8X');
  writeUint32LE(file, 16, 10);
  file[20] = 0x12; // Alpha + Animation
  file[21] = 0;
  file[22] = 0;
  file[23] = 0;
  writeUint24LE(file, 24, canvasWidth - 1);
  writeUint24LE(file, 27, canvasHeight - 1);

  writeString(file, 30, 'ANIM');
  writeUint32LE(file, 34, 6);
  writeUint32LE(file, 38, 0);
  writeUint16LE(file, 42, 0);

  let currentPos = 44;
  for (const anmf of anmfChunks) {
    file.set(anmf, currentPos);
    currentPos += anmf.length;
  }

  return file;
}

export async function encodeAnimatedWebp(
  frames: FrameInput[],
  options: {
    width?: number;
    height?: number;
    initialQuality?: number;
    maxBytes?: number;
  } = {},
): Promise<AnimatedWebpResult> {
  const width = options.width ?? 512;
  const height = options.height ?? 512;
  const maxBytes = options.maxBytes ?? 500 * 1024;

  if (frames.length === 0) {
    throw new AppError('IMAGE_ENCODE_FAILED', 'Nenhum quadro para animar.');
  }

  let activeFrames = frames.map((f) => ({ ...f }));
  let prepared = prepareInterFrameDeltas(activeFrames, width, height);
  let candidate: Uint8Array | null = null;

  try {
    // Fase 1: tenta manter TODOS os quadros (já com dirty-rect inter-frame) ajustando qualidade
    const startQuality = pickInitialQuality(prepared.length, maxBytes, options.initialQuality);
    const qualityLadder = buildQualityLadder(startQuality);

    for (const quality of qualityLadder) {
      const encodedFrames = await encodePreparedFramesInBatches(prepared, quality);
      const file = assembleAnimatedWebp(encodedFrames, width, height);
      candidate = file;
      if (file.length <= maxBytes) {
        break;
      }
    }

    // Fase 2 (fallback): reduz FPS gradualmente preservando duração exata + recalcula dirty-rects
    let decimationPass = 0;
    while (candidate && candidate.length > maxBytes && activeFrames.length > 10 && decimationPass < 4) {
      decimationPass += 1;
      const ratio = Math.min(0.84, Math.max(0.56, (maxBytes / candidate.length) * 0.92));
      const nextCount = Math.max(8, Math.floor(activeFrames.length * ratio));
      if (nextCount >= activeFrames.length) break;

      activeFrames = downsampleFramesPreservingDuration(activeFrames, nextCount);
      disposePreparedFrames(prepared);
      prepared = prepareInterFrameDeltas(activeFrames, width, height);

      const encodedFrames = await encodePreparedFramesInBatches(
        prepared,
        decimationPass <= 1 ? 0.16 : 0.12,
      );
      candidate = assembleAnimatedWebp(encodedFrames, width, height);
    }

    if (!candidate) {
      throw new AppError('IMAGE_ENCODE_FAILED', 'Falha ao gerar arquivo WebP animado.');
    }

    const durationMs = prepared.reduce((sum, f) => sum + f.delayMs, 0);
    const blob = new Blob([candidate as unknown as BlobPart], { type: 'image/webp' });

    return {
      blob,
      uint8Array: candidate,
      sizeBytes: candidate.length,
      frameCount: prepared.length,
      durationMs,
    };
  } finally {
    disposePreparedFrames(prepared);
  }
}
