import { ArrowLeft, Check, LoaderCircle, Redo2, Save, Send, Undo2 } from 'lucide-react';
import { IconButton } from '@/shared/components/primitives';
import { cx } from '@/shared/utils/cx';
import type { SaveStatus } from '@/features/editor/store/editorStore';
import { useTranslation } from '@/i18n';

export interface EditorHeaderProps {
  projectName: string;
  dirty: boolean;
  saveStatus: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  exporting: boolean;
  onBack: () => void;
  onRename: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onExport: () => void;
}

export function EditorHeader({
  projectName,
  dirty,
  saveStatus,
  canUndo,
  canRedo,
  exporting,
  onBack,
  onRename,
  onUndo,
  onRedo,
  onSave,
  onExport,
}: EditorHeaderProps) {
  const { t } = useTranslation();

  return (
    <header className="safe-top flex items-center gap-1.5 border-b border-line bg-app/95 px-2.5 py-2 backdrop-blur-md">
      <IconButton label={t('common.back')} size="sm" onClick={onBack} className="bg-surface-2 text-ink">
        <ArrowLeft className="size-4" aria-hidden />
      </IconButton>

      <button
        type="button"
        onClick={onRename}
        className="min-w-0 flex-1 rounded-xl px-2 py-1 text-left transition-colors hover:bg-surface-2 touch-manipulation"
      >
        <span className="block truncate text-[14px] font-bold tracking-[-0.015em] text-ink">
          {projectName}
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium text-ink-muted">
          {saveStatus === 'saving' ? (
            <>
              <LoaderCircle className="size-2.5 animate-spin" aria-hidden />
              {t('editor.header.saving')}
            </>
          ) : dirty ? (
            <>
              <span className="size-1.5 rounded-full bg-ink" aria-hidden />
              {t('editor.header.unsaved')}
            </>
          ) : saveStatus === 'error' ? (
            <span className="text-ink">{t('editor.header.error')}</span>
          ) : (
            <>
              <Check className="size-2.5" aria-hidden />
              {t('editor.header.savedOnDevice')}
            </>
          )}
        </span>
      </button>

      <div className="flex items-center gap-0.5 rounded-full bg-surface-2 p-0.5">
        <IconButton label={t('editor.header.undo')} size="sm" onClick={onUndo} disabled={!canUndo}>
          <Undo2 className="size-4" aria-hidden />
        </IconButton>
        <IconButton label={t('editor.header.redo')} size="sm" onClick={onRedo} disabled={!canRedo}>
          <Redo2 className="size-4" aria-hidden />
        </IconButton>
        <IconButton label={t('editor.header.save')} size="sm" onClick={onSave}>
          <Save className={cx('size-4', dirty ? 'text-ink' : 'opacity-65')} aria-hidden />
        </IconButton>
      </div>

      <button
        type="button"
        onClick={onExport}
        disabled={exporting}
        className="ml-1 inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12.5px] font-bold text-on-accent transition-all active:scale-[0.96] active:opacity-85 disabled:opacity-50 touch-manipulation"
      >
        {exporting ? (
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <Send className="size-3.5" aria-hidden />
        )}
        {t('editor.header.export')}
      </button>
    </header>
  );
}
