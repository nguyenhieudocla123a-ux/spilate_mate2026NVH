import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { api, UserDto } from '../services/api';
import { getGoogleIdToken, googleSignOut } from '../services/googleSignIn';

export type BootStatus = 'checking' | 'ready' | 'error';

const TOKEN_STORAGE_KEY = 'splitmate_access_token';
const BOOT_TIMEOUT_MS = 5500;

function readStoredToken(): string | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

function writeStoredToken(value: string | null): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      if (value) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, value);
      } else {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TIMEOUT')), ms);
    promise
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

interface AuthContextValue {
  token: string | null;
  user: UserDto | null;
  bootStatus: BootStatus;
  bootMessage: string | null;
  retryBootstrap: () => void;
  skipBootstrapToLogin: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => void;
  setUser: (user: UserDto) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserDto | null>(null);
  const [bootStatus, setBootStatus] = useState<BootStatus>('checking');
  const [bootMessage, setBootMessage] = useState<string | null>(null);

  const runBootstrap = useCallback(async () => {
    const saved = readStoredToken();
    if (!saved) {
      setBootStatus('ready');
      setBootMessage(null);
      return;
    }

    setBootStatus('checking');
    setBootMessage('Đang xác thực phiên đăng nhập...');
    try {
      const me = await withTimeout(api.me(saved), BOOT_TIMEOUT_MS);
      setToken(saved);
      setUser(me);
      setBootStatus('ready');
      setBootMessage(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      const lower = msg.toLowerCase();
      const isAuthInvalid =
        lower.includes('401') ||
        lower.includes('403') ||
        lower.includes('unauthorized') ||
        lower.includes('hết hạn');
      if (isAuthInvalid) {
        writeStoredToken(null);
        setToken(null);
        setUser(null);
        setBootStatus('ready');
        setBootMessage(null);
      } else {
        setBootStatus('error');
        setBootMessage(
          msg === 'TIMEOUT'
            ? 'Kết nối máy chủ quá thời gian. Vui lòng thử lại.'
            : 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng.'
        );
      }
    }
  }, []);

  useEffect(() => {
    runBootstrap();
  }, [runBootstrap]);

  const retryBootstrap = useCallback(() => {
    runBootstrap();
  }, [runBootstrap]);

  const skipBootstrapToLogin = useCallback(() => {
    writeStoredToken(null);
    setToken(null);
    setUser(null);
    setBootStatus('ready');
    setBootMessage(null);
  }, []);

  const signIn = async (email: string, password: string) => {
    const res = await api.login(email, password);
    writeStoredToken(res.accessToken);
    setToken(res.accessToken);
    setUser(res.user);
    setBootStatus('ready');
    setBootMessage(null);
  };

  const signUp = async (name: string, email: string, password: string) => {
    const res = await api.register(name, email, password);
    writeStoredToken(res.accessToken);
    setToken(res.accessToken);
    setUser(res.user);
    setBootStatus('ready');
    setBootMessage(null);
  };

  const signInGoogle = async () => {
    const idToken = await getGoogleIdToken();
    const res = await api.googleLogin(idToken);
    writeStoredToken(res.accessToken);
    setToken(res.accessToken);
    setUser(res.user);
    setBootStatus('ready');
    setBootMessage(null);
  };

  const signOut = () => {
    googleSignOut();
    writeStoredToken(null);
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        bootStatus,
        bootMessage,
        retryBootstrap,
        skipBootstrapToLogin,
        signIn,
        signUp,
        signInGoogle,
        signOut,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
