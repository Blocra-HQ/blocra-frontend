import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthenticatedSidebar } from './AuthenticatedSidebar';
import { CommandPalette } from '@/components/CommandPalette';
import { OnboardingTour } from '@/components/OnboardingTour';
import { OnboardingQuestion } from '@/components/OnboardingQuestion';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();

  // The landing page and sign-in have their own full-width layouts.
  const p = location.pathname;
  const shouldShowSidebar = !(p === '/' || p.startsWith('/auth'));

  if (!shouldShowSidebar) {
    return (
      <>
        {children}
        <CommandPalette />
      </>
    );
  }

  return (
    <div className="min-h-screen text-foreground">
      <div className="ambient" aria-hidden="true"><div className="ambient-b" /></div>
      <AuthenticatedSidebar />
      <main className="ml-0 lg:ml-64 print:ml-0 min-h-screen transition-all duration-300">
        {children}
      </main>
      <CommandPalette />
      <OnboardingQuestion />
      <OnboardingTour />
    </div>
  );
}