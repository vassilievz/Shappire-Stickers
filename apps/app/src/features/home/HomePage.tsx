import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  ChevronRight,
  EyeOff,
  FolderOpen,
  FolderPlus,
  MoreVertical,
  Package,
  PenLine,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { NewPackDialog } from '@/features/packs/NewPackDialog';
import { Badge, Button, IconButton } from '@/shared/components/primitives';
import { BottomSheet, ConfirmDialog } from '@/shared/components/overlays';
import { APP_INFO, APP_LIMITS } from '@/config/app';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { formatRelative } from '@/shared/utils/format';
import { useEditorStore } from '@/features/editor/store/editorStore';
import type { ProjectSummary } from '@/services/storage/projectRepository';
import { projectOperationErrorMessage } from '@/services/projects/projectService';
import { useLibraryStore } from '@/state/libraryStore';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [packDialogOpen, setPackDialogOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [menuProject, setMenuProject] = useState<ProjectSummary | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tipDismissed, setTipDismissed] = useState(false);

  const projects = useLibraryStore((state) => state.projects);
  const hiddenProjects = useLibraryStore((state) => state.hiddenProjects);
  const packs = useLibraryStore((state) => state.packs);
  const packPreviews = useLibraryStore((state) => state.packPreviews);
  const refresh = useLibraryStore((state) => state.refresh);
  const hideProject = useLibraryStore((state) => state.hideProject);
  const restoreProject = useLibraryStore((state) => state.restoreProject);
  const removeProject = useLibraryStore((state) => state.removeProject);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startNewSticker = () => {
    setQuickMenuOpen(false);
    useEditorStore.getState().openNewProject();
    void navigate('/editor');
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPacks = useMemo(() => {
    if (!normalizedQuery) return packs;
    return packs.filter(
      (pack) =>
        pack.name.toLowerCase().includes(normalizedQuery) ||
        pack.publisher.toLowerCase().includes(normalizedQuery),
    );
  }, [packs, normalizedQuery]);

  const recentProjects = useMemo(() => {
    const base = normalizedQuery
      ? projects.filter((project) => project.name.toLowerCase().includes(normalizedQuery))
      : projects;
    return base.slice(0, APP_LIMITS.recentProjects);
  }, [projects, normalizedQuery]);

  const minStickers = WHATSAPP_LIMITS.MIN_STICKERS_PER_PACK;
  const maxStickers = WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK;

  // Destaque do cartão principal (equivalente ao card de progresso da referência)
  const focusPack = useMemo(() => {
    const incomplete = packs.find((p) => p.stickers.length < minStickers);
    return incomplete ?? packs[0] ?? null;
  }, [packs, minStickers]);

  const focusCount = focusPack ? Math.min(focusPack.stickers.length, minStickers) : 0;
  const focusProgress = Math.round((focusCount / minStickers) * 100);

  const handleHide = async (project: ProjectSummary) => {
    setMenuProject(null);
    setBusy(true);
    try {
      await hideProject(project.id);
      showToast(t('home.projectHidden'), 'success');
    } catch (error) {
      showToast(projectOperationErrorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (project: ProjectSummary) => {
    setBusy(true);
    try {
      await restoreProject(project.id);
      showToast(t('home.projectRestored'), 'success');
    } catch (error) {
      showToast(projectOperationErrorMessage(error), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const project = pendingDelete;
    if (!project) return;
    setBusy(true);
    try {
      await removeProject(project.id);
      showToast(t('home.projectDeleted'), 'success');
    } catch (error) {
      showToast(projectOperationErrorMessage(error), 'error');
    } finally {
      setBusy(false);
      setPendingDelete(null);
      setMenuProject(null);
    }
  };

  const openProject = (project: ProjectSummary) => {
    setMenuProject(null);
    void navigate(`/editor/${project.id}`);
  };

  return (
    <div className="flex flex-col gap-6 pb-28 animate-fade-in">
      <NewPackDialog
        open={packDialogOpen}
        onClose={() => setPackDialogOpen(false)}
        onCreated={(pack) => void navigate(`/pacotes/${pack.id}`)}
      />

      {/* Barra superior inspirada na referência: grade 3x3 + busca pílula + atalhos */}
      <header className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setQuickMenuOpen(true)}
          aria-label={t('common.actions')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-2 active:scale-95 touch-manipulation"
        >
          <GridDotsIcon />
        </button>

        <div className="relative flex min-w-0 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3.5 size-4 text-ink-muted"
            aria-hidden
            strokeWidth={2.2}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={t('home.packsSection')}
            aria-label={t('home.packsSection')}
            className="h-10 w-full rounded-full bg-surface-2 pl-10 pr-8 text-[14px] text-ink placeholder:text-ink-muted outline-none transition-colors focus:bg-surface focus:ring-1 focus:ring-ink/25"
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

        <button
          type="button"
          onClick={() => void navigate('/pacotes')}
          aria-label={t('home.myPacks')}
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-2 active:scale-95 touch-manipulation"
        >
          <Package className="size-[20px]" aria-hidden strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => void navigate('/configuracoes')}
          aria-label={t('nav.settings')}
          className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-2 active:scale-95 touch-manipulation"
        >
          <Settings className="size-[20px]" aria-hidden strokeWidth={2} />
          {hiddenProjects.length > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-on-accent">
              {hiddenProjects.length}
            </span>
          ) : null}
        </button>
      </header>

      {/* Seção principal — Cartão de progresso (inspirado no "Get started") */}
      {!normalizedQuery ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-[21px] font-bold tracking-[-0.025em] text-ink">
              {t('home.heroTitle')}
            </h1>
            <button
              type="button"
              onClick={() => void navigate('/pacotes')}
              className="shrink-0 text-[14px] font-semibold text-ink-soft transition-colors hover:text-ink touch-manipulation"
            >
              {t('home.viewAll')}
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              focusPack ? void navigate(`/pacotes/${focusPack.id}`) : startNewSticker()
            }
            className="group flex w-full flex-col gap-5 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-left transition-colors hover:border-ink/25 active:bg-surface-2/60 touch-manipulation"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-ink-muted">
                  {focusPack ? focusPack.publisher : t('home.brandSubtitle')}
                </span>
                <span className="mt-2 block text-[26px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink">
                  {focusPack ? focusPack.name : t('home.createSticker')}
                </span>
              </div>
              <StickerCardArt />
            </div>

            <div className="flex items-center gap-3">
              <div
                className="h-2.5 flex-1 max-w-[160px] overflow-hidden rounded-full bg-surface-3"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={minStickers}
                aria-valuenow={focusCount}
                aria-label={t('whatsapp.packProgressAria', { count: focusCount, min: minStickers })}
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-300"
                  style={{ width: `${Math.max(focusProgress, 12)}%` }}
                />
              </div>
              <span className="text-[13px] font-medium tabular-nums text-ink-soft">
                {focusCount}/{minStickers}
              </span>
            </div>
          </button>
        </section>
      ) : null}

      {/* Carrossel horizontal — Meus pacotes / Explorar (inspirado no "Explore") */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[20px] font-bold tracking-[-0.025em] text-ink">
            {t('home.packsSection')}
          </h2>
          {packs.length > 0 ? (
            <button
              type="button"
              onClick={() => void navigate('/pacotes')}
              className="shrink-0 text-[14px] font-semibold text-ink-soft transition-colors hover:text-ink touch-manipulation"
            >
              {t('home.viewAll')}
            </button>
          ) : null}
        </div>

        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:px-0">
          {filteredPacks.slice(0, 6).map((pack) => {
            const count = pack.stickers.length;
            const ready = count >= minStickers;
            return (
              <li
                key={pack.id}
                className="w-[82%] max-w-[310px] shrink-0 snap-start"
              >
                <button
                  type="button"
                  onClick={() => void navigate(`/pacotes/${pack.id}`)}
                  className="flex h-full w-full items-center justify-between gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left transition-colors hover:border-ink/25 active:bg-surface-2/60 touch-manipulation"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[16px] font-semibold tracking-[-0.01em] text-ink">
                        {pack.name}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[13px] text-ink-muted">
                      {t('packDetail.stickersCount', { count })} ·{' '}
                      {ready ? t('packs.ready') : `${count}/${minStickers}`}
                    </span>
                  </span>
                  <span className="checkerboard flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2">
                    {packPreviews[pack.id] ? (
                      <img
                        src={packPreviews[pack.id]}
                        alt=""
                        className="size-full object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <Package className="size-5 text-ink-muted" aria-hidden />
                    )}
                  </span>
                </button>
              </li>
            );
          })}

          {/* Card de ação no carrossel para manter o ritmo visual mesmo sem pacotes */}
          <li className="w-[82%] max-w-[310px] shrink-0 snap-start">
            <button
              type="button"
              onClick={() => setPackDialogOpen(true)}
              className="flex h-full w-full items-center justify-between gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-left transition-colors hover:border-ink/25 active:bg-surface-2/60 touch-manipulation"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold tracking-[-0.01em] text-ink">
                  {t('home.newPack')}
                </span>
                <span className="mt-1 block line-clamp-2 text-[13px] leading-snug text-ink-muted">
                  {t('home.createStickerHint')}
                </span>
              </span>
              <ExploreCircleArt />
            </button>
          </li>
        </ul>
      </section>

      {/* Cartão cinza suave dispensável (inspirado no bloco cinza inferior da referência) */}
      {!tipDismissed && !normalizedQuery ? (
        <section className="relative flex items-center justify-between gap-4 rounded-[var(--radius-card)] bg-surface-2 p-5">
          <div className="min-w-0 flex-1 pr-2">
            <h3 className="text-[16px] font-bold leading-snug tracking-[-0.01em] text-ink">
              {t('whatsapp.minPackRuleTitle', { min: minStickers })}
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
              {t('whatsapp.minPackRuleBody', { min: minStickers, max: maxStickers })}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
            <button
              type="button"
              onClick={() => setTipDismissed(true)}
              aria-label={t('common.close')}
              className="-mr-1.5 -mt-1.5 flex size-8 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-surface-3 hover:text-ink touch-manipulation"
            >
              <X className="size-4" aria-hidden />
            </button>
            <PackBoxArt />
          </div>
        </section>
      ) : null}

      {/* Projetos recentes */}
      {recentProjects.length > 0 || hiddenProjects.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[20px] font-bold tracking-[-0.025em] text-ink">
              {t('home.recentProjects')}
            </h2>
            {hiddenProjects.length > 0 ? (
              <button
                type="button"
                onClick={() => setArchivedOpen(true)}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft hover:text-ink touch-manipulation"
              >
                <Archive className="size-3.5" aria-hidden />
                {t('home.archivedCount', { count: hiddenProjects.length })}
              </button>
            ) : null}
          </div>

          {recentProjects.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {recentProjects.map((project) => (
                <li key={project.id} className="transition-transform duration-150 active:scale-[0.99]">
                  <div className="flex items-center gap-1 rounded-[18px] border border-line bg-surface pl-3 pr-1 transition-colors hover:bg-surface-2/60">
                    <button
                      type="button"
                      onClick={() => openProject(project)}
                      aria-label={`${t('home.openProject')}: ${project.name}`}
                      className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-2 text-left"
                    >
                      <span className="checkerboard size-12 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2">
                        {project.thumbnail ? (
                          <img
                            src={project.thumbnail}
                            alt=""
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-ink-muted">
                            <PenLine className="size-4" aria-hidden />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-ink">
                          {project.name}
                        </span>
                        <span className="mt-0.5 block text-[12.5px] text-ink-muted">
                          {project.elementCount === 0
                            ? t('home.noElements')
                            : project.elementCount === 1
                              ? t('home.elementCount_one')
                              : t('home.elementCount_other', { count: project.elementCount })}
                          {' · '}
                          {formatRelative(project.updatedAt)}
                        </span>
                      </span>
                    </button>
                    <IconButton
                      label={`${t('home.projectActions')}: ${project.name}`}
                      size="sm"
                      onClick={() => setMenuProject(project)}
                    >
                      <MoreVertical className="size-4" aria-hidden />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {/* Barra fixa de ações duplas em pílula (inspirada nos botões Buy + Deposit) */}
      <div
        className="fixed inset-x-0 z-30 border-t border-line/60 bg-app/95 px-4 py-3 backdrop-blur-md"
        style={{ bottom: 'calc(var(--shell-nav-height) + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto grid w-full max-w-[768px] lg:max-w-[840px] grid-cols-2 gap-3 sm:px-2">
          <Button variant="primary" size="lg" fullWidth onClick={startNewSticker}>
            {t('home.createSticker')}
          </Button>
          <Button variant="secondary" size="lg" fullWidth onClick={() => setPackDialogOpen(true)}>
            {t('home.newPack')}
          </Button>
        </div>
      </div>

      {/* Menu rápido (acionado pela grade 3x3 no topo esquerdo) */}
      <BottomSheet
        open={quickMenuOpen}
        title="Shappire Stickers"
        onClose={() => setQuickMenuOpen(false)}
      >
        <div className="flex flex-col gap-2 pb-2">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[12px] font-medium text-ink-muted">{t('app.tagline')}</span>
            <Badge tone="neutral">v{APP_INFO.version}</Badge>
          </div>
          <MenuRow
            icon={<PenLine className="size-4" aria-hidden />}
            label={t('home.createSticker')}
            description={t('home.createStickerHint')}
            onClick={startNewSticker}
          />
          <MenuRow
            icon={<FolderPlus className="size-4" aria-hidden />}
            label={t('home.newPack')}
            onClick={() => {
              setQuickMenuOpen(false);
              setPackDialogOpen(true);
            }}
          />
          <MenuRow
            icon={<Package className="size-4" aria-hidden />}
            label={t('home.myPacks')}
            onClick={() => {
              setQuickMenuOpen(false);
              void navigate('/pacotes');
            }}
          />
          {hiddenProjects.length > 0 ? (
            <MenuRow
              icon={<Archive className="size-4" aria-hidden />}
              label={t('home.archivedProjects')}
              description={t('home.archivedCount', { count: hiddenProjects.length })}
              onClick={() => {
                setQuickMenuOpen(false);
                setArchivedOpen(true);
              }}
            />
          ) : null}
          <MenuRow
            icon={<Settings className="size-4" aria-hidden />}
            label={t('nav.settings')}
            onClick={() => {
              setQuickMenuOpen(false);
              void navigate('/configuracoes');
            }}
          />
        </div>
      </BottomSheet>

      <BottomSheet
        open={menuProject !== null}
        title={menuProject?.name}
        onClose={() => setMenuProject(null)}
      >
        <div className="flex flex-col gap-2 pb-2">
          <MenuRow
            icon={<FolderOpen className="size-4" aria-hidden />}
            label={t('home.openProject')}
            disabled={busy}
            onClick={() => menuProject && openProject(menuProject)}
          />
          <MenuRow
            icon={<EyeOff className="size-4" aria-hidden />}
            label={t('home.hideProject')}
            description={t('home.hideProjectDesc')}
            disabled={busy}
            onClick={() => menuProject && void handleHide(menuProject)}
          />
          <MenuRow
            icon={<Trash2 className="size-4" aria-hidden />}
            label={t('home.deleteProject')}
            tone="danger"
            disabled={busy}
            onClick={() => {
              const project = menuProject;
              setMenuProject(null);
              setPendingDelete(project);
            }}
          />
        </div>
      </BottomSheet>

      <BottomSheet
        open={archivedOpen}
        title={t('home.archivedProjects')}
        onClose={() => setArchivedOpen(false)}
      >
        {hiddenProjects.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-ink-muted">{t('home.archivedEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2 pb-2">
            {hiddenProjects.map((project) => (
              <li
                key={project.id}
                className="flex items-center gap-3 rounded-[16px] border border-line bg-surface px-3.5 py-3"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-ink">
                    {project.name}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-ink-muted">
                    {formatRelative(project.updatedAt)}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleRestore(project)}
                  icon={<RotateCcw className="size-3.5" aria-hidden />}
                >
                  {t('home.restoreProject')}
                </Button>
                <IconButton
                  label={`${t('home.deleteProject')}: ${project.name}`}
                  size="sm"
                  tone="danger"
                  disabled={busy}
                  onClick={() => setPendingDelete(project)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('home.deleteProjectTitle')}
        message={t('home.deleteProjectMessage', { name: pendingDelete?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        loading={busy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

function GridDotsIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 fill-current" aria-hidden>
      <circle cx="4" cy="4" r="1.65" />
      <circle cx="10" cy="4" r="1.65" />
      <circle cx="16" cy="4" r="1.65" />
      <circle cx="4" cy="10" r="1.65" />
      <circle cx="10" cy="10" r="1.65" />
      <circle cx="16" cy="10" r="1.65" />
      <circle cx="4" cy="16" r="1.65" />
      <circle cx="10" cy="16" r="1.65" />
      <circle cx="16" cy="16" r="1.65" />
    </svg>
  );
}

function StickerCardArt() {
  return (
    <svg viewBox="0 0 88 76" className="h-[68px] w-[78px] shrink-0" aria-hidden>
      <rect x="34" y="6" width="40" height="48" rx="8" className="fill-surface-2" />
      <rect x="10" y="24" width="52" height="36" rx="8" className="fill-surface-3" />
      <rect x="38" y="24" width="24" height="24" rx="6" className="fill-accent" />
      <path d="M50 31v10M45 36h10" className="stroke-on-accent" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="16" y="48" width="12" height="3" rx="1.5" className="fill-surface" />
      <rect x="31" y="48" width="8" height="3" rx="1.5" className="fill-surface" />
    </svg>
  );
}

function ExploreCircleArt() {
  return (
    <svg viewBox="0 0 68 68" className="size-14 shrink-0" aria-hidden>
      <circle cx="48" cy="20" r="11" className="fill-surface-3" />
      <circle cx="20" cy="50" r="10" className="fill-surface-2" />
      <circle cx="34" cy="34" r="20" className="fill-accent" />
      <circle cx="34" cy="34" r="14" className="fill-none stroke-on-accent/40" strokeWidth="1.5" />
      <path
        d="M34 25l2.1 6.9L43 34l-6.9 2.1L34 43l-2.1-6.9L25 34l6.9-2.1L34 25Z"
        className="fill-on-accent"
      />
    </svg>
  );
}

function PackBoxArt() {
  return (
    <svg viewBox="0 0 64 60" className="h-14 w-14 shrink-0" aria-hidden>
      <rect x="12" y="22" width="40" height="30" rx="6" className="fill-accent" />
      <rect x="9" y="16" width="46" height="10" rx="4" className="fill-surface-3" />
      <rect x="29" y="16" width="6" height="36" className="fill-on-accent/85" />
      <path
        d="M32 16c-5-8-14-8-14-2s9 2 14 2Zm0 0c5-8 14-8 14-2s-9 2-14 2Z"
        className="fill-none stroke-ink"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MenuRow({
  icon,
  label,
  description,
  tone = 'default',
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  description?: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={
        'flex min-h-[52px] w-full items-center gap-3.5 rounded-[16px] border border-line px-3.5 py-3 text-left transition-colors disabled:opacity-50 touch-manipulation ' +
        (tone === 'danger'
          ? 'bg-surface-2 text-ink hover:bg-surface-3'
          : 'bg-surface text-ink hover:bg-surface-2 active:bg-surface-3')
      }
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[12px] text-ink-muted">{description}</span>
        ) : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
    </button>
  );
}
