import { useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Redo2, Undo2 } from 'lucide-react';
import { inferPackKind } from '@/domain/stickerPack';
import { hapticSelection } from '@/services/native/haptics';
import { Button } from '@/shared/components/primitives';
import { useLibraryStore } from '@/state/libraryStore';
import { useTranslation } from '@/i18n';
import { ToolDock } from './components/ToolDock';
import { useCreatorStore, type CreatorStep } from './state/creatorStore';
import { EditStep } from './steps/EditStep';
import { FinishStep } from './steps/FinishStep';
import { FrameStep } from './steps/FrameStep';
import { SoundStep } from './steps/SoundStep';
import { SourceStep } from './steps/SourceStep';
import { TrimStep } from './steps/TrimStep';

export interface CreatorPageProps {
  defaultSoundMode?: boolean;
}

export function CreatorPage({ defaultSoundMode = false }: CreatorPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const packIdParam = searchParams.get('packId');
  const modeParam = searchParams.get('mode');
  const soundMode = defaultSoundMode || modeParam === 'sound';

  const packs = useLibraryStore((s) => s.packs);
  const targetPack = useMemo(
    () => (packIdParam ? packs.find((p) => p.id === packIdParam) ?? null : null),
    [packs, packIdParam],
  );

  const step = useCreatorStore((s) => s.step);
  const source = useCreatorStore((s) => s.source);
  const audio = useCreatorStore((s) => s.audio);
  const pastCount = useCreatorStore((s) => s.past.length);
  const futureCount = useCreatorStore((s) => s.future.length);
  const initSession = useCreatorStore((s) => s.initSession);
  const setStep = useCreatorStore((s) => s.setStep);
  const undo = useCreatorStore((s) => s.undo);
  const redo = useCreatorStore((s) => s.redo);

  useEffect(() => {
    const resolvedSound = soundMode || (targetPack ? inferPackKind(targetPack) === 'sound' : false);
    initSession({
      packId: packIdParam,
      soundMode: resolvedSound,
      lockedOutputType: targetPack?.stickerType ?? null,
    });
  }, [initSession, packIdParam, soundMode, targetPack]);

  const availableSteps = useMemo<CreatorStep[]>(() => {
    if (!source) return ['source'];
    const list: CreatorStep[] = ['frame'];
    if (source.kind === 'video' || source.kind === 'gif') {
      list.push('trim');
    }
    list.push('edit');
    const showSoundStep =
      soundMode ||
      source.kind === 'video' ||
      audio.mode !== 'none' ||
      (targetPack ? inferPackKind(targetPack) === 'sound' : false);
    if (showSoundStep) {
      list.push('sound');
    }
    list.push('finish');
    return list;
  }, [source, soundMode, audio.mode, targetPack]);

  const activeIdx = availableSteps.indexOf(step);
  const nextStep = activeIdx >= 0 && activeIdx < availableSteps.length - 1 ? availableSteps[activeIdx + 1] : null;
  const prevStep = activeIdx > 0 ? availableSteps[activeIdx - 1] : null;

  const handleBack = () => {
    if (prevStep) {
      void hapticSelection();
      setStep(prevStep);
      return;
    }
    if (source) {
      setStep('source');
      return;
    }
    void navigate(-1);
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-app text-ink">
      {/* Header fixo com Voltar, Undo/Redo e Avançar */}
      <header className="sticky top-0 z-30 border-b border-line bg-app/95 backdrop-blur-lg safe-top">
        <div className="mx-auto flex w-full max-w-[768px] items-center justify-between gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={handleBack}
            aria-label={t('common.back')}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink transition-colors hover:bg-surface-3 active:scale-95 touch-manipulation"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>

          <div className="flex items-center gap-1.5">
            {source ? (
              <>
                <button
                  type="button"
                  disabled={pastCount === 0}
                  onClick={() => {
                    void hapticSelection();
                    undo();
                  }}
                  aria-label={t('creator.undo')}
                  className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink disabled:opacity-35 active:scale-95 touch-manipulation"
                >
                  <Undo2 className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={futureCount === 0}
                  onClick={() => {
                    void hapticSelection();
                    redo();
                  }}
                  aria-label={t('creator.redo')}
                  className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-ink disabled:opacity-35 active:scale-95 touch-manipulation"
                >
                  <Redo2 className="size-4" aria-hidden />
                </button>
              </>
            ) : (
              <h1 className="text-[15px] font-bold text-ink">{t('creator.title')}</h1>
            )}
          </div>

          {nextStep ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void hapticSelection();
                setStep(nextStep);
              }}
              icon={<ArrowRight className="size-4" aria-hidden />}
            >
              {t('creator.next')}
            </Button>
          ) : (
            <span className="w-11 shrink-0" aria-hidden />
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[768px] flex-1 flex-col px-4 pb-[calc(86px+env(safe-area-inset-bottom,0px))] pt-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="flex flex-1 flex-col"
          >
            {step === 'source' ? <SourceStep /> : null}
            {step === 'frame' ? <FrameStep /> : null}
            {step === 'trim' ? <TrimStep /> : null}
            {step === 'edit' ? <EditStep /> : null}
            {step === 'sound' ? <SoundStep /> : null}
            {step === 'finish' ? <FinishStep /> : null}
          </motion.div>
        </AnimatePresence>
      </main>

      {source ? (
        <ToolDock
          steps={availableSteps}
          activeStep={step}
          onSelectStep={setStep}
        />
      ) : null}
    </div>
  );
}
