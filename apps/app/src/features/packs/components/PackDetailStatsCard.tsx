import { Package, Volume2 } from 'lucide-react';
import { Badge } from '@/shared/components/primitives';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { inferPackKind, type StickerPack } from '@/domain/stickerPack';
import type { ValidationResult } from '@/domain/validation/whatsappRules';
import { useTranslation } from '@/i18n';
import { StickerPreview } from '../StickerPreview';
import { PackKindBadge } from '../create/PackKindBadge';

export function PackDetailStatsCard({
  pack,
  packReady,
  rulesValidation,
}: {
  pack: StickerPack;
  packReady: boolean;
  rulesValidation: ValidationResult | null;
}) {
  const { t } = useTranslation();
  const min = WHATSAPP_LIMITS.MIN_STICKERS_PER_PACK;
  const max = WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK;
  const count = pack.stickers.length;
  const progress = Math.min(100, Math.round((count / min) * 100));
  const packKind = inferPackKind(pack);

  return (
    <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5">
      <div className="flex items-center gap-4">
        <span className="checkerboard flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2">
          {pack.trayImage ? (
            <StickerPreview
              packId={pack.id}
              fileName={pack.trayImage.fileName}
              className="size-full object-contain"
            />
          ) : (
            <Package className="size-6 text-ink-muted" aria-hidden />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={packReady ? 'success' : 'neutral'}>
              {packReady ? t('packDetail.readyToSend') : t('packDetail.pending')}
            </Badge>
            <PackKindBadge kind={packKind} stickerType={pack.stickerType} showSubtype />
            <Badge tone="neutral">v{pack.imageDataVersion}</Badge>
          </div>
          <p className="mt-2 text-[22px] font-bold tabular-nums leading-none tracking-[-0.02em] text-ink">
            {count}{' '}
            <span className="text-[14px] font-medium text-ink-muted">/ {max}</span>
          </p>
        </div>
      </div>

      {packKind === 'sound' ? (
        <p className="flex items-center gap-2 rounded-[14px] border border-line bg-surface-2/70 px-3 py-2 text-[11.5px] leading-snug text-ink-soft">
          <Volume2 className="size-3.5 shrink-0 text-ink" aria-hidden />
          {t('sound.requirementsHint')}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${Math.max(progress, 6)}%` }}
          />
        </div>
        <p className="text-[12.5px] leading-relaxed text-ink-muted">
          {packReady
            ? t('packDetail.meetsRequirements')
            : (rulesValidation?.errors[0]?.message ?? t('packDetail.pending'))}
        </p>
      </div>
    </section>
  );
}
