import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { getAuth, type Auth } from 'firebase/auth';
import {
  disableNetwork,
  enableNetwork,
  getFirestore,
  initializeFirestore,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import {
  getMessaging,
  isSupported as isMessagingSupported,
  type Messaging,
} from 'firebase/messaging';

export const firebasePublicConfig = {
  apiKey: (import.meta.env ? import.meta.env.VITE_FIREBASE_API_KEY : '') || '',
  authDomain: (import.meta.env ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN : '') || '',
  databaseURL: (import.meta.env ? import.meta.env.VITE_FIREBASE_DATABASE_URL : '') || '',
  projectId: (import.meta.env ? import.meta.env.VITE_FIREBASE_PROJECT_ID : '') || '',
  storageBucket: (import.meta.env ? import.meta.env.VITE_FIREBASE_STORAGE_BUCKET : '') || '',
  messagingSenderId: (import.meta.env ? import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID : '') || '',
  appId: (import.meta.env ? import.meta.env.VITE_FIREBASE_APP_ID : '') || '',
  measurementId: (import.meta.env ? import.meta.env.VITE_FIREBASE_MEASUREMENT_ID : '') || '',
};

export const firebaseVapidKey = (import.meta.env ? import.meta.env.VITE_FIREBASE_VAPID_KEY : '') || '';
export const isFirebaseConfigured = Boolean(
  firebasePublicConfig.apiKey && firebasePublicConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let analytics: Analytics | null = null;
let analyticsInitPromise: Promise<Analytics | null> | null = null;
let functionsInstance: Functions | null = null;
let messagingInstance: Messaging | null = null;

function createFirestoreInstance(firebaseApp: FirebaseApp): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(firebaseApp);
  }
  setLogLevel('silent');

  let instance: Firestore;
  try {
    instance = initializeFirestore(firebaseApp, {
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    });
  } catch {
    instance = getFirestore(firebaseApp);
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    void disableNetwork(instance).catch(() => {});
  }
  window.addEventListener('offline', () => {
    void disableNetwork(instance).catch(() => {});
  });
  window.addEventListener('online', () => {
    void enableNetwork(instance).catch(() => {});
  });

  return instance;
}

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApp() : initializeApp(firebasePublicConfig);
    auth = getAuth(app);
    db = createFirestoreInstance(app);
    functionsInstance = getFunctions(app);

    if (typeof window !== 'undefined' && firebasePublicConfig.measurementId) {
      analyticsInitPromise = isAnalyticsSupported()
        .then((supported) => {
          if (supported && app) {
            analytics = getAnalytics(app);
            return analytics;
          }
          return null;
        })
        .catch(() => null);
    }
  } catch (err) {
    console.warn('Firebase initialization skipped:', err);
  }
}

export async function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (analytics) return analytics;
  if (!analyticsInitPromise) return null;
  return analyticsInitPromise;
}

export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (!app || typeof window === 'undefined') return null;
  if (messagingInstance) return messagingInstance;
  try {
    const supported = await isMessagingSupported();
    if (!supported) return null;
    messagingInstance = getMessaging(app);
    return messagingInstance;
  } catch {
    return null;
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Google Sign-In blocked for "${host}". Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google Sign-In popup. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase Auth. Please check your connection and try again.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Google sign-in failed. Please verify Firebase Auth settings.';
  }
}

export { analytics, auth, db, functionsInstance };
