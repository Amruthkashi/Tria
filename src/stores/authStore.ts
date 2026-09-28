import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { syncUserProfile } from '@/services/tripApi';
import { useTripStore } from '@/stores/tripStore';
import { useItineraryStore } from '@/stores/itineraryStore';
import type { Session, User } from '@supabase/supabase-js';

export type UserRole = 'agent' | 'user';

interface AuthState {
  user: User | null;
  session: Session | null;
  activeRole: UserRole | null;
  loading: boolean;
  error: string | null;
  infoMessage: string | null;
  profile: Record<string, any>;
  setActiveRole: (role: UserRole) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, username: string) => Promise<void>;
  demoLogin: () => void;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  clearError: () => void;
  clearInfo: () => void;
}

// Human-friendly error messages for Supabase error codes
function friendlyError(msg: string): string {
  if (msg.includes('Invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('Email not confirmed')) {
    return 'Please verify your email before signing in. Check your inbox.';
  }
  if (msg.includes('User already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('Password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (msg.includes('Unable to validate email address')) {
    return 'Please enter a valid email address.';
  }
  if (msg.includes('signup is disabled')) {
    return 'New sign ups are disabled. Please contact support.';
  }
  if (msg.includes('over_email_send_rate_limit')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return 'Network error. Please check your internet connection.';
  }
  return msg;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  activeRole: null,
  loading: false,
  error: null,
  infoMessage: null,
  profile: {},

  setActiveRole: async (role: UserRole) => {
    set({ activeRole: role });
    try {
      await AsyncStorage.setItem('tria_active_role', role);
    } catch {}
  },

  login: async (email: string, password: string) => {
    set({ loading: true, error: null, infoMessage: null });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;

      // Try to load extended profile from profiles table
      let profile: Record<string, any> = data.user?.user_metadata || {};
      try {
        const { data: dbProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user!.id)
          .single();
        if (dbProfile) profile = { ...profile, ...dbProfile };
      } catch { /* profiles table optional */ }

      set({ user: data.user, session: data.session, profile, loading: false });

      // Clear previous in-memory trips and load new user's trips immediately
      useTripStore.getState().clearTrips();
      useTripStore.getState().loadTrips(data.user.id);

      // Synchronize authenticated user profile with ASP.NET Core backend
      syncUserProfile().catch(() => {});
    } catch (e: any) {
      const msg = friendlyError(e.message || 'Login failed.');
      set({ loading: false, error: msg });
      throw new Error(msg);
    }
  },

  register: async (email: string, password: string, username: string) => {
    set({ loading: true, error: null, infoMessage: null });
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanUsername = username.trim();

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            full_name: cleanUsername,
            display_name: cleanUsername,
          },
        },
      });
      if (error) throw error;

      // Supabase may require email confirmation before session is created
      if (!data.session) {
        set({
          loading: false,
          infoMessage: `Account created! Check ${cleanEmail} for a confirmation link, then sign in.`,
        });
        return;
      }

      // Write to profiles table (optional — requires it to exist in Supabase)
      if (data.user) {
        try {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            username: cleanUsername,
            full_name: cleanUsername,
            email: cleanEmail,
            updated_at: new Date().toISOString(),
          });
        } catch { /* table may not exist yet */ }
      }

      set({
        user: data.user,
        session: data.session,
        profile: { username: cleanUsername, full_name: cleanUsername, email: cleanEmail },
        loading: false,
      });

      // Clear previous in-memory trips and load new user's trips
      useTripStore.getState().clearTrips();
      if (data.user?.id) {
        useTripStore.getState().loadTrips(data.user.id);
      }

      // Synchronize authenticated user profile with ASP.NET Core backend
      syncUserProfile().catch(() => {});
    } catch (e: any) {
      const msg = friendlyError(e.message || 'Registration failed.');
      set({ loading: false, error: msg });
      throw new Error(msg);
    }
  },

  demoLogin: () => {
    const currentRole = get().activeRole || 'user';
    const isAgent = currentRole === 'agent';
    const demoUser = {
      id: isAgent ? 'demo-agent-001' : 'demo-user-001',
      email: isAgent ? 'agent@tria.app' : 'traveler@tria.app',
      user_metadata: {
        username: isAgent ? 'sarah_agent' : 'voyager_demo',
        full_name: isAgent ? 'Sarah Jenkins' : 'Alex Voyager',
        role: currentRole,
      },
      app_metadata: { provider: 'demo' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    } as any;

    set({
      user: demoUser,
      session: { access_token: 'demo-token' } as any,
      profile: {
        username: isAgent ? 'sarah_agent' : 'voyager_demo',
        full_name: isAgent ? 'Sarah Jenkins' : 'Alex Voyager',
        email: isAgent ? 'agent@tria.app' : 'traveler@tria.app',
        role: currentRole,
      },
      loading: false,
      error: null,
      infoMessage: null,
    });

    useTripStore.getState().clearTrips();
  },

  logout: async () => {
    const userId = get().user?.id;
    try { await supabase.auth.signOut(); } catch { }
    // Note: activeRole is preserved so the login screen remembers the user's role preference
    set({ user: null, session: null, profile: {}, error: null, infoMessage: null });

    // Clear in-memory trips and user-specific local storage immediately
    useTripStore.getState().clearTrips(userId);
    useItineraryStore.getState().resetItinerary();
  },

  restoreSession: async () => {
    set({ loading: true });
    // Restore persisted role preference if present
    try {
      const storedRole = await AsyncStorage.getItem('tria_active_role');
      if (storedRole === 'agent' || storedRole === 'user') {
        set({ activeRole: storedRole });
      }
    } catch {}

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        let profile: Record<string, any> = session.user.user_metadata || {};
        try {
          const { data: dbProfile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();
          if (dbProfile) profile = { ...profile, ...dbProfile };
        } catch { }
        set({ user: session.user, session, profile, loading: false });

        // Load trips for the restored authenticated user
        useTripStore.getState().loadTrips(session.user.id);

        // Synchronize authenticated user profile with ASP.NET Core backend
        syncUserProfile().catch(() => {});
      } else {
        set({ loading: false });
        useTripStore.getState().clearTrips();
      }
    } catch {
      set({ loading: false });
      useTripStore.getState().clearTrips();
    }
  },

  clearError: () => set({ error: null }),
  clearInfo: () => set({ infoMessage: null }),
}));

