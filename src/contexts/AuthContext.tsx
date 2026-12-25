import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { apiClient, SESSION_ENDED_EVENT } from '@/lib/api';
import { attributionParams } from '@/lib/attribution';

/** The signed-in account, from GET /api/auth/me. */
interface User {
  id: number;
  email: string | null;
  username: string | null;
  role: 'admin' | 'user' | string;
  profile_picture?: string | null;
  wallet_address?: string | null;
  /** username, else the email's name, else a short wallet address. */
  displayName: string;
  /** Stable seed for the generated avatar. */
  avatarSeed: string;
  /** Kept for older components: the display name. */
  firstName?: string;
  lastName?: string;
}

/** A linked way to sign in (google, github) or a linked wallet. */
export interface Identity {
  provider: 'google' | 'github' | 'wallet' | string;
  subject: string;
  email: string | null;
  display_name: string | null;
  created_at: number;
}

export type Provider = 'google' | 'github';

type RawUser = Omit<User, 'displayName' | 'avatarSeed'>;

interface MeResponse {
  /** null when signed out. */
  data: { user: RawUser; identities: Identity[]; needs_onboarding: boolean } | null;
}

function normalize(raw: RawUser): User {
  const wallet = raw.wallet_address ?? null;
  const displayName =
    raw.username?.trim() ||
    raw.email?.split('@')[0] ||
    (wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'BlocRA user');
  return {
    ...raw,
    id: Number(raw.id),
    displayName,
    firstName: displayName,
    lastName: '',
    avatarSeed: wallet || raw.email || String(raw.id ?? 'user'),
  };
}

interface Profile extends User {
  fullName?: string;
}
export type { User as AccountUser };

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  identities: Identity[];
  /** The "How did you hear about BlocRA?" question is unanswered. */
  needsOnboarding: boolean;
  isAdmin: boolean;
  /** True until the first /auth/me answer. */
  loading: boolean;
  /** Full-page redirect to Google or GitHub; comes back to `next`. */
  signInWith: (provider: Provider, next?: string) => void;
  /** Add Google or GitHub to the signed-in account; comes back to `next`. */
  linkProvider: (provider: Provider, next?: string) => void;
  unlink: (provider: string) => Promise<void>;
  signOut: () => Promise<void>;
  answerOnboarding: (heardAbout: string) => Promise<void>;
  updateProfile: (updates: { username?: string; profile_picture?: string }) => Promise<{ error: unknown }>;
  /** Re-reads the account (after a picture upload, wallet link, ...). */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

function safeNext(next: string | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/app';
}

function startUrl(provider: Provider, next: string | undefined, link: boolean): string {
  const q = new URLSearchParams({ next: safeNext(next), ...attributionParams() });
  if (link) q.set('link', '1');
  return `/api/auth/${provider}/start?${q}`;
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const me = await apiClient.get<MeResponse>('/auth/me');
      if (!me.data) throw new Error('signed out');
      setUser(normalize(me.data.user));
      setIdentities(me.data.identities);
      setNeedsOnboarding(me.data.needs_onboarding);
    } catch {
      // Signed out (or the session ended), or the API is unreachable.
      setUser(null);
      setIdentities([]);
      setNeedsOnboarding(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile().finally(() => setLoading(false));
  }, [refreshProfile]);

  // Any 401 means the server no longer knows this session: re-check, which
  // clears the user so pages show their signed-out state and Sign in.
  useEffect(() => {
    const onEnded = () => { void refreshProfile(); };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
  }, [refreshProfile]);

  const signInWith = (provider: Provider, next?: string) => {
    window.location.assign(startUrl(provider, next, false));
  };

  const linkProvider = (provider: Provider, next?: string) => {
    window.location.assign(startUrl(provider, next ?? '/app/settings?tab=accounts', true));
  };

  const unlink = async (provider: string) => {
    await apiClient.request(`/auth/identities/${encodeURIComponent(provider)}`, { method: 'DELETE' });
    await refreshProfile();
  };

  const signOut = async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setUser(null);
      setIdentities([]);
      setNeedsOnboarding(false);
    }
  };

  const answerOnboarding = async (heardAbout: string) => {
    await apiClient.post('/auth/onboarding', { heard_about: heardAbout });
    setNeedsOnboarding(false);
  };

  const updateProfile = async (updates: { username?: string; profile_picture?: string }) => {
    try {
      const response = await apiClient.request<{ data?: { user?: RawUser } }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      if (response?.data?.user) setUser(normalize(response.data.user));
      return { error: null };
    } catch (error) {
      return { error };
    }
  };

  const profile: Profile | null = user ? { ...user, fullName: user.displayName } : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        identities,
        needsOnboarding,
        isAdmin: user?.role === 'admin',
        loading,
        signInWith,
        linkProvider,
        unlink,
        signOut,
        answerOnboarding,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
