import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { CariStoreProvider } from './data/cariStore';
import { AuthProvider } from './auth/AuthContext';
import { FirmaProvider } from './data/firma';
import { router } from './router';
import { BulutKapisi } from './components/bulut/BulutParcalari';
import { pwaBaslat } from './lib/pwa';
import { BildirimAlani } from './components/islem/Bildirim';
import './index.css';

// Ana ekrana eklenen uygulama: hizmet çalışanı + bildirime dokununca sayfaya git.
pwaBaslat((yol) => void router.navigate(yol));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <FirmaProvider>
        <CariStoreProvider>
          <BulutKapisi>
            <RouterProvider router={router} />
            <BildirimAlani />
          </BulutKapisi>
        </CariStoreProvider>
      </FirmaProvider>
    </AuthProvider>
  </StrictMode>,
);
