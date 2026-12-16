export type StickerType = 'static' | 'animated';

/**
 * Tipo de pacote escolhido pelo usuário na criação:
 * - `static`: somente figurinhas estáticas, sem som.
 * - `animated`: somente figurinhas animadas, sem som.
 * - `sound`: figurinhas com som (subtipo estático ou animado definido no pacote,
 *   pois o WhatsApp não permite misturar estáticas e animadas no mesmo pacote).
 */
export type PackKind = 'static' | 'animated' | 'sound';

export interface StickerRecord {
  id: string;
  fileName: string;
  width: number;
  height: number;
  sizeBytes: number;
  emojis: string[];
  accessibilityText: string;
  createdAt: string;
  projectId: string | null;
  hasDrawing: boolean;
  isAnimated?: boolean;
  durationMs?: number;
  soundFileName?: string;
  soundSizeBytes?: number;
  soundDurationMs?: number;
}

export interface TrayImageRecord {
  fileName: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface PackLinks {
  playStore: string;
  appStore: string;
  publisherEmail: string;
  publisherWebsite: string;
  privacyPolicy: string;
  licenseAgreement: string;
}

export interface StickerPack {
  id: string;
  name: string;
  publisher: string;
  /** Tipo explícito escolhido na criação do pacote (imutável após criado). */
  kind: PackKind;
  /** Subtipo exigido pelo WhatsApp (`animated_sticker_pack` = stickerType === 'animated'). */
  stickerType: StickerType;
  stickers: StickerRecord[];
  trayImage: TrayImageRecord | null;
  imageDataVersion: number;
  contentHash: string;
  avoidCache: boolean;
  links: PackLinks;
  createdAt: string;
  updatedAt: string;
}

export interface StickerPackSummary {
  id: string;
  name: string;
  publisher: string;
  kind: PackKind;
  stickerType: StickerType;
  stickerCount: number;
  trayFileName: string | null;
  updatedAt: string;
  imageDataVersion: number;
}

export interface CreateStickerPackInput {
  name: string;
  kind?: PackKind;
  stickerType?: StickerType;
  /** Ícone de bandeja opcional (dataURL) escolhido na criação do pacote. */
  trayDataUrl?: string | null;
}
