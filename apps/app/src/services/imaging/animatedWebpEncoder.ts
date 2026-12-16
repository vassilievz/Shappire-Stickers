import { AppError } from '@/shared/errors';
import { clamp } from '@/shared/utils/math';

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

const ENCODE_BATCH_SIZE = 12;
const MIN_WHATSAPP_FRAME_DELAY_MS = 10;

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
  let autoQuality = 0.24;
  if (budgetPerFrame >= 18_000) autoQuality = 0.65;
  else if (budgetPerFrame >= 11_000) autoQuality = 0.5;
  else if (budgetPerFrame >= 7_000) autoQuality = 0.36;
  else if (budgetPerFrame >= 4_500) autoQuality = 0.28;
  return requested !== undefined ? Math.min(requested, autoQuality) : autoQuality;
}

function buildQualityLadder(startQuality: number): number[] {
  const steps = [startQuality, 0.42, 0.32, 0.24, 0.17, 0.12];
  const unique: number[] = [];
  for (const q of steps) {
    if (q <= startQuality + 0.001 && !unique.some((u) => Math.abs(u - q) < 0.02)) {
      unique.push(q);
    }
  }
  return unique.length > 0 ? unique : [0.24, 0.14];
}

async function encodeFramesInBatches(
  frames: readonly FrameInput[],
  quality: number,
): Promise<{ delayMs: number; subchunks: Uint8Array }[]> {
  const encoded: { delayMs: number; subchunks: Uint8Array }[] = [];
  for (let offset = 0; offset < frames.length; offset += ENCODE_BATCH_SIZE) {
    const slice = frames.slice(offset, offset + ENCODE_BATCH_SIZE);
    const batch = await Promise.all(
      slice.map(async (frame) => {
        const webp = await canvasToWebpBuffer(frame.canvas, quality);
        return {
          delayMs: frame.delayMs,
          subchunks: extractFrameSubchunks(webp),
        };
      }),
    );
    encoded.push(...batch);
  }
  return encoded;
}

function assembleAnimatedWebp(
  encodedFrames: readonly { delayMs: number; subchunks: Uint8Array }[],
  width: number,
  height: number,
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

    writeUint24LE(anmf, 8, 0);
    writeUint24LE(anmf, 11, 0);
    writeUint24LE(anmf, 14, width - 1);
    writeUint24LE(anmf, 17, height - 1);
    writeUint24LE(anmf, 20, clamp(Math.round(frame.delayMs), MIN_WHATSAPP_FRAME_DELAY_MS, 16777215));

    anmf[23] = 0x03;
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
  file[20] = 0x12;
  file[21] = 0;
  file[22] = 0;
  file[23] = 0;
  writeUint24LE(file, 24, width - 1);
  writeUint24LE(file, 27, height - 1);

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
  let candidate: Uint8Array | null = null;

  // Fase 1: tenta manter TODOS os quadros reduzindo apenas a qualidade WebP
  const startQuality = pickInitialQuality(activeFrames.length, maxBytes, options.initialQuality);
  const qualityLadder = buildQualityLadder(startQuality);

  for (const quality of qualityLadder) {
    const encodedFrames = await encodeFramesInBatches(activeFrames, quality);
    const file = assembleAnimatedWebp(encodedFrames, width, height);
    candidate = file;
    if (file.length <= maxBytes) {
      break;
    }
  }

  // Fase 2 (fallback): se ainda passar de 500 KB, reduz FPS gradualmente preservando duração exata
  let decimationPass = 0;
  while (candidate && candidate.length > maxBytes && activeFrames.length > 10 && decimationPass < 4) {
    decimationPass += 1;
    const ratio = Math.min(0.82, Math.max(0.55, (maxBytes / candidate.length) * 0.92));
    const nextCount = Math.max(8, Math.floor(activeFrames.length * ratio));
    if (nextCount >= activeFrames.length) break;

    activeFrames = downsampleFramesPreservingDuration(activeFrames, nextCount);
    const encodedFrames = await encodeFramesInBatches(activeFrames, decimationPass <= 1 ? 0.16 : 0.12);
    candidate = assembleAnimatedWebp(encodedFrames, width, height);
  }

  if (!candidate) {
    throw new AppError('IMAGE_ENCODE_FAILED', 'Falha ao gerar arquivo WebP animado.');
  }

  const durationMs = activeFrames.reduce((sum, f) => sum + f.delayMs, 0);
  const blob = new Blob([candidate as unknown as BlobPart], { type: 'image/webp' });

  return {
    blob,
    uint8Array: candidate,
    sizeBytes: candidate.length,
    frameCount: activeFrames.length,
    durationMs,
  };
}
