import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { apiClient } from '@/lib/api';

/** The signed-in account, as /api/auth/profile returns it. */
interface User {
  id: number;
  email: string | null;
  username: string | null;
  role: 'admin' | 'creator' | 'analyst' | string;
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

type RawUser = Omit<User, 'displayName' | 'avatarSeed'> & { _id?: string };

function normalize(raw: RawUser): User {
  const wallet = raw.wallet_address ?? null;
  const displayName =
    raw.username?.trim() ||
    raw.email?.split('@')[0] ||
    (wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'BlocRA user');
  return {
    ...raw,
    id: Number(raw.id ?? raw._id),
    displayName,
    firstName: displayName,
    lastName: '',
    avatarSeed: wallet || raw.email || String(raw.id ?? 'user'),
  };
}

/** Shape of /api/auth/register, /login and /google responses. */
interface AuthResult {
  success: boolean;
  token?: string;
}

interface Profile extends User {
  fullName?: string;
}
export type { User as AccountUser };

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (
    email: string,
    password: string,
    userData?: { firstName?: string; lastName?: string; role?: 'analyst' | 'creator' }
  ) => Promise<{ error: any; isNew?: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signInWithGoogle: (token: string, role?: 'analyst' | 'creator') => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: { username?: string; email?: string; profile_picture?: string }) => Promise<{ error: any }>;
  /** Re-reads the account (after a picture upload, wallet sign-in, ...). */
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async () => {
    try {
      // Drop any profile left by the old local demo sign-in.
      localStorage.removeItem('demo_user');

      // GET /api/auth/profile -> { success, data: { user } }
      const response = await apiClient.request<{ data?: { user?: RawUser } }>('/auth/profile');
      if (response?.data?.user) {
        const userData = normalize(response.data.user);
        setUser(userData);
        setProfile({ ...userData, fullName: userData.displayName });
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      localStorage.removeItem('auth_token');
      localStorage.removeItem('demo_user');
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        const token = localStorage.getItem('auth_token');
        if (token) await fetchProfile();
      } catch (error) {
        console.error('Error loading session:', error);
        localStorage.removeItem('auth_token');
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  const signUp = async (
    email: string,
    password: string,
    userData?: { firstName?: string; lastName?: string; role?: 'analyst' | 'creator' }
  ) => {
    // No global loading flag here: it is for the initial session check, and
    // toggling it unmounts the sign-in page (and its error message).
    try {
      // POST /api/auth/register -> { success, token, user }
      const response = await apiClient.request<AuthResult>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          username: [userData?.firstName, userData?.lastName].filter(Boolean).join(' ') || undefined,
        }),
      });
      if (response?.token) {
        apiClient.setToken(response.token);
        await fetchProfile();
      }
      return { error: null, isNew: true };
    } catch (error: any) {
      return { error };
    }
  };

  const signIn = async (email: string, password: string) => {
    // No global loading flag here: it is for the initial session check, and
    // toggling it unmounts the sign-in page (and its error message).
    try {
      // POST /api/auth/login -> { success, token, user }
      const response = await apiClient.request<AuthResult>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (response?.token) {
        apiClient.setToken(response.token);
        await fetchProfile();
      }
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const signInWithGoogle = async (token: string, role?: 'analyst' | 'creator') => {
    // No global loading flag here: it is for the initial session check, and
    // toggling it unmounts the sign-in page (and its error message).
    try {
      // POST /api/auth/google -> { success, token, user }
      const response = await apiClient.request<AuthResult>('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ token, role }),
      });
      if (response?.token) {
        apiClient.setToken(response.token);
        await fetchProfile();
      }
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const signOut = async () => {
    try {
      setLoading(true);
      localStorage.removeItem('auth_token');
      localStorage.removeItem('demo_user');
      setUser(null);
      setProfile(null);
    } catch (error) {
      console.error('Error signing out:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (updates: { username?: string; email?: string; profile_picture?: string }) => {
    try {
      // PUT /api/auth/profile -> { success, data: { user } }
      const response = await apiClient.request<{ data?: { user?: RawUser } }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      if (response?.data?.user) {
        const userData = normalize(response.data.user);
        setUser(userData);
        setProfile({ ...userData, fullName: userData.displayName });
      }
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const value: AuthContextType = {
    user,
    profile,
    loading,
    signUp,
    signIn,
    signInWithGoogle,
    signOut,
    updateProfile,
    refreshProfile: fetchProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};