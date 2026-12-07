import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { House, Package, PenLine, Settings } from 'lucide-react';
import { cx } from '@/shared/utils/cx';
import { useTranslation } from '@/i18n';
import { useEditorStore } from '@/features/editor/store/editorStore';
import { AppUpdateBanner } from '@/features/updates/AppUpdateBanner';

const MAIN_NAV = [
  { to: '/', labelKey: 'nav.home' as const, icon: House, end: true, kind: 'link' as const },
  { to: '/pacotes', labelKey: 'nav.packs' as const, icon: Package, end: false, kind: 'link' as const },
  { labelKey: 'nav.create' as const, icon: PenLine, kind: 'create' as const },
  { to: '/configuracoes', labelKey: 'nav.settings' as const, icon: Settings, end: false, kind: 'link' as const },
] as const;

export function AppShell() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const startEditor = () => {
    useEditorStore.getState().openNewProject();
    void navigate('/editor');
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-app">
      <main
        className="flex min-h-0 flex-1 w-full pb-[calc(var(--shell-nav-height)+env(safe-area-inset-bottom,0px))]"
      >
        <div className="mx-auto w-full max-w-[768px] lg:max-w-[840px] px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] sm:px-6">
          <AppUpdateBanner />
          <Outlet />
        </div>
      </main>

      <nav
        aria-label={t('common.mainNavigation')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-app/95 backdrop-blur-md safe-bottom"
        style={{ height: 'calc(var(--shell-nav-height) + env(safe-area-inset-bottom, 0px))' }}
      >
        <ul
          className="mx-auto flex h-[var(--shell-nav-height)] w-full max-w-[768px] lg:max-w-[840px] items-center justify-around gap-1 px-3"
        >
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            if (item.kind === 'create') {
              return (
                <li key="create" className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={startEditor}
                    className="flex h-full min-h-[44px] w-full flex-col items-center justify-center gap-1 px-1 py-1 text-ink-muted transition-colors duration-150 hover:text-ink active:scale-[0.96] select-none touch-manipulation"
                  >
                    <span className="flex h-9 w-12 items-center justify-center rounded-full bg-transparent">
                      <Icon className="size-[22px]" aria-hidden strokeWidth={1.9} />
                    </span>
                    <span className="sr-only">{t(item.labelKey)}</span>
                  </button>
                </li>
              );
            }

            return (
              <li key={item.to} className="min-w-0 flex-1">
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cx(
                      'flex h-full min-h-[44px] flex-col items-center justify-center gap-1 px-1 py-1 transition-colors duration-150 active:scale-[0.96] select-none touch-manipulation',
                      isActive ? 'text-ink' : 'text-ink-muted hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cx(
                          'flex h-9 w-12 items-center justify-center rounded-full transition-colors duration-150',
                          isActive ? 'bg-surface-2 text-ink' : 'bg-transparent',
                        )}
                      >
                        <Icon
                          className="size-[22px]"
                          aria-hidden
                          strokeWidth={isActive ? 2.4 : 1.85}
                        />
                      </span>
                      <span className="sr-only">{t(item.labelKey)}</span>
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
