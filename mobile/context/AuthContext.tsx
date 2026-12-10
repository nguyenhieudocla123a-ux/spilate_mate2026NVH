import React, { createContext, useContext, useState } from 'react';
import { api, UserDto } from '../services/api';
import { getGoogleIdToken, googleSignOut } from '../services/googleSignIn';

interface AuthContextValue {
  token: string | null;
  user: UserDto | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInDemo: () => void;
  signInGoogle: () => Promise<void>;
  signOut: () => void;
  setUser: (user: UserDto) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserDto | null>(null);

  const signIn = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setToken(res.accessToken);
    setUser(res.user);
  };

  const signUp = async (name: string, email: string, password: string) => {
    const res = await api.register(name, email, password);
    setToken(res.accessToken);
    setUser(res.user);
  };

  const signInGoogle = async () => {
    const idToken = await getGoogleIdToken();
    const res = await api.googleLogin(idToken);
    setToken(res.accessToken);
    setUser(res.user);
  };

  const signInDemo = () => {
    setToken('demo-token');
    setUser({
      id: 'demo-user-1',
      name: 'Nguyễn Văn An',
      email: 'an@splitmate.vn',
      phoneNumber: '0901 234 567',
      bio: 'Chủ tịch chốt đơn • Pay trong 3s',
      bankBin: '970436',
      bankShortName: 'VCB',
      bankAccountNo: '1012345678',
      bankAccountName: 'NGUYEN VAN AN',
    });
  };

  const signOut = () => {
    googleSignOut();
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ token, user, signIn, signUp, signInDemo, signInGoogle, signOut, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
