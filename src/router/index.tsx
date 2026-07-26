import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '@/layouts/AppLayout';
import { SettingsPage } from '@/pages/SettingsPage';
import { AuthPage } from '@/pages/AuthPage';

// Le pagine della mappa sono lazy: MapLibre GL pesa parecchio e si
// scarica solo al primo accesso.
const ParksPage = React.lazy(() =>
  import('@/pages/ParksPage').then((m) => ({ default: m.ParksPage }))
);
const ParkDetailPage = React.lazy(() =>
  import('@/pages/ParkDetailPage').then((m) => ({ default: m.ParkDetailPage }))
);

const lazyPage = (element: React.ReactNode) => (
  <React.Suspense fallback={null}>{element}</React.Suspense>
);

export const router = createBrowserRouter([
  // Accesso/registrazione: pagina a sé, fuori dalla shell dell'app.
  { path: '/auth', element: <AuthPage /> },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/parks" replace /> },
      { path: 'parks', element: lazyPage(<ParksPage />) },
      { path: 'parks/:id', element: lazyPage(<ParkDetailPage />) },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/parks" replace /> },
    ],
  },
]);
