import { useEffect, useState } from 'react';
import { SplashScreen } from '@capacitor/splash-screen';
import { DotPattern } from '@/shared/components/motion';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';

export interface AppSplashScreenProps {
  /** true quando os dados locais já foram hidratados (configurações + biblioteca). */
  isReady: boolean;
}

/**
 * AppSplashScreen — sequência de boot e tela de carregamento do Shappire Stickers.
 *
 * Comportamento:
 * - Esconde o splash nativo assim que o WebView está pronto (transição visual contínua,
 *   ambas as telas compartilham o mesmo fundo #08090b, sem flash).
 * - Animação de carregamento 100% em código/CSS/SVG, sem imagens estáticas (zero PNG/GIF/HTTP).
 * - Emblema Shappire central com pulso suave e anel orbital de carregamento GPU-friendly.
 * - Wordmark com blur-fade e tracking amplo; linha de luz varre a barra inferior.
 * - Sem delay artificial: assim que `isReady` + janela estética mínima (~700ms para o
 *   reveal completo), faz fade-out de 320ms e libera o app.
 * - `prefers-reduced-motion`: respeita desativação de animações via motion-reduce e CSS global.
 */
export function AppSplashScreen({ isReady }: AppSplashScreenProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    // Esconde o splash nativo assim que o React monta (fundos idênticos = transição invisível).
    void SplashScreen.hide().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isReady) return undefined;
    // Janela estética mínima: garante que a animação inicial seja perceptível
    // sem impor espera quando a hidratação é rápida.
    const timer = window.setTimeout(() => setFadingOut(true), 700);
    return () => window.clearTimeout(timer);
  }, [isReady]);

  useEffect(() => {
    if (!fadingOut) return undefined;
    const timer = window.setTimeout(() => setVisible(false), 340);
    return () => window.clearTimeout(timer);
  }, [fadingOut]);

  if (!visible) return null;

  return (
    <aside
      aria-label={t('common.loadingApp')}
      className={cx(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center bg-app select-none',
        'transition-[opacity,transform] duration-[320ms] ease-out',
        fadingOut && 'pointer-events-none scale-[1.02] opacity-0',
      )}
    >
      <DotPattern className="opacity-[0.06]" />

      <div className="relative flex flex-col items-center gap-5">
        {/* Emblema vetorial monocromático */}
        <div className="relative flex size-20 items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="size-20 animate-spin motion-reduce:animate-none [animation-duration:2.6s]"
            aria-hidden
          >
            <circle
              cx="32"
              cy="32"
              r="27"
              className="stroke-line"
              strokeWidth="2"
              fill="none"
            />
            <circle
              cx="32"
              cy="32"
              r="27"
              className="stroke-ink"
              strokeWidth="2.2"
              strokeDasharray="42 128"
              strokeLinecap="round"
              fill="none"
            />
          </svg>

          <div
            aria-hidden
            className="absolute inset-0 flex items-center justify-center animate-[splash-pulse_2s_ease-in-out_infinite_alternate] motion-reduce:animate-none"
          >
            <svg
              viewBox="0 0 32 32"
              className="size-7 text-ink"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M9 7L23 7L28 14L16 27L4 14L9 7Z"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M4 14H28"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeOpacity="0.4"
              />
              <path
                d="M9 7L13 14L16 27L19 14L23 7"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeOpacity="0.4"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="animate-blur-fade flex flex-col items-center gap-1.5 text-center [animation-delay:120ms]">
          <h1 className="text-[17px] font-bold tracking-[-0.02em] text-ink">
            Shappire Stickers
          </h1>
          <p className="text-[12px] font-medium text-ink-muted">
            {t('app.tagline')}
          </p>
        </div>

        <div className="mt-2 h-[3px] w-24 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full w-full -translate-x-full animate-[shimmer-sweep_1.4s_linear_infinite] bg-gradient-to-r from-transparent via-ink to-transparent motion-reduce:animate-none" />
        </div>
      </div>
    </aside>
  );
}
