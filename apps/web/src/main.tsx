import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { CariStoreProvider } from './data/cariStore';
import { AuthProvider } from './auth/AuthContext';
import { router } from './router';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <CariStoreProvider>
        <RouterProvider router={router} />
      </CariStoreProvider>
    </AuthProvider>
  </StrictMode>,
);
