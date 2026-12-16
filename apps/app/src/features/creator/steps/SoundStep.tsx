import { useEffect, useMemo, useRef, useState } from 'react';
import { Film, Music, Pause, Play, Trash2, Volume2 } from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import {
  estimateOpusSizeBytes,
  extractWaveformPeaks,
} from '@/services/audio/opusEncoder';
import { hapticSelection } from '@/services/native/haptics';
import { Button, Card } from '@/shared/components/primitives';
import { friendlyMessage } from '@/shared/errors';
import { cx } from '@/shared/utils/cx';
import { formatBytes } from '@/shared/utils/format';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';
import { TimelineTrimmer } from '../components/TimelineTrimmer';
import { createInitialTrimRange } from '../hooks/useTrimRange';
import { useCreatorStore } from '../state/creatorStore';

export function SoundStep() {
  const { t } = useTranslation();
  const source = useCreatorStore((s) => s.source);
  const audio = useCreatorStore((s) => s.audio);
  const trim = useCreatorStore((s) => s.trim);
  const setAudio = useCreatorStore((s) => s.setAudio);
  const setTrim = useCreatorStore((s) => s.setTrim);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const audioUrl = useMemo(() => {
    if (audio.mode === 'none' || !audio.file) return null;
    return URL.createObjectURL(audio.file);
  }, [audio.mode, audio.file]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const effectiveDuration = Math.max(
    0,
    audio.mode !== 'none'
      ? Math.min(WHATSAPP_LIMITS.STICKER_SOUND_MAX_DURATION_MS / 1000, Math.max(0.3, trim.endSec - trim.startSec))
      : 0,
  );
  const estimatedBytes = audio.mode !== 'none' ? estimateOpusSizeBytes(effectiveDuration, 32) : 0;

  const handleUseVideoAudio = async () => {
    if (!source?.file || source.kind !== 'video') return;
    setLoading(true);
    try {
      const wave = await extractWaveformPeaks(source.file, 84);
      if (!wave.hasAudio) {
        showToast(t('errors.AUDIO_DECODE_FAILED'), 'error');
        return;
      }
      setAudio({
        mode: 'video',
        file: source.file,
        fileName: source.fileName,
        durationSec: wave.durationSec || source.durationSec,
        peaks: wave.peaks,
      });
      void hapticSelection();
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePickAudioFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLoading(true);
    try {
      const wave = await extractWaveformPeaks(file, 84);
      if (!wave.hasAudio) {
        showToast(t('errors.AUDIO_DECODE_FAILED'), 'error');
        return;
      }
      setAudio({
        mode: 'file',
        file,
        fileName: file.name,
        durationSec: wave.durationSec,
        peaks: wave.peaks,
      });
      if (source?.kind === 'image') {
        setTrim(createInitialTrimRange(wave.durationSec));
      }
      void hapticSelection();
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveSound = () => {
    playerRef.current?.pause();
    setPlaying(false);
    setAudio({ mode: 'none', file: null, fileName: null, durationSec: 0, peaks: [] });
    void hapticSelection();
  };

  const togglePlay = () => {
    const el = playerRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    el.currentTime = trim.startSec;
    void el
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(e) => void handlePickAudioFile(e)}
      />

      {audioUrl ? (
        <audio
          ref={playerRef}
          src={audioUrl}
          onTimeUpdate={() => {
            const el = playerRef.current;
            if (!el) return;
            setCurrentTime(el.currentTime);
            if (playing && trim.endSec > trim.startSec && el.currentTime >= trim.endSec) {
              el.pause();
              setPlaying(false);
            }
          }}
          onEnded={() => setPlaying(false)}
        />
      ) : null}

      <div className="flex flex-col gap-1 text-center">
        <h2 className="text-[17px] font-bold text-ink">{t('creator.sound.title')}</h2>
        <p className="text-[12px] text-ink-muted">{t('creator.sound.subtitle')}</p>
      </div>

      {/* Opções de fonte de som */}
      <div className="grid grid-cols-1 gap-2">
        {source?.kind === 'video' ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleUseVideoAudio()}
            className={cx(
              'flex min-h-[56px] items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-colors touch-manipulation',
              audio.mode === 'video'
                ? 'border-ink bg-surface-2'
                : 'border-line bg-surface hover:bg-surface-2/60',
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
              <Film className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-bold text-ink">
                {t('creator.sound.useVideoAudio')}
              </span>
              <span className="block truncate text-[11.5px] text-ink-muted">
                {source.fileName}
              </span>
            </span>
          </button>
        ) : null}

        <button
          type="button"
          disabled={loading}
          onClick={() => fileInputRef.current?.click()}
          className={cx(
            'flex min-h-[56px] items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-colors touch-manipulation',
            audio.mode === 'file'
              ? 'border-ink bg-surface-2'
              : 'border-line bg-surface hover:bg-surface-2/60',
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
            <Music className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-bold text-ink">
              {t('creator.sound.pickOtherAudio')}
            </span>
            <span className="block truncate text-[11.5px] text-ink-muted">
              {audio.mode === 'file' && audio.fileName
                ? audio.fileName
                : t('creator.sound.pickOtherAudioDesc')}
            </span>
          </span>
        </button>

        {audio.mode !== 'none' ? (
          <button
            type="button"
            disabled={loading}
            onClick={handleRemoveSound}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] border border-line bg-surface px-3.5 text-[12.5px] font-semibold text-ink-muted hover:text-ink touch-manipulation"
          >
            <Trash2 className="size-4" aria-hidden />
            {t('creator.sound.removeSound')}
          </button>
        ) : null}
      </div>

      {/* Resumo + player + timeline de áudio quando ativo */}
      {audio.mode !== 'none' && audio.file ? (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                <Volume2 className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{audio.fileName}</span>
              </p>
              <p className="mt-0.5 text-[11.5px] tabular-nums text-ink-muted">
                {effectiveDuration.toFixed(1)}s · Opus mono 32 kbps · ~{formatBytes(estimatedBytes)}
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={togglePlay}
              icon={
                playing ? (
                  <Pause className="size-3.5" aria-hidden />
                ) : (
                  <Play className="size-3.5" aria-hidden />
                )
              }
            >
              {playing ? t('packDetail.stopSound') : t('packDetail.playSound')}
            </Button>
          </div>

          {source?.kind === 'image' && audio.durationSec > 0 ? (
            <TimelineTrimmer
              durationSec={audio.durationSec}
              range={trim}
              currentTimeSec={currentTime}
              thumbnails={[]}
              waveformPeaks={audio.peaks}
              onChangeRange={setTrim}
            />
          ) : null}
        </Card>
      ) : null}

      <p className="rounded-[14px] border border-line bg-surface-2/60 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-muted">
        {t('sound.requirementsHint')}
      </p>
    </div>
  );
}
