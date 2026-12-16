import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/app/AppShell';
import { AppSplashScreen } from '@/app/AppSplashScreen';
import { EditorPage } from '@/features/editor/EditorPage';
import { CreatorPage } from '@/features/creator/CreatorPage';
import { HomePage } from '@/features/home/HomePage';
import { PackDetailPage } from '@/features/packs/PackDetailPage';
import { PacksPage } from '@/features/packs/PacksPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { ToastHost } from '@/shared/components/overlays';
import { useSettingsStore } from '@/state/settingsStore';
import { ensureBodyScrollUnlocked } from '@/shared/utils/bodyScrollLock';
import { notifyAppReadyIfNative } from '@/services/ota/otaService';
import { useAppUpdateStore } from '@/state/appUpdateStore';

export function App() {
  const hydrateSettings = useSettingsStore((state) => state.hydrate);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    void hydrateSettings().finally(() => {
      setIsReady(true);
    });
  }, [hydrateSettings]);

  useEffect(() => {
    if (isReady) {
      void notifyAppReadyIfNative();
      void useAppUpdateStore.getState().bootstrap();
    }
  }, [isReady]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        ensureBodyScrollUnlocked();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <HashRouter>
      <AppSplashScreen isReady={isReady} />
      <ToastHost />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/pacotes" element={<PacksPage />} />
          <Route path="/pacotes/:packId" element={<PackDetailPage />} />
          <Route path="/configuracoes" element={<SettingsPage />} />
        </Route>
        <Route path="/criar" element={<CreatorPage />} />
        <Route path="/som" element={<CreatorPage defaultSoundMode />} />
        <Route path="/editor" element={<EditorPage />} />
        <Route path="/editor/:projectId" element={<EditorPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
