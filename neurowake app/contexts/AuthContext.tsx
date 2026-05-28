import React, { useState, createContext, useContext, useEffect, useMemo } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  session: Session | null;
  loading: boolean;
  isResettingPassword: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  verifyOtpForRecovery: (email: string, token: string) => Promise<void>;
  updatePasswordAfterRecovery: (newPassword: string) => Promise<void>;
  completePasswordReset: () => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  user: null,
  session: null,
  loading: true,
  isResettingPassword: false,
  signIn: async () => {},
  signUp: async () => {},
  signOut: async () => {},
  resetPassword: async () => {},
  verifyOtpForRecovery: async () => {},
  updatePasswordAfterRecovery: async () => {},
  completePasswordReset: () => {},
});

export const useAuth = () => useContext(AuthContext);
// export user id 
export const useAuthUserId = () => {
  const { user } = useAuth();
  return user?.id || null;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  useEffect(() => {
    // Get initial session with error handling
    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.warn('Auth session error:', error);
          // Don't throw, just set to null session
        }
        
        setSession(session);
        setUser(session?.user ?? null);
      } catch (error) {
        console.warn('Failed to get initial session:', error);
        // Set to null session on error
        setSession(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();

    // Listen for auth changes with error handling
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      try {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      } catch (error) {
        console.warn('Auth state change error:', error);
        // Don't crash, just update state safely
        setSession(null);
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      try {
        subscription.unsubscribe();
      } catch (error) {
        console.warn('Error unsubscribing from auth changes:', error);
      }
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw error;
    }
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });

    if (error) {
      throw error;
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    
    if (error) {
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'neurowake://reset-password',
    });
    if (error) {
      throw error;
    }
  };

  const verifyOtpForRecovery = async (email: string, token: string) => {
    setIsResettingPassword(true);
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'recovery',
    });
    if (error) {
      setIsResettingPassword(false);
      throw error;
    }
    // Don't reset the flag here - user needs to complete password update
  };

  const updatePasswordAfterRecovery = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      throw error;
    }
  };

  const completePasswordReset = () => {
    setIsResettingPassword(false);
  };

  const value = useMemo(
    () => ({
      isAuthenticated: !!session && !isResettingPassword,
      user,
      session,
      loading,
      isResettingPassword,
      signIn,
      signUp,
      signOut,
      resetPassword,
      verifyOtpForRecovery,
      updatePasswordAfterRecovery,
      completePasswordReset,
    }),
    [session, user, loading, isResettingPassword]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}