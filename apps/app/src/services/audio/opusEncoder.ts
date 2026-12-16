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

export interface OggOpusIntegrityResult {
  valid: boolean;
  pageCount: number;
  hasOpusHead: boolean;
  hasOpusTags: boolean;
  hasEos: boolean;
  maxGranulePosition: bigint;
  error?: string;
}

/**
 * Percorre todas as páginas Ogg do buffer gerado e verifica:
 * - assinatura `OggS` em cada página;
 * - cabeçalhos `OpusHead` e `OpusTags`;
 * - granule positions monotonicamente crescentes (sem regressões ou lacunas inválidas);
 * - flag EOS (End of Stream) na página final.
 */
export function verifyOggOpusIntegrity(bytes: Uint8Array): OggOpusIntegrityResult {
  let offset = 0;
  let pageCount = 0;
  let hasOpusHead = false;
  let hasOpusTags = false;
  let hasEos = false;
  let prevGranule = -1n;
  let maxGranule = 0n;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (offset < bytes.byteLength) {
    if (offset + 27 > bytes.byteLength) {
      return {
        valid: false,
        pageCount,
        hasOpusHead,
        hasOpusTags,
        hasEos,
        maxGranulePosition: maxGranule,
        error: 'Página Ogg truncada.',
      };
    }
    if (
      bytes[offset] !== 0x4f ||
      bytes[offset + 1] !== 0x67 ||
      bytes[offset + 2] !== 0x67 ||
      bytes[offset + 3] !== 0x53
    ) {
      return {
        valid: false,
        pageCount,
        hasOpusHead,
        hasOpusTags,
        hasEos,
        maxGranulePosition: maxGranule,
        error: `Cabeçalho OggS ausente no offset ${offset}.`,
      };
    }

    const headerType = bytes[offset + 5] ?? 0;
    const granule = view.getBigInt64(offset + 6, true);
    const segmentCount = bytes[offset + 26] ?? 0;
    const headerEnd = offset + 27 + segmentCount;
    if (headerEnd > bytes.byteLength) {
      return {
        valid: false,
        pageCount,
        hasOpusHead,
        hasOpusTags,
        hasEos,
        maxGranulePosition: maxGranule,
        error: 'Tabela de segmentos Ogg truncada.',
      };
    }

    let bodyLength = 0;
    for (let i = 0; i < segmentCount; i += 1) {
      bodyLength += bytes[offset + 27 + i] ?? 0;
    }
    const pageEnd = headerEnd + bodyLength;
    if (pageEnd > bytes.byteLength) {
      return {
        valid: false,
        pageCount,
        hasOpusHead,
        hasOpusTags,
        hasEos,
        maxGranulePosition: maxGranule,
        error: 'Corpo da página Ogg truncado.',
      };
    }

    if (bodyLength >= 8) {
      const magic = String.fromCharCode(
        bytes[headerEnd]!,
        bytes[headerEnd + 1]!,
        bytes[headerEnd + 2]!,
        bytes[headerEnd + 3]!,
        bytes[headerEnd + 4]!,
        bytes[headerEnd + 5]!,
        bytes[headerEnd + 6]!,
        bytes[headerEnd + 7]!,
      );
      if (magic === 'OpusHead') hasOpusHead = true;
      if (magic === 'OpusTags') hasOpusTags = true;
    }

    if (granule !== -1n) {
      if (granule < 0n) {
        return {
          valid: false,
          pageCount,
          hasOpusHead,
          hasOpusTags,
          hasEos,
          maxGranulePosition: maxGranule,
          error: 'Granule position negativo detectado no stream Ogg.',
        };
      }
      if (prevGranule >= 0n && granule < prevGranule) {
        return {
          valid: false,
          pageCount,
          hasOpusHead,
          hasOpusTags,
          hasEos,
          maxGranulePosition: maxGranule,
          error: 'Granule position fora de ordem no stream Ogg.',
        };
      }
      prevGranule = granule;
      if (granule > maxGranule) maxGranule = granule;
    }

    if ((headerType & 0x04) !== 0) {
      hasEos = true;
    }

    pageCount += 1;
    offset = pageEnd;
  }

  const valid = pageCount >= 3 && hasOpusHead && hasOpusTags && hasEos && maxGranule > 0n;
  return {
    valid,
    pageCount,
    hasOpusHead,
    hasOpusTags,
    hasEos,
    maxGranulePosition: maxGranule,
    ...(valid ? {} : { error: 'Stream Ogg/Opus incompleto (cabeçalhos ou EOS ausentes).' }),
  };
}

/**
 * Extrai picos normalizados (0..1) da forma de onda de um arquivo de vídeo ou áudio
 * para desenhar na timeline visual sem travar a UI.
 */
export async function extractWaveformPeaks(
  file: Blob,
  barCount = 96,
): Promise<{ peaks: number[]; durationSec: number; hasAudio: boolean }> {
  try {
    const decoded = await decodeMediaAudio(file);
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0 || decoded.length === 0) {
      return { peaks: [], durationSec: 0, hasAudio: false };
    }
    const channelCount = decoded.numberOfChannels;
    const channels: Float32Array[] = [];
    for (let c = 0; c < channelCount; c += 1) {
      channels.push(decoded.getChannelData(c));
    }
    const bars = Math.max(8, Math.min(256, barCount));
    const samplesPerBar = Math.max(1, Math.floor(decoded.length / bars));
    const rawPeaks: number[] = [];
    let globalMax = 0;

    for (let b = 0; b < bars; b += 1) {
      const start = b * samplesPerBar;
      const end = Math.min(decoded.length, start + samplesPerBar);
      const stride = Math.max(1, Math.floor((end - start) / 64));
      let peak = 0;
      for (let i = start; i < end; i += stride) {
        let sum = 0;
        for (let c = 0; c < channelCount; c += 1) {
          sum += Math.abs(channels[c]![i] ?? 0);
        }
        const avg = sum / channelCount;
        if (avg > peak) peak = avg;
      }
      rawPeaks.push(peak);
      if (peak > globalMax) globalMax = peak;
    }

    const scale = globalMax > 1e-4 ? 1 / globalMax : 0;
    return {
      peaks: rawPeaks.map((p) => Number(Math.min(1, p * scale).toFixed(3))),
      durationSec: decoded.duration,
      hasAudio: true,
    };
  } catch {
    return { peaks: [], durationSec: 0, hasAudio: false };
  }
}

export function estimateOpusSizeBytes(durationSec: number, bitrateKbps = 32): number {
  const safeDuration = Math.max(0, Math.min(10, durationSec));
  // Overhead Ogg/Opus (~1.2 KB) + bitrate * duration / 8
  return Math.round(1200 + (safeDuration * bitrateKbps * 1000) / 8);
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
      const integrity = verifyOggOpusIntegrity(encoded);
      if (!isOggContainer(encoded) || !integrity.valid) {
        throw new AppError(
          'AUDIO_ENCODE_FAILED',
          integrity.error ?? 'Falha ao gerar container Ogg/Opus válido.',
        );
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
