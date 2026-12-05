import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { CariStoreProvider } from './data/cariStore';
import { AuthProvider } from './auth/AuthContext';
import { FirmaProvider } from './data/firma';
import { router } from './router';
import { BulutKapisi } from './components/bulut/BulutParcalari';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <FirmaProvider>
        <CariStoreProvider>
          <BulutKapisi>
            <RouterProvider router={router} />
          </BulutKapisi>
        </CariStoreProvider>
      </FirmaProvider>
    </AuthProvider>
  </StrictMode>,
);
