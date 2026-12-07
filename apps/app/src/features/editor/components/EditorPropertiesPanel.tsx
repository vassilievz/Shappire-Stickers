import { useEffect, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { isTransformable, type ImageElement } from '@/domain/editor/elements';
import { Button } from '@/shared/components/primitives';
import { useEditorStore } from '@/features/editor/store/editorStore';
import { clearMaskOfElement } from '@/features/editor/store/editorInteractions';
import { useTranslation } from '@/i18n';
import { cx } from '@/shared/utils/cx';
import {
  DrawingSection,
  ImageFiltersSection,
  LayerActions,
  OrderSection,
  PositionSection,
  SectionTitle,
  StrokeSection,
  TextSection,
  TransformSection,
} from './editorPropertySections';

type InspectorTab = 'primary' | 'filters' | 'transform';

export function EditorPropertiesPanel({
  onAddText,
  onImportImage,
  onOpenCropper,
}: {
  onAddText: () => void;
  onImportImage: () => void;
  onOpenCropper?: (element: ImageElement) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<InspectorTab>('primary');
  const elements = useEditorStore((state) => state.history.present);
  const selectedIds = useEditorStore((state) => state.selectedIds);
  const selectedId = selectedIds[0];
  const element = selectedId
    ? (elements.find((item) => item.id === selectedId) ?? null)
    : null;

  const textId = element?.kind === 'text' ? element.id : null;

  useEffect(() => {
    setTab('primary');
  }, [selectedId]);

  useEffect(() => {
    if (!textId) return undefined;
    useEditorStore.getState().beginTextEdit(textId);
    return () => {
      useEditorStore.getState().endTextEdit();
    };
  }, [textId]);

  if (!element) {
    return (
      <div className="flex flex-col items-center gap-3 px-1 pb-3 pt-4 text-center">
        <p className="text-[13px] leading-relaxed text-ink-muted">
          {t('editor.properties.noSelection')}
        </p>
        <div className="flex w-full max-w-[320px] flex-col gap-2">
          <Button variant="primary" fullWidth onClick={onImportImage}>
            {t('home.importImage')}
          </Button>
          <Button variant="secondary" fullWidth onClick={onAddText}>
            {t('editor.tools.text')}
          </Button>
        </div>
      </div>
    );
  }

  if (element.kind === 'drawing') {
    return (
      <div className="flex flex-col gap-5 pb-3">
        <DrawingSection hasStrokes={element.strokes.length > 0} />
        <LayerActions element={element} />
      </div>
    );
  }

  const tabs: { id: InspectorTab; label: string }[] =
    element.kind === 'image'
      ? [
          { id: 'primary', label: t('editor.properties.outlineSection') },
          { id: 'filters', label: t('editor.properties.filtersSection') },
          { id: 'transform', label: t('editor.properties.positionSection') },
        ]
      : [
          { id: 'primary', label: t('editor.properties.textSection') },
          { id: 'transform', label: t('editor.properties.positionSection') },
        ];

  return (
    <div className="flex flex-col gap-5 pb-3">
      {/* Abas em pílula — organiza o inspetor sem rolagem infinita */}
      <div className="flex rounded-full bg-surface-2 p-1" role="tablist">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cx(
                'flex-1 rounded-full px-3 py-2 text-[12.5px] font-semibold transition-all touch-manipulation',
                active ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink',
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {element.kind === 'image' && tab === 'primary' ? (
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-2">
            <SectionTitle>{t('editor.properties.cropAndFrameSection')}</SectionTitle>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => onOpenCropper?.(element)}
              icon={<ScanLine className="size-4" aria-hidden />}
            >
              {t('editor.properties.cropAndFrameButton')}
            </Button>
          </section>

          <StrokeSection
            stroke={element.stroke}
            onChange={(stroke) => useEditorStore.getState().updateElement(element.id, { stroke })}
          />

          {element.maskStrokes.length > 0 ? (
            <Button
              variant="quiet"
              fullWidth
              onClick={() => clearMaskOfElement(element.id)}
              icon={<ScanLine className="size-4" aria-hidden />}
            >
              {t('editor.properties.restoreCutouts')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {element.kind === 'image' && tab === 'filters' ? (
        <ImageFiltersSection
          element={element}
          onChange={(filters) => useEditorStore.getState().updateElement(element.id, { filters })}
        />
      ) : null}

      {element.kind === 'text' && tab === 'primary' ? <TextSection element={element} /> : null}

      {tab === 'transform' && isTransformable(element) ? (
        <div className="flex flex-col gap-5">
          <TransformSection element={element} />
          <PositionSection element={element} />
          <OrderSection element={element} />
          <LayerActions element={element} />
        </div>
      ) : null}
    </div>
  );
}
