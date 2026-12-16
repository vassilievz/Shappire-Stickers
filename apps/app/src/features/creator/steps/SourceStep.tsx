import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera as CameraIcon, Film, Image as ImageIcon, Music, Sparkles } from 'lucide-react';
import { Camera } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { extractWaveformPeaks } from '@/services/audio/opusEncoder';
import { hapticImpact } from '@/services/native/haptics';
import { friendlyMessage } from '@/shared/errors';
import { createId } from '@/shared/utils/id';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';
import { inspectMediaFile } from '../hooks/useMediaSource';
import { useCreatorStore } from '../state/creatorStore';

export function SourceStep() {
  const { t } = useTranslation();
  const soundModeRequested = useCreatorStore((s) => s.soundModeRequested);
  const setSource = useCreatorStore((s) => s.setSource);
  const setAudio = useCreatorStore((s) => s.setAudio);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const gifInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    try {
      const inspected = await inspectMediaFile(file);
      void hapticImpact('light');
      setSource(inspected);
      if (inspected.kind === 'video' && inspected.file) {
        const wave = await extractWaveformPeaks(inspected.file, 84);
        if (wave.hasAudio) {
          setAudio({
            mode: 'video',
            file: inspected.file,
            fileName: inspected.fileName,
            durationSec: wave.durationSec || inspected.durationSec,
            peaks: wave.peaks,
          });
        } else {
          setAudio({ mode: 'none', file: null, fileName: null, durationSec: 0, peaks: [] });
        }
      }
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCamera = async () => {
    if (!Capacitor.isNativePlatform()) {
      imageInputRef.current?.click();
      return;
    }
    setLoading(true);
    try {
      const photo = await Camera.takePhoto({ editable: 'no' });
      const webPath = photo.webPath;
      if (!webPath) return;
      const resp = await fetch(webPath);
      const blob = await resp.blob();
      const file = new File([blob], `${createId('camera')}.jpg`, { type: blob.type || 'image/jpeg' });
      await handleFile(file);
    } catch (error) {
      const msg = friendlyMessage(error);
      if (!/cancel/i.test(msg)) showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSeparateAudio = async (file: File | undefined) => {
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
      showToast(t('creator.sound.audioReady', { name: file.name }), 'success');
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setLoading(false);
    }
  };

  const triggerCard = (id: 'video' | 'photo' | 'gif' | 'camera') => {
    if (id === 'video') videoInputRef.current?.click();
    else if (id === 'photo') imageInputRef.current?.click();
    else if (id === 'gif') gifInputRef.current?.click();
    else void handleCamera();
  };

  const cards = [
    {
      id: 'video' as const,
      icon: Film,
      title: t('creator.source.video'),
      desc: soundModeRequested ? t('creator.source.videoSoundDesc') : t('creator.source.videoDesc'),
      highlight: soundModeRequested,
    },
    {
      id: 'photo' as const,
      icon: ImageIcon,
      title: t('creator.source.photo'),
      desc: t('creator.source.photoDesc'),
      highlight: !soundModeRequested,
    },
    {
      id: 'gif' as const,
      icon: Sparkles,
      title: t('creator.source.gif'),
      desc: t('creator.source.gifDesc'),
      highlight: false,
    },
    {
      id: 'camera' as const,
      icon: CameraIcon,
      title: t('creator.source.camera'),
      desc: t('creator.source.cameraDesc'),
      highlight: false,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFile(f);
        }}
      />
      <input
        ref={gifInputRef}
        type="file"
        accept="image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFile(f);
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFile(f);
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleSeparateAudio(f);
        }}
      />

      <div className="flex flex-col gap-1">
        <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">
          {soundModeRequested ? t('creator.source.titleSound') : t('creator.source.title')}
        </h2>
        <p className="text-[13px] leading-relaxed text-ink-muted">
          {soundModeRequested ? t('creator.source.subtitleSound') : t('creator.source.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.id}
              type="button"
              disabled={loading}
              whileTap={{ scale: 0.97 }}
              onClick={() => triggerCard(card.id)}
              className={
                card.highlight
                  ? 'flex min-h-[126px] flex-col items-start justify-between rounded-[22px] border border-ink bg-surface-2 p-4 text-left transition-colors touch-manipulation'
                  : 'flex min-h-[126px] flex-col items-start justify-between rounded-[22px] border border-line bg-surface p-4 text-left transition-colors hover:bg-surface-2/70 touch-manipulation'
              }
            >
              <span
                className={
                  card.highlight
                    ? 'flex size-11 items-center justify-center rounded-[14px] bg-accent text-on-accent'
                    : 'flex size-11 items-center justify-center rounded-[14px] bg-surface-2 text-ink'
                }
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="mt-3">
                <p className="text-[15px] font-bold text-ink">{card.title}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink-muted">{card.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {soundModeRequested ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => audioInputRef.current?.click()}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-[18px] border border-dashed border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-2 touch-manipulation"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
            <Music className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-ink">
              {t('creator.source.separateAudio')}
            </span>
            <span className="block text-[11.5px] text-ink-muted">
              {t('creator.source.separateAudioDesc')}
            </span>
          </span>
        </button>
      ) : null}

      {loading ? (
        <p className="text-center text-[12.5px] font-medium text-ink-muted">
          {t('common.loading')}
        </p>
      ) : null}
    </div>
  );
}
