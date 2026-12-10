// Google Sign-In needs native code, so it only works in a development build
// (NOT in Expo Go). The module is loaded lazily so Expo Go does not crash.

export const GOOGLE_WEB_CLIENT_ID =
  '346442698857-1mi57a81hi3i7crf2afu26n8ba1gjn78.apps.googleusercontent.com';

let configured = false;

function loadModule(): typeof import('@react-native-google-signin/google-signin') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin');
  } catch {
    return null;
  }
}

export async function getGoogleIdToken(): Promise<string> {
  const mod = loadModule();
  if (!mod) {
    throw new Error(
      'Đăng nhập Google cần bản development build (không chạy trong Expo Go). Hãy build bằng "npx expo run:android".'
    );
  }
  const { GoogleSignin, isSuccessResponse } = mod;

  if (!configured) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    configured = true;
  }

  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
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
