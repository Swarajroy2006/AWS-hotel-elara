import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCurrentProfile,
  signIn as authenticate,
  signOut as endSession,
} from '../services/api/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [groups, setGroups] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const refreshUser = useCallback(async () => {
    try {
      const result = await getCurrentProfile();
      setUser(result.profile);
      setGroups(result.groups || []);
      setIsAdmin(Boolean(result.isAdmin));
      setAuthError('');
      return result;
    } catch (error) {
      setUser(null);
      setGroups([]);
      setIsAdmin(false);
      if (error.response?.status !== 401) {
        setAuthError(
          error.response?.data?.error?.message ||
            'Unable to verify your session. Check the API connection and try again.'
        );
      }
      if (error.response?.status === 401) return null;
      throw error;
    }
  }, []);

  useEffect(() => {
    refreshUser()
      .catch((error) => console.error('Unable to verify the current session.', error))
      .finally(() => setLoading(false));
  }, [refreshUser]);

  const signIn = useCallback(
    async (credentials, options) => {
      await authenticate(credentials, options);
      return refreshUser();
    },
    [refreshUser]
  );

  const signOut = useCallback(async () => {
    await endSession();
    setUser(null);
    setGroups([]);
    setIsAdmin(false);
  }, []);

  const value = useMemo(
    () => ({
      user,
      groups,
      loading,
      authError,
      isAdmin,
      signIn,
      signOut,
      refreshUser,
    }),
    [user, groups, loading, authError, isAdmin, signIn, signOut, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within an AuthProvider');
  return value;
}
