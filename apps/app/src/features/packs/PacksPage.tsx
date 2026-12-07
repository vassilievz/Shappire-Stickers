import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Package,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { NewPackDialog } from './NewPackDialog';
import { Badge, Button, EmptyState } from '@/shared/components/primitives';
import { BottomSheet, ConfirmDialog } from '@/shared/components/overlays';
import { formatRelative } from '@/shared/utils/format';
import { useLibraryStore } from '@/state/libraryStore';
import { friendlyMessage } from '@/shared/errors';
import { showToast } from '@/state/toastStore';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { useTranslation } from '@/i18n';
import { importPackFromZip } from '@/services/packs/packBackupService';
import { hapticNotification } from '@/services/native/haptics';
import type { StickerPack } from '@/domain/stickerPack';
import { cx } from '@/shared/utils/cx';

type PackFilter = 'all' | 'ready' | 'incomplete';

export function PacksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [menuPack, setMenuPack] = useState<StickerPack | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PackFilter>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const packs = useLibraryStore((state) => state.packs);
  const previews = useLibraryStore((state) => state.packPreviews);
  const refresh = useLibraryStore((state) => state.refresh);
  const removePack = useLibraryStore((state) => state.removePack);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const minStickers = WHATSAPP_LIMITS.MIN_STICKERS_PER_PACK;

  const filteredPacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packs.filter((pack) => {
      const ready = pack.stickers.length >= minStickers;
      if (filter === 'ready' && !ready) return false;
      if (filter === 'incomplete' && ready) return false;
      if (!q) return true;
      return (
        pack.name.toLowerCase().includes(q) || pack.publisher.toLowerCase().includes(q)
      );
    });
  }, [packs, searchQuery, filter, minStickers]);

  const pendingDelete = useMemo(
    () => packs.find((pack) => pack.id === pendingDeleteId) ?? null,
    [packs, pendingDeleteId],
  );

  const handleDelete = async () => {
    if (!pendingDeleteId) return;
    setDeleting(true);
    try {
      await removePack(pendingDeleteId);
      showToast(t('packs.deletedSuccess'), 'success');
      setPendingDeleteId(null);
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const importedPack = await importPackFromZip(file);
      await refresh();
      void hapticNotification('success');
      showToast(t('packs.importZipSuccess', { name: importedPack.name }), 'success');
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-6 animate-fade-in">
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
      />

      <NewPackDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('packs.deleteConfirmTitle')}
        message={t('packs.deleteConfirmMessage', { name: pendingDelete?.name ?? '' })}
        confirmLabel={t('common.delete')}
        danger
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDeleteId(null)}
      />

      <BottomSheet
        open={menuPack !== null}
        title={menuPack?.name}
        onClose={() => setMenuPack(null)}
      >
        <div className="flex flex-col gap-2 pb-2">
          <button
            type="button"
            onClick={() => {
              const id = menuPack?.id;
              setMenuPack(null);
              if (id) void navigate(`/pacotes/${id}`);
            }}
            className="flex min-h-[52px] w-full items-center gap-3.5 rounded-[16px] border border-line bg-surface px-3.5 py-3 text-left transition-colors hover:bg-surface-2 touch-manipulation"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
              <FolderOpen className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-[14.5px] font-semibold text-ink">
              {t('home.openProject')}
            </span>
            <ChevronRight className="size-4 text-ink-muted" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => {
              const id = menuPack?.id ?? null;
              setMenuPack(null);
              setPendingDeleteId(id);
            }}
            className="flex min-h-[52px] w-full items-center gap-3.5 rounded-[16px] border border-line bg-surface-2 px-3.5 py-3 text-left transition-colors hover:bg-surface-3 touch-manipulation"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
              <Trash2 className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-[14.5px] font-semibold text-ink">
              {t('common.delete')}
            </span>
            <ChevronRight className="size-4 text-ink-muted" aria-hidden />
          </button>
        </div>
      </BottomSheet>

      {/* Editorial Header */}
      <header className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-ink">{t('packs.title')}</h1>
          <Badge tone="neutral">
            {packs.length} / {WHATSAPP_LIMITS.MAX_PACKS_PER_APP}
          </Badge>
        </div>

        {/* Busca + Filtros Pílula */}
        {packs.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 size-4 text-ink-muted"
                aria-hidden
                strokeWidth={2.2}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('packs.title')}
                aria-label={t('packs.title')}
                className="h-10 w-full rounded-full bg-surface-2 pl-10 pr-9 text-[14px] text-ink placeholder:text-ink-muted outline-none transition-colors focus:bg-surface focus:ring-1 focus:ring-ink/25"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('common.close')}
                  className="absolute right-2 flex size-6 items-center justify-center rounded-full text-ink-muted hover:bg-surface-3 hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: t('home.viewAll') },
                  { id: 'ready', label: t('packs.ready') },
                  { id: 'incomplete', label: t('packs.incomplete') },
                ] as const
              ).map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={cx(
                      'shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold capitalize transition-colors touch-manipulation',
                      active
                        ? 'bg-accent text-on-accent'
                        : 'bg-surface-2 text-ink-soft hover:bg-surface-3',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Ações principais em pílula */}
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="primary"
            size="md"
            onClick={() => setDialogOpen(true)}
            icon={<FolderPlus className="size-4 shrink-0" aria-hidden />}
            className="min-w-0"
          >
            <span className="truncate">{t('packs.new')}</span>
          </Button>
          <Button
            variant="secondary"
            size="md"
            loading={importing}
            onClick={() => fileInputRef.current?.click()}
            icon={<Upload className="size-4 shrink-0" aria-hidden />}
            className="min-w-0"
          >
            <span className="truncate">{t('packs.importZip')}</span>
          </Button>
        </div>
      </header>

      {/* Grade visual de pacotes (2 colunas) */}
      {packs.length === 0 ? (
        <EmptyState
          icon={<Package className="size-6" aria-hidden />}
          title={t('packs.emptyTitle')}
          description={t('packs.emptyDesc')}
          action={
            <Button
              variant="primary"
              fullWidth
              onClick={() => setDialogOpen(true)}
              icon={<FolderPlus className="size-4" aria-hidden />}
            >
              {t('packs.createFirst')}
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {filteredPacks.map((pack) => {
            const count = pack.stickers.length;
            const ready = count >= minStickers;
            const progress = Math.min(100, Math.round((count / minStickers) * 100));
            return (
              <li
                key={pack.id}
                className="group relative flex flex-col overflow-hidden rounded-[22px] border border-line bg-surface transition-colors hover:border-ink/30"
              >
                <button
                  type="button"
                  onClick={() => void navigate(`/pacotes/${pack.id}`)}
                  className="flex flex-1 flex-col p-3 text-left touch-manipulation"
                >
                  <span className="checkerboard relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[16px] border border-line bg-surface-2">
                    {previews[pack.id] ? (
                      <img
                        src={previews[pack.id]}
                        alt=""
                        className="size-full object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <Package className="size-7 text-ink-muted" aria-hidden />
                    )}
                    <span className="absolute left-2 top-2 flex gap-1">
                      <Badge tone={ready ? 'success' : 'neutral'}>
                        {ready ? t('packs.ready') : `${count}/${minStickers}`}
                      </Badge>
                      {pack.stickerType === 'animated' ? (
                        <Badge tone="neutral">{t('packs.gifBadge')}</Badge>
                      ) : null}
                    </span>
                  </span>

                  <span className="mt-3 block truncate pr-7 text-[15px] font-bold tracking-[-0.01em] text-ink">
                    {pack.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] text-ink-muted">
                    {t('packDetail.stickersCount', { count })} · {formatRelative(pack.updatedAt)}
                  </span>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-300"
                      style={{ width: `${Math.max(progress, 8)}%` }}
                    />
                  </div>
                </button>

                <button
                  type="button"
                  aria-label={`${t('common.actions')} ${pack.name}`}
                  onClick={() => setMenuPack(pack)}
                  className="absolute bottom-8 right-2 flex size-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink touch-manipulation"
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
