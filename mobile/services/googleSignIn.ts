import { AppState, Platform } from 'react-native';

// Google Sign-In needs native code, so it only works in a development build
// (NOT in Expo Go). The module is loaded lazily so Expo Go does not crash.

export const GOOGLE_WEB_CLIENT_ID =
  '346442698857-1mi57a81hi3i7crf2afu26n8ba1gjn78.apps.googleusercontent.com';

let configured = false;

function loadModule(): typeof import('@react-native-google-signin/google-signin') | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin');
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForActiveAppState(maxWaitMs = 800): Promise<void> {
  if (AppState.currentState === 'active') return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      sub.remove();
      resolve();
    }, maxWaitMs);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        clearTimeout(timer);
        sub.remove();
        resolve();
      }
    });
  });
}

function isNullActivityError(err: unknown): boolean {
  if (!err) return false;
  const code = typeof err === 'object' ? (err as { code?: string }).code : undefined;
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : String(err);
  const msg = rawMsg.toLowerCase();
  return code === 'NULL_PRESENTER' || msg.includes('current activity is null');
}

function ensureConfigured(mod: NonNullable<ReturnType<typeof loadModule>>): void {
  if (!configured) {
    mod.GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }
}

// Configure eagerly when module loads so New Architecture / Bridgeless binds cleanly
const initialMod = loadModule();
if (initialMod) {
  try {
    ensureConfigured(initialMod);
  } catch {
    // Will retry lazily inside getGoogleIdToken
  }
}

export async function getGoogleIdToken(): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error(
      'Đăng nhập Google chưa hỗ trợ trên bản Web. Bạn hãy đăng nhập bằng Email & Mật khẩu ở phía trên nhé!'
    );
  }
  const mod = loadModule();
  if (!mod) {
    throw new Error(
      'Đăng nhập Google cần bản development build (không chạy trong Expo Go). Hãy build bằng "npx expo run:android".'
    );
  }
  const { GoogleSignin, isSuccessResponse } = mod;
  ensureConfigured(mod);

  await waitForActiveAppState();

  const attemptSignIn = async () => {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    return GoogleSignin.signIn();
  };

  let response;
  try {
    response = await attemptSignIn();
  } catch (firstErr: unknown) {
    if (isNullActivityError(firstErr)) {
      await sleep(400);
      try {
        response = await attemptSignIn();
      } catch (retryErr: unknown) {
        if (isNullActivityError(retryErr)) {
          throw new Error(
            'Android chưa gắn lại màn hình sau khi Reload (lỗi Current activity is null). Hãy vuốt tắt hẳn app SplitMate rồi mở lại từ icon ngoài màn hình chính để đăng nhập Google nhé!'
          );
        }
        throw retryErr;
      }
    } else {
      throw firstErr;
    }
  }

  if (!isSuccessResponse(response)) {
    throw new Error('Bạn đã huỷ đăng nhập Google');
  }
  const idToken = response.data.idToken;
  if (!idToken) {
    throw new Error('Google không trả về ID token, kiểm tra lại Web client ID.');
  }
  return idToken;
}

export async function googleSignOut(): Promise<void> {
  const mod = loadModule();
  if (!mod) return;
  try {
    await mod.GoogleSignin.signOut();
  } catch {
    // ignore
  }
}
