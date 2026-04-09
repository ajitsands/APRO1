import React, { createContext, useContext, useState, useEffect } from 'react';
import storage from '../services/storage';

interface AuthContextType {
  isAuth: boolean | null;
  login: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuth, setIsAuth] = useState<boolean | null>(null);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const userId = await storage.getItem('user_id');
    setIsAuth(!!userId);
  };

  const login = async (userId: string) => {
    await storage.setItem('user_id', userId);
    setIsAuth(true);
  };

  const logout = async () => {
    await storage.clear();
    setIsAuth(false);
  };

  return (
    <AuthContext.Provider value={{ isAuth, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
