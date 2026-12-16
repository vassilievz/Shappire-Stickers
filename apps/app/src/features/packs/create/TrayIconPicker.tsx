import { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { GestureStage } from '@/features/creator/components/GestureStage';
import {
  DEFAULT_STAGE_TRANSFORM,
  type StageTransform,
} from '@/features/creator/hooks/useGestureTransform';
import { createSurface, disposeCanvas } from '@/services/imaging/canvas';
import { loadImageElement, readFileAsDataUrl } from '@/services/imaging/imageLoader';
import { Button } from '@/shared/components/primitives';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';

export interface TrayIconPickerProps {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
}

async function renderFramedTrayDataUrl(
  sourceDataUrl: string,
  transform: StageTransform,
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const size = 96;
  const { canvas, ctx } = createSurface(size, size);
  try {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2 + transform.x * size, size / 2 + transform.y * size);
    ctx.rotate((transform.rotation * Math.PI) / 180);
    ctx.scale(transform.scale, transform.scale);

    const iw = img.naturalWidth || size;
    const ih = img.naturalHeight || size;
    const baseScale =
      transform.fit === 'cover' ? Math.max(size / iw, size / ih) : Math.min(size / iw, size / ih);
    const drawW = iw * baseScale;
    const drawH = ih * baseScale;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return canvas.toDataURL('image/png');
  } finally {
    disposeCanvas(canvas);
  }
}

export function TrayIconPicker({ value, onChange, disabled = false }: TrayIconPickerProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [transform, setTransform] = useState<StageTransform>(DEFAULT_STAGE_TRANSFORM);

  const handlePickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const initial: StageTransform = { ...DEFAULT_STAGE_TRANSFORM, fit: 'cover' };
      setRawUrl(dataUrl);
      setTransform(initial);
      const rendered = await renderFramedTrayDataUrl(dataUrl, initial);
      onChange(rendered);
    } catch {
      showToast(t('errors.IMAGE_DECODE_FAILED'), 'error');
    }
  };

  const handleCommitTransform = async (next: StageTransform) => {
    setTransform(next);
    if (!rawUrl) return;
    try {
      const rendered = await renderFramedTrayDataUrl(rawUrl, next);
      onChange(rendered);
    } catch {
      // ignore transient render errors
    }
  };

  const handleClear = () => {
    setRawUrl(null);
    setTransform(DEFAULT_STAGE_TRANSFORM);
    onChange(null);
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-[18px] border border-line bg-surface p-3.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handlePickFile(e)}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-ink">{t('newPack.trayLabel')}</p>
          <p className="text-[11px] text-ink-muted">{t('newPack.trayAutoHint')}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            icon={<ImagePlus className="size-3.5" aria-hidden />}
          >
            {value ? t('newPack.trayChange') : t('newPack.trayChoose')}
          </Button>
          {value ? (
            <button
              type="button"
              disabled={disabled}
              aria-label={t('common.delete')}
              onClick={handleClear}
              className="flex size-9 items-center justify-center rounded-full border border-line bg-surface-2 text-ink-muted hover:text-ink touch-manipulation"
            >
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {rawUrl ? (
        <div className="pt-1">
          <GestureStage
            transform={transform}
            onChange={setTransform}
            onCommit={(next) => void handleCommitTransform(next)}
            disabled={disabled}
            className="max-w-[200px] mx-auto"
          >
            <img
              src={rawUrl}
              alt=""
              draggable={false}
              className={
                transform.fit === 'cover'
                  ? 'size-full object-cover pointer-events-none'
                  : 'size-full object-contain pointer-events-none'
              }
            />
          </GestureStage>
          <p className="mt-1.5 text-center text-[11px] text-ink-muted">
            {t('newPack.trayGestureHint')}
          </p>
        </div>
      ) : null}
    </div>
  );
}
