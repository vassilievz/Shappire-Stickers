import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, Layers, Minus, Plus, ShieldCheck, Type } from 'lucide-react';
import { EDITOR_CONFIG } from '@/config/editor';
import { Button } from '@/shared/components/primitives';
import { BottomSheet, Modal } from '@/shared/components/overlays';
import { TextInput } from '@/shared/components/inputs';
import { EditorCanvas } from './components/EditorCanvas';
import { EditorHeader } from './components/EditorHeader';
import { EditorToolbar } from './components/EditorToolbar';
import { EditorLayersPanel } from './components/EditorLayersPanel';
import { EditorPropertiesPanel } from './components/EditorPropertiesPanel';
import { EditorExportSheet } from './components/EditorExportSheet';
import { ImageCropperModal } from './components/ImageCropperModal';
import {
  applyCroppedImageToElement,
  importImagesToCanvas,
  openProjectById,
  releaseEditorResources,
  saveCurrentProject,
} from './store/editorAsyncActions';
import { clearDrawingLayer, undoLastDrawingStroke, updateTextElement } from './store/editorInteractions';
import { useEditorStore } from './store/editorStore';
import { useEditorChrome } from './hooks/useEditorChrome';
import { showToast } from '@/state/toastStore';
import { clamp } from '@/shared/utils/math';
import { readAssetDataUrlByPath } from '@/services/storage/projectRepository';
import type { ImageElement } from '@/domain/editor/elements';
import { useTranslation } from '@/i18n';
import { cx } from '@/shared/utils/cx';

const CANVAS = EDITOR_CONFIG.canvasSize;

export function EditorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { projectId } = useParams<{ projectId?: string }>();

  const [layersOpen, setLayersOpen] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [cropperOpen, setCropperOpen] = useState(false);
  const [cropperImageSrc, setCropperImageSrc] = useState<string | null>(null);
  const [cropperTargetElementId, setCropperTargetElementId] = useState<string | null>(null);
  const [showSafeArea, setShowSafeArea] = useState(false);

  const {
    elements,
    selectedIds,
    activeTool,
    brushSize,
    brushColor,
    maskBrushSize,
    viewport,
    projectName,
    dirty,
    saveStatus,
    exporting,
    setViewport,
    setTool,
    setBrushSize,
    setBrushColor,
    setMaskBrushSize,
    setProjectName,
    undo,
    redo,
    duplicateSelected,
    removeElements,
    canUndo,
    canRedo,
    hasDrawing,
    selectedElement,
  } = useEditorChrome();

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const store = useEditorStore.getState();
      try {
        if (projectId) {
          const opened = await openProjectById(projectId);
          if (!opened) store.openNewProject();
        } else if (!store.projectId) {
          store.openNewProject();
        }
        const packParam = new URLSearchParams(location.search).get('pack');
        if (packParam) useEditorStore.getState().setPackId(packParam);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [projectId, location.search]);

  useEffect(() => () => releaseEditorResources(), []);

  const save = useCallback(async () => {
    await saveCurrentProject({ silent: false });
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      const store = useEditorStore.getState();
      if (store.projectId && store.dirty) void saveCurrentProject({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const handleBack = useCallback(async () => {
    const store = useEditorStore.getState();
    if (store.projectId && store.dirty) {
      await saveCurrentProject({ silent: true });
    }
    const packParam = new URLSearchParams(location.search).get('pack') || store.packId;
    if (packParam) {
      void navigate(`/pacotes/${packParam}`);
    } else {
      void navigate('/');
    }
  }, [navigate, location.search]);

  const handleImport = useCallback(async () => {
    await importImagesToCanvas(4);
  }, []);

  const handleAddText = useCallback(() => {
    const store = useEditorStore.getState();
    store.addText('Nova frase');
    store.setTool('select');
    setPropertiesOpen(true);
  }, []);

  const handleToggleOutline = useCallback(() => {
    if (!selectedElement || (selectedElement.kind !== 'image' && selectedElement.kind !== 'text')) return;
    const nextEnabled = !selectedElement.stroke.enabled;
    useEditorStore.getState().updateElement(selectedElement.id, {
      stroke: {
        ...selectedElement.stroke,
        enabled: nextEnabled,
        color: selectedElement.stroke.color || '#FFFFFF',
        width: nextEnabled && selectedElement.stroke.width < 2 ? 10 : selectedElement.stroke.width,
      },
    });
  }, [selectedElement]);

  const handleApplyMemePreset = useCallback(() => {
    if (!selectedElement || selectedElement.kind !== 'text') return;
    updateTextElement(
      selectedElement.id,
      {
        text: selectedElement.text.toUpperCase(),
        color: '#FFFFFF',
        stroke: { enabled: true, color: '#000000', width: 8 },
        shadow: { enabled: true, color: 'rgba(0,0,0,0.85)', blur: 4, offsetX: 2, offsetY: 2 },
        align: 'center',
      },
      { transient: false },
    );
  }, [selectedElement]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    removeElements(selectedIds);
  }, [removeElements, selectedIds]);

  const handleDuplicate = useCallback(() => {
    duplicateSelected();
  }, [duplicateSelected]);

  const zoomBy = useCallback(
    (factor: number) => {
      const current = useEditorStore.getState().viewport;
      const zoom = clamp(current.zoom * factor, EDITOR_CONFIG.minZoom, EDITOR_CONFIG.maxZoom);
      const world = CANVAS / 2;
      setViewport({
        zoom,
        offsetX: current.offsetX + world * current.zoom - world * zoom,
        offsetY: current.offsetY + world * current.zoom - world * zoom,
      });
    },
    [setViewport],
  );

  const openRename = useCallback(() => {
    setRenameValue(useEditorStore.getState().projectName);
    setRenaming(true);
  }, []);

  const handleRename = useCallback(() => {
    const value = renameValue.trim();
    if (value === '') {
      showToast(t('editor.renameModal.nameRequired'), 'warning');
      return;
    }
    setProjectName(value);
    setRenaming(false);
  }, [renameValue, setProjectName, t]);

  const handleOpenCropper = useCallback(
    async (element: ImageElement) => {
      try {
        const dataUrl = await readAssetDataUrlByPath(element.assetPath);
        setCropperImageSrc(dataUrl);
        setCropperTargetElementId(element.id);
        setCropperOpen(true);
        setPropertiesOpen(false);
      } catch {
        showToast(t('editor.cropper.loadError'), 'error');
      }
    },
    [t],
  );

  const handleCropperConfirm = useCallback(
    async (cropResult: { dataUrl: string; width: number; height: number }) => {
      if (cropperTargetElementId) {
        await applyCroppedImageToElement(cropperTargetElementId, cropResult);
        showToast(t('editor.cropper.cropApplied'), 'success');
      }
      setCropperOpen(false);
      setCropperImageSrc(null);
      setCropperTargetElementId(null);
    },
    [cropperTargetElementId, t],
  );

  const isEmpty = elements.length === 0;
  const outlineActive =
    selectedElement !== null &&
    (selectedElement.kind === 'image' || selectedElement.kind === 'text') &&
    selectedElement.stroke.enabled;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-app text-ink">
      <EditorHeader
        projectName={projectName}
        dirty={dirty}
        saveStatus={saveStatus}
        canUndo={canUndo}
        canRedo={canRedo}
        exporting={exporting}
        onBack={() => void handleBack()}
        onRename={openRename}
        onUndo={undo}
        onRedo={redo}
        onSave={() => void save()}
        onExport={() => setExportOpen(true)}
      />

      {/* Palco principal full-bleed com HUD flutuante profissional */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-[13px] text-ink-muted">
            {t('editor.preparing')}
          </div>
        ) : (
          <EditorCanvas showSafeArea={showSafeArea} />
        )}

        {/* HUD Flutuante Superior (Zoom + Safe Area + Camadas) */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-line bg-surface/90 p-0.5 backdrop-blur-md">
            <button
              type="button"
              aria-label={t('editor.toolbar.zoomOut')}
              onClick={() => zoomBy(1 / 1.25)}
              className="flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2 hover:text-ink touch-manipulation"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-[40px] text-center text-[11.5px] font-semibold tabular-nums text-ink">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label={t('editor.toolbar.zoomIn')}
              onClick={() => zoomBy(1.25)}
              className="flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2 hover:text-ink touch-manipulation"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              aria-label={t('editor.toolbar.safeArea')}
              aria-pressed={showSafeArea}
              onClick={() => setShowSafeArea((prev) => !prev)}
              className={cx(
                'flex size-9 items-center justify-center rounded-full border backdrop-blur-md transition-colors touch-manipulation',
                showSafeArea
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-line bg-surface/90 text-ink-soft hover:text-ink',
              )}
            >
              <ShieldCheck className="size-4" aria-hidden />
            </button>

            <button
              type="button"
              onClick={() => setLayersOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 text-[12px] font-semibold text-ink backdrop-blur-md transition-colors hover:bg-surface-2 touch-manipulation"
            >
              <Layers className="size-3.5" aria-hidden />
              <span className="tabular-nums">{elements.length}</span>
            </button>
          </div>
        </div>

        {/* Estado vazio minimalista — convite direto no centro */}
        {!loading && isEmpty && activeTool !== 'text' ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
            <div className="pointer-events-auto flex w-full max-w-[300px] flex-col items-center gap-4 rounded-[24px] border border-line bg-surface/92 p-5 text-center backdrop-blur-md">
              <div>
                <p className="text-[16px] font-bold tracking-[-0.02em] text-ink">
                  {t('home.createSticker')}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                  512 × 512 px · WebP
                </p>
              </div>
              <div className="flex w-full flex-col gap-2">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  onClick={() => void handleImport()}
                  icon={<ImagePlus className="size-4" aria-hidden />}
                >
                  {t('home.importImage')}
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  onClick={handleAddText}
                  icon={<Type className="size-4" aria-hidden />}
                >
                  {t('editor.tools.text')}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Dock profissional + barra contextual */}
      <EditorToolbar
        activeTool={activeTool}
        brushSize={brushSize}
        brushColor={brushColor}
        maskBrushSize={maskBrushSize}
        selectedKind={selectedElement?.kind ?? null}
        outlineActive={outlineActive}
        hasDrawing={hasDrawing}
        onSelectTool={setTool}
        onBrushSizeChange={setBrushSize}
        onBrushColorChange={setBrushColor}
        onMaskBrushSizeChange={setMaskBrushSize}
        onImportImage={() => void handleImport()}
        onAddText={handleAddText}
        onOpenCropper={() => {
          if (selectedElement?.kind === 'image') {
            void handleOpenCropper(selectedElement);
          }
        }}
        onToggleOutline={handleToggleOutline}
        onApplyMemePreset={handleApplyMemePreset}
        onOpenProperties={() => setPropertiesOpen(true)}
        onOpenLayers={() => setLayersOpen(true)}
        onClearDrawing={clearDrawingLayer}
        onUndoStroke={undoLastDrawingStroke}
        onDuplicateSelected={handleDuplicate}
        onDeleteSelected={handleDeleteSelected}
      />

      <BottomSheet open={layersOpen} title={t('editor.layersPanel.title')} onClose={() => setLayersOpen(false)}>
        <EditorLayersPanel />
      </BottomSheet>

      <BottomSheet
        open={propertiesOpen}
        title={selectedElement ? t('editor.properties.elementTitle') : t('editor.properties.title')}
        onClose={() => setPropertiesOpen(false)}
      >
        <EditorPropertiesPanel
          onAddText={handleAddText}
          onImportImage={() => void handleImport()}
          onOpenCropper={(el) => void handleOpenCropper(el)}
        />
      </BottomSheet>

      <EditorExportSheet open={exportOpen} onClose={() => setExportOpen(false)} />

      <ImageCropperModal
        open={cropperOpen}
        imageSrc={cropperImageSrc}
        onCropComplete={handleCropperConfirm}
        onClose={() => {
          setCropperOpen(false);
          setCropperImageSrc(null);
          setCropperTargetElementId(null);
        }}
      />

      <Modal
        open={renaming}
        title={t('editor.renameModal.title')}
        description={t('editor.renameModal.description')}
        onClose={() => setRenaming(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(false)}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" onClick={handleRename}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <TextInput
          label={t('packDetail.packNameLabel')}
          name="project-name"
          value={renameValue}
          maxLength={60}
          autoComplete="off"
          onChange={(event) => setRenameValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleRename();
          }}
        />
      </Modal>
    </div>
  );
}
