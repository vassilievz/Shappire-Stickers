import { useEffect, useRef, useState } from 'react';
import { useGesture } from '@use-gesture/react';
import {
  Circle,
  Eraser,
  Heart,
  Hexagon,
  PenTool,
  Scissors,
  Smile,
  Square,
  Star,
  Trash2,
  Type,
  Wand2,
} from 'lucide-react';
import { hapticImpact, hapticSelection } from '@/services/native/haptics';
import { Button } from '@/shared/components/primitives';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import { CutoutModal } from '../components/CutoutModal';
import { shapeClipClass } from '../components/shapeClip';
import {
  useCreatorStore,
  type CreatorOverlay,
  type StickerShapeMask,
} from '../state/creatorStore';

type EditPanel = 'outline' | 'text' | 'draw' | 'emoji' | 'shape';

const COLORS = ['#FFFFFF', '#000000', '#FF3B30', '#FFCC00', '#34C759', '#0A84FF', '#FF2D55'] as const;
const BRUSH_SIZES = [8, 16, 28] as const;
const QUICK_EMOJIS = ['😂', '🔥', '❤️', '✨', '💀', '😍', '🔊', '😎', '💥', '👑', '💯', '🎉'] as const;
const FONT_FAMILIES = [
  { id: 'sans', label: 'Bold', css: 'system-ui, -apple-system, sans-serif' },
  { id: 'serif', label: 'Serif', css: 'Georgia, serif' },
  { id: 'mono', label: 'Mono', css: 'ui-monospace, monospace' },
] as const;

const SHAPE_OPTIONS: readonly { id: StickerShapeMask; icon: typeof Square }[] = [
  { id: 'none', icon: Square },
  { id: 'rounded', icon: Square },
  { id: 'circle', icon: Circle },
  { id: 'heart', icon: Heart },
  { id: 'star', icon: Star },
  { id: 'hexagon', icon: Hexagon },
];

function InteractiveOverlayNode({
  overlay,
  selected,
  stageSize,
  onSelect,
  onChange,
  onRemove,
}: {
  overlay: CreatorOverlay;
  selected: boolean;
  stageSize: number;
  onSelect: () => void;
  onChange: (patch: Partial<CreatorOverlay>, commit?: boolean) => void;
  onRemove: () => void;
}) {
  const bind = useGesture(
    {
      onDrag: ({ delta: [dx, dy], pinching, last }) => {
        if (pinching) return;
        onSelect();
        const safe = Math.max(1, stageSize);
        onChange(
          {
            x: Math.max(-0.48, Math.min(0.48, overlay.x + dx / safe)),
            y: Math.max(-0.48, Math.min(0.48, overlay.y + dy / safe)),
          },
          last,
        );
      },
      onPinch: ({ offset: [s, a], last }) => {
        onSelect();
        onChange(
          {
            scale: Math.max(0.4, Math.min(3.5, s)),
            rotation: a,
          },
          last,
        );
      },
    },
    {
      drag: { pointer: { touch: true } },
      pinch: { scaleBounds: { min: 0.4, max: 3.5 }, from: () => [overlay.scale, overlay.rotation] },
    },
  );

  return (
    <div
      {...bind()}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={cx(
        'absolute left-1/2 top-1/2 cursor-grab select-none whitespace-pre text-center font-extrabold leading-tight touch-none',
        selected && 'rounded-[10px] ring-2 ring-white/90 px-2 py-0.5',
      )}
      style={{
        transform: `translate(-50%, -50%) translate3d(${overlay.x * stageSize}px, ${overlay.y * stageSize}px, 0) scale(${overlay.scale}) rotate(${overlay.rotation}deg)`,
        color: overlay.color,
        fontFamily: overlay.fontFamily,
        fontSize: overlay.kind === 'emoji' ? '48px' : '24px',
        WebkitTextStroke:
          overlay.kind === 'text' && overlay.strokeColor !== 'transparent'
            ? `2px ${overlay.strokeColor}`
            : undefined,
      }}
    >
      {overlay.text}
      {selected ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          aria-label="Remover elemento"
          className="absolute -right-3 -top-3 flex size-6 items-center justify-center rounded-full bg-black text-white ring-1 ring-white"
        >
          <Trash2 className="size-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function EditStep() {
  const { t } = useTranslation();
  const source = useCreatorStore((s) => s.source);
  const cutoutDataUrl = useCreatorStore((s) => s.cutoutDataUrl);
  const transform = useCreatorStore((s) => s.transform);
  const shapeMask = useCreatorStore((s) => s.shapeMask);
  const whiteOutline = useCreatorStore((s) => s.whiteOutline);
  const overlays = useCreatorStore((s) => s.overlays);
  const selectedOverlayId = useCreatorStore((s) => s.selectedOverlayId);
  const strokes = useCreatorStore((s) => s.strokes);

  const setShapeMask = useCreatorStore((s) => s.setShapeMask);
  const setWhiteOutline = useCreatorStore((s) => s.setWhiteOutline);
  const setCutoutDataUrl = useCreatorStore((s) => s.setCutoutDataUrl);
  const addOverlay = useCreatorStore((s) => s.addOverlay);
  const updateOverlay = useCreatorStore((s) => s.updateOverlay);
  const removeOverlay = useCreatorStore((s) => s.removeOverlay);
  const selectOverlay = useCreatorStore((s) => s.selectOverlay);
  const addStroke = useCreatorStore((s) => s.addStroke);
  const clearStrokes = useCreatorStore((s) => s.clearStrokes);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState(280);
  const [panel, setPanel] = useState<EditPanel>('outline');
  const [cutoutOpen, setCutoutOpen] = useState(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => {
      if (el.clientWidth > 0) setStageSize(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [source]);

  // Text input state
  const [draftText, setDraftText] = useState('');
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [textOutline, setTextOutline] = useState(true);
  const [fontIdx, setFontIdx] = useState(0);

  // Draw state
  const [brushColor, setBrushColor] = useState<string>('#FFFFFF');
  const [brushWidth, setBrushWidth] = useState<number>(16);
  const [livePoints, setLivePoints] = useState<{ x: number; y: number }[]>([]);
  const drawingRef = useRef(false);

  if (!source) return null;

  const isVideo = source.kind === 'video' && !cutoutDataUrl;

  const toNormPoint = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleAddText = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    void hapticImpact('light');
    addOverlay({
      kind: 'text',
      text: trimmed,
      x: 0,
      y: 0.25,
      scale: 1,
      rotation: 0,
      color: textColor,
      strokeColor: textOutline ? '#000000' : 'transparent',
      fontFamily: FONT_FAMILIES[fontIdx]?.css ?? 'system-ui, sans-serif',
    });
    setDraftText('');
  };

  return (
    <div className="flex flex-col gap-4">
      <CutoutModal
        open={cutoutOpen}
        sourceUrl={cutoutDataUrl ?? source.url}
        onClose={() => setCutoutOpen(false)}
        onApply={(url) => {
          setCutoutDataUrl(url);
          setCutoutOpen(false);
        }}
      />

      {/* Palco de edição interativo */}
      <div className="mx-auto w-full max-w-[290px] select-none">
        <div
          ref={stageRef}
          onClick={() => selectOverlay(null)}
          onPointerDown={(e) => {
            if (panel !== 'draw') return;
            const pt = toNormPoint(e.clientX, e.clientY);
            if (!pt) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drawingRef.current = true;
            setLivePoints([pt]);
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current || panel !== 'draw') return;
            const pt = toNormPoint(e.clientX, e.clientY);
            if (!pt) return;
            setLivePoints((prev) => [...prev, pt]);
          }}
          onPointerUp={() => {
            if (!drawingRef.current) return;
            drawingRef.current = false;
            if (livePoints.length >= 2) {
              addStroke({ color: brushColor, width: brushWidth, points: livePoints });
            }
            setLivePoints([]);
          }}
          className={cx(
            'checkerboard relative aspect-square w-full overflow-hidden rounded-[22px] border border-line bg-surface-2',
            panel === 'draw' && 'touch-none cursor-crosshair',
            whiteOutline && 'ring-4 ring-inset ring-white',
          )}
        >
          <div className={cx('absolute inset-0 overflow-hidden', shapeClipClass(shapeMask))}>
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                transform: `translate3d(${transform.x * 100}%, ${transform.y * 100}%, 0) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
              }}
            >
              {isVideo ? (
                <video
                  src={source.url}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className={cx(
                    'size-full pointer-events-none',
                    transform.fit === 'cover' ? 'object-cover' : 'object-contain',
                  )}
                />
              ) : (
                <img
                  src={cutoutDataUrl ?? source.url}
                  alt=""
                  draggable={false}
                  className={cx(
                    'size-full pointer-events-none',
                    transform.fit === 'cover' ? 'object-cover' : 'object-contain',
                  )}
                />
              )}
            </div>
          </div>

          <svg viewBox="0 0 512 512" className="pointer-events-none absolute inset-0 size-full">
            {strokes.map((s) => (
              <polyline
                key={s.id}
                fill="none"
                stroke={s.color}
                strokeWidth={s.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={s.points.map((p) => `${p.x * 512},${p.y * 512}`).join(' ')}
              />
            ))}
            {livePoints.length > 1 ? (
              <polyline
                fill="none"
                stroke={brushColor}
                strokeWidth={brushWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={livePoints.map((p) => `${p.x * 512},${p.y * 512}`).join(' ')}
              />
            ) : null}
          </svg>

          {panel !== 'draw'
            ? overlays.map((item) => (
                <InteractiveOverlayNode
                  key={item.id}
                  overlay={item}
                  selected={item.id === selectedOverlayId}
                  stageSize={stageSize}
                  onSelect={() => selectOverlay(item.id)}
                  onChange={(patch, commit) => updateOverlay(item.id, patch, commit)}
                  onRemove={() => removeOverlay(item.id)}
                />
              ))
            : null}
        </div>
      </div>

      {/* Barra de ferramentas de edição (alvos >= 44px) */}
      <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'outline', icon: Wand2, label: t('creator.edit.outlineTool') },
            { id: 'text', icon: Type, label: t('creator.edit.textTool') },
            { id: 'draw', icon: PenTool, label: t('creator.edit.drawTool') },
            { id: 'emoji', icon: Smile, label: t('creator.edit.emojiTool') },
            { id: 'shape', icon: Scissors, label: t('creator.edit.shapeTool') },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = panel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                void hapticSelection();
                setPanel(item.id);
              }}
              className={cx(
                'flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold touch-manipulation',
                active
                  ? 'border-ink bg-accent text-on-accent'
                  : 'border-line bg-surface-2 text-ink-soft',
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Painel contextual da ferramenta ativa */}
      <div className="rounded-[18px] border border-line bg-surface p-3.5">
        {panel === 'outline' ? (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              aria-pressed={whiteOutline}
              onClick={() => {
                void hapticSelection();
                setWhiteOutline(!whiteOutline);
              }}
              className={cx(
                'flex min-h-[48px] w-full items-center justify-between rounded-[14px] border px-3.5 text-left transition-colors touch-manipulation',
                whiteOutline ? 'border-ink bg-surface-2' : 'border-line bg-surface',
              )}
            >
              <div>
                <p className="text-[13px] font-bold text-ink">{t('creator.edit.whiteOutlineTitle')}</p>
                <p className="text-[11.5px] text-ink-muted">{t('creator.edit.whiteOutlineDesc')}</p>
              </div>
              <span
                className={cx(
                  'rounded-full px-2.5 py-1 text-[11px] font-bold',
                  whiteOutline ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-muted',
                )}
              >
                {whiteOutline ? 'ON' : 'OFF'}
              </span>
            </button>

            {source.kind === 'image' ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => setCutoutOpen(true)}
                  icon={<Wand2 className="size-4" aria-hidden />}
                >
                  {t('creator.edit.removeBackground')}
                </Button>
                {cutoutDataUrl ? (
                  <Button
                    variant="ghost"
                    onClick={() => setCutoutDataUrl(null)}
                  >
                    {t('creator.frame.reset')}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {panel === 'text' ? (
          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddText();
                }}
                placeholder={t('editor.properties.textPlaceholder')}
                className="min-h-[44px] flex-1 rounded-[14px] border border-line bg-surface-2 px-3 text-[14px] text-ink placeholder:text-ink-muted outline-none focus:border-ink"
              />
              <Button variant="primary" onClick={handleAddText} disabled={!draftText.trim()}>
                {t('packDetail.add')}
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={t('common.colorName', { color: c })}
                    onClick={() => setTextColor(c)}
                    className={cx(
                      'size-8 rounded-full border-2 touch-manipulation',
                      textColor === c ? 'border-white scale-110' : 'border-line',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1">
                {FONT_FAMILIES.map((f, idx) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFontIdx(idx)}
                    className={cx(
                      'min-h-[34px] rounded-full px-2.5 text-[11.5px] font-semibold',
                      fontIdx === idx ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-soft',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTextOutline(!textOutline)}
                  className={cx(
                    'min-h-[34px] rounded-full px-2.5 text-[11.5px] font-semibold',
                    textOutline ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-soft',
                  )}
                >
                  {t('creator.edit.strokeToggle')}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-ink-muted">{t('creator.edit.overlayGestureHint')}</p>
          </div>
        ) : null}

        {panel === 'draw' ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={t('common.colorName', { color: c })}
                    onClick={() => setBrushColor(c)}
                    className={cx(
                      'size-8 rounded-full border-2 touch-manipulation',
                      brushColor === c ? 'border-white scale-110' : 'border-line',
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {BRUSH_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBrushWidth(sz)}
                    className={cx(
                      'flex size-10 items-center justify-center rounded-full border touch-manipulation',
                      brushWidth === sz ? 'border-ink bg-accent text-on-accent' : 'border-line bg-surface-2 text-ink',
                    )}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: Math.max(6, sz / 2), height: Math.max(6, sz / 2) }}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  disabled={strokes.length === 0}
                  onClick={clearStrokes}
                  aria-label={t('editor.properties.clearStrokes')}
                  className="flex size-10 items-center justify-center rounded-full border border-line bg-surface-2 text-ink-muted disabled:opacity-40"
                >
                  <Eraser className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {panel === 'emoji' ? (
          <div className="grid grid-cols-6 gap-1.5">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  void hapticImpact('light');
                  addOverlay({
                    kind: 'emoji',
                    text: em,
                    x: 0,
                    y: 0,
                    scale: 1,
                    rotation: 0,
                    color: '#FFFFFF',
                    strokeColor: 'transparent',
                    fontFamily: 'sans-serif',
                  });
                }}
                className="flex min-h-[44px] items-center justify-center rounded-[12px] bg-surface-2 text-[24px] active:scale-90 touch-manipulation"
              >
                {em}
              </button>
            ))}
          </div>
        ) : null}

        {panel === 'shape' ? (
          <div className="grid grid-cols-6 gap-2">
            {SHAPE_OPTIONS.map((item) => {
              const Icon = item.icon;
              const active = shapeMask === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    void hapticSelection();
                    setShapeMask(item.id);
                  }}
                  className={cx(
                    'flex min-h-[48px] flex-col items-center justify-center rounded-[14px] border touch-manipulation',
                    active
                      ? 'border-ink bg-accent text-on-accent'
                      : 'border-line bg-surface-2 text-ink-soft',
                  )}
                >
                  <Icon
                    className={cx('size-5', item.id === 'rounded' && 'rounded-md')}
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
