import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  Info,
  SunMoon,
  User,
} from 'lucide-react';
import { SegmentedControl, SwitchField, TextInput } from '@/shared/components/inputs';
import { Badge } from '@/shared/components/primitives';
import { BottomSheet } from '@/shared/components/overlays';
import { APP_INFO } from '@/config/app';
import { cx } from '@/shared/utils/cx';
import { hapticSelection } from '@/services/native/haptics';
import { useSettingsStore } from '@/state/settingsStore';
import type { LanguagePreference, ThemePreference } from '@/services/storage/settingsRepository';
import { useTranslation } from '@/i18n';
import { GroupLabel, SettingsCard } from './components/SettingsLayout';
import { SettingsOtaSection } from './components/SettingsOtaSection';
import { SettingsStorageSection } from './components/SettingsStorageSection';
import { SettingsAboutSection } from './components/SettingsAboutSection';
import { SettingsFooter } from './components/SettingsFooter';

export function SettingsPage() {
  const { t } = useTranslation();
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);
  const [langSheetOpen, setLangSheetOpen] = useState(false);

  const themeOptions = [
    { value: 'light', label: t('settings.themeLight') },
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'system', label: t('settings.themeSystem') },
  ] as const;

  const LANGUAGE_LIST: { value: LanguagePreference; flag: string; label: string }[] = [
    { value: 'pt-BR', flag: '🇧🇷', label: 'Português (Brasil)' },
    { value: 'en', flag: '🇺🇸', label: 'English' },
    { value: 'es', flag: '🇪🇸', label: 'Español' },
    { value: 'de', flag: '🇩🇪', label: 'Deutsch' },
    { value: 'it', flag: '🇮🇹', label: 'Italiano' },
    { value: 'hi', flag: '🇮🇳', label: 'हिन्दी' },
  ];

  const currentLang = LANGUAGE_LIST.find((item) => item.value === settings.language) ?? LANGUAGE_LIST[0]!;

  const handleSelectLanguage = (lang: LanguagePreference) => {
    void hapticSelection();
    void update({ language: lang });
    setLangSheetOpen(false);
  };

  return (
    <div className="flex flex-col gap-6 pb-10 animate-fade-in">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-ink">{t('settings.title')}</h1>
          <p className="mt-0.5 text-[14px] text-ink-muted">{t('settings.subtitle')}</p>
        </div>

        {/* Cartão de identidade do estúdio */}
        <div className="flex items-center gap-3.5 rounded-[22px] bg-surface-2 p-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-on-accent">
            <svg viewBox="0 0 32 32" className="size-6" fill="none" aria-hidden>
              <path
                d="M9 7L23 7L28 14L16 27L4 14L9 7Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M4 14H28" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.5" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[16px] font-bold tracking-[-0.015em] text-ink">
                Shappire Stickers
              </p>
              <Badge tone="success">v{APP_INFO.version}</Badge>
            </div>
            <p className="mt-0.5 truncate text-[12.5px] text-ink-muted">
              {settings.authorDisplayName || 'Vassiliev'} · {currentLang.label}
            </p>
          </div>
        </div>
      </header>

      {/* Aparência e idioma */}
      <section className="flex flex-col gap-2.5">
        <GroupLabel>{t('settings.appearance')}</GroupLabel>
        <SettingsCard>
          <button
            type="button"
            onClick={() => setLangSheetOpen(true)}
            className="flex w-full min-h-[60px] items-center justify-between gap-3 border-b border-line px-4 py-3 text-left transition-colors hover:bg-surface-2 active:bg-surface-3 cursor-pointer touch-manipulation"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
                <Globe className="size-4" aria-hidden />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-[14.5px] font-semibold text-ink">{t('settings.language')}</span>
                <span className="text-[12.5px] text-ink-muted">
                  {currentLang.flag} {currentLang.label}
                </span>
              </div>
            </div>
            <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
          </button>

          <div className="border-b border-line px-4 py-4">
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-ink">
                <SunMoon className="size-3.5" aria-hidden />
              </span>
              <span className="text-[14px] font-semibold text-ink">{t('settings.theme')}</span>
            </div>
            <SegmentedControl<ThemePreference>
              value={settings.theme}
              options={themeOptions}
              onChange={(theme) => void update({ theme })}
            />
          </div>

          <div className="px-4 py-2">
            <SwitchField
              label={t('settings.transparencyGrid')}
              description={t('settings.transparencyGridDesc')}
              checked={settings.showTransparencyGrid}
              onChange={(showTransparencyGrid) => void update({ showTransparencyGrid })}
            />
          </div>
        </SettingsCard>
      </section>

      {/* Editor e pacotes */}
      <section className="flex flex-col gap-2.5">
        <GroupLabel>{t('settings.editorAndPacks')}</GroupLabel>
        <SettingsCard>
          <div className="border-b border-line px-4 py-2">
            <SwitchField
              label={t('settings.confirmDeletions')}
              description={t('settings.confirmDeletionsDesc')}
              checked={settings.confirmDestructiveActions}
              onChange={(confirmDestructiveActions) => void update({ confirmDestructiveActions })}
            />
          </div>

          <div className="border-b border-line px-4 py-2">
            <SwitchField
              label={t('settings.diagnostics')}
              description={t('settings.diagnosticsDesc')}
              checked={settings.performanceDiagnostics}
              onChange={(performanceDiagnostics) => void update({ performanceDiagnostics })}
            />
          </div>

          <details className="group">
            <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14px] font-semibold text-ink marker:content-none [&::-webkit-details-marker]:hidden hover:bg-surface-2/60">
              <span className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-ink">
                  <Info className="size-4" aria-hidden />
                </span>
                {t('settings.whatsAppLimits')}
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <ul className="space-y-1.5 border-t border-line bg-surface-2/50 px-4 py-3.5 text-[12.5px] leading-relaxed text-ink-soft">
              <li>• {t('settings.limitSticker')}</li>
              <li>• {t('settings.limitPack')}</li>
              <li>• {t('settings.limitTray')}</li>
              <li className="border-t border-line pt-2 text-[11.5px] text-ink-muted">
                {t('settings.whatsAppDisclaimer')}
              </li>
            </ul>
          </details>
        </SettingsCard>
      </section>

      {/* Autoria */}
      <section className="flex flex-col gap-2.5">
        <GroupLabel>{t('settings.attribution')}</GroupLabel>
        <SettingsCard className="p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-ink">
              <User className="size-4" aria-hidden />
            </span>
            <span className="text-[14px] font-semibold text-ink">{t('settings.authorName')}</span>
          </div>
          <TextInput
            label={t('settings.authorName')}
            name="settings-author-display-name"
            value={settings.authorDisplayName}
            maxLength={24}
            placeholder="Vassiliev"
            onChange={(e) => void update({ authorDisplayName: e.target.value.slice(0, 24) })}
            hint={t('settings.authorNameHint')}
          />
        </SettingsCard>
      </section>

      <SettingsStorageSection />
      <SettingsOtaSection />
      <SettingsAboutSection />
      <SettingsFooter />

      <BottomSheet
        open={langSheetOpen}
        title={t('settings.languageSelect')}
        onClose={() => setLangSheetOpen(false)}
      >
        <div className="flex flex-col gap-2 pb-2">
          {LANGUAGE_LIST.map((item) => {
            const isSelected = item.value === settings.language;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => handleSelectLanguage(item.value)}
                className={cx(
                  'flex min-h-[54px] w-full items-center justify-between rounded-[16px] border px-4 py-3 text-left transition-all touch-manipulation',
                  isSelected
                    ? 'border-ink bg-surface-2 text-ink'
                    : 'border-line bg-surface text-ink-soft hover:bg-surface-2 hover:text-ink',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[22px] leading-none select-none shrink-0" aria-hidden>
                    {item.flag}
                  </span>
                  <span className="truncate text-[14.5px] font-semibold text-ink">{item.label}</span>
                </div>
                <div
                  className={cx(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    isSelected ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface-2',
                  )}
                >
                  {isSelected ? <Check className="size-3 stroke-[3]" aria-hidden /> : null}
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
