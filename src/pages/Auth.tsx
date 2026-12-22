import { useState, useEffect, useRef } from 'react';
import { usePreferences } from "@/contexts/PreferencesContext";
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { UserPlus, LogIn, AlertCircle, Eye, EyeOff, Check, Wallet, Loader2, ArrowRight, ShieldCheck, Activity, FileBarChart } from 'lucide-react';
import { useStellarWallet } from '@/contexts/StellarWalletContext';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { buildApiUrl } from '@/config/api';

const validateEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const validatePassword = (password: string): { isValid: boolean; message?: string; strength: 'weak' | 'medium' | 'strong' } => {
  if (password.length < 8) return { isValid: false, message: 'Password must be at least 8 characters', strength: 'weak' };
  if (password.length > 72) return { isValid: false, message: 'Password must be at most 72 characters', strength: 'weak' };
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  const score = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  if (score >= 3) return { isValid: true, message: 'Strong password', strength: 'strong' };
  return { isValid: true, message: 'Medium strength password', strength: 'medium' };
};

export default function Auth() {
  const navigate = useNavigate();
  const { startTour } = usePreferences();
  const { signIn, signUp, signInWithGoogle, refreshProfile } = useAuth();
  const wallet = useStellarWallet();
  const location = useLocation();
  const [params] = useSearchParams();
  // Back to where the person came from (?next=/app/reports or the page that
  // sent them); the app's Overview otherwise. Same-site paths only.
  const next = (() => {
    const n = params.get('next') || (location.state as { from?: string } | null)?.from || '/app';
    const safe = n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') && !n.startsWith('/auth');
    return safe && n !== '/' ? n : '/app';
  })();
  const [walletBusy, setWalletBusy] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [live, setLive] = useState<{ ledger: number; txs: number; users: number } | null>(null);
  useEffect(() => {
    fetch(buildApiUrl('dashboards/stats?chain=stellar'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.stats && setLive({ ledger: d.block_number, txs: d.stats.total_transactions, users: d.stats.active_users }))
      .catch(() => setLive(null));
  }, []);
  const walletSignIn = async () => {
    setError('');
    setWalletBusy(true);
    try {
      await wallet.signIn();
      await refreshProfile();
      if (!localStorage.getItem('blocra_has_signed_in')) {
        localStorage.setItem('blocra_has_signed_in', '1');
        startTour();
      }
      navigate(next);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setWalletBusy(false);
    }
  };
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');

  // Sign in form
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);

  // Sign up form
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [emailValid, setEmailValid] = useState<boolean | null>(null);
  const [passwordStrength, setPasswordStrength] = useState<'weak' | 'medium' | 'strong' | null>(null);

  // Real-time email validation
  useEffect(() => {
    if (signUpEmail) {
      setEmailValid(validateEmail(signUpEmail));
    } else {
      setEmailValid(null);
    }
  }, [signUpEmail]);

  // Real-time password strength
  useEffect(() => {
    if (signUpPassword) {
      const validation = validatePassword(signUpPassword);
      setPasswordStrength(validation.strength);
    } else {
      setPasswordStrength(null);
    }
  }, [signUpPassword]);

  // Google sign-in (Google Identity Services), shown only when the backend
  // has GOOGLE_CLIENT_ID; the ID token is verified server-side.
  useEffect(() => {
    apiClient
      .request<{ data?: { google?: { clientId?: string } } }>('/auth/oauth/config')
      .then((r) => setGoogleClientId(r?.data?.google?.clientId || ''))
      .catch(() => setGoogleClientId(''));
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current) return;
    const render = () => {
      const google = (window as any).google;
      if (!google?.accounts?.id || !googleButtonRef.current) return;
      google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }: { credential: string }) => {
          setError('');
          setLoading(true);
          const { error } = await signInWithGoogle(credential);
          setLoading(false);
          if (error) setError(errorText(error));
          else navigate(next);
        },
      });
      google.accounts.id.renderButton(googleButtonRef.current, { theme: 'outline', size: 'large', width: 320 });
    };
    const existing = document.getElementById('google-gsi');
    if (existing) {
      render();
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleClientId, activeTab]);

  // Clear messages when switching tabs
  useEffect(() => {
    setError('');
    setMessage('');
  }, [activeTab]);



  const errorText = (err: unknown) => {
    const m = (err instanceof Error ? err.message : String(err ?? 'Request failed')).replace(/^(Bad request|Unauthorized): /, '');
    if (/invalid credentials/i.test(m)) return 'Email or password is incorrect.';
    if (/failed to fetch|networkerror/i.test(m)) return "Can't reach BlocRA right now. Check your connection and try again.";
    return m;
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const email = signInIdentifier.trim();
    if (!email || !signInPassword) {
      setError('Please fill in all fields');
      return;
    }
    setLoading(true);
    const { error } = await signIn(email, signInPassword);
    setLoading(false);
    if (error) {
      setError(errorText(error));
      return;
    }
    localStorage.setItem('blocra_has_signed_in', '1');
    navigate(next);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedEmail = signUpEmail.trim();
    const trimmedName = signUpName.trim();
    if (!trimmedEmail || !trimmedName || !signUpPassword) {
      setError('Please fill in all fields');
      return;
    }
    if (!validateEmail(trimmedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    const passwordValidation = validatePassword(signUpPassword);
    if (!passwordValidation.isValid) {
      setError(passwordValidation.message!);
      return;
    }
    setLoading(true);
    const { error } = await signUp(trimmedEmail, signUpPassword, { firstName: trimmedName });
    setLoading(false);
    if (error) {
      setError(errorText(error));
      return;
    }
    // A new account: welcome them with the getting-started tour.
    localStorage.setItem('blocra_has_signed_in', '1');
    startTour();
    navigate(next);
  };

  const checks = [
    { ok: signUpPassword.length >= 8, label: '8+ characters' },
    { ok: /[A-Z]/.test(signUpPassword) && /[a-z]/.test(signUpPassword), label: 'Upper and lower case' },
    { ok: /\d/.test(signUpPassword), label: 'A number' },
    { ok: /[^A-Za-z0-9]/.test(signUpPassword), label: 'A symbol' },
  ];
  const score = checks.filter((c) => c.ok).length;
  const onPwKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);
  const field = 'h-11';

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-zinc-950 p-10 text-zinc-100 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-indigo-600/30 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 right-0 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl" />
        <Link to="/app" className="relative flex items-center gap-3">
          <img src="/logo.svg" alt="" className="h-10 w-10" />
          <span className="text-xl font-bold tracking-tight">BlocRA</span>
        </Link>
        <div className="relative space-y-8 animate-fade-up">
          <h1 className="max-w-md text-4xl font-bold leading-tight tracking-tight">Stellar analytics you can prove.</h1>
          <ul className="space-y-4 text-zinc-300">
            {[
              [Activity, 'Watch every Stellar ledger live, and analyze any Soroban contract.'],
              [FileBarChart, 'Build traction reports for any period, signed by BlocRA.'],
              [ShieldCheck, 'Anyone can verify a report: change one number and it fails.'],
            ].map(([Icon, text]) => {
              const I = Icon as React.ElementType;
              return (
                <li key={text as string} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10"><I className="h-4 w-4" /></span>
                  <span>{text as string}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="relative rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400">
            <span className={`h-2 w-2 rounded-full ${live ? 'bg-green-400 animate-pulse' : 'bg-zinc-500'}`} /> Stellar mainnet, latest ledger
          </p>
          {live ? (
            <div className="mt-3 grid grid-cols-3 gap-4">
              {[['Ledger', `#${live.ledger.toLocaleString()}`], ['Transactions', live.txs.toLocaleString()], ['Accounts', live.users.toLocaleString()]].map(([k, v]) => (
                <div key={k}>
                  <p className="text-lg font-semibold"><AnimatedNumber value={v} /></p>
                  <p className="text-xs text-zinc-400">{k}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-400">Live figures appear when the backend is reachable.</p>
          )}
        </div>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-6 animate-fade-up">
          <Link to="/app" className="flex items-center gap-3 lg:hidden">
            <img src="/logo.svg" alt="" className="h-10 w-10" />
            <span className="text-xl font-bold tracking-tight">BlocRA</span>
          </Link>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{activeTab === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeTab === 'signin' ? 'Sign in to keep dashboards with your account.' : 'Free. Save dashboards to your account and publish reports.'}
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-lg border bg-muted/50 p-1" role="tablist" aria-label="Account">
            {(['signin', 'signup'] as const).map((tab) => (
              <button
                key={tab}
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-md py-2 text-sm font-medium transition-all ${activeTab === tab ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {tab === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive animate-fade-in">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {message && <p className="rounded-lg border bg-muted/50 p-3 text-sm">{message}</p>}

          {activeTab === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4" key="signin" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="signin-email">Email</Label>
                <Input id="signin-email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={signInIdentifier} onChange={(e) => setSignInIdentifier(e.target.value)} className={field} />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="signin-password">Password</Label>
                  <button type="button" className="text-xs text-muted-foreground underline-offset-4 hover:underline" onClick={() => setForgotOpen((o) => !o)}>
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Input id="signin-password" type={showSignInPassword ? 'text' : 'password'} autoComplete="current-password" value={signInPassword} onChange={(e) => setSignInPassword(e.target.value)} onKeyUp={onPwKey} className={`${field} pr-10`} />
                  <button type="button" onClick={() => setShowSignInPassword(!showSignInPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showSignInPassword ? 'Hide password' : 'Show password'}>
                    {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {capsLock && <p className="text-xs text-amber-600">Caps Lock is on.</p>}
                {forgotOpen && (
                  <p className="rounded-md bg-muted/60 p-2.5 text-xs text-muted-foreground animate-fade-in">
                    Password reset by email isn't available yet. If your Stellar wallet is linked, continue with Varial below; otherwise send us a note from Settings → Help & feedback.
                  </p>
                )}
              </div>
              <Button type="submit" className={`${field} w-full`} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Sign in
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-4" key="signup" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="signup-name">Name</Label>
                <Input id="signup-name" autoComplete="name" autoFocus placeholder="How should we call you?" value={signUpName} onChange={(e) => setSignUpName(e.target.value)} maxLength={60} className={field} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-email">Email</Label>
                <Input id="signup-email" type="email" autoComplete="email" placeholder="you@example.com" value={signUpEmail} onChange={(e) => setSignUpEmail(e.target.value)} className={`${field} ${emailValid === false ? 'border-destructive' : ''}`} />
                {emailValid === false && <p className="text-xs text-destructive">That email doesn't look right.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-password">Password</Label>
                <div className="relative">
                  <Input id="signup-password" type={showSignUpPassword ? 'text' : 'password'} autoComplete="new-password" value={signUpPassword} onChange={(e) => setSignUpPassword(e.target.value)} onKeyUp={onPwKey} className={`${field} pr-10`} />
                  <button type="button" onClick={() => setShowSignUpPassword(!showSignUpPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}>
                    {showSignUpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {capsLock && <p className="text-xs text-amber-600">Caps Lock is on.</p>}
                {signUpPassword && (
                  <div className="space-y-2 pt-1 animate-fade-in" aria-live="polite">
                    <div className="grid grid-cols-4 gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className={`h-1.5 rounded-full transition-colors duration-300 ${i < score ? (score <= 1 ? 'bg-red-500' : score === 2 ? 'bg-amber-500' : score === 3 ? 'bg-lime-500' : 'bg-green-500') : 'bg-muted'}`} />
                      ))}
                    </div>
                    <ul className="grid grid-cols-2 gap-1 text-xs">
                      {checks.map((c) => (
                        <li key={c.label} className={`flex items-center gap-1.5 transition-colors ${c.ok ? 'text-green-600' : 'text-muted-foreground'}`}>
                          <Check className={`h-3.5 w-3.5 ${c.ok ? 'opacity-100' : 'opacity-30'}`} /> {c.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <Button type="submit" className={`${field} w-full`} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Create account
              </Button>
              <p className="text-center text-xs text-muted-foreground">Your password is stored only as a secure hash. You can delete your account any time in Settings.</p>
            </form>
          )}

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>

          <div className="space-y-3">
            <Button type="button" variant="outline" className={`${field} w-full`} onClick={walletSignIn} disabled={walletBusy}>
              {walletBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />} Continue with Varial (Stellar wallet)
            </Button>
            {googleClientId && <div ref={googleButtonRef} className="flex justify-center" />}
          </div>

          <p className="text-center text-sm text-muted-foreground">
            <Link to={next} className="inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline">
              Continue without an account <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
