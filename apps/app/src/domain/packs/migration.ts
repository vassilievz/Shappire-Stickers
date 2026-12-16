import type { PackKind, StickerPack, StickerRecord, StickerType } from './types';

export type LegacyStickerPack = Omit<StickerPack, 'kind'> & {
  kind?: PackKind;
};

/**
 * Deduz o `kind` de um pacote salvo por versões anteriores sem alterar nem apagar
 * dados do usuário. Reversível e somente leitura.
 */
export function inferPackKind(pack: {
  kind?: PackKind;
  stickerType?: StickerType;
  stickers?: readonly StickerRecord[];
}): PackKind {
  if (pack.kind === 'static' || pack.kind === 'animated' || pack.kind === 'sound') {
    return pack.kind;
  }
  const stickers = Array.isArray(pack.stickers) ? pack.stickers : [];
  if (stickers.some((s) => Boolean(s.soundFileName && s.soundFileName.trim() !== ''))) {
    return 'sound';
  }
  return pack.stickerType === 'animated' ? 'animated' : 'static';
}

/**
 * Resolve `stickerType` preservando o subtipo escolhido na criação do pacote.
 * Só deduz das figurinhas se o campo não existia em registros legados.
 */
export function resolvePackStickerType(pack: {
  kind?: PackKind;
  stickerType?: StickerType;
  stickers?: readonly StickerRecord[];
}): StickerType {
  if (pack.kind === 'static') return 'static';
  if (pack.kind === 'animated') return 'animated';
  if (pack.stickerType === 'static' || pack.stickerType === 'animated') {
    return pack.stickerType;
  }
  const stickers = Array.isArray(pack.stickers) ? pack.stickers : [];
  if (stickers.length > 0 && stickers.every((s) => Boolean(s.isAnimated))) {
    return 'animated';
  }
  return 'static';
}

export function migrateLegacyPack(pack: LegacyStickerPack): StickerPack {
  const kind = inferPackKind(pack);
  const stickerType = resolvePackStickerType({ ...pack, kind });
  return {
    ...pack,
    kind,
    stickerType,
  };
}
