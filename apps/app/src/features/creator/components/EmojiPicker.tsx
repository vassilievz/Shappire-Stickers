import { useState } from 'react';
import { X } from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';

const EMOJI_CATEGORIES = [
  {
    id: 'popular',
    labelKey: 'creator.emojis.popular' as const,
    items: ['😂', '🔥', '❤️', '✨', '🔊', '💀', '😍', '😭', '😎', '👏', '🤣', '💯', '👀', '🙏', '🎉', '😡'],
  },
  {
    id: 'faces',
    labelKey: 'creator.emojis.faces' as const,
    items: ['😀', '😜', '🤩', '🥳', '🤯', '😱', '🥺', '😈', '🤡', '🥶', '🥵', '😴', '🤔', '😏', '🙄', '🫡'],
  },
  {
    id: 'sound',
    labelKey: 'creator.emojis.sound' as const,
    items: ['🔊', '🎵', '🎶', '🎤', '🎧', '📣', '💥', '⚡', '🚨', '🥁', '🎸', '😂', '🗣️', '🔔', '📻', '🎬'],
  },
  {
    id: 'gestures',
    labelKey: 'creator.emojis.gestures' as const,
    items: ['👍', '👎', '✌️', '👌', '🫶', '🤝', '💪', '🙌', '🫵', '👋', '🤙', '🖕', '💅', '🧠', '👑', '💎'],
  },
] as const;

export interface EmojiPickerProps {
  selected: readonly string[];
  max?: number;
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

/**
 * Seletor visual de emojis 100% offline (1 a 3 emojis aceitos pelo WhatsApp).
 * Corrige e elimina qualquer entrada manual quebrada com `{max}`.
 */
export function EmojiPicker({
  selected,
  max = WHATSAPP_LIMITS.MAX_EMOJIS_PER_STICKER,
  onChange,
  disabled = false,
}: EmojiPickerProps) {
  const { t } = useTranslation();
  const [categoryId, setCategoryId] = useState<(typeof EMOJI_CATEGORIES)[number]['id']>('popular');

  const activeCategory =
    EMOJI_CATEGORIES.find((cat) => cat.id === categoryId) ?? EMOJI_CATEGORIES[0];

  const toggleEmoji = (emoji: string) => {
    if (disabled) return;
    void hapticSelection();
    if (selected.includes(emoji)) {
      if (selected.length <= 1) return;
      onChange(selected.filter((item) => item !== emoji));
      return;
    }
    if (selected.length >= max) {
      onChange([...selected.slice(1), emoji]);
      return;
    }
    onChange([...selected, emoji]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-ink">
          {t('editor.export.emojisLabel', { max })}
        </span>
        <span className="text-[11.5px] font-medium tabular-nums text-ink-muted">
          {selected.length} / {max}
        </span>
      </div>

      {/* Chips selecionados */}
      <div className="flex min-h-[44px] flex-wrap items-center gap-2 rounded-[16px] border border-line bg-surface-2/60 px-3 py-1.5">
        {selected.map((emoji) => (
          <button
            key={emoji}
            type="button"
            disabled={disabled || selected.length <= 1}
            onClick={() => toggleEmoji(emoji)}
            aria-label={t('creator.emojis.removeAria', { emoji })}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[18px] transition-transform active:scale-95 touch-manipulation"
          >
            <span>{emoji}</span>
            {selected.length > 1 ? <X className="size-3 text-ink-muted" aria-hidden /> : null}
          </button>
        ))}
      </div>

      {/* Abas de categoria */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {EMOJI_CATEGORIES.map((cat) => {
          const active = cat.id === activeCategory.id;
          return (
            <button
              key={cat.id}
              type="button"
              disabled={disabled}
              onClick={() => setCategoryId(cat.id)}
              className={cx(
                'min-h-[36px] shrink-0 rounded-full px-3 text-[12px] font-semibold transition-colors touch-manipulation',
                active
                  ? 'bg-accent text-on-accent'
                  : 'bg-surface-2 text-ink-soft hover:bg-surface-3',
              )}
            >
              {t(cat.labelKey)}
            </button>
          );
        })}
      </div>

      {/* Grade de emojis com alvos >= 44px */}
      <div className="grid grid-cols-8 gap-1">
        {activeCategory.items.map((emoji) => {
          const isPicked = selected.includes(emoji);
          return (
            <button
              key={`${activeCategory.id}-${emoji}`}
              type="button"
              disabled={disabled}
              aria-pressed={isPicked}
              onClick={() => toggleEmoji(emoji)}
              className={cx(
                'flex min-h-[44px] items-center justify-center rounded-[12px] text-[22px] transition-all active:scale-90 touch-manipulation',
                isPicked
                  ? 'bg-accent/20 ring-2 ring-white'
                  : 'bg-surface-2/50 hover:bg-surface-2',
              )}
            >
              {emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
}
