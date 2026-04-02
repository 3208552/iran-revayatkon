import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'vazir-font/dist/font-face.css';
import App from './App';
import './index.css';

document.documentElement.lang = 'fa';
document.documentElement.dir = 'rtl';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
