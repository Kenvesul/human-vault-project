import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import CrashScreen from './workspace/CrashScreen.tsx';
import { initServiceWorker } from './serviceWorkerStatus.ts';

initServiceWorker(import.meta.env.BASE_URL, import.meta.env.PROD);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
);
