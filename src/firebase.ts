import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  browserPopupRedirectResolver,
  type AuthProvider,
  type UserCredential,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  setLogLevel,
  Firestore
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Only log real Firestore errors (suppress noisy debug/info logs)
setLogLevel('error');

// Determine the active config based on host
const activeConfig = {
  ...firebaseConfig,
  authDomain: firebaseConfig.authDomain
};

const app = initializeApp(activeConfig);

const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-remixcoachingsch-384d86e5-5f79-424a-abbb-33bfb7406874';

let initializedDb: Firestore;
try {
  // Multi-tab IndexedDB persistence prevents exclusive lock hangs when multiple browser tabs are open
  initializedDb = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    },
    firestoreDatabaseId
  );
} catch (err) {
  console.warn('Multi-tab persistent cache unavailable; falling back to default Firestore instance.', err);
  initializedDb = getFirestore(app, firestoreDatabaseId);
}

export const db = initializedDb;

export const auth = getAuth(app);

let activePopupPromise: Promise<UserCredential> | null = null;

/**
 * Serializes Firebase Auth popup sign-in calls across the entire app so overlapping
 * PopupOperation instances never cancel each other and trigger @firebase/auth's
 * "INTERNAL ASSERTION FAILED: Pending promise was never set" double-reject bug.
 */
export async function safeSignInWithPopup(provider: AuthProvider): Promise<UserCredential> {
  if (activePopupPromise) {
    throw Object.assign(
      new Error('A sign-in popup is already open. Please complete or close the active window first.'),
      { code: 'auth/cancelled-popup-request' }
    );
  }

  let cleanupTimer: ReturnType<typeof setTimeout> | null = null;
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || '');
    if (msg.includes('Pending promise was never set')) {
      event.preventDefault();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('unhandledrejection', onUnhandledRejection);
  }

  const popupPromise = signInWithPopup(auth, provider, browserPopupRedirectResolver);
  activePopupPromise = popupPromise;

  try {
    return await popupPromise;
  } finally {
    if (activePopupPromise === popupPromise) {
      activePopupPromise = null;
    }
    if (typeof window !== 'undefined') {
      cleanupTimer = setTimeout(() => {
        window.removeEventListener('unhandledrejection', onUnhandledRejection);
        if (cleanupTimer) {
          cleanupTimer = null;
        }
      }, 500);
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}


