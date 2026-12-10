import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AccountProvider } from './account/AccountContext';
import './styles.css';
import './themes/base.css';
import './themes/aoe3de.css';
import './themes/aoe4.css';
import './themes/wildrift.css';
import './themes/forgemaster.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AccountProvider>
        <App />
      </AccountProvider>
    </BrowserRouter>
  </StrictMode>,
);
