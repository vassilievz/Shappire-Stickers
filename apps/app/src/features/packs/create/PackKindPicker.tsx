import { motion } from 'motion/react';
import { Check, Image as ImageIcon, Sparkles, Volume2 } from 'lucide-react';
import type { PackKind, StickerType } from '@/domain/stickerPack';
import { hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';

export interface PackKindPickerProps {
  kind: PackKind;
  stickerType: StickerType;
  onChangeKind: (kind: PackKind) => void;
  onChangeSoundSubtype: (stickerType: StickerType) => void;
  disabled?: boolean;
}

const KIND_CARDS: readonly {
  kind: PackKind;
  icon: typeof ImageIcon;
  titleKey: 'packKind.static' | 'packKind.animated' | 'packKind.sound';
  descKey: 'packKind.staticDesc' | 'packKind.animatedDesc' | 'packKind.soundDesc';
}[] = [
  {
    kind: 'static',
    icon: ImageIcon,
    titleKey: 'packKind.static',
    descKey: 'packKind.staticDesc',
  },
  {
    kind: 'animated',
    icon: Sparkles,
    titleKey: 'packKind.animated',
    descKey: 'packKind.animatedDesc',
  },
  {
    kind: 'sound',
    icon: Volume2,
    titleKey: 'packKind.sound',
    descKey: 'packKind.soundDesc',
  },
];

export function PackKindPicker({
  kind,
  stickerType,
  onChangeKind,
  onChangeSoundSubtype,
  disabled = false,
}: PackKindPickerProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3">
      <span className="text-[12px] font-semibold tracking-wide text-ink-soft">
        {t('newPack.formatLabel')}
      </span>

      <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label={t('newPack.formatLabel')}>
        {KIND_CARDS.map((card) => {
          const Icon = card.icon;
          const active = kind === card.kind;
          return (
            <motion.button
              key={card.kind}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              whileTap={{ scale: 0.985 }}
              onClick={() => {
                void hapticSelection();
                onChangeKind(card.kind);
              }}
              className={cx(
                'flex min-h-[64px] w-full items-center gap-3.5 rounded-[18px] border px-3.5 py-3 text-left transition-colors touch-manipulation',
                active
                  ? 'border-ink bg-surface-2'
                  : 'border-line bg-surface hover:bg-surface-2/60',
              )}
            >
              <span
                className={cx(
                  'flex size-11 shrink-0 items-center justify-center rounded-[14px] transition-colors',
                  active ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-soft',
                )}
              >
                <Icon className="size-5" aria-hidden />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold text-ink">{t(card.titleKey)}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-ink-muted">
                  {t(card.descKey)}
                </span>
              </span>

              <span
                className={cx(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                  active ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface-2',
                )}
              >
                {active ? <Check className="size-3" aria-hidden strokeWidth={2.8} /> : null}
              </span>
            </motion.button>
          );
        })}
      </div>

      {kind === 'sound' ? (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-2.5 rounded-[16px] border border-line bg-surface-2/60 p-3"
        >
          <p className="text-[11.5px] leading-relaxed text-ink-muted">
            {t('packKind.soundSubtypeHelp')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: 'animated', label: t('packKind.animated') },
                { value: 'static', label: t('packKind.static') },
              ] as const
            ).map((opt) => {
              const active = stickerType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => {
                    void hapticSelection();
                    onChangeSoundSubtype(opt.value);
                  }}
                  className={cx(
                    'min-h-[44px] rounded-[12px] border px-3 text-[12.5px] font-semibold transition-colors active:scale-95 touch-manipulation',
                    active
                      ? 'border-ink bg-accent text-on-accent'
                      : 'border-line bg-surface text-ink-soft',
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-ink-muted">{t('sound.requirementsHint')}</p>
        </motion.div>
      ) : null}
    </div>
  );
}
