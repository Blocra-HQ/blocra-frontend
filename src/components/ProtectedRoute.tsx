import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: ReactNode;
  /** Also require the admin role (from ADMIN_EMAILS on the server). */
  admin?: boolean;
}

/**
 * Shows `children` to signed-in people. Everyone else goes to /auth with
 * `?next=` set to this exact page (path, query and hash), so signing in
 * brings them straight back. The server checks every request on its own;
 * this only decides what to render.
 */
export function ProtectedRoute({ children, admin = false }: ProtectedRouteProps) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="sr-only">Checking your session…</span>
      </div>
    );
  }

  if (!user) {
    const next = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/auth?next=${encodeURIComponent(next)}`} replace />;
  }

  if (admin && !isAdmin) return <Navigate to="/app" replace />;

  return <>{children}</>;
}
