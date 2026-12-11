import { initializeTheme } from '@stem86/platform-shared';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './styles.css';

const url = new URL(window.location.href);
if (!url.searchParams.has('locale')) {
  url.searchParams.set('locale', 'zh-cn');
  window.history.replaceState(window.history.state, '', url);
}

initializeTheme();

createRoot(document.getElementById('root')!).render(<App />);
