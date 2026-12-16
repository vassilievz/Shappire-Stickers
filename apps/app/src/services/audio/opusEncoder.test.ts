import { describe, expect, it } from 'vitest';
import {
  encodeMono48kToOpus,
  normalizeMonoPcm,
  uint8ArrayToBase64,
  verifyOggOpusIntegrity,
} from './opusEncoder';
import { validateStickerSound } from '@/domain/validation/whatsappRules';
import { toWhatsAppStickerEntry } from '@/services/whatsapp/contentsFile';
import { stickerSoundFileNameForSticker } from '@/domain/stickerPack';

describe('opusEncoder & sticker sound rules', () => {
  it('normalizes non-silent mono PCM to target peak without clipping', () => {
    const input = new Float32Array([0.1, -0.25, 0.05]);
    const normalized = normalizeMonoPcm(input, 0.89);
    const maxAbs = Math.max(...Array.from(normalized, (v) => Math.abs(v)));
    expect(maxAbs).toBeCloseTo(0.89, 2);
  });

  it('leaves silent PCM untouched', () => {
    const silent = new Float32Array([0, 0, 0]);
    expect(normalizeMonoPcm(silent)).toBe(silent);
  });

  it('encodes 48 kHz mono PCM into a valid Ogg/Opus container under WhatsApp limits', async () => {
    const sampleRate = 48_000;
    const pcm = new Float32Array(sampleRate); // 1 second 440Hz sine wave
    for (let i = 0; i < pcm.length; i += 1) {
      pcm[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
    }

    const bytes = await encodeMono48kToOpus(pcm, 32);
    expect(bytes.byteLength).toBeGreaterThan(100);
    expect(bytes.byteLength).toBeLessThan(100 * 1024);
    // OggS magic header + integridade Ogg/Opus (OpusHead, OpusTags, granule positions monotônicos, EOS)
    expect(String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)).toBe('OggS');
    expect(uint8ArrayToBase64(bytes.subarray(0, 4))).toBe(btoa('OggS'));
    const integrity = verifyOggOpusIntegrity(bytes);
    expect(integrity.valid).toBe(true);
    expect(integrity.hasOpusHead).toBe(true);
    expect(integrity.hasOpusTags).toBe(true);
    expect(integrity.hasEos).toBe(true);
    expect(integrity.maxGranulePosition).toBeGreaterThan(0n);

    // Rejeita buffer truncado/inválido
    const corrupted = verifyOggOpusIntegrity(new Uint8Array([0x00, 0x01, 0x02, 0x03]));
    expect(corrupted.valid).toBe(false);
  });

  it('derives matching .opus filename and emits sound_file in contents.json entry', () => {
    const soundFileName = stickerSoundFileNameForSticker('sticker_01.webp');
    expect(soundFileName).toBe('sticker_01.opus');

    const entry = toWhatsAppStickerEntry({
      fileName: 'sticker_01.webp',
      emojis: ['🔊'],
      accessibilityText: 'som',
      soundFileName,
    });
    expect(entry.sound_file).toBe('sticker_01.opus');
  });

  it('validates sticker sound constraints according to WhatsApp rules', () => {
    expect(
      validateStickerSound({
        soundFileName: 'sticker_01.opus',
        soundSizeBytes: 40 * 1024,
        soundDurationMs: 5000,
      }),
    ).toHaveLength(0);

    const invalid = validateStickerSound({
      soundFileName: '../bad.mp3',
      soundSizeBytes: 300 * 1024,
      soundDurationMs: 12_000,
    });
    const codes = invalid.map((issue) => issue.code);
    expect(codes).toContain('SOUND_INVALID_NAME');
    expect(codes).toContain('SOUND_INVALID_FORMAT');
    expect(codes).toContain('SOUND_TOO_LARGE');
    expect(codes).toContain('SOUND_TOO_LONG');
  });
});
