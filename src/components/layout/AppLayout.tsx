import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthenticatedSidebar } from './AuthenticatedSidebar';
import { CommandPalette } from '@/components/CommandPalette';
import { OnboardingTour } from '@/components/OnboardingTour';
import { BACKEND_CONFIGURED } from '@/config/api';

function BackendNotice() {
  if (BACKEND_CONFIGURED) return null;
  return (
    <div role="alert" className="sticky top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950">
      This site isn't connected to a BlocRA backend yet, so no data can load. Set VITE_BACKEND_URL in the hosting settings and redeploy.
    </div>
  );
}

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();

  // Pages that don't need sidebar
  const noSidebarPages = ['/auth', '/admin', '/admin/dashboard'];
  const shouldShowSidebar = !noSidebarPages.some(page => location.pathname.startsWith(page));

  if (!shouldShowSidebar) {
    return (
      <>
        <BackendNotice />
        {children}
        <CommandPalette />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AuthenticatedSidebar />
      <BackendNotice />
      <main className="ml-0 lg:ml-64 print:ml-0 min-h-screen transition-all duration-300">
        {children}
      </main>
      <CommandPalette />
      <OnboardingTour />
    </div>
  );
}