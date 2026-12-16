import { motion } from 'motion/react';
import {
  CheckCircle2,
  Crop,
  Scissors,
  SlidersHorizontal,
  Upload,
  Volume2,
} from 'lucide-react';
import { hapticSelection } from '@/services/native/haptics';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import type { CreatorStep } from '../state/creatorStore';

export interface ToolDockProps {
  steps: readonly CreatorStep[];
  activeStep: CreatorStep;
  onSelectStep: (step: CreatorStep) => void;
  disabled?: boolean;
}

const STEP_META: Record<
  CreatorStep,
  {
    icon: typeof Upload;
    labelKey:
      | 'creator.steps.source'
      | 'creator.steps.frame'
      | 'creator.steps.trim'
      | 'creator.steps.edit'
      | 'creator.steps.sound'
      | 'creator.steps.finish';
  }
> = {
  source: { icon: Upload, labelKey: 'creator.steps.source' },
  frame: { icon: Crop, labelKey: 'creator.steps.frame' },
  trim: { icon: Scissors, labelKey: 'creator.steps.trim' },
  edit: { icon: SlidersHorizontal, labelKey: 'creator.steps.edit' },
  sound: { icon: Volume2, labelKey: 'creator.steps.sound' },
  finish: { icon: CheckCircle2, labelKey: 'creator.steps.finish' },
};

export function ToolDock({ steps, activeStep, onSelectStep, disabled = false }: ToolDockProps) {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t('creator.steps.navAria')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-app/95 backdrop-blur-lg safe-bottom"
    >
      <div className="mx-auto flex w-full max-w-[768px] items-center justify-around gap-1 px-2 py-2">
        {steps.map((step) => {
          const meta = STEP_META[step];
          const Icon = meta.icon;
          const active = step === activeStep;
          return (
            <button
              key={step}
              type="button"
              disabled={disabled}
              aria-current={active ? 'step' : undefined}
              onClick={() => {
                void hapticSelection();
                onSelectStep(step);
              }}
              className={cx(
                'relative flex min-h-[48px] min-w-[48px] flex-1 flex-col items-center justify-center gap-1 rounded-[14px] px-1.5 py-1 transition-colors active:scale-95 touch-manipulation',
                active ? 'text-ink' : 'text-ink-muted hover:text-ink',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="creator-dock-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-[14px] bg-surface-2"
                />
              ) : null}
              <Icon className="relative z-10 size-[18px]" aria-hidden strokeWidth={active ? 2.4 : 1.9} />
              <span className="relative z-10 max-w-full truncate text-[10.5px] font-semibold leading-none">
                {t(meta.labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
