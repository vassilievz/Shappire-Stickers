import type { StickerShapeMask } from '../state/creatorStore';

export function shapeClipClass(mask: StickerShapeMask): string {
  switch (mask) {
    case 'circle':
      return 'rounded-full';
    case 'rounded':
      return 'rounded-[26%]';
    default:
      return '';
  }
}
