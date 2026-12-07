import { useState } from 'react';
import { ExternalLink, Info, Shield } from 'lucide-react';
import { Button } from '@/shared/components/primitives';
import { Modal } from '@/shared/components/overlays';
import { APP_INFO } from '@/config/app';
import { useTranslation } from '@/i18n';
import { GroupLabel, SettingsCard, SettingsNavRow } from './SettingsLayout';
import { SETTINGS_CREDITS } from './settingsCredits';

export function SettingsAboutSection() {
  const { t } = useTranslation();
  const [licensesOpen, setLicensesOpen] = useState(false);

  const openRepository = () => {
    window.open(APP_INFO.repositoryUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <section className="flex flex-col gap-2.5">
        <GroupLabel>{t('settings.about')}</GroupLabel>
        <SettingsCard>
          <div className="flex items-start gap-3 border-b border-line px-4 py-3.5">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
              <Shield className="size-4" aria-hidden />
            </span>
            <p className="text-[12.5px] leading-relaxed text-ink-muted">
              {t('settings.privacyDesc')}
            </p>
          </div>
          <div className="flex min-h-[50px] items-center justify-between border-b border-line px-4 py-3">
            <span className="text-[14px] font-medium text-ink">{t('settings.license')}</span>
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold text-ink">
              {APP_INFO.licenseName}
            </span>
          </div>
          <SettingsNavRow
            label={t('settings.openSourceLicenses')}
            onClick={() => setLicensesOpen(true)}
            leading={<Info className="size-4" aria-hidden />}
          />
          <SettingsNavRow
            label={t('settings.viewSource')}
            value="GitHub"
            onClick={openRepository}
            leading={<ExternalLink className="size-4" aria-hidden />}
          />
        </SettingsCard>
      </section>

      <Modal
        open={licensesOpen}
        title={t('settings.licensesTitle')}
        description={t('settings.licensesDesc')}
        onClose={() => setLicensesOpen(false)}
        footer={
          <Button variant="secondary" onClick={() => setLicensesOpen(false)}>
            {t('common.close')}
          </Button>
        }
      >
        <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto py-1 no-scrollbar">
          {SETTINGS_CREDITS.map((lib) => (
            <li key={lib.name}>
              <a
                href={lib.url}
                target="_blank"
                rel="noreferrer noopener"
                className="flex items-center justify-between gap-3 rounded-[14px] border border-line bg-surface px-3.5 py-2.5 transition-colors hover:bg-surface-2"
              >
                <span className="text-[13.5px] font-semibold text-ink">{lib.name}</span>
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-[11.5px] text-ink-muted">
                  {lib.license}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
