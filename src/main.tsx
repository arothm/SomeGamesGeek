import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AccountProvider } from './account/AccountContext';
// Rubik (OFL) is bundled with the site, so no font is fetched from a third party. The browser only downloads it where a theme uses it.
import '@fontsource-variable/rubik/wght.css';
import '@fontsource-variable/rubik/wght-italic.css';
import './styles.css';
import './themes/base.css';
import './themes/aoe3de.css';
import './themes/aoe2de.css';
import './themes/aoe4.css';
import './themes/lol.css';
import './themes/wildrift.css';
import './themes/forgemaster.css';
import './themes/landing.css';
import './themes/fit.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AccountProvider>
        <App />
      </AccountProvider>
    </BrowserRouter>
  </StrictMode>,
);
