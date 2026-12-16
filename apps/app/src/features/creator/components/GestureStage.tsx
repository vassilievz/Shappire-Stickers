import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useGesture } from '@use-gesture/react';
import { Maximize2, Minimize2, RotateCw, RotateCcw } from 'lucide-react';
import { hapticImpact, hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import {
  clampScale,
  DEFAULT_STAGE_TRANSFORM,
  normalizeDegrees,
  snapAxisOffset,
  snapRotationAngle,
  type StageFitMode,
  type StageTransform,
} from '../hooks/useGestureTransform';

export interface GestureStageProps {
  transform: StageTransform;
  onChange: (next: StageTransform) => void;
  /** Chamado ao soltar um gesto (útil para registrar ponto de undo/redo). */
  onCommit?: (next: StageTransform) => void;
  disabled?: boolean;
  showControls?: boolean;
  /** Máscara visual circular (ex.: para prévia de ícone redondo ou forma). */
  maskClassName?: string;
  children: ReactNode;
  overlay?: ReactNode;
  className?: string;
}

/**
 * Palco interativo 1:1 (512×512 lógico) com gestos diretos estilo Sticker.ly:
 * - 1 dedo: arrastar com guias magnéticas de centro;
 * - 2 dedos: pinça para zoom + rotação contínua com encaixe suave em 0°/90°/180°/270°;
 * - duplo toque: redefinir enquadramento;
 * - atualiza transform via rAF direto no DOM durante o gesto (zero lag no WebView).
 */
export function GestureStage({
  transform,
  onChange,
  onCommit,
  disabled = false,
  showControls = true,
  maskClassName,
  children,
  overlay,
  className,
}: GestureStageProps) {
  const { t } = useTranslation();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const liveRef = useRef<StageTransform>(transform);
  const lastTapRef = useRef<number>(0);
  const wasSnappedRef = useRef({ x: false, y: false, rot: false });

  const [guides, setGuides] = useState({ x: false, y: false, angle: null as number | null });

  const applyDomTransform = useCallback((next: StageTransform) => {
    const node = contentRef.current;
    if (!node) return;
    const tx = next.x * 100;
    const ty = next.y * 100;
    node.style.transform = `translate3d(${tx}%, ${ty}%, 0) scale(${next.scale}) rotate(${next.rotation}deg)`;
  }, []);

  useEffect(() => {
    liveRef.current = transform;
    applyDomTransform(transform);
  }, [transform, applyDomTransform]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scheduleSync = useCallback(
    (next: StageTransform) => {
      liveRef.current = next;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        applyDomTransform(liveRef.current);
      });
    },
    [applyDomTransform],
  );

  const commit = useCallback(
    (next: StageTransform) => {
      liveRef.current = next;
      applyDomTransform(next);
      onChange(next);
      onCommit?.(next);
    },
    [applyDomTransform, onChange, onCommit],
  );

  const resetTransform = useCallback(() => {
    void hapticImpact('light');
    commit({ ...DEFAULT_STAGE_TRANSFORM, fit: liveRef.current.fit });
  }, [commit]);

  const bind = useGesture(
    {
      onDragStart: () => {
        wasSnappedRef.current = { x: false, y: false, rot: false };
      },
      onDrag: ({ delta: [dx, dy], pinching, tap, last }) => {
        if (disabled || pinching) return;
        if (tap) {
          const now = Date.now();
          if (now - lastTapRef.current < 300) {
            lastTapRef.current = 0;
            resetTransform();
            return;
          }
          lastTapRef.current = now;
          return;
        }
        const rect = stageRef.current?.getBoundingClientRect();
        const size = Math.max(1, rect?.width ?? 300);
        const rawX = liveRef.current.x + dx / size;
        const rawY = liveRef.current.y + dy / size;
        const sx = snapAxisOffset(rawX);
        const sy = snapAxisOffset(rawY);

        if ((sx.snapped && !wasSnappedRef.current.x) || (sy.snapped && !wasSnappedRef.current.y)) {
          void hapticSelection();
        }
        wasSnappedRef.current.x = sx.snapped;
        wasSnappedRef.current.y = sy.snapped;

        const next: StageTransform = {
          ...liveRef.current,
          x: sx.value,
          y: sy.value,
        };
        scheduleSync(next);
        setGuides({ x: sx.snapped, y: sy.snapped, angle: null });

        if (last) {
          setGuides({ x: false, y: false, angle: null });
          commit(next);
        }
      },
      onPinch: ({ offset: [scaleVal, angleVal], last, first, memo }) => {
        if (disabled) return memo;
        const base = (first ? { ...liveRef.current } : memo) as StageTransform;
        const nextScale = clampScale(scaleVal);
        const snappedRot = snapRotationAngle(angleVal);

        if (snappedRot.snapped && !wasSnappedRef.current.rot) {
          void hapticSelection();
        }
        wasSnappedRef.current.rot = snappedRot.snapped;

        const next: StageTransform = {
          ...liveRef.current,
          scale: nextScale,
          rotation: snappedRot.angle,
        };
        scheduleSync(next);
        setGuides({
          x: false,
          y: false,
          angle: Math.round(snappedRot.angle),
        });

        if (last) {
          setGuides({ x: false, y: false, angle: null });
          commit(next);
        }
        return base;
      },
    },
    {
      drag: {
        filterTaps: true,
        pointer: { touch: true },
      },
      pinch: {
        scaleBounds: { min: 0.35, max: 5 },
        from: () => [liveRef.current.scale, liveRef.current.rotation],
      },
    },
  );

  const toggleFit = (nextFit: StageFitMode) => {
    void hapticSelection();
    commit({ ...liveRef.current, fit: nextFit, x: 0, y: 0, scale: 1 });
  };

  const rotateQuarter = () => {
    void hapticImpact('light');
    const nextAngle = normalizeDegrees(Math.round(liveRef.current.rotation / 90) * 90 + 90);
    commit({ ...liveRef.current, rotation: nextAngle });
  };

  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div className="relative mx-auto w-full max-w-[320px] select-none">
        <div
          ref={stageRef}
          {...bind()}
          role="application"
          aria-label={t('creator.frame.stageAria')}
          className={cx(
            'checkerboard relative aspect-square w-full overflow-hidden rounded-[22px] border border-line bg-surface-2 touch-none',
            maskClassName,
          )}
        >
          <div
            ref={contentRef}
            className="absolute inset-0 flex items-center justify-center will-change-transform"
            style={{
              transform: `translate3d(${transform.x * 100}%, ${transform.y * 100}%, 0) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
            }}
          >
            {children}
          </div>

          {overlay}

          {/* Guias magnéticas de alinhamento ao centro */}
          {guides.x ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-white/85 shadow-[0_0_6px_rgba(0,0,0,0.9)]"
            />
          ) : null}
          {guides.y ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-white/85 shadow-[0_0_6px_rgba(0,0,0,0.9)]"
            />
          ) : null}
          {guides.angle !== null ? (
            <span
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/80 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-xs"
            >
              {guides.angle}°
            </span>
          ) : null}
        </div>
      </div>

      {showControls ? (
        <div className="mx-auto flex w-full max-w-[320px] flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => toggleFit('cover')}
            className={cx(
              'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors active:scale-95 touch-manipulation',
              transform.fit === 'cover'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface-2 text-ink-soft',
            )}
          >
            <Maximize2 className="size-3.5" aria-hidden />
            {t('sound.fitCover')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => toggleFit('contain')}
            className={cx(
              'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors active:scale-95 touch-manipulation',
              transform.fit === 'contain'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface-2 text-ink-soft',
            )}
          >
            <Minimize2 className="size-3.5" aria-hidden />
            {t('sound.fitContain')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={rotateQuarter}
            aria-label={t('creator.frame.rotate90')}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-surface-2 px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-surface-3 active:scale-95 touch-manipulation"
          >
            <RotateCw className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={resetTransform}
            aria-label={t('creator.frame.reset')}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-surface-2 px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-surface-3 active:scale-95 touch-manipulation"
          >
            <RotateCcw className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
