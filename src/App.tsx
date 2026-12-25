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

// Core pages (immediately loaded)
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

// Lazily loaded pages - Core features only
const Index = lazy(() => import("./pages/Index"));
const Overview = lazy(() => import("./pages/Overview"));
const Upcoming = lazy(() => import("./pages/Upcoming"));
const ProjectsPage = lazy(() => import("./pages/projects/ProjectsPage"));
const ContractEventsEDA = lazy(() => import("./pages/ContractEventsEDA"));
const QueryEditor = lazy(() => import("./pages/QueryEditor"));
const Book = lazy(() => import("./pages/Book"));
const ApiReference = lazy(() => import("./pages/ApiReference"));
const Profile = lazy(() => import("./pages/Profile"));
const Settings = lazy(() => import("./pages/Settings"));
const DataExplorerPage = lazy(() => import("./pages/DataExplorerPage"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));

const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const DashboardBuilder = lazy(() => import("./pages/DashboardBuilder"));
const VerifyReport = lazy(() => import("./pages/VerifyReport"));
const Privacy = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import("./pages/Legal").then((m) => ({ default: m.Terms })));
const Reports = lazy(() => import("./pages/Reports"));
const ProofReport = lazy(() => import("./pages/proof/ProofReport"));
const VerifiedReports = lazy(() => import("./pages/VerifiedReports"));
const AgentPayments = lazy(() => import("./pages/AgentPayments"));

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
                        <Route path="/auth" element={<Auth />} />
                        <Route path="/book/api" element={<ApiReference />} />
                        <Route path="/book/*" element={<Book />} />
                        <Route path="/verify" element={<VerifyReport />} />
                        <Route path="/privacy" element={<Privacy />} />
                        <Route path="/terms" element={<Terms />} />
                        <Route path="/verified" element={<VerifiedReports />} />
                        <Route path="/r/:token" element={<ProofReport />} />

                        {/* The app: open to everyone; only personal pages (projects, your
                            Proof Reports, settings, profile, admin) need an account */}
                        <Route path="/app" element={<Overview />} />
                        <Route path="/app/projects/*" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
                        <Route path="/app/reports" element={<Reports />} />
                        <Route path="/app/network" element={<Index />} />
                        <Route path="/app/agent-payments" element={<AgentPayments />} />
                        <Route path="/app/proof/:id" element={<ProtectedRoute><ProofReport /></ProtectedRoute>} />
                        <Route path="/app/contracts" element={<ContractEventsEDA />} />
                        <Route path="/app/query" element={<QueryEditor />} />
                        <Route path="/app/explorer" element={<DataExplorerPage />} />
                        <Route path="/app/builder" element={<DashboardBuilder />} />
                        <Route path="/app/library/:type" element={<LibraryPage />} />
                        <Route path="/app/library" element={<LibraryPage />} />
                        <Route path="/app/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                        <Route path="/app/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                        <Route path="/app/admin" element={<ProtectedRoute admin><AdminDashboard /></ProtectedRoute>} />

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
