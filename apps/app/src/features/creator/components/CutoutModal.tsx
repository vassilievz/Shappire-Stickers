import { useEffect, useRef, useState } from 'react';
import { useGesture } from '@use-gesture/react';
import { Check, Lasso, RotateCcw, Wand2, X } from 'lucide-react';
import { createSurface, disposeCanvas } from '@/services/imaging/canvas';
import { loadImageElement } from '@/services/imaging/imageLoader';
import { hapticImpact, hapticSelection } from '@/services/native/haptics';
import { Button } from '@/shared/components/primitives';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';

export interface CutoutModalProps {
  open: boolean;
  sourceUrl: string;
  onClose: () => void;
  onApply: (cutoutDataUrl: string) => void;
}

type CutoutTool = 'magic' | 'lasso';
const TOLERANCE_PRESETS = [
  { value: 24, labelKey: 'creator.cutout.low' as const },
  { value: 44, labelKey: 'creator.cutout.medium' as const },
  { value: 72, labelKey: 'creator.cutout.high' as const },
] as const;

function floodEraseColor(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  tolerance: number,
): void {
  const { width, height } = ctx.canvas;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const sx = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(startY)));
  const startIdx = (sy * width + sx) * 4;
  if ((data[startIdx + 3] ?? 0) === 0) return;

  const targetR = data[startIdx] ?? 0;
  const targetG = data[startIdx + 1] ?? 0;
  const targetB = data[startIdx + 2] ?? 0;
  const tolSq = tolerance * tolerance * 3;

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  visited[sy * width + sx] = 1;

  while (stack.length > 0) {
    const pos = stack.pop()!;
    const px = pos % width;
    const py = (pos - px) / width;
    const idx = pos * 4;
    data[idx + 3] = 0;

    const neighbors = [
      px > 0 ? pos - 1 : -1,
      px < width - 1 ? pos + 1 : -1,
      py > 0 ? pos - width : -1,
      py < height - 1 ? pos + width : -1,
    ];
    for (const n of neighbors) {
      if (n < 0 || visited[n]) continue;
      const nIdx = n * 4;
      if ((data[nIdx + 3] ?? 0) === 0) continue;
      const dr = (data[nIdx] ?? 0) - targetR;
      const dg = (data[nIdx + 1] ?? 0) - targetG;
      const db = (data[nIdx + 2] ?? 0) - targetB;
      if (dr * dr + dg * dg + db * db <= tolSq) {
        visited[n] = 1;
        stack.push(n);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function keepLassoPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
): void {
  if (points.length < 3) return;
  const { width, height } = ctx.canvas;
  const { canvas: temp, ctx: tempCtx } = createSurface(width, height);
  try {
    tempCtx.drawImage(ctx.canvas, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i]!.x, points[i]!.y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(temp, 0, 0);
    ctx.restore();
  } finally {
    disposeCanvas(temp);
  }
}

/**
 * Remoção de fundo por varinha mágica (toque na cor) ou laço livre,
 * com zoom por pinça via `@use-gesture/react` (sem botões +/− e sem slider).
 */
export function CutoutModal({ open, sourceUrl, onClose, onApply }: CutoutModalProps) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<CutoutTool>('magic');
  const [tolerance, setTolerance] = useState<number>(44);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [lassoPath, setLassoPath] = useState<{ x: number; y: number }[]>([]);
  const [history, setHistory] = useState<ImageData[]>([]);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const drawingLassoRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setLassoPath([]);
    setHistory([]);

    void loadImageElement(sourceUrl).then((img) => {
      if (cancelled || !canvasRef.current) return;
      const size = 512;
      const canvas = canvasRef.current;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, size, size);
      const scale = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
      const dw = (img.naturalWidth || size) * scale;
      const dh = (img.naturalHeight || size) * scale;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    });
    return () => {
      cancelled = true;
    };
  }, [open, sourceUrl]);

  const toCanvasPoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const pushSnapshot = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    setHistory((prev) => [...prev.slice(-10), ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)]);
  };

  const handleUndo = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || history.length === 0) return;
    const last = history[history.length - 1]!;
    ctx.putImageData(last, 0, 0);
    setHistory((prev) => prev.slice(0, -1));
    void hapticSelection();
  };

  const bind = useGesture(
    {
      onPinch: ({ offset: [s] }) => {
        const clamped = Math.max(1, Math.min(4, s));
        zoomRef.current = clamped;
        setZoom(clamped);
        if (clamped <= 1.02) {
          panRef.current = { x: 0, y: 0 };
          setPan({ x: 0, y: 0 });
        }
      },
      onDrag: ({ first, last, pinching, tap, xy: [cx, cy], delta: [dx, dy] }) => {
        if (pinching) return;
        const ctx = canvasRef.current?.getContext('2d');
        if (!ctx) return;

        if (tool === 'magic') {
          if (tap) {
            const pt = toCanvasPoint(cx, cy);
            if (!pt) return;
            pushSnapshot();
            floodEraseColor(ctx, pt.x, pt.y, tolerance);
            void hapticImpact('light');
            return;
          }
          if (zoomRef.current > 1.05) {
            const nextPan = { x: panRef.current.x + dx, y: panRef.current.y + dy };
            panRef.current = nextPan;
            setPan(nextPan);
          }
          return;
        }

        // Lasso tool
        const pt = toCanvasPoint(cx, cy);
        if (!pt) return;
        if (first) {
          drawingLassoRef.current = true;
          setLassoPath([pt]);
          return;
        }
        if (drawingLassoRef.current) {
          setLassoPath((prev) => [...prev, pt]);
        }
        if (last && drawingLassoRef.current) {
          drawingLassoRef.current = false;
          setLassoPath((prev) => {
            if (prev.length >= 6) {
              pushSnapshot();
              keepLassoPolygon(ctx, prev);
              void hapticImpact('medium');
            }
            return [];
          });
        }
      },
    },
    {
      drag: { filterTaps: true, pointer: { touch: true } },
      pinch: { scaleBounds: { min: 1, max: 4 }, from: () => [zoomRef.current, 0] },
    },
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('creator.cutout.title')}
      className="fixed inset-0 z-50 flex flex-col bg-app text-ink safe-top safe-bottom"
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink touch-manipulation"
        >
          <X className="size-5" aria-hidden />
        </button>

        <h2 className="text-[15px] font-bold text-ink">{t('creator.cutout.title')}</h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleUndo}
            aria-label={t('creator.undo')}
            className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink disabled:opacity-40 touch-manipulation"
          >
            <RotateCcw className="size-4" aria-hidden />
          </button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const url = canvasRef.current?.toDataURL('image/png');
              if (url) onApply(url);
            }}
            icon={<Check className="size-4" aria-hidden />}
          >
            {t('common.save')}
          </Button>
        </div>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden px-4 py-4">
        <div
          ref={stageRef}
          {...bind()}
          className="checkerboard relative aspect-square w-full max-w-[330px] overflow-hidden rounded-[22px] border border-line bg-surface-2 touch-none"
        >
          <canvas
            ref={canvasRef}
            className="size-full will-change-transform"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          />
          {lassoPath.length > 1 ? (
            <svg viewBox="0 0 512 512" className="pointer-events-none absolute inset-0 size-full">
              <polyline
                fill="rgba(255,255,255,0.18)"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeDasharray="8 6"
                points={lassoPath.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            </svg>
          ) : null}
        </div>
        <p className="text-center text-[12px] text-ink-muted">
          {tool === 'magic' ? t('creator.cutout.magicHint') : t('creator.cutout.lassoHint')}
        </p>
      </div>

      <footer className="flex flex-col gap-3 border-t border-line bg-surface px-4 py-3.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              void hapticSelection();
              setTool('magic');
            }}
            className={cx(
              'flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] border text-[13px] font-semibold touch-manipulation',
              tool === 'magic'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface-2 text-ink-soft',
            )}
          >
            <Wand2 className="size-4" aria-hidden />
            {t('creator.cutout.magicTool')}
          </button>
          <button
            type="button"
            onClick={() => {
              void hapticSelection();
              setTool('lasso');
            }}
            className={cx(
              'flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] border text-[13px] font-semibold touch-manipulation',
              tool === 'lasso'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface-2 text-ink-soft',
            )}
          >
            <Lasso className="size-4" aria-hidden />
            {t('creator.cutout.lassoTool')}
          </button>
        </div>

        {tool === 'magic' ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-soft">
              {t('creator.cutout.tolerance')}
            </span>
            <div className="flex gap-1.5">
              {TOLERANCE_PRESETS.map((preset) => {
                const active = tolerance === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => {
                      void hapticSelection();
                      setTolerance(preset.value);
                    }}
                    className={cx(
                      'min-h-[38px] rounded-full border px-3 text-[12px] font-semibold touch-manipulation',
                      active
                        ? 'border-ink bg-accent text-on-accent'
                        : 'border-line bg-surface-2 text-ink-soft',
                    )}
                  >
                    {t(preset.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </footer>
    </div>
  );
}
