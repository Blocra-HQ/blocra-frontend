import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth, type Provider } from "@/contexts/AuthContext";
import { apiClient } from "@/lib/api";
import { AuthBackdrop } from "@/components/brand/AuthBackdrop";

/** Messages for the `?error=` codes the backend's OAuth callback sends. */
const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  sign_in_failed: "We couldn't finish signing you in. Please try again.",
  missing_code: "The provider didn't send a sign-in code. Please try again.",
  already_linked: "That account is already linked to a different BlocRA account.",
  provider_unavailable: "That sign-in option isn't set up on this server yet.",
  unknown_provider: "That sign-in option isn't supported.",
  sign_in_first: "Sign in first, then link another account from Settings.",
  start_failed: "Sign-in couldn't start. Please try again in a moment.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="h-5 w-5 fill-current" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export default function Auth() {
  const { user, loading, signInWith } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation();
  const [providers, setProviders] = useState<{ google: boolean; github: boolean } | null>(null);
  const [going, setGoing] = useState<Provider | null>(null);

  // Back to where the person came from (?next=, or the protected page that
  // sent them here); the app's Overview otherwise. Same-site paths only.
  const next = (() => {
    const n = params.get("next") || (location.state as { from?: string } | null)?.from || "/app";
    const ok = n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") && !n.startsWith("/auth") && n !== "/";
    return ok ? n : "/app";
  })();
  const error = params.get("error");

  useEffect(() => {
    apiClient
      .get<{ google: boolean; github: boolean }>("/auth/providers")
      .then(setProviders)
      .catch(() => setProviders({ google: false, github: false }));
  }, []);

  if (!loading && user) return <Navigate to={next} replace />;

  const go = (p: Provider) => {
    setGoing(p);
    signInWith(p, next);
  };

  const button = (p: Provider, label: string, mark: JSX.Element) => {
    const available = providers?.[p] ?? true;
    return (
      <button
        type="button"
        onClick={() => go(p)}
        disabled={!available || going !== null}
        className="glass glass-hover flex h-12 w-full items-center justify-center gap-3 rounded-full text-[15px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
      >
        {going === p ? <Loader2 className="h-5 w-5 animate-spin" /> : mark}
        {label}
        {!available && <span className="text-xs text-muted-foreground">(not set up)</span>}
      </button>
    );
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-16">
      <div className="ambient ambient-vivid" aria-hidden="true"><div className="ambient-b" /></div>
      <AuthBackdrop />
      <div className="glass-strong relative w-full max-w-sm rounded-[1.75rem] p-8 sm:p-10">
        <Link to="/" className="mb-8 flex items-center gap-2.5">
          <img src="/mark.svg" alt="" className="h-7 w-7" />
          <span className="text-lg font-semibold tracking-tight text-foreground">BlocRA</span>
        </Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">
          Sign in <span className="text-muted-foreground">to continue.</span>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          New here? The same buttons create your account.
        </p>

        {error && (
          <p role="alert" className="mt-6 rounded-2xl bg-sys-red/10 px-4 py-3 text-sm text-sys-red">
            {ERRORS[error] ?? ERRORS.sign_in_failed}
          </p>
        )}

        <div className="mt-8 space-y-3">
          {button("google", "Continue with Google", <GoogleMark />)}
          {button("github", "Continue with GitHub", <GitHubMark />)}
        </div>

        <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
          We only read your name, email and picture. You can connect a Varial wallet after signing in, from
          Settings. <Link to="/app/network" className="text-link hover:underline">Explore without an account</Link>.
        </p>
      </div>
    </main>
  );
}
