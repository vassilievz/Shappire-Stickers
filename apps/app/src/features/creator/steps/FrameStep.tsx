import { Image as ImageIcon, Sparkles } from 'lucide-react';
import { hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import { GestureStage } from '../components/GestureStage';
import { useCreatorStore } from '../state/creatorStore';

export function FrameStep() {
  const { t } = useTranslation();
  const source = useCreatorStore((s) => s.source);
  const cutoutDataUrl = useCreatorStore((s) => s.cutoutDataUrl);
  const transform = useCreatorStore((s) => s.transform);
  const outputType = useCreatorStore((s) => s.outputType);
  const setTransform = useCreatorStore((s) => s.setTransform);
  const commitTransform = useCreatorStore((s) => s.commitTransform);
  const setOutputType = useCreatorStore((s) => s.setOutputType);

  if (!source) return null;
  const isVideo = source.kind === 'video' && !cutoutDataUrl;
  const canAnimate = source.kind === 'video' || source.kind === 'gif';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 text-center">
        <h2 className="text-[17px] font-bold text-ink">{t('creator.frame.title')}</h2>
        <p className="text-[12px] text-ink-muted">{t('creator.frame.gestureHint')}</p>
      </div>

      <GestureStage
        transform={transform}
        onChange={setTransform}
        onCommit={commitTransform}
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
      </GestureStage>

      {canAnimate ? (
        <div className="mx-auto grid w-full max-w-[320px] grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={outputType === 'animated'}
            onClick={() => {
              void hapticSelection();
              setOutputType('animated');
            }}
            className={cx(
              'flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] border px-3 text-[13px] font-semibold transition-colors touch-manipulation',
              outputType === 'animated'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface text-ink-soft',
            )}
          >
            <Sparkles className="size-4" aria-hidden />
            {t('sound.modeAnimated')}
          </button>
          <button
            type="button"
            aria-pressed={outputType === 'static'}
            onClick={() => {
              void hapticSelection();
              setOutputType('static');
            }}
            className={cx(
              'flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] border px-3 text-[13px] font-semibold transition-colors touch-manipulation',
              outputType === 'static'
                ? 'border-ink bg-accent text-on-accent'
                : 'border-line bg-surface text-ink-soft',
            )}
          >
            <ImageIcon className="size-4" aria-hidden />
            {t('sound.modeStatic')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
