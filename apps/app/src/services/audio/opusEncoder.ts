import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { AppError } from '@/shared/errors';

const OPUS_SAMPLE_RATE = 48_000;
// Keep a tiny margin below 10.000s so container rounding never exceeds WhatsApp's strict 10s cap.
const SAFE_MAX_DURATION_SEC = (WHATSAPP_LIMITS.STICKER_SOUND_MAX_DURATION_MS - 50) / 1000;
const MIN_DURATION_SEC = 0.2;
const BITRATE_STEPS_KBPS = [32, 24, 16] as const;

export interface ExtractedOpusAudio {
  bytes: Uint8Array;
  base64: string;
  sizeBytes: number;
  durationMs: number;
  bitrateKbps: number;
}

export interface ExtractOpusOptions {
  startSec?: number;
  endSec?: number;
  targetBitrateKbps?: number;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Peak-normalizes a mono PCM buffer to ~ -1 dBFS so sticker sounds have
 * consistent volume without clipping.
 */
export function normalizeMonoPcm(samples: Float32Array, targetPeak = 0.89): Float32Array {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i] ?? 0);
    if (abs > peak) peak = abs;
  }
  if (peak < 1e-4) {
    return samples;
  }
  const gain = targetPeak / peak;
  const output = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const v = (samples[i] ?? 0) * gain;
    output[i] = v > 1 ? 1 : v < -1 ? -1 : v;
  }
  return output;
}

function concatUint8Arrays(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function isOggContainer(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x4f && // O
    bytes[1] === 0x67 && // g
    bytes[2] === 0x67 && // g
    bytes[3] === 0x53 // S
  );
}

async function decodeMediaAudio(file: Blob): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new AppError(
      'AUDIO_UNSUPPORTED',
      'Este dispositivo não suporta processamento de áudio pelo navegador.',
    );
  }

  const rawBuffer = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    // Pass a copy because decodeAudioData detaches the ArrayBuffer.
    return await ctx.decodeAudioData(rawBuffer.slice(0));
  } catch (error) {
    throw new AppError(
      'AUDIO_DECODE_FAILED',
      'Não foi possível ler o áudio deste vídeo. Verifique se o vídeo possui som.',
      { cause: error },
    );
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

async function renderMonoSlice48k(
  decoded: AudioBuffer,
  startSec: number,
  durationSec: number,
): Promise<Float32Array> {
  const frameCount = Math.max(1, Math.round(durationSec * OPUS_SAMPLE_RATE));
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!OfflineCtx) {
    throw new AppError(
      'AUDIO_UNSUPPORTED',
      'Este dispositivo não suporta conversão de áudio offline.',
    );
  }

  const offline = new OfflineCtx(1, frameCount, OPUS_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start(0, startSec, durationSec);

  const rendered = await offline.startRendering();
  return normalizeMonoPcm(rendered.getChannelData(0));
}

export async function encodeMono48kToOpus(
  monoSamples: Float32Array,
  bitrateKbps = 32,
): Promise<Uint8Array> {
  const { default: createOpus } = await import('@audio/encode-opus');
  const encoder = await createOpus({
    sampleRate: OPUS_SAMPLE_RATE,
    channels: 1,
    bitrate: bitrateKbps,
    application: 'audio',
  });
  try {
    const body = encoder.encode([monoSamples]);
    const tail = encoder.flush();
    return concatUint8Arrays([body, tail]);
  } finally {
    encoder.free();
  }
}

/**
 * Extracts the audio track from a video (or audio) file, trims to at most 10s,
 * converts to normalized 48 kHz mono, and encodes to a WhatsApp-compliant
 * Ogg/Opus (`.opus`) buffer under 256 KB.
 */
export async function extractOpusFromMediaFile(
  file: Blob,
  options: ExtractOpusOptions = {},
): Promise<ExtractedOpusAudio> {
  const decoded = await decodeMediaAudio(file);
  if (!Number.isFinite(decoded.duration) || decoded.duration <= 0) {
    throw new AppError('AUDIO_DECODE_FAILED', 'O vídeo selecionado não possui faixa de áudio.');
  }

  const safeStart = Math.max(0, Math.min(options.startSec ?? 0, Math.max(0, decoded.duration - MIN_DURATION_SEC)));
  const requestedEnd = options.endSec ?? Math.min(decoded.duration, safeStart + SAFE_MAX_DURATION_SEC);
  const safeEnd = Math.min(decoded.duration, Math.max(safeStart + MIN_DURATION_SEC, requestedEnd));
  const durationSec = Math.min(SAFE_MAX_DURATION_SEC, safeEnd - safeStart);

  const monoSamples = await renderMonoSlice48k(decoded, safeStart, durationSec);

  const bitrates = options.targetBitrateKbps
    ? [options.targetBitrateKbps, ...BITRATE_STEPS_KBPS.filter((b) => b < options.targetBitrateKbps!)]
    : [...BITRATE_STEPS_KBPS];

  let lastBytes: Uint8Array | null = null;
  for (const bitrateKbps of bitrates) {
    const encoded = await encodeMono48kToOpus(monoSamples, bitrateKbps);
    lastBytes = encoded;
    if (encoded.byteLength <= WHATSAPP_LIMITS.STICKER_SOUND_MAX_BYTES) {
      if (!isOggContainer(encoded)) {
        throw new AppError('AUDIO_ENCODE_FAILED', 'Falha ao gerar container Ogg/Opus válido.');
      }
      return {
        bytes: encoded,
        base64: uint8ArrayToBase64(encoded),
        sizeBytes: encoded.byteLength,
        durationMs: Math.round(durationSec * 1000),
        bitrateKbps,
      };
    }
  }

  const sizeKb = lastBytes ? Math.ceil(lastBytes.byteLength / 1024) : 0;
  throw new AppError(
    'SOUND_TOO_LARGE',
    `O som ficou com ${sizeKb} KB e o limite do WhatsApp é ${Math.round(WHATSAPP_LIMITS.STICKER_SOUND_MAX_BYTES / 1024)} KB. Tente um trecho mais curto.`,
  );
}
