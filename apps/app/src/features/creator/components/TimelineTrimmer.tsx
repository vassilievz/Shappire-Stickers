import { useEffect, useRef } from 'react';
import { useDrag } from '@use-gesture/react';
import { hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import {
  clampStaticFrameTime,
  clampTrimEnd,
  clampTrimStart,
  shiftTrimWindow,
  TRIM_MAX_DURATION_SEC,
  type TrimRange,
} from '../hooks/useTrimRange';

export interface TimelineTrimmerProps {
  durationSec: number;
  range: TrimRange;
  currentTimeSec: number;
  thumbnails: readonly string[];
  waveformPeaks: readonly number[];
  staticMode?: boolean;
  staticFrameSec?: number;
  disabled?: boolean;
  onChangeRange: (next: TrimRange) => void;
  onChangeStaticFrame?: (sec: number) => void;
  onSeekPreview?: (sec: number) => void;
}

function fmtSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(1)}s`;
}

/**
 * Timeline visual profissional (zero `<input type="range">`):
 * - faixa de miniaturas de quadros ao longo da duração;
 * - forma de onda desenhada em `<canvas>` abaixo quando há áudio;
 * - duas alças arrastáveis (início/fim) + janela central arrastável via `@use-gesture/react`;
 * - cursor de reprodução sincronizado com o preview;
 * - seletor arrastável de quadro no modo Estática.
 */
export function TimelineTrimmer({
  durationSec,
  range,
  currentTimeSec,
  thumbnails,
  waveformPeaks,
  staticMode = false,
  staticFrameSec = 0,
  disabled = false,
  onChangeRange,
  onChangeStaticFrame,
  onSeekPreview,
}: TimelineTrimmerProps) {
  const { t } = useTranslation();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const safeDuration = Math.max(0.3, durationSec);

  const startPct = Math.max(0, Math.min(100, (range.startSec / safeDuration) * 100));
  const endPct = Math.max(startPct, Math.min(100, (range.endSec / safeDuration) * 100));
  const playheadPct = Math.max(0, Math.min(100, (currentTimeSec / safeDuration) * 100));
  const staticPct = Math.max(0, Math.min(100, (staticFrameSec / safeDuration) * 100));
  const selectedDuration = Math.max(0, range.endSec - range.startSec);

  // Desenha a forma de onda em <canvas> com destaque para a janela ativa
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || waveformPeaks.length === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(240, canvas.clientWidth || 320);
    const height = 36;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const barCount = waveformPeaks.length;
    const step = width / barCount;
    const barW = Math.max(1.5, step * 0.62);
    const startRatio = range.startSec / safeDuration;
    const endRatio = range.endSec / safeDuration;

    for (let i = 0; i < barCount; i += 1) {
      const ratio = i / barCount;
      const inRange = ratio >= startRatio && ratio <= endRatio;
      const amp = Math.max(0.12, waveformPeaks[i] ?? 0);
      const barH = amp * (height - 6);
      const x = i * step + (step - barW) / 2;
      const y = (height - barH) / 2;

      ctx.fillStyle = inRange ? '#FFFFFF' : 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 2);
      ctx.fill();
    }
  }, [waveformPeaks, range.startSec, range.endSec, safeDuration]);

  const pxToSec = (deltaPx: number): number => {
    const width = Math.max(1, trackRef.current?.getBoundingClientRect().width ?? 280);
    return (deltaPx / width) * safeDuration;
  };

  const bindLeft = useDrag(
    ({ first, movement: [mx], memo }) => {
      if (disabled) return memo;
      const base = (first ? { ...range } : memo) as TrimRange;
      if (first) void hapticSelection();
      const next = clampTrimStart(base, base.startSec + pxToSec(mx), safeDuration);
      onChangeRange(next);
      onSeekPreview?.(next.startSec);
      return base;
    },
    { axis: 'x', pointer: { touch: true } },
  );

  const bindRight = useDrag(
    ({ first, movement: [mx], memo }) => {
      if (disabled) return memo;
      const base = (first ? { ...range } : memo) as TrimRange;
      if (first) void hapticSelection();
      const next = clampTrimEnd(base, base.endSec + pxToSec(mx), safeDuration);
      onChangeRange(next);
      onSeekPreview?.(next.endSec);
      return base;
    },
    { axis: 'x', pointer: { touch: true } },
  );

  const bindWindow = useDrag(
    ({ first, movement: [mx], memo }) => {
      if (disabled) return memo;
      const base = (first ? { ...range } : memo) as TrimRange;
      if (first) void hapticSelection();
      const next = shiftTrimWindow(base, pxToSec(mx), safeDuration);
      onChangeRange(next);
      onSeekPreview?.(next.startSec);
      return base;
    },
    { axis: 'x', pointer: { touch: true } },
  );

  const bindStaticHandle = useDrag(
    ({ first, movement: [mx], memo }) => {
      if (disabled || !staticMode || !onChangeStaticFrame) return memo;
      const baseSec = (first ? staticFrameSec : memo) as number;
      if (first) void hapticSelection();
      const nextSec = clampStaticFrameTime(baseSec + pxToSec(mx), range);
      onChangeStaticFrame(nextSec);
      onSeekPreview?.(nextSec);
      return baseSec;
    },
    { axis: 'x', pointer: { touch: true } },
  );

  return (
    <div className="flex flex-col gap-2.5 select-none">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-semibold text-ink">
          {t('creator.trim.selectedWindow', {
            duration: fmtSec(selectedDuration),
            max: TRIM_MAX_DURATION_SEC,
          })}
        </span>
        <span className="tabular-nums text-ink-muted">
          {fmtSec(range.startSec)} – {fmtSec(range.endSec)}
        </span>
      </div>

      {/* Faixa visual de miniaturas + alças arrastáveis */}
      <div
        ref={trackRef}
        className="relative overflow-visible rounded-[16px] border border-line bg-surface-2 p-1"
      >
        <div className="relative h-[56px] w-full overflow-hidden rounded-[12px] bg-black">
          {thumbnails.length > 0 ? (
            <div className="flex size-full">
              {thumbnails.map((thumb, index) => (
                <img
                  key={index}
                  src={thumb}
                  alt=""
                  draggable={false}
                  className="h-full min-w-0 flex-1 object-cover pointer-events-none"
                />
              ))}
            </div>
          ) : (
            <div className="size-full bg-gradient-to-r from-surface-2 via-surface-3 to-surface-2" />
          )}

          {/* Máscaras escuras fora da seleção */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 bg-black/65"
            style={{ width: `${startPct}%` }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 bg-black/65"
            style={{ width: `${100 - endPct}%` }}
          />

          {/* Janela ativa arrastável */}
          <div
            {...bindWindow()}
            role="group"
            aria-label={t('creator.trim.windowAria')}
            className="absolute inset-y-0 border-y-[3px] border-white touch-none cursor-grab active:cursor-grabbing"
            style={{
              left: `${startPct}%`,
              width: `${Math.max(2, endPct - startPct)}%`,
            }}
          />

          {/* Playhead sincronizado */}
          {!staticMode ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 z-10 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(0,0,0,0.9)]"
              style={{ left: `${playheadPct}%` }}
            />
          ) : null}

          {/* Seletor arrastável de quadro no modo estático */}
          {staticMode ? (
            <button
              type="button"
              {...bindStaticHandle()}
              aria-label={t('sound.frameLabel')}
              className="absolute inset-y-0 z-20 flex w-[44px] -translate-x-1/2 items-center justify-center touch-none cursor-ew-resize"
              style={{ left: `${staticPct}%` }}
            >
              <span className="h-full w-[3px] rounded-full bg-white shadow-[0_0_8px_rgba(0,0,0,0.9)]" />
              <span className="absolute -top-1 size-3 rounded-full border-2 border-black bg-white" />
            </button>
          ) : null}
        </div>

        {/* Alça esquerda (início) com alvo de toque >= 44px */}
        <button
          type="button"
          {...bindLeft()}
          disabled={disabled}
          aria-label={t('sound.startLabel')}
          className={cx(
            'absolute top-1/2 z-30 flex h-[64px] w-[44px] -translate-x-1/2 -translate-y-1/2 items-center justify-center touch-none cursor-ew-resize',
          )}
          style={{ left: `${startPct}%` }}
        >
          <span className="flex h-[58px] w-[14px] items-center justify-center rounded-l-[8px] bg-white shadow-md">
            <span className="h-5 w-[2px] rounded-full bg-black" />
          </span>
        </button>

        {/* Alça direita (fim) com alvo de toque >= 44px */}
        <button
          type="button"
          {...bindRight()}
          disabled={disabled}
          aria-label={t('sound.endLabel')}
          className={cx(
            'absolute top-1/2 z-30 flex h-[64px] w-[44px] -translate-x-1/2 -translate-y-1/2 items-center justify-center touch-none cursor-ew-resize',
          )}
          style={{ left: `${endPct}%` }}
        >
          <span className="flex h-[58px] w-[14px] items-center justify-center rounded-r-[8px] bg-white shadow-md">
            <span className="h-5 w-[2px] rounded-full bg-black" />
          </span>
        </button>

        {/* Forma de onda abaixo das miniaturas */}
        {waveformPeaks.length > 0 ? (
          <div className="mt-1.5 rounded-[10px] bg-black/70 px-1 py-1">
            <canvas
              ref={waveCanvasRef}
              aria-label={t('creator.trim.waveformAria')}
              className="block h-[36px] w-full"
            />
          </div>
        ) : null}
      </div>

      <p className="text-[11.5px] text-ink-muted">
        {staticMode ? t('creator.trim.staticHint') : t('creator.trim.gestureHint')}
      </p>
    </div>
  );
}
