import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { initWebVitals } from '@/core/observability/web-vitals';
import '@/index.css';

initWebVitals();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root mount element #root was not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
