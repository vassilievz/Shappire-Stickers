import { useEffect, useState } from 'react';
import { ChevronDown, HardDrive, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/primitives';
import { ConfirmDialog } from '@/shared/components/overlays';
import { formatBytes } from '@/shared/utils/format';
import {
  cleanAbandonedFiles,
  cleanRecreatableCache,
  computeStorageBreakdown,
  measureRecreatableCache,
  type StorageBreakdown,
} from '@/services/storage/storageStats';
import { useLibraryStore } from '@/state/libraryStore';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';
import { GroupLabel, SettingsCard } from './SettingsLayout';

type CleanupKind = 'cache' | 'temp';

export function SettingsStorageSection() {
  const { t } = useTranslation();
  const invalidatePreviewCaches = useLibraryStore((state) => state.invalidatePreviewCaches);
  const refreshLibrary = useLibraryStore((state) => state.refresh);

  const [storage, setStorage] = useState<StorageBreakdown | null>(null);
  const [storageLoading, setStorageLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [cleanupKind, setCleanupKind] = useState<CleanupKind | null>(null);
  const [cleaning, setCleaning] = useState(false);

  useEffect(() => {
    let active = true;
    computeStorageBreakdown()
      .then((breakdown) => {
        if (active) setStorage(breakdown);
      })
      .catch(() => {
        if (active) setStorage(null);
      })
      .finally(() => {
        if (active) setStorageLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadToken]);

  const refreshStorage = () => {
    setStorageLoading(true);
    setReloadToken((token) => token + 1);
  };

  const requestCleanup = async (kind: CleanupKind) => {
    if (kind === 'cache') {
      await measureRecreatableCache().catch(() => 0);
      setCleanupKind('cache');
      return;
    }
    setCleanupKind('temp');
  };

  const runCleanup = async () => {
    const kind = cleanupKind;
    if (!kind) return;
    setCleaning(true);
    try {
      const result = kind === 'cache' ? await cleanRecreatableCache() : await cleanAbandonedFiles();
      if (kind === 'cache') {
        invalidatePreviewCaches();
      }
      if (result.freedBytes <= 0 && result.removedFiles <= 0 && result.removedDirectories <= 0) {
        showToast(t('settings.cleanupNothing'), 'info');
      } else {
        showToast(t('settings.cleanupDone', { size: formatBytes(result.freedBytes) }), 'success');
      }
      setReloadToken((token) => token + 1);
      await refreshLibrary();
    } catch {
      showToast(t('errors.STORAGE_DELETE_FAILED'), 'error');
    } finally {
      setCleaning(false);
      setCleanupKind(null);
    }
  };

  const storageRows: { label: string; bytes: number; shade: string }[] = storage
    ? [
        { label: t('settings.storageProjects'), bytes: storage.projectsBytes, shade: 'bg-ink' },
        { label: t('settings.storagePacks'), bytes: storage.packsBytes, shade: 'bg-ink/60' },
        { label: t('settings.storageCache'), bytes: storage.cacheBytes, shade: 'bg-ink/35' },
        { label: t('settings.storageTemp'), bytes: storage.tempBytes, shade: 'bg-ink/20' },
        { label: t('settings.storageLibrary'), bytes: storage.libraryBytes, shade: 'bg-ink/10' },
      ]
    : [];

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-1">
          <GroupLabel>{t('settings.storage')}</GroupLabel>
          <button
            type="button"
            disabled={storageLoading}
            onClick={refreshStorage}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink touch-manipulation"
          >
            <RefreshCw className={`size-3.5 ${storageLoading ? 'animate-spin' : ''}`} aria-hidden />
            {t('settings.storageRefresh')}
          </button>
        </div>

        <SettingsCard>
          {storage ? (
            <>
              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-ink">
                      <HardDrive className="size-4" aria-hidden />
                    </span>
                    <span className="text-[14px] font-semibold text-ink">
                      {t('settings.storageTotal')}
                    </span>
                  </span>
                  <span className="text-[18px] font-bold tabular-nums text-ink">
                    {formatBytes(storage.totalBytes)}
                  </span>
                </div>

                {/* Barra visual monocromática de uso */}
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-2">
                  {storage.totalBytes > 0
                    ? storageRows.map((row) =>
                        row.bytes > 0 ? (
                          <div
                            key={row.label}
                            className={row.shade}
                            style={{ width: `${Math.max(4, (row.bytes / storage.totalBytes) * 100)}%` }}
                          />
                        ) : null,
                      )
                    : null}
                </div>
              </div>

              <details className="group border-t border-line">
                <summary className="flex min-h-[46px] cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[12.5px] font-semibold text-ink-muted marker:content-none [&::-webkit-details-marker]:hidden hover:bg-surface-2/60">
                  {t('settings.storageRefresh')}
                  <ChevronDown
                    className="size-4 shrink-0 transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <div className="border-t border-line bg-surface-2/40">
                  {storageRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between border-b border-line/60 px-4 py-2.5 last:border-b-0"
                    >
                      <span className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                        <span className={`size-2 rounded-full ${row.shade}`} aria-hidden />
                        {row.label}
                      </span>
                      <span className="text-[12.5px] font-semibold tabular-nums text-ink">
                        {row.bytes > 0 ? formatBytes(row.bytes) : '0 B'}
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <p className="px-4 py-4 text-[13px] text-ink-muted">{t('settings.storageUnavailable')}</p>
          )}
        </SettingsCard>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            onClick={() => void requestCleanup('cache')}
            icon={<Trash2 className="size-3.5" aria-hidden />}
          >
            <span className="truncate">{t('settings.cleanupCacheAction')}</span>
          </Button>
          <Button
            variant="quiet"
            size="sm"
            fullWidth
            onClick={() => void requestCleanup('temp')}
            icon={<Trash2 className="size-3.5" aria-hidden />}
          >
            <span className="truncate">{t('settings.cleanupTempAction')}</span>
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={cleanupKind !== null}
        title={cleanupKind === 'cache' ? t('settings.cleanupCacheTitle') : t('settings.cleanupTempTitle')}
        message={
          cleanupKind === 'cache'
            ? t('settings.cleanupCacheMessage', {
                size: storage ? formatBytes(storage.cacheBytes) : '0 B',
              })
            : t('settings.cleanupTempMessage')
        }
        confirmLabel={
          cleanupKind === 'cache' ? t('settings.cleanupCacheAction') : t('settings.cleanupTempAction')
        }
        cancelLabel={t('common.cancel')}
        loading={cleaning}
        onConfirm={() => void runCleanup()}
        onCancel={() => setCleanupKind(null)}
      />
    </>
  );
}
