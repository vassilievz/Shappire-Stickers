import {
  Copy,
  Crop,
  Eraser,
  Hand,
  ImagePlus,
  MousePointer2,
  Paintbrush,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  SquareDashed,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { EDITOR_CONFIG, QUICK_COLORS, type EditorTool } from '@/config/editor';
import type { EditorElement } from '@/domain/editor/elements';
import { Button, IconButton } from '@/shared/components/primitives';
import { SliderField } from '@/shared/components/inputs';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';

export interface EditorToolbarProps {
  activeTool: EditorTool;
  brushSize: number;
  brushColor: string;
  maskBrushSize: number;
  selectedKind: EditorElement['kind'] | null;
  outlineActive: boolean;
  hasDrawing: boolean;
  onSelectTool: (tool: EditorTool) => void;
  onBrushSizeChange: (size: number) => void;
  onBrushColorChange: (color: string) => void;
  onMaskBrushSizeChange: (size: number) => void;
  onImportImage: () => void;
  onAddText: () => void;
  onOpenCropper: () => void;
  onToggleOutline: () => void;
  onApplyMemePreset: () => void;
  onOpenProperties: () => void;
  onOpenLayers: () => void;
  onClearDrawing: () => void;
  onUndoStroke: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
}

export function EditorToolbar({
  activeTool,
  brushSize,
  brushColor,
  maskBrushSize,
  selectedKind,
  outlineActive,
  hasDrawing,
  onSelectTool,
  onBrushSizeChange,
  onBrushColorChange,
  onMaskBrushSizeChange,
  onImportImage,
  onAddText,
  onOpenCropper,
  onToggleOutline,
  onApplyMemePreset,
  onOpenProperties,
  onClearDrawing,
  onUndoStroke,
  onDuplicateSelected,
  onDeleteSelected,
}: EditorToolbarProps) {
  const { t } = useTranslation();
  const isDrawMode = activeTool === 'draw' || activeTool === 'erase';
  const isMaskMode = activeTool === 'mask' || activeTool === 'restore';
  const hasSelection = selectedKind !== null;

  return (
    <div className="safe-bottom border-t border-line bg-surface/98 backdrop-blur-lg">
      <div className="mx-auto flex w-full max-w-[768px] flex-col gap-2 px-3 pt-2.5 pb-2">
        {/* Faixa contextual — aparece conforme a ferramenta ou elemento selecionado */}
        {isDrawMode ? (
          <div className="flex flex-col gap-2.5 rounded-[18px] bg-surface-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => onSelectTool('draw')}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors touch-manipulation',
                    activeTool === 'draw' ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  <Paintbrush className="size-3.5" aria-hidden />
                  {t('editor.tools.draw')}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTool('erase')}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors touch-manipulation',
                    activeTool === 'erase' ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  <Eraser className="size-3.5" aria-hidden />
                  {t('editor.tools.erase')}
                </button>
              </div>

              <div className="flex items-center gap-1">
                <IconButton
                  label={t('editor.toolbar.lastStroke')}
                  size="sm"
                  disabled={!hasDrawing}
                  onClick={onUndoStroke}
                >
                  <Undo2 className="size-4" aria-hidden />
                </IconButton>
                <IconButton
                  label={t('editor.toolbar.clearDrawings')}
                  size="sm"
                  disabled={!hasDrawing}
                  onClick={onClearDrawing}
                >
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </div>
            </div>

            {activeTool === 'draw' ? (
              <div className="flex items-center gap-2 overflow-x-auto py-0.5 no-scrollbar">
                {QUICK_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={t('editor.toolbar.brushColor', { color })}
                    aria-pressed={brushColor.toUpperCase() === color.toUpperCase()}
                    onClick={() => onBrushColorChange(color)}
                    className={cx(
                      'size-7 shrink-0 rounded-full border transition-transform active:scale-95 touch-manipulation',
                      brushColor.toUpperCase() === color.toUpperCase()
                        ? 'scale-110 border-accent ring-2 ring-accent/40'
                        : 'border-line',
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            ) : null}

            <SliderField
              label={activeTool === 'erase' ? t('editor.toolbar.eraserSize') : t('editor.toolbar.brushSize')}
              value={brushSize}
              min={Math.min(...EDITOR_CONFIG.brushSizes)}
              max={Math.max(...EDITOR_CONFIG.brushSizes)}
              step={1}
              displayValue={`${brushSize}px`}
              onChange={onBrushSizeChange}
            />
          </div>
        ) : null}

        {isMaskMode ? (
          <div className="flex flex-col gap-2.5 rounded-[18px] bg-surface-2 p-3">
            <div className="flex items-center gap-1 rounded-full bg-surface p-0.5 self-start">
              <button
                type="button"
                onClick={() => onSelectTool('mask')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors touch-manipulation',
                  activeTool === 'mask' ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink',
                )}
              >
                <Scissors className="size-3.5" aria-hidden />
                {t('editor.tools.mask')}
              </button>
              <button
                type="button"
                onClick={() => onSelectTool('restore')}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors touch-manipulation',
                  activeTool === 'restore' ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink',
                )}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                {t('editor.tools.restore')}
              </button>
            </div>
            <SliderField
              label={t('editor.toolbar.maskSize')}
              value={maskBrushSize}
              min={Math.min(...EDITOR_CONFIG.maskBrushSizes)}
              max={Math.max(...EDITOR_CONFIG.maskBrushSizes)}
              step={1}
              displayValue={`${maskBrushSize}px`}
              onChange={onMaskBrushSizeChange}
            />
          </div>
        ) : null}

        {activeTool === 'pan' ? (
          <p className="rounded-full bg-surface-2 px-3.5 py-2 text-center text-[12px] font-medium text-ink-soft">
            {t('editor.toolbar.panHint')}
          </p>
        ) : null}

        {activeTool === 'select' && hasSelection ? (
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar">
            {selectedKind === 'image' ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onOpenCropper}
                  icon={<Crop className="size-3.5" aria-hidden />}
                >
                  {t('editor.toolbar.crop')}
                </Button>
                <Button
                  variant={outlineActive ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={onToggleOutline}
                  icon={<SquareDashed className="size-3.5" aria-hidden />}
                >
                  {t('editor.properties.outlineSection')}
                </Button>
              </>
            ) : null}

            {selectedKind === 'text' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={onApplyMemePreset}
                icon={<Sparkles className="size-3.5" aria-hidden />}
              >
                {t('editor.properties.memePreset')}
              </Button>
            ) : null}

            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenProperties}
              icon={<SlidersHorizontal className="size-3.5" aria-hidden />}
            >
              {t('editor.toolbar.adjustments')}
            </Button>

            <div className="ml-auto flex items-center gap-1 pl-1">
              <IconButton
                label={t('editor.toolbar.duplicate')}
                size="sm"
                onClick={onDuplicateSelected}
                className="bg-surface-2 text-ink"
              >
                <Copy className="size-4" aria-hidden />
              </IconButton>
              <IconButton
                label={t('editor.toolbar.delete')}
                size="sm"
                tone="danger"
                onClick={onDeleteSelected}
                className="bg-surface-2 text-ink"
              >
                <Trash2 className="size-4" aria-hidden />
              </IconButton>
            </div>
          </div>
        ) : null}

        {/* Dock Principal Profissional (6 ferramentas essenciais, sem balões/selos) */}
        <div className="grid grid-cols-6 gap-1">
          <DockButton
            icon={<ImagePlus className="size-[19px]" aria-hidden />}
            label={t('editor.toolbar.image')}
            active={false}
            onClick={onImportImage}
          />
          <DockButton
            icon={<Type className="size-[19px]" aria-hidden />}
            label={t('editor.tools.text')}
            active={activeTool === 'text'}
            onClick={onAddText}
          />
          <DockButton
            icon={<MousePointer2 className="size-[19px]" aria-hidden />}
            label={t('editor.tools.select')}
            active={activeTool === 'select'}
            onClick={() => onSelectTool('select')}
          />
          <DockButton
            icon={<Scissors className="size-[19px]" aria-hidden />}
            label={t('editor.tools.mask')}
            active={isMaskMode}
            onClick={() => onSelectTool(isMaskMode ? 'select' : 'mask')}
          />
          <DockButton
            icon={<Paintbrush className="size-[19px]" aria-hidden />}
            label={t('editor.tools.draw')}
            active={isDrawMode}
            onClick={() => onSelectTool(isDrawMode ? 'select' : 'draw')}
          />
          <DockButton
            icon={<Hand className="size-[19px]" aria-hidden />}
            label={t('editor.tools.pan')}
            active={activeTool === 'pan'}
            onClick={() => onSelectTool(activeTool === 'pan' ? 'select' : 'pan')}
          />
        </div>
      </div>
    </div>
  );
}

function DockButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-1.5 transition-all duration-150 active:scale-95 touch-manipulation',
        active
          ? 'bg-accent text-on-accent'
          : 'text-ink-muted hover:bg-surface-2 hover:text-ink',
      )}
    >
      {icon}
      <span className="max-w-full truncate text-[10px] font-semibold leading-none">{label}</span>
    </button>
  );
}
