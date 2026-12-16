import { Image as ImageIcon, Sparkles, Volume2 } from 'lucide-react';
import { inferPackKind, type PackKind, type StickerType } from '@/domain/stickerPack';
import { Badge } from '@/shared/components/primitives';
import { useTranslation } from '@/i18n';

export function PackKindBadge({
  kind,
  stickerType,
  showSubtype = false,
}: {
  kind?: PackKind;
  stickerType: StickerType;
  showSubtype?: boolean;
}) {
  const { t } = useTranslation();
  const resolvedKind = inferPackKind({ kind, stickerType });

  if (resolvedKind === 'sound') {
    const subtypeLabel =
      stickerType === 'animated' ? t('packKind.animatedShort') : t('packKind.staticShort');
    return (
      <Badge tone="focus">
        <span className="inline-flex items-center gap-1">
          <Volume2 className="size-3" aria-hidden />
          {t('packKind.sound')}
          {showSubtype ? ` · ${subtypeLabel}` : ''}
        </span>
      </Badge>
    );
  }

  if (resolvedKind === 'animated') {
    return (
      <Badge tone="neutral">
        <span className="inline-flex items-center gap-1">
          <Sparkles className="size-3" aria-hidden />
          {t('packKind.animated')}
        </span>
      </Badge>
    );
  }

  return (
    <Badge tone="neutral">
      <span className="inline-flex items-center gap-1">
        <ImageIcon className="size-3" aria-hidden />
        {t('packKind.static')}
      </span>
    </Badge>
  );
}
