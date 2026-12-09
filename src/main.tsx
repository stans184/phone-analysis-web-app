import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/shell/ErrorBoundary';
import { initialTheme } from './hooks/useTheme';
import { startPwa } from './pwa/registerPwa';
import './index.css';

initialTheme();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

startPwa();
