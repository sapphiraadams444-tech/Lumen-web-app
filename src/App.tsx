import { RouterProvider } from 'react-router/dom';
import { SettingsProvider } from './state/settings';
import { DevProvider } from './state/dev';
import { LearnerProvider } from './state/learner';
import { DownloadsProvider } from './state/downloads';
import { ToastProvider } from './components/ui/Toast';
import { AssistantProvider } from './state/assistant';
import { BadgeWatcher } from './components/feedback/BadgeWatcher';
import { router } from './router';
import { CatalogProvider, useCatalogVersion } from './state/catalog';

/** A newer catalogue re-renders every screen with the published courses. */
function Routes() {
  const version = useCatalogVersion();
  return <RouterProvider key={version} router={router} />;
}

export function App() {
  return (
    <SettingsProvider>
      <CatalogProvider>
      <DevProvider>
        <LearnerProvider>
          <ToastProvider>
            <DownloadsProvider>
              <AssistantProvider>
                <BadgeWatcher />
                <Routes />
              </AssistantProvider>
            </DownloadsProvider>
          </ToastProvider>
        </LearnerProvider>
      </DevProvider>
      </CatalogProvider>
    </SettingsProvider>
  );
}
