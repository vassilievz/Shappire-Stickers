import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import { shapeClipClass } from './shapeClip';
import type { StageTransform } from '../hooks/useGestureTransform';
import type { TrimRange } from '../hooks/useTrimRange';
import type {
  CreatorMediaSource,
  CreatorOverlay,
  CreatorStroke,
  StickerShapeMask,
} from '../state/creatorStore';

export interface LivePreviewProps {
  source: CreatorMediaSource;
  cutoutDataUrl: string | null;
  outputType: 'static' | 'animated';
  transform: StageTransform;
  trim: TrimRange;
  staticFrameSec: number;
  shapeMask: StickerShapeMask;
  whiteOutline: boolean;
  overlays: readonly CreatorOverlay[];
  strokes: readonly CreatorStroke[];
  hasSound: boolean;
  externalAudioUrl?: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onTimeUpdate?: (timeSec: number) => void;
  seekToSec?: number | null;
}

export function LivePreview({
  source,
  cutoutDataUrl,
  outputType,
  transform,
  trim,
  staticFrameSec,
  shapeMask,
  whiteOutline,
  overlays,
  strokes,
  hasSound,
  externalAudioUrl,
  muted,
  onToggleMute,
  onTimeUpdate,
  seekToSec,
}: LivePreviewProps) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  const isVideo = source.kind === 'video' && !cutoutDataUrl;
  const playWithExternalAudio = Boolean(hasSound && externalAudioUrl);

  // Sincroniza seek externo (alças da timeline / seletor estático)
  useEffect(() => {
    if (seekToSec == null) return;
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, seekToSec);
    }
    if (audioRef.current) {
      audioRef.current.currentTime = Math.max(0, seekToSec);
    }
  }, [seekToSec]);

  useEffect(() => {
    if (outputType === 'static' && videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = staticFrameSec;
    }
  }, [outputType, staticFrameSec]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted || !hasSound || playWithExternalAudio;
    }
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted, hasSound, playWithExternalAudio]);

  const handleVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    onTimeUpdate?.(video.currentTime);
    if (playing && video.currentTime >= trim.endSec) {
      video.currentTime = trim.startSec;
      if (audioRef.current && playWithExternalAudio) {
        audioRef.current.currentTime = trim.startSec;
      }
      void video.play().catch(() => setPlaying(false));
    }
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || isVideo) return;
    onTimeUpdate?.(audio.currentTime);
    if (playing && trim.endSec > trim.startSec && audio.currentTime >= trim.endSec) {
      audio.currentTime = trim.startSec;
      void audio.play().catch(() => setPlaying(false));
    }
  };

  const togglePlayback = () => {
    const video = videoRef.current;
    const audio = audioRef.current;

    if (playing) {
      video?.pause();
      audio?.pause();
      setPlaying(false);
      return;
    }

    if (video && outputType === 'animated') {
      if (video.currentTime < trim.startSec || video.currentTime >= trim.endSec) {
        video.currentTime = trim.startSec;
      }
      video.muted = muted || !hasSound || playWithExternalAudio;
      void video.play().catch(() => undefined);
    }

    if (audio && playWithExternalAudio) {
      audio.currentTime = trim.startSec;
      audio.muted = muted;
      void audio.play().catch(() => undefined);
    } else if (video && outputType === 'static' && hasSound && !playWithExternalAudio) {
      // Static sticker from video with sound: plays audio while displaying frozen frame
      video.currentTime = trim.startSec;
      video.muted = muted;
      void video.play().catch(() => undefined);
    }

    setPlaying(true);
  };

  const canPlay = isVideo || playWithExternalAudio;
  const transformStyle = {
    transform: `translate3d(${transform.x * 100}%, ${transform.y * 100}%, 0) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
  };

  return (
    <div className="relative mx-auto w-full max-w-[280px] select-none">
      {playWithExternalAudio && externalAudioUrl ? (
        <audio
          ref={audioRef}
          src={externalAudioUrl}
          onTimeUpdate={handleAudioTimeUpdate}
          onEnded={() => setPlaying(false)}
        />
      ) : null}

      <div
        className={cx(
          'checkerboard relative aspect-square w-full overflow-hidden rounded-[22px] border border-line bg-surface-2',
          whiteOutline && 'ring-4 ring-inset ring-white',
        )}
      >
        <div
          className={cx(
            'absolute inset-0 overflow-hidden',
            shapeClipClass(shapeMask),
          )}
        >
          <div
            className="absolute inset-0 flex items-center justify-center will-change-transform"
            style={transformStyle}
          >
            {isVideo ? (
              <video
                ref={videoRef}
                src={source.url}
                playsInline
                preload="auto"
                onTimeUpdate={handleVideoTimeUpdate}
                onEnded={() => setPlaying(false)}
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

        {/* Desenhos livres */}
        {strokes.length > 0 ? (
          <svg
            viewBox="0 0 512 512"
            className="pointer-events-none absolute inset-0 size-full"
            aria-hidden
          >
            {strokes.map((stroke) => (
              <polyline
                key={stroke.id}
                fill="none"
                stroke={stroke.color}
                strokeWidth={stroke.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={stroke.points.map((p) => `${p.x * 512},${p.y * 512}`).join(' ')}
              />
            ))}
          </svg>
        ) : null}

        {/* Textos e emojis sobrepostos */}
        {overlays.map((item) => (
          <div
            key={item.id}
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 whitespace-pre text-center font-extrabold leading-tight"
            style={{
              transform: `translate(-50%, -50%) translate3d(${item.x * 280}px, ${item.y * 280}px, 0) scale(${item.scale}) rotate(${item.rotation}deg)`,
              color: item.color,
              fontFamily: item.fontFamily,
              fontSize: item.kind === 'emoji' ? '48px' : '24px',
              WebkitTextStroke:
                item.kind === 'text' && item.strokeColor !== 'transparent'
                  ? `2px ${item.strokeColor}`
                  : undefined,
            }}
          >
            {item.text}
          </div>
        ))}

        {/* Controles flutuantes >= 44px */}
        {canPlay ? (
          <button
            type="button"
            onClick={togglePlayback}
            aria-label={playing ? t('sound.pausePreview') : t('sound.playPreview')}
            className="absolute bottom-2.5 right-2.5 flex size-11 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-xs transition-transform active:scale-95 touch-manipulation"
          >
            {playing ? (
              <Pause className="size-4" aria-hidden />
            ) : (
              <Play className="size-4 translate-x-[1px]" aria-hidden />
            )}
          </button>
        ) : null}

        {hasSound ? (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t('creator.preview.unmute') : t('creator.preview.mute')}
            className="absolute bottom-2.5 left-2.5 flex size-11 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-xs transition-transform active:scale-95 touch-manipulation"
          >
            {muted ? (
              <VolumeX className="size-4" aria-hidden />
            ) : (
              <Volume2 className="size-4" aria-hidden />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}
