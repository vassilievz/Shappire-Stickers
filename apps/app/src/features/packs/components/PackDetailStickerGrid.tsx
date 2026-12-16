import { ImagePlus, Plus, Volume2 } from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import type { StickerPack, StickerRecord } from '@/domain/stickerPack';
import { Button, EmptyState, SectionTitle } from '@/shared/components/primitives';
import { formatBytes } from '@/shared/utils/format';
import { useTranslation } from '@/i18n';
import { StickerPreview } from '../StickerPreview';

export function PackDetailStickerGrid({
  pack,
  onAdd,
  onSelectSticker,
}: {
  pack: StickerPack;
  onAdd: () => void;
  onSelectSticker: (sticker: StickerRecord) => void;
}) {
  const { t } = useTranslation();
  const canAddMore = pack.stickers.length < WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK;

  return (
    <section className="flex flex-col gap-3.5">
      <SectionTitle
        title={t('packDetail.stickersSection')}
        description={`${pack.stickers.length} / ${WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK}`}
        action={
          <Button variant="primary" size="sm" onClick={onAdd} icon={<Plus className="size-4" aria-hidden />}>
            {t('packDetail.add')}
          </Button>
        }
      />

      {pack.stickers.length === 0 ? (
        <EmptyState
          icon={<ImagePlus className="size-6" aria-hidden />}
          title={t('packDetail.emptyTitle')}
          description={t('packDetail.emptyDesc')}
          action={
            <Button variant="primary" fullWidth onClick={onAdd}>
              {t('packDetail.addStickers')}
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
          {pack.stickers.map((sticker, index) => (
            <li key={sticker.id} className="relative">
              <button
                type="button"
                onClick={() => onSelectSticker(sticker)}
                className="group block w-full text-left touch-manipulation transition-transform duration-150 active:scale-[0.96]"
              >
                <span className="checkerboard relative block aspect-square w-full overflow-hidden rounded-[18px] border border-line bg-surface-2 transition-colors group-hover:border-ink/35">
                  <StickerPreview
                    packId={pack.id}
                    fileName={sticker.fileName}
                    isAnimated={sticker.isAnimated}
                    className="size-full object-contain"
                  />
                  {sticker.isAnimated ? (
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-bold text-on-accent">
                      GIF
                    </span>
                  ) : null}
                  {sticker.soundFileName ? (
                    <span
                      aria-label={t('packDetail.soundBadge')}
                      className="absolute bottom-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-black/70 text-white"
                    >
                      <Volume2 className="size-3" aria-hidden />
                    </span>
                  ) : null}
                </span>
                <span className="mt-1.5 block text-center text-[11px] font-medium tabular-nums text-ink-muted">
                  #{index + 1} · {formatBytes(sticker.sizeBytes)}
                </span>
              </button>
            </li>
          ))}

          {canAddMore ? (
            <li>
              <button
                type="button"
                onClick={onAdd}
                aria-label={t('packDetail.addStickers')}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-ink/25 bg-surface-2/60 text-ink transition-colors hover:bg-surface-2 active:scale-[0.96] touch-manipulation"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Plus className="size-4" aria-hidden />
                </span>
                <span className="text-[11px] font-semibold text-ink-soft">{t('packDetail.add')}</span>
              </button>
            </li>
          ) : null}
        </ul>
      )}
    </section>
  );
}
