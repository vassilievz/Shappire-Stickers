import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, FolderPlus, Package, Send } from 'lucide-react';
import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import {
  checkStickerCompatibility,
  type PackKind,
} from '@/domain/stickerPack';
import { validateEmojis } from '@/domain/validation/whatsappRules';
import { CreatePackSheet } from '@/features/packs/create/CreatePackSheet';
import { PackKindBadge } from '@/features/packs/create/PackKindBadge';
import { addStickerToPack } from '@/services/packs/packService';
import { hapticNotification, hapticSelection } from '@/services/native/haptics';
import { Button, Card, SectionTitle } from '@/shared/components/primitives';
import { friendlyMessage } from '@/shared/errors';
import { cx } from '@/shared/utils/cx';
import { formatBytes } from '@/shared/utils/format';
import { useLibraryStore } from '@/state/libraryStore';
import { useSettingsStore } from '@/state/settingsStore';
import { showToast } from '@/state/toastStore';
import { useTranslation } from '@/i18n';
import { EmojiPicker } from '../components/EmojiPicker';
import { LivePreview } from '../components/LivePreview';
import { exportAnimatedSticker } from '../pipeline/exportAnimated';
import { exportStickerSound } from '../pipeline/exportSound';
import { exportStaticSticker } from '../pipeline/exportStatic';
import { useCreatorStore } from '../state/creatorStore';

export function FinishStep() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const packs = useLibraryStore((s) => s.packs);
  const refresh = useLibraryStore((s) => s.refresh);
  const defaultPackId = useSettingsStore((s) => s.settings.defaultPackId);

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
  const emojis = useCreatorStore((s) => s.emojis);
  const targetPackId = useCreatorStore((s) => s.targetPackId);
  const setMuted = useCreatorStore((s) => s.setMuted);
  const setEmojis = useCreatorStore((s) => s.setEmojis);
  const setTargetPackId = useCreatorStore((s) => s.setTargetPackId);

  const [createPackOpen, setCreatePackOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const hasSound = audio.mode !== 'none' && audio.file !== null;
  const isAnimated = outputType === 'animated' && source?.kind !== 'image';
  const desiredKind: PackKind = hasSound ? 'sound' : isAnimated ? 'animated' : 'static';

  const externalAudioUrl = useMemo(() => {
    if (audio.mode === 'file' && audio.file) return URL.createObjectURL(audio.file);
    return null;
  }, [audio.mode, audio.file]);

  useEffect(() => {
    return () => {
      if (externalAudioUrl) URL.revokeObjectURL(externalAudioUrl);
    };
  }, [externalAudioUrl]);

  const compatiblePacks = useMemo(
    () =>
      packs.filter(
        (pack) =>
          checkStickerCompatibility(pack, { isAnimated, hasSound }).compatible,
      ),
    [packs, isAnimated, hasSound],
  );

  const effectivePackId = useMemo(() => {
    if (targetPackId && compatiblePacks.some((p) => p.id === targetPackId)) {
      return targetPackId;
    }
    if (defaultPackId && compatiblePacks.some((p) => p.id === defaultPackId)) {
      return defaultPackId;
    }
    return compatiblePacks[0]?.id ?? null;
  }, [targetPackId, defaultPackId, compatiblePacks]);

  if (!source) return null;

  const handleFinish = async () => {
    if (!effectivePackId) {
      setCreatePackOpen(true);
      return;
    }
    const emojiError = validateEmojis(emojis)[0];
    if (emojiError) {
      showToast(
        t('packDetail.emojisValidationError', { max: WHATSAPP_LIMITS.MAX_EMOJIS_PER_STICKER }),
        'error',
      );
      return;
    }

    setExporting(true);
    setProgress(0.08);
    try {
      let soundPayload: { base64: string; durationMs: number; extension: '.opus' } | undefined;
      let soundBytes = 0;

      if (hasSound && audio.file) {
        setStatusLabel(t('sound.statusExtractingAudio'));
        const opus = await exportStickerSound({
          file: audio.file,
          startSec: trim.startSec,
          endSec: trim.endSec,
        });
        soundPayload = {
          base64: opus.base64,
          durationMs: opus.durationMs,
          extension: '.opus',
        };
        soundBytes = opus.sizeBytes;
        setProgress(0.38);
      }

      setStatusLabel(t('sound.statusEncodingSticker'));
      const renderOpts = {
        transform,
        shapeMask,
        whiteOutline,
        overlays,
        strokes,
      };

      let artwork;
      let durationMs: number | undefined;

      if (isAnimated && (source.kind === 'video' || source.kind === 'gif')) {
        const res = await exportAnimatedSticker({
          sourceUrl: source.url,
          sourceKind: source.kind,
          sourceFile: source.file,
          startSec: trim.startSec,
          endSec: trim.endSec,
          render: renderOpts,
          onProgress: (r) => setProgress(0.38 + r * 0.5),
        });
        artwork = res.artwork;
        durationMs = res.durationMs;
      } else {
        artwork = await exportStaticSticker({
          sourceUrl: source.url,
          sourceKind: source.kind,
          cutoutDataUrl,
          staticFrameSec,
          render: renderOpts,
          onProgress: (r) => setProgress(0.38 + r * 0.5),
        });
      }

      setStatusLabel(t('sound.statusSaving'));
      setProgress(0.92);
      await addStickerToPack({
        packId: effectivePackId,
        artwork,
        emojis,
        isAnimated,
        durationMs,
        hasDrawing: strokes.length > 0,
        ...(soundPayload ? { sound: soundPayload } : {}),
      });

      setProgress(1);
      await refresh();
      void hapticNotification('success');
      showToast(
        soundPayload
          ? t('sound.createdToast', {
              stickerSize: formatBytes(artwork.sizeBytes),
              soundSize: formatBytes(soundBytes),
            })
          : t('creator.finish.savedToast', { size: formatBytes(artwork.sizeBytes) }),
        'success',
      );
      void navigate(`/pacotes/${effectivePackId}`);
    } catch (error) {
      showToast(friendlyMessage(error), 'error');
    } finally {
      setExporting(false);
      setStatusLabel(null);
      setProgress(0);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <CreatePackSheet
        open={createPackOpen}
        onClose={() => setCreatePackOpen(false)}
        defaultKind={desiredKind}
        defaultStickerType={isAnimated ? 'animated' : 'static'}
        onCreated={(pack) => setTargetPackId(pack.id)}
      />

      <LivePreview
        source={source}
        cutoutDataUrl={cutoutDataUrl}
        outputType={isAnimated ? 'animated' : 'static'}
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
      />

      <Card className="p-4">
        <EmojiPicker
          selected={emojis}
          onChange={setEmojis}
          disabled={exporting}
        />
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle
          title={t('sound.packLabel')}
          action={
            <Button
              variant="secondary"
              size="sm"
              disabled={exporting}
              onClick={() => setCreatePackOpen(true)}
              icon={<FolderPlus className="size-3.5" aria-hidden />}
            >
              {t('newPack.submit')}
            </Button>
          }
        />

        {compatiblePacks.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 rounded-[16px] border border-dashed border-line bg-surface-2/40 px-4 py-5 text-center">
            <Package className="size-5 text-ink-muted" aria-hidden />
            <p className="text-[12.5px] leading-relaxed text-ink-muted">
              {hasSound
                ? t('creator.finish.noCompatibleSoundPack')
                : isAnimated
                  ? t('sound.noCompatibleAnimatedPack')
                  : t('sound.noCompatibleStaticPack')}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCreatePackOpen(true)}
              icon={<FolderPlus className="size-3.5" aria-hidden />}
            >
              {t('newPack.submit')}
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {compatiblePacks.map((pack) => {
              const active = pack.id === effectivePackId;
              return (
                <li key={pack.id}>
                  <button
                    type="button"
                    disabled={exporting}
                    aria-pressed={active}
                    onClick={() => {
                      void hapticSelection();
                      setTargetPackId(pack.id);
                    }}
                    className={cx(
                      'flex min-h-[56px] w-full items-center gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-colors touch-manipulation',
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
                      <span className="block truncate text-[13.5px] font-semibold text-ink">
                        {pack.name}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                        <span>
                          {pack.stickers.length}/{WHATSAPP_LIMITS.MAX_STICKERS_PER_PACK}
                        </span>
                        <PackKindBadge kind={pack.kind} stickerType={pack.stickerType} showSubtype />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {exporting ? (
          <div className="flex flex-col gap-1.5 pt-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${Math.max(8, Math.round(progress * 100))}%` }}
              />
            </div>
            <p className="text-center text-[11.5px] font-medium text-ink-muted">
              {statusLabel ?? t('sound.statusProcessing')} ({Math.round(progress * 100)}%)
            </p>
          </div>
        ) : null}

        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={exporting}
          onClick={() => void handleFinish()}
          icon={<Send className="size-4" aria-hidden />}
        >
          {exporting
            ? (statusLabel ?? t('sound.statusProcessing'))
            : effectivePackId
              ? t('creator.finish.saveButton')
              : t('sound.createPackFirstButton')}
        </Button>
      </Card>
    </div>
  );
}
