import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@/i18n';
import { LivePreview } from '../components/LivePreview';
import { TimelineTrimmer } from '../components/TimelineTrimmer';
import { generateTimelineThumbnails } from '../hooks/useMediaSource';
import { useCreatorStore } from '../state/creatorStore';

export function TrimStep() {
  const { t } = useTranslation();
  const source = useCreatorStore((s) => s.source);
  const cutoutDataUrl = useCreatorStore((s) => s.cutoutDataUrl);
  const outputType = useCreatorStore((s) => s.outputType);
  const transform = useCreatorStore((s) => s.transform);
  const trim = useCreatorStore((s) => s.trim);
  const staticFrameSec = useCreatorStore((s) => s.staticFrameSec);
  const shapeMask = useCreatorStore((s) => s.shapeMask);
  const whiteOutline = useCreatorStore((s) => s.whiteOutline);
  const overlays = useCreatorStore((s) => s.overlays);
  const strokes = useCreatorStore((s) => s.strokes);
  const audio = useCreatorStore((s) => s.audio);
  const muted = useCreatorStore((s) => s.muted);
  const setTrim = useCreatorStore((s) => s.setTrim);
  const setStaticFrameSec = useCreatorStore((s) => s.setStaticFrameSec);
  const setMuted = useCreatorStore((s) => s.setMuted);

  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [playheadSec, setPlayheadSec] = useState(trim.startSec);
  const [seekTarget, setSeekTarget] = useState<number | null>(null);

  const externalAudioUrl = useMemo(() => {
    if (audio.mode === 'file' && audio.file) {
      return URL.createObjectURL(audio.file);
    }
    return null;
  }, [audio.mode, audio.file]);

  useEffect(() => {
    return () => {
      if (externalAudioUrl) URL.revokeObjectURL(externalAudioUrl);
    };
  }, [externalAudioUrl]);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    void generateTimelineThumbnails(source, 8).then((thumbs) => {
      if (!cancelled) setThumbnails(thumbs);
    });
    return () => {
      cancelled = true;
    };
  }, [source]);

  if (!source) return null;

  const effectiveDuration = Math.max(source.durationSec, audio.durationSec, 0.3);
  const hasSound = audio.mode !== 'none' && audio.file !== null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 text-center">
        <h2 className="text-[17px] font-bold text-ink">{t('creator.trim.title')}</h2>
        <p className="text-[12px] text-ink-muted">{t('creator.trim.subtitle')}</p>
      </div>

      <LivePreview
        source={source}
        cutoutDataUrl={cutoutDataUrl}
        outputType={outputType}
        transform={transform}
        trim={trim}
        staticFrameSec={staticFrameSec}
        shapeMask={shapeMask}
        whiteOutline={whiteOutline}
        overlays={overlays}
        strokes={strokes}
        hasSound={hasSound}
        externalAudioUrl={externalAudioUrl}
        muted={muted}
        onToggleMute={() => setMuted(!muted)}
        onTimeUpdate={setPlayheadSec}
        seekToSec={seekTarget}
      />

      <TimelineTrimmer
        durationSec={effectiveDuration}
        range={trim}
        currentTimeSec={playheadSec}
        thumbnails={thumbnails}
        waveformPeaks={audio.peaks}
        staticMode={outputType === 'static'}
        staticFrameSec={staticFrameSec}
        onChangeRange={(next) => {
          setTrim(next);
          setPlayheadSec(next.startSec);
        }}
        onChangeStaticFrame={(sec) => {
          setStaticFrameSec(sec);
          setSeekTarget(sec);
        }}
        onSeekPreview={(sec) => setSeekTarget(sec)}
      />
    </div>
  );
}
