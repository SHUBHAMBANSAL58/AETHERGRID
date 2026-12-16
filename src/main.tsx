import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    gm_authFailure?: () => void;
  }
}

window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origErr = console.error;
console.error = (...args: unknown[]) => {
  origErr.apply(console, args);
  const text = args.map((a) => String(a)).join(' ');
  if (/OverQuotaMapError|QuotaExceededError|API_KEY_INVALID|RefererNotAllowedMapError|BillingNotEnabledMapError/i.test(text)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(<App />);

