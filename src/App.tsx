import { Suspense, lazy, useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ChainProvider } from "@/contexts/ChainContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { StellarWalletProvider } from "@/contexts/StellarWalletContext";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import "@/utils/debug"; // Load debug utilities

// Core pages (immediately loaded)
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

// Lazily loaded pages - Core features only
const Index = lazy(() => import("./pages/Index"));
const Overview = lazy(() => import("./pages/Overview"));
const Upcoming = lazy(() => import("./pages/Upcoming"));
const ContractEventsEDA = lazy(() => import("./pages/ContractEventsEDA"));
const QueryEditor = lazy(() => import("./pages/QueryEditor"));
const Docs = lazy(() => import("./pages/Docs"));
const ApiReference = lazy(() => import("./pages/ApiReference"));
const Profile = lazy(() => import("./pages/Profile"));
const Settings = lazy(() => import("./pages/Settings"));
const DataExplorerPage = lazy(() => import("./pages/DataExplorerPage"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const GoogleCallback = lazy(() => import("./pages/auth/GoogleCallback"));

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const DashboardBuilder = lazy(() => import("./pages/DashboardBuilder"));
const VerifyReport = lazy(() => import("./pages/VerifyReport"));
const Reports = lazy(() => import("./pages/Reports"));

// Addresses from before /app; query strings (e.g. ?subject=) are kept.
const LEGACY: [string, string][] = [
  ["/docs", "/book"],
  ["/verify-report", "/verify"],
  ["/reports", "/app/reports"],
  ["/contract-events-eda", "/app/contracts"],
  ["/query", "/app/query"],
  ["/queries/new", "/app/query"],
  ["/data-explorer", "/app/explorer"],
  ["/builder", "/app/builder"],
  ["/library", "/app/library"],
  ["/library/:type", "/app/library"],
  ["/settings", "/app/settings"],
  ["/profile", "/app/profile"],
  ["/admin", "/app/admin"],
];

function KeepQuery({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PreferencesProvider>
        <ChainProvider>
          <AuthProvider>
          <StellarWalletProvider>
            <SidebarProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <BrowserRouter>
                  <AppLayout>
                    <Suspense fallback={
                      <div className="flex items-center justify-center min-h-screen">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                      </div>
                    }>
                      <Routes>
                        {/* Public */}
                        <Route path="/" element={<Landing />} />
                        <Route path="/auth" element={
                          <ProtectedRoute requireAuth={false}>
                            <Auth />
                          </ProtectedRoute>
                        } />
                        <Route path="/auth/google/callback" element={<GoogleCallback />} />
                        <Route path="/book/api" element={<ApiReference />} />
                        <Route path="/book/*" element={<Docs />} />
                        <Route path="/verify" element={<VerifyReport />} />
                        <Route path="/verified" element={<Upcoming title="Verified Reports" subtitle="Reports whose fingerprints are recorded on-chain" body="A public list of every report published to the BlocRA report registry, with its author, subject and transaction." />} />

                        {/* The app */}
                        <Route path="/app" element={<Overview />} />
                        <Route path="/app/projects/*" element={<Upcoming title="Projects" subtitle="Contracts, assets and your own data sources" body="Group a contract or asset with your own API, database or event stream, prove you own it, and reconcile the two in every report." />} />
                        <Route path="/app/reports" element={<Reports />} />
                        <Route path="/app/network" element={<Index />} />
                        <Route path="/app/agent-payments" element={<Upcoming title="Agent Payments" subtitle="Payments made by AI agents" body="Payments made by AI agents over x402 and MPP, by facilitator, from signed daily snapshots." />} />
                        <Route path="/app/contracts" element={<ContractEventsEDA />} />
                        <Route path="/app/query" element={<QueryEditor />} />
                        <Route path="/app/explorer" element={<DataExplorerPage />} />
                        <Route path="/app/builder" element={<DashboardBuilder />} />
                        <Route path="/app/library/:type" element={<LibraryPage />} />
                        <Route path="/app/library" element={<LibraryPage />} />
                        <Route path="/app/settings" element={<Settings />} />
                        <Route path="/app/profile" element={<Profile />} />
                        <Route path="/app/admin" element={<AdminDashboard />} />

                        {/* Old addresses keep working */}
                        {LEGACY.map(([from, to]) => (
                          <Route key={from} path={from} element={<KeepQuery to={to} />} />
                        ))}

                        <Route path="*" element={<NotFound />} />
                      </Routes>
                    </Suspense>
                  </AppLayout>
                </BrowserRouter>
              </TooltipProvider>
            </SidebarProvider>
          </StellarWalletProvider>
          </AuthProvider>
        </ChainProvider>
        </PreferencesProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
