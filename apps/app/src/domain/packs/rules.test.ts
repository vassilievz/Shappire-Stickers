import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checkStickerCompatibility,
  createStickerPack,
  migrateLegacyPack,
  type StickerPack,
} from '@/domain/stickerPack';
import { validateStickerPack } from '@/domain/validation/whatsappRules';
import {
  addStickerToPack,
  createPack,
  removeStickerFromPack,
  removeStickerSound,
  updateStickerSound,
} from '@/services/packs/packService';
import { setFileSystemGateway } from '@/services/storage/gateway';
import { createMemoryFileSystemGateway } from '@/services/storage/memoryFileSystem';
import type { ExportedStickerArtwork } from '@/services/imaging/exportSticker';

vi.mock('@/services/imaging/imageLoader', () => ({
  decodeImageFromDataUrl: vi.fn(() => Promise.reject(new Error('sem canvas nos testes'))),
  loadImageElement: vi.fn(() => Promise.reject(new Error('sem canvas nos testes'))),
}));

const SAMPLE_ARTWORK: ExportedStickerArtwork = {
  base64: btoa('RIFF0000WEBP'),
  sizeBytes: 12,
  width: 512,
  height: 512,
  quality: 0.9,
  mimeType: 'image/webp',
  warnings: [],
};

const SAMPLE_SOUND = {
  base64: btoa('OggS0000OpusHead'),
  durationMs: 2500,
  extension: '.opus' as const,
};

beforeEach(() => {
  setFileSystemGateway(createMemoryFileSystemGateway());
});

describe('regras por tipo de pacote e migração legada', () => {
  it('deduz kind="sound" para pacotes legados que já possuem figurinhas com som', () => {
    const legacy = {
      ...createStickerPack({ name: 'Legado', kind: 'static' }),
      kind: undefined,
      stickers: [
        {
          id: 'stk_1',
          fileName: 'sticker_01.webp',
          width: 512,
          height: 512,
          sizeBytes: 1000,
          emojis: ['🔊'],
          accessibilityText: '',
          createdAt: new Date().toISOString(),
          projectId: null,
          hasDrawing: false,
          isAnimated: false,
          soundFileName: 'sticker_01.opus',
          soundSizeBytes: 8000,
          soundDurationMs: 2000,
        },
      ],
    };

    const migrated = migrateLegacyPack(legacy);
    expect(migrated.kind).toBe('sound');
    expect(migrated.stickerType).toBe('static');
  });

  it('valida estritamente compatibilidade por tipo (estática, animada, com som)', () => {
    const staticPack = createStickerPack({ name: 'Est', kind: 'static' });
    const animatedPack = createStickerPack({ name: 'Ani', kind: 'animated' });
    const soundAnimPack = createStickerPack({ name: 'SomAni', kind: 'sound', stickerType: 'animated' });
    const soundStaticPack = createStickerPack({ name: 'SomEst', kind: 'sound', stickerType: 'static' });

    expect(checkStickerCompatibility(staticPack, { isAnimated: false, hasSound: false }).compatible).toBe(true);
    expect(checkStickerCompatibility(staticPack, { isAnimated: true, hasSound: false }).code).toBe('PACK_MIXED_TYPES');
    expect(checkStickerCompatibility(staticPack, { isAnimated: false, hasSound: true }).code).toBe('PACK_SOUND_NOT_ALLOWED');

    expect(checkStickerCompatibility(animatedPack, { isAnimated: true, hasSound: false }).compatible).toBe(true);
    expect(checkStickerCompatibility(animatedPack, { isAnimated: false, hasSound: false }).code).toBe('PACK_MIXED_TYPES');
    expect(checkStickerCompatibility(animatedPack, { isAnimated: true, hasSound: true }).code).toBe('PACK_SOUND_NOT_ALLOWED');

    expect(checkStickerCompatibility(soundAnimPack, { isAnimated: true, hasSound: true }).compatible).toBe(true);
    expect(checkStickerCompatibility(soundAnimPack, { isAnimated: false, hasSound: true }).code).toBe('PACK_MIXED_TYPES');

    expect(checkStickerCompatibility(soundStaticPack, { isAnimated: false, hasSound: true }).compatible).toBe(true);
    expect(checkStickerCompatibility(soundStaticPack, { isAnimated: true, hasSound: true }).code).toBe('PACK_MIXED_TYPES');
  });

  it('nunca sobrescreve o tipo escolhido na criação mesmo com o pacote vazio', async () => {
    const { pack: staticPack } = await createPack({ name: 'So Estaticas', kind: 'static' });
    await expect(
      addStickerToPack({
        packId: staticPack.id,
        artwork: SAMPLE_ARTWORK,
        isAnimated: true,
      }),
    ).rejects.toMatchObject({ code: 'PACK_MIXED_TYPES' });

    await expect(
      addStickerToPack({
        packId: staticPack.id,
        artwork: SAMPLE_ARTWORK,
        isAnimated: false,
        sound: SAMPLE_SOUND,
      }),
    ).rejects.toMatchObject({ code: 'PACK_SOUND_NOT_ALLOWED' });

    const { pack: animatedPack } = await createPack({ name: 'So Animadas', kind: 'animated' });
    await expect(
      addStickerToPack({
        packId: animatedPack.id,
        artwork: SAMPLE_ARTWORK,
        isAnimated: false,
      }),
    ).rejects.toMatchObject({ code: 'PACK_MIXED_TYPES' });
  });

  it('preserva kind e stickerType após remover todas as figurinhas e atualiza imageDataVersion ao mexer no som', async () => {
    const { pack } = await createPack({ name: 'Pacote Som', kind: 'sound', stickerType: 'animated' });
    const { pack: afterAdd, sticker } = await addStickerToPack({
      packId: pack.id,
      artwork: SAMPLE_ARTWORK,
      isAnimated: true,
      sound: SAMPLE_SOUND,
    });
    expect(afterAdd.kind).toBe('sound');
    expect(afterAdd.stickerType).toBe('animated');
    expect(sticker.soundFileName).toBe('sticker_01.opus');

    const vAfterAdd = afterAdd.imageDataVersion;
    const afterReplace = await updateStickerSound(pack.id, sticker.id, {
      base64: btoa('OggS0000OpusHead_updated_bytes'),
      durationMs: 3100,
      extension: '.opus',
    });
    expect(afterReplace.imageDataVersion).toBeGreaterThan(vAfterAdd);

    const afterRemoveSound = await removeStickerSound(pack.id, sticker.id);
    expect(afterRemoveSound.imageDataVersion).toBeGreaterThan(afterReplace.imageDataVersion);
    expect(afterRemoveSound.stickers[0]?.soundFileName).toBeUndefined();

    const afterEmpty = await removeStickerFromPack(pack.id, sticker.id);
    expect(afterEmpty.kind).toBe('sound');
    expect(afterEmpty.stickerType).toBe('animated');
  });

  it('reporta erro de validação quando pacote não-som contém som', () => {
    const badPack: StickerPack = {
      ...createStickerPack({ name: 'Invalido', kind: 'static' }),
      stickers: [
        {
          id: 'stk_1',
          fileName: 'sticker_01.webp',
          width: 512,
          height: 512,
          sizeBytes: 2048,
          emojis: ['✨'],
          accessibilityText: 'a',
          createdAt: new Date().toISOString(),
          projectId: null,
          hasDrawing: false,
          isAnimated: false,
          soundFileName: 'sticker_01.opus',
          soundSizeBytes: 5000,
          soundDurationMs: 2000,
        },
      ],
    };

    const res = validateStickerPack(badPack);
    expect(res.errors.some((e) => e.code === 'PACK_SOUND_NOT_ALLOWED')).toBe(true);
  });
});
