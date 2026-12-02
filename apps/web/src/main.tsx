import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { CariStoreProvider } from './data/cariStore';
import { router } from './router';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CariStoreProvider>
      <RouterProvider router={router} />
    </CariStoreProvider>
  </StrictMode>,
);
