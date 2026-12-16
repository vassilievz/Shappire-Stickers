import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import type { AppErrorCode } from '@/shared/errors';
import type { PackKind, StickerPack, StickerType } from './types';

export interface StickerCompatibilityCheck {
  compatible: boolean;
  code: AppErrorCode | null;
  reason: string | null;
}

export interface StickerCandidate {
  isAnimated: boolean;
  hasSound: boolean;
}

/**
 * Verifica se uma figurinha pode ser adicionada a um pacote respeitando o tipo
 * escolhido na criação (imutável) e as regras oficiais do WhatsApp.
 *
 * Regras:
 * - Pacote `static`: aceita apenas estáticas e SEM som.
 * - Pacote `animated`: aceita apenas animadas e SEM som.
 * - Pacote `sound`: aceita figurinhas do mesmo `stickerType` (estática ou animada),
 *   com som (ou sem som, pois o WhatsApp permite misturar figurinhas com e sem som
 *   dentro do mesmo tipo estático/animado).
 */
export function checkStickerCompatibility(
  pack: Pick<StickerPack, 'kind' | 'stickerType' | 'stickers'>,
  candidate: StickerCandidate,
): StickerCompatibilityCheck {
  if (pack.stickers.length >= WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK) {
    return {
      compatible: false,
      code: 'PACK_TOO_MANY_STICKERS',
      reason: `Um pacote do WhatsApp aceita no máximo ${WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK} figurinhas.`,
    };
  }

  if (pack.kind === 'static') {
    if (candidate.isAnimated) {
      return {
        compatible: false,
        code: 'PACK_MIXED_TYPES',
        reason: 'Este pacote é Estático e aceita apenas figurinhas estáticas.',
      };
    }
    if (candidate.hasSound) {
      return {
        compatible: false,
        code: 'PACK_SOUND_NOT_ALLOWED',
        reason: 'Este pacote é Estático (sem som). Crie ou escolha um pacote do tipo Com som.',
      };
    }
    return { compatible: true, code: null, reason: null };
  }

  if (pack.kind === 'animated') {
    if (!candidate.isAnimated) {
      return {
        compatible: false,
        code: 'PACK_MIXED_TYPES',
        reason: 'Este pacote é Animado e aceita apenas figurinhas animadas.',
      };
    }
    if (candidate.hasSound) {
      return {
        compatible: false,
        code: 'PACK_SOUND_NOT_ALLOWED',
        reason: 'Este pacote é Animado (sem som). Crie ou escolha um pacote do tipo Com som.',
      };
    }
    return { compatible: true, code: null, reason: null };
  }

  // kind === 'sound'
  const expectedAnimated = pack.stickerType === 'animated';
  if (expectedAnimated && !candidate.isAnimated) {
    return {
      compatible: false,
      code: 'PACK_MIXED_TYPES',
      reason: 'Este pacote Com som é do formato Animado e não aceita figurinhas estáticas.',
    };
  }
  if (!expectedAnimated && candidate.isAnimated) {
    return {
      compatible: false,
      code: 'PACK_MIXED_TYPES',
      reason: 'Este pacote Com som é do formato Estático e não aceita figurinhas animadas.',
    };
  }
  return { compatible: true, code: null, reason: null };
}

export function resolveKindAndTypeForCreation(input: {
  kind?: PackKind;
  stickerType?: StickerType;
}): { kind: PackKind; stickerType: StickerType } {
  const kind: PackKind =
    input.kind ?? (input.stickerType === 'animated' ? 'animated' : 'static');
  if (kind === 'static') return { kind: 'static', stickerType: 'static' };
  if (kind === 'animated') return { kind: 'animated', stickerType: 'animated' };
  return {
    kind: 'sound',
    stickerType: input.stickerType ?? 'animated',
  };
}
