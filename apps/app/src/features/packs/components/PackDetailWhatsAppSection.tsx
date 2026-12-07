import { Check, MessageCircle, RefreshCw, Share2 } from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { Button } from '@/shared/components/primitives';
import { useTranslation } from '@/i18n';
import type { WhatsAppCapabilities } from '@/services/whatsapp/whatsappService';

export function PackDetailWhatsAppSection({
  capabilities,
  whatsappInstalled,
  packReady,
  nativeValidation,
  addedState,
  busy,
  onValidate,
  onAddToWhatsApp,
  onOpenWhatsAppStore,
}: {
  capabilities: WhatsAppCapabilities | null;
  whatsappInstalled: boolean;
  packReady: boolean;
  nativeValidation: string[] | null;
  addedState: { consumer: boolean | null; business: boolean | null } | null;
  busy: boolean;
  onValidate: () => void;
  onAddToWhatsApp: () => void;
  onOpenWhatsAppStore: () => void;
}) {
  const { t } = useTranslation();

  return (
    <section className="flex flex-col gap-3 rounded-[22px] bg-surface-2 p-4">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h2 className="text-[15px] font-bold tracking-[-0.01em] text-ink">
          {t('packDetail.sendToWhatsApp')}
        </h2>
        {addedState && (addedState.consumer || addedState.business) ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-on-accent">
            <Check className="size-3" aria-hidden />
            WhatsApp
          </span>
        ) : null}
      </div>

      {capabilities && !capabilities.nativeAvailable ? (
        <p className="px-0.5 text-[12px] text-ink-muted">{t('packDetail.nativeOnly')}</p>
      ) : null}

      {nativeValidation && nativeValidation.length > 0 ? (
        <ul className="rounded-[16px] border border-line bg-surface px-3.5 py-3">
          {nativeValidation.map((message) => (
            <li key={message} className="text-[12px] leading-relaxed text-ink">
              • {message}
            </li>
          ))}
        </ul>
      ) : null}

      {capabilities && !whatsappInstalled ? (
        <div className="flex flex-col gap-2.5 rounded-[16px] border border-line bg-surface px-3.5 py-3">
          <p className="text-[13px] leading-relaxed text-ink-soft">{t('packDetail.whatsAppNotInstalled')}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenWhatsAppStore}
            icon={<MessageCircle className="size-4" aria-hidden />}
          >
            {t('packDetail.installWhatsApp')}
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        <Button
          variant="primary"
          onClick={onAddToWhatsApp}
          loading={busy}
          disabled={!packReady || (capabilities !== null && !whatsappInstalled)}
          icon={<Share2 className="size-4 shrink-0" aria-hidden />}
          className="min-w-0"
        >
          <span className="truncate">{t('packDetail.add')}</span>
        </Button>
        <Button
          variant="quiet"
          onClick={onValidate}
          loading={busy}
          icon={<RefreshCw className="size-4 shrink-0" aria-hidden />}
          className="min-w-0"
        >
          <span className="truncate">{t('packDetail.verify')}</span>
        </Button>
      </div>

      {!packReady ? (
        <p className="px-0.5 text-[12px] leading-relaxed text-ink-muted">
          {t('packDetail.minStickersHint', { min: WHATSAPP_LIMITS.MIN_STICKERS_PER_PACK })}
        </p>
      ) : null}
    </section>
  );
}
