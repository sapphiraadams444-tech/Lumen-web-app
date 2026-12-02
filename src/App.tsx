import { RouterProvider } from 'react-router/dom';
import { SettingsProvider } from './state/settings';
import { DevProvider } from './state/dev';
import { LearnerProvider } from './state/learner';
import { DownloadsProvider } from './state/downloads';
import { ToastProvider } from './components/ui/Toast';
import { AssistantProvider } from './state/assistant';
import { BadgeWatcher } from './components/feedback/BadgeWatcher';
import { router } from './router';

export function App() {
  return (
    <SettingsProvider>
      <DevProvider>
        <LearnerProvider>
          <ToastProvider>
            <DownloadsProvider>
              <AssistantProvider>
                <BadgeWatcher />
                <RouterProvider router={router} />
              </AssistantProvider>
            </DownloadsProvider>
          </ToastProvider>
        </LearnerProvider>
      </DevProvider>
    </SettingsProvider>
  );
}
