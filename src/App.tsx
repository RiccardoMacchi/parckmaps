import React, { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from '@/router';
import { Logo, Wordmark } from '@/components/ui/Logo';
import { Toaster } from '@/components/ui/Overlays';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: false },
  },
});

// Schermata di caricamento mostrata durante il ripristino della sessione.
const Splash: React.FC = () => (
  <div className="grid min-h-screen place-items-center bg-slate-50 dark:bg-ink">
    <div className="flex animate-pulse flex-col items-center gap-3">
      <Logo size={56} className="rounded-2xl" />
      <Wordmark />
    </div>
  </div>
);

export const App: React.FC = () => {
  // Applica il tema all'elemento <html>.
  useTheme();

  const init = useAuthStore((s) => s.init);
  const initialized = useAuthStore((s) => s.initialized);

  useEffect(() => {
    void init();
  }, [init]);

  // La mappa è pubblica: si entra subito sul mappamondo. L'accesso serve
  // solo per contribuire (aggiungere luoghi, preferiti) ed è una rotta.
  return (
    <QueryClientProvider client={queryClient}>
      {!initialized ? <Splash /> : <RouterProvider router={router} />}
      <Toaster />
    </QueryClientProvider>
  );
};

export default App;
