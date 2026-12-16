import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Package,
  Pause,
  Play,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { validateEmojis } from '@/domain/validation/whatsappRules';
import { NewPackDialog } from '@/features/packs/NewPackDialog';
import { extractOpusFromMediaFile } from '@/services/audio/opusEncoder';
import {
  extractStickerFromVideo,
  type VideoStickerFit,
  type VideoStickerMode,
} from '@/services/imaging/videoToSticker';
import { addStickerToPack } from '@/services/packs/packService';
import { TextInput } from '@/shared/components/inputs';
import { Badge, Button, Card, SectionTitle } from '@/shared/components/primitives';
import { friendlyMessage } from '@/shared/errors';
import { cx } from '@/shared/utils/cx';
import { formatBytes } from '@/shared/utils/format';
import { useLibraryStore } from '@/state/libraryStore';
import { useSettingsStore } from '@/state/settingsStore';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';

const MAX_TRIM_SECONDS = WHATSAPP_LIMITS.STICKER_SOUND_MAX_DURATION_MS / 1000;
const MIN_TRIM_SECONDS = 0.3;

function formatSec(value: number): string {
  return `${value.toFixed(1)}s`;
}

export function SoundStickerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialPackId = searchParams.get('packId');

  const packs = useLibraryStore((state) => state.packs);
  const refresh = useLibraryStore((state) => state.refresh);
  const defaultPackId = useSettingsStore((state) => state.settings.defaultPackId);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [staticTimeSec, setStaticTimeSec] = useState(0);
  const [playing, setPlaying] = useState(false);

  const [mode, setMode] = useState<VideoStickerMode>('animated');
  const [fit, setFit] = useState<VideoStickerFit>('cover');
  const [emojis, setEmojis] = useState('🔊');
  const [selectedPackId, setSelectedPackId] = useState<string | null>(initialPackId);
  const [createPackOpen, setCreatePackOpen] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const compatiblePacks = useMemo(
    () =>
      packs.filter((pack) => {
        if (pack.stickers.length >= WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK) return false;
        if (pack.stickers.length === 0) return true;
        return mode === 'animated' ? pack.stickerType === 'animated' : pack.stickerType === 'static';
      }),
    [packs, mode],
  );

  const effectivePackId = useMemo(() => {
    if (selectedPackId && compatiblePacks.some((p) => p.id === selectedPackId)) {
      return selectedPackId;
    }
    if (defaultPackId && compatiblePacks.some((p) => p.id === defaultPackId)) {
      return defaultPackId;
    }
    return compatiblePacks[0]?.id ?? null;
  }, [selectedPackId, defaultPackId, compatiblePacks]);

  const handleSelectFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast(t('sound.invalidVideoType'), 'warning');
      return;
    }
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setVideoDuration(0);
    setStartSec(0);
    setEndSec(5);
    setStaticTimeSec(0);
    setPlaying(false);
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const duration = video.duration;
    const initialEnd = Math.min(duration, MAX_TRIM_SECONDS);
    setVideoDuration(duration);
    setStartSec(0);
    setEndSec(Number(initialEnd.toFixed(2)));
    setStaticTimeSec(0);
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !playing) return;
    if (video.currentTime >= endSec) {
      video.currentTime = startSec;
      void video.play().catch(() => setPlaying(false));
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
      setPlaying(false);
      return;
    }
    if (video.currentTime < startSec || video.currentTime >= endSec) {
      video.currentTime = startSec;
    }
    video.muted = false;
    void video
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  const handleStartChange = (nextStart: number) => {
    const clampedStart = Math.max(0, Math.min(nextStart, Math.max(0, videoDuration - MIN_TRIM_SECONDS)));
    let nextEnd = endSec;
    if (nextEnd - clampedStart < MIN_TRIM_SECONDS) {
      nextEnd = Math.min(videoDuration, clampedStart + MIN_TRIM_SECONDS);
    } else if (nextEnd - clampedStart > MAX_TRIM_SECONDS) {
      nextEnd = Math.min(videoDuration, clampedStart + MAX_TRIM_SECONDS);
    }
    setStartSec(Number(clampedStart.toFixed(2)));
    setEndSec(Number(nextEnd.toFixed(2)));
    if (staticTimeSec < clampedStart || staticTimeSec > nextEnd) {
      setStaticTimeSec(Number(clampedStart.toFixed(2)));
    }
    if (videoRef.current) {
      videoRef.current.currentTime = clampedStart;
    }
  };

  const handleEndChange = (nextEndRaw: number) => {
    const clampedEnd = Math.max(MIN_TRIM_SECONDS, Math.min(nextEndRaw, videoDuration));
    let nextStart = startSec;
    if (clampedEnd - nextStart < MIN_TRIM_SECONDS) {
      nextStart = Math.max(0, clampedEnd - MIN_TRIM_SECONDS);
    } else if (clampedEnd - nextStart > MAX_TRIM_SECONDS) {
      nextStart = Math.max(0, clampedEnd - MAX_TRIM_SECONDS);
    }
    setStartSec(Number(nextStart.toFixed(2)));
    setEndSec(Number(clampedEnd.toFixed(2)));
    if (staticTimeSec < nextStart || staticTimeSec > clampedEnd) {
      setStaticTimeSec(Number(nextStart.toFixed(2)));
    }
    if (videoRef.current) {
      videoRef.current.currentTime = clampedEnd;
    }
  };

  const handleStaticFrameChange = (time: number) => {
    const clamped = Math.max(startSec, Math.min(time, endSec));
    setStaticTimeSec(Number(clamped.toFixed(2)));
    if (videoRef.current) {
      videoRef.current.pause();
      setPlaying(false);
      videoRef.current.currentTime = clamped;
    }
  };

  const clipDuration = Math.max(0, endSec - startSec);

  const handleCreate = async () => {
    if (!videoFile || !videoRef.current) {
      showToast(t('sound.pickVideoFirst'), 'warning');
      return;
    }
    if (!effectivePackId) {
      setCreatePackOpen(true);
      return;
    }

    const emojiList = emojis.trim().split(/\s+/).filter(Boolean);
    const emojiError = validateEmojis(emojiList)[0];
    if (emojiError) {
      showToast(
        t('packDetail.emojisValidationError', { max: WHATSAPP_LIMITS.MAX_EMOJIS_PER_STICKER }),
        'error',
      );
      return;
    }

    setProcessing(true);
    setPlaying(false);
    videoRef.current.pause();

    try {
      setStatusMessage(t('sound.statusExtractingAudio'));
      const opusAudio = await extractOpusFromMediaFile(videoFile, {
        startSec,
        endSec,
      });

      setStatusMessage(t('sound.statusEncodingSticker'));
      const extracted = await extractStickerFromVideo(videoRef.current, {
        mode,
        startSec,
        endSec,
        staticTimeSec,
        fit,
      });

      setStatusMessage(t('sound.statusSaving'));
      await addStickerToPack({
        packId: effectivePackId,
        artwork: extracted.artwork,
        emojis: emojiList,
        isAnimated: extracted.isAnimated,
        durationMs: extracted.durationMs,
        sound: {
          base64: opusAudio.base64,
          durationMs: opusAudio.durationMs,
          extension: '.opus',
        },
      });

      await refresh();
      showToast(
        t('sound.createdToast', {
          stickerSize: formatBytes(extracted.artwork.sizeBytes),
          soundSize: formatBytes(opusAudio.sizeBytes),
        }),
        'success',
      );
      void navigate(`/pacotes/${effectivePackId}`);
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setProcessing(false);
      setStatusMessage(null);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleSelectFile}
      />

      <NewPackDialog
        open={createPackOpen}
        onClose={() => setCreatePackOpen(false)}
        onCreated={(pack) => {
          setSelectedPackId(pack.id);
        }}
      />

      <header className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-accent text-on-accent">
            <Volume2 className="size-4" aria-hidden />
          </span>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-ink">
            {t('sound.title')}
          </h1>
          <Badge tone="focus">Opus</Badge>
        </div>
        <p className="text-[13px] leading-relaxed text-ink-muted">
          {t('sound.subtitle')}
        </p>
      </header>

      {!videoUrl ? (
        <Card className="flex flex-col items-center gap-4 px-5 py-8 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-surface-2 text-ink">
            <Film className="size-7" aria-hidden />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-[16px] font-semibold text-ink">{t('sound.emptyTitle')}</h2>
            <p className="max-w-[36ch] text-[13px] leading-relaxed text-ink-muted">
              {t('sound.emptyDesc')}
            </p>
          </div>
          <Button
            variant="primary"
            size="lg"
            onClick={() => fileInputRef.current?.click()}
            icon={<Upload className="size-4" aria-hidden />}
          >
            {t('sound.pickVideo')}
          </Button>
          <p className="text-[11px] text-ink-muted">{t('sound.requirementsHint')}</p>
        </Card>
      ) : (
        <>
          <Card className="flex flex-col gap-4 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {videoFile?.name}
                </p>
                <p className="text-[11px] tabular-nums text-ink-muted">
                  {formatSec(clipDuration)} / {MAX_TRIM_SECONDS}s ·{' '}
                  {videoFile ? formatBytes(videoFile.size) : ''}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={processing}
                onClick={() => fileInputRef.current?.click()}
              >
                {t('sound.changeVideo')}
              </Button>
            </div>

            <div className="mx-auto w-full max-w-[260px]">
              <div className="checkerboard relative aspect-square w-full overflow-hidden rounded-[20px] border border-line bg-surface-2">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  playsInline
                  preload="auto"
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setPlaying(false)}
                  onClick={togglePlay}
                  className={cx(
                    'size-full cursor-pointer',
                    fit === 'cover' ? 'object-cover' : 'object-contain',
                  )}
                />
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? t('sound.pausePreview') : t('sound.playPreview')}
                  className="absolute bottom-2.5 right-2.5 flex size-10 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs transition-transform active:scale-95"
                >
                  {playing ? (
                    <Pause className="size-4" aria-hidden />
                  ) : (
                    <Play className="size-4 translate-x-[1px]" aria-hidden />
                  )}
                </button>
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                  <Volume2 className="size-3" aria-hidden />
                  {formatSec(clipDuration)}
                </span>
              </div>
            </div>

            {videoDuration > 0 ? (
              <div className="flex flex-col gap-3 rounded-[16px] border border-line bg-surface-2/50 p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-ink">{t('sound.trimLabel')}</span>
                  <span className="tabular-nums text-ink-muted">
                    {formatSec(startSec)} – {formatSec(endSec)}
                  </span>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-ink-muted">
                    {t('sound.startLabel')}: {formatSec(startSec)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, videoDuration - MIN_TRIM_SECONDS)}
                    step={0.1}
                    value={startSec}
                    disabled={processing}
                    onChange={(e) => handleStartChange(Number(e.target.value))}
                    className="w-full accent-accent"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-ink-muted">
                    {t('sound.endLabel')}: {formatSec(endSec)}
                  </span>
                  <input
                    type="range"
                    min={MIN_TRIM_SECONDS}
                    max={videoDuration}
                    step={0.1}
                    value={endSec}
                    disabled={processing}
                    onChange={(e) => handleEndChange(Number(e.target.value))}
                    className="w-full accent-accent"
                  />
                </label>

                {mode === 'static' ? (
                  <label className="flex flex-col gap-1 border-t border-line/60 pt-2">
                    <span className="text-[11px] text-ink-muted">
                      {t('sound.frameLabel')}: {formatSec(staticTimeSec)}
                    </span>
                    <input
                      type="range"
                      min={startSec}
                      max={endSec}
                      step={0.1}
                      value={staticTimeSec}
                      disabled={processing}
                      onChange={(e) => handleStaticFrameChange(Number(e.target.value))}
                      className="w-full accent-accent"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => setMode('animated')}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-[14px] border px-3 py-2.5 text-[12.5px] font-semibold transition-colors',
                  mode === 'animated'
                    ? 'border-ink bg-surface-2 text-ink'
                    : 'border-line bg-surface text-ink-muted',
                )}
              >
                <Sparkles className="size-4" aria-hidden />
                {t('sound.modeAnimated')}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => setMode('static')}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-[14px] border px-3 py-2.5 text-[12.5px] font-semibold transition-colors',
                  mode === 'static'
                    ? 'border-ink bg-surface-2 text-ink'
                    : 'border-line bg-surface text-ink-muted',
                )}
              >
                <ImageIcon className="size-4" aria-hidden />
                {t('sound.modeStatic')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={processing}
                onClick={() => setFit('cover')}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-[14px] border px-3 py-2 text-[12px] font-medium transition-colors',
                  fit === 'cover'
                    ? 'border-ink bg-surface-2 text-ink'
                    : 'border-line bg-surface text-ink-muted',
                )}
              >
                <Maximize2 className="size-3.5" aria-hidden />
                {t('sound.fitCover')}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => setFit('contain')}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-[14px] border px-3 py-2 text-[12px] font-medium transition-colors',
                  fit === 'contain'
                    ? 'border-ink bg-surface-2 text-ink'
                    : 'border-line bg-surface text-ink-muted',
                )}
              >
                <Minimize2 className="size-3.5" aria-hidden />
                {t('sound.fitContain')}
              </button>
            </div>
          </Card>

          <Card className="flex flex-col gap-4 p-4">
            <TextInput
              label={t('editor.export.emojisLabel')}
              value={emojis}
              onChange={(event) => setEmojis(event.target.value)}
              placeholder="🔊 😂 🔥"
              disabled={processing}
            />

            <div className="flex flex-col gap-2.5">
              <SectionTitle
                title={t('sound.packLabel')}
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={processing}
                    onClick={() => setCreatePackOpen(true)}
                    icon={<FolderPlus className="size-3.5" aria-hidden />}
                  >
                    {t('newPack.submit')}
                  </Button>
                }
              />

              {compatiblePacks.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-line bg-surface-2/40 px-4 py-5 text-center">
                  <Package className="size-5 text-ink-muted" aria-hidden />
                  <p className="text-[12.5px] text-ink-muted">
                    {mode === 'animated'
                      ? t('sound.noCompatibleAnimatedPack')
                      : t('sound.noCompatibleStaticPack')}
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {compatiblePacks.map((pack) => {
                    const active = pack.id === effectivePackId;
                    return (
                      <li key={pack.id}>
                        <button
                          type="button"
                          disabled={processing}
                          aria-pressed={active}
                          onClick={() => setSelectedPackId(pack.id)}
                          className={cx(
                            'flex w-full items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-colors',
                            active
                              ? 'border-ink bg-surface-2'
                              : 'border-line bg-surface hover:bg-surface-2/70',
                          )}
                        >
                          <span
                            className={cx(
                              'flex size-5 shrink-0 items-center justify-center rounded-full border',
                              active
                                ? 'border-accent bg-accent text-on-accent'
                                : 'border-line bg-surface-2',
                            )}
                          >
                            {active ? <Check className="size-3" aria-hidden /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-ink">
                              {pack.name}
                            </span>
                            <span className="block text-[11px] text-ink-muted">
                              {pack.stickers.length}/{WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK} ·{' '}
                              {pack.stickers.length === 0
                                ? t('sound.packEmptyAnyType')
                                : pack.stickerType === 'animated'
                                  ? t('sound.modeAnimated')
                                  : t('sound.modeStatic')}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled={processing || videoDuration <= 0}
              onClick={() => void handleCreate()}
              icon={<Volume2 className="size-4" aria-hidden />}
            >
              {processing
                ? (statusMessage ?? t('sound.statusProcessing'))
                : effectivePackId
                  ? t('sound.createButton')
                  : t('sound.createPackFirstButton')}
            </Button>
          </Card>
        </>
      )}
    </div>
  );
}
