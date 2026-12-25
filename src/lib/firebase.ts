import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import type { AppUser } from '../types';

const SIMPLE_ID_DOMAIN = 'id.javasercher.local';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }
}

export { auth, db };

export function validateSimpleId(rawId: string): string | null {
  const trimmed = rawId.trim();
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(trimmed)) {
    return '簡易IDは半角英数字・ハイフン・アンダースコアの3〜24文字で入力してください';
  }
  return null;
}

export function simpleIdToEmail(simpleId: string): string {
  return `${simpleId.trim().toLowerCase()}@${SIMPLE_ID_DOMAIN}`;
}

export function emailToSimpleId(email: string | null): string | undefined {
  if (!email) return undefined;
  const suffix = `@${SIMPLE_ID_DOMAIN}`;
  if (email.toLowerCase().endsWith(suffix)) {
    return email.slice(0, -suffix.length);
  }
  return undefined;
}

export function mapFirebaseUser(user: FirebaseUser): AppUser {
  const simpleId = emailToSimpleId(user.email);
  const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return {
    uid: user.uid,
    displayName:
      user.displayName ||
      simpleId ||
      (user.email ? user.email.split('@')[0] : 'ユーザー'),
    email: simpleId ? null : user.email,
    authType: isGoogle ? 'google' : simpleId ? 'simple-id' : 'email',
    simpleId,
  };
}

export function translateAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'このメールアドレス（または簡易ID）は既に登録されています';
    case 'auth/invalid-email':
      return 'メールアドレスの形式が正しくありません';
    case 'auth/weak-password':
      return 'パスワードは6文字以上で入力してください';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ID / メールアドレス、またはパスワードが正しくありません';
    case 'auth/too-many-requests':
      return '試行回数が上限に達しました。しばらく待ってから再試行してください';
    case 'auth/popup-closed-by-user':
      return 'Googleログイン画面が閉じられました';
    case 'auth/popup-blocked':
      return 'ポップアップがブロックされました。ブラウザの設定を確認してください';
    case 'auth/operation-not-allowed':
      return 'Firebaseコンソールでこの認証方式が有効化されていません（DEPLOY.mdを参照）';
    default:
      return error instanceof Error ? error.message : '認証エラーが発生しました';
  }
}

export async function loginWithEmail(email: string, password: string): Promise<AppUser> {
  if (!auth) throw new Error('Firebaseが未設定です');
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return mapFirebaseUser(cred.user);
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<AppUser> {
  if (!auth) throw new Error('Firebaseが未設定です');
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return mapFirebaseUser(cred.user);
}

export async function loginWithSimpleId(simpleId: string, password: string): Promise<AppUser> {
  const err = validateSimpleId(simpleId);
  if (err) throw new Error(err);
  return loginWithEmail(simpleIdToEmail(simpleId), password);
}

export async function registerWithSimpleId(simpleId: string, password: string): Promise<AppUser> {
  const err = validateSimpleId(simpleId);
  if (err) throw new Error(err);
  return registerWithEmail(simpleIdToEmail(simpleId), password, simpleId.trim());
}

export async function loginWithGoogle(): Promise<AppUser> {
  if (!auth) throw new Error('Firebaseが未設定です');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return mapFirebaseUser(cred.user);
}

export async function logoutFirebase(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}
