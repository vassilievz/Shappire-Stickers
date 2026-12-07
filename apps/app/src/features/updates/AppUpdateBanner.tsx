import { Download, RefreshCw, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useAppUpdateStore, isUpdateBannerDismissed } from '@/state/appUpdateStore';

export function AppUpdateBanner() {
  const { t } = useTranslation();
  const otaState = useAppUpdateStore((s) => s.otaState);
  const otaVersion = useAppUpdateStore((s) => s.otaVersion);
  const otaError = useAppUpdateStore((s) => s.otaError);
  const dismissedKey = useAppUpdateStore((s) => s.dismissedKey);
  const downloadOta = useAppUpdateStore((s) => s.downloadOta);
  const applyOta = useAppUpdateStore((s) => s.applyOta);
  const dismissForVersion = useAppUpdateStore((s) => s.dismissForVersion);
  const checkForUpdates = useAppUpdateStore((s) => s.checkForUpdates);

  const showOta =
    otaState === 'available' || otaState === 'downloading' || otaState === 'ready' || otaState === 'error';

  if (!showOta) return null;

  const dismissKey = `ota:${otaVersion ?? 'unknown'}`;

  if (dismissedKey === dismissKey || isUpdateBannerDismissed(dismissKey)) {
    return null;
  }

  const label =
    otaState === 'ready'
      ? t('updates.otaReadyTitle', { version: otaVersion ?? '' })
      : otaState === 'error'
        ? otaError ?? t('updates.otaError')
        : t('updates.otaAvailableTitle', { version: otaVersion ?? '' });

  return (
    <div
      className="mb-3 flex items-center gap-2.5 rounded-full border border-line bg-surface-2 py-1.5 pl-3 pr-1.5"
      role="status"
    >
      <Download className="size-3.5 shrink-0 text-ink" aria-hidden />
      <p className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">{label}</p>

      {otaState === 'available' ? (
        <button
          type="button"
          onClick={() => void downloadOta()}
          className="shrink-0 rounded-full bg-accent px-3 py-1 text-[11.5px] font-semibold text-on-accent transition-opacity active:opacity-80 touch-manipulation"
        >
          {t('updates.downloadOta')}
        </button>
      ) : null}

      {otaState === 'downloading' ? (
        <span className="shrink-0 rounded-full bg-surface-3 px-3 py-1 text-[11.5px] font-semibold text-ink-muted">
          {t('updates.downloading')}
        </span>
      ) : null}

      {otaState === 'ready' ? (
        <button
          type="button"
          onClick={() => void applyOta()}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1 text-[11.5px] font-semibold text-on-accent transition-opacity active:opacity-80 touch-manipulation"
        >
          <RefreshCw className="size-3" aria-hidden />
          {t('updates.applyOta')}
        </button>
      ) : null}

      {otaState === 'error' ? (
        <button
          type="button"
          onClick={() => void checkForUpdates({ force: true })}
          className="shrink-0 rounded-full bg-surface px-3 py-1 text-[11.5px] font-semibold text-ink border border-line touch-manipulation"
        >
          {t('common.retry')}
        </button>
      ) : null}

      <button
        type="button"
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface-3 hover:text-ink touch-manipulation"
        aria-label={t('common.close')}
        onClick={() => dismissForVersion(dismissKey)}
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
