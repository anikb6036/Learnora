/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { auth, safeSignInWithPopup } from './firebase';

export const MEET_SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/meetings.space.settings',
];

export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.addons.student',
  'https://www.googleapis.com/auth/classroom.addons.teacher',
  'https://www.googleapis.com/auth/classroom.announcements',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.me.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
  'https://www.googleapis.com/auth/classroom.profile.photos',
  'https://www.googleapis.com/auth/classroom.push-notifications',
  'https://www.googleapis.com/auth/classroom.rosters',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.students.readonly',
  'https://www.googleapis.com/auth/classroom.topics',
  'https://www.googleapis.com/auth/classroom.topics.readonly',
];

export const SCOPES = [...MEET_SCOPES, ...CLASSROOM_SCOPES];

let isSigningIn = false;
// In-memory cache ONLY (never persisted to localStorage or sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceUser: User | null = null;

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedWorkspaceAccessToken) {
      cachedWorkspaceUser = user;
      onAuthSuccess?.(user, cachedWorkspaceAccessToken);
    } else if (!isSigningIn) {
      cachedWorkspaceAccessToken = null;
      cachedWorkspaceUser = user;
      onAuthFailure?.();
    }
  });
};

export interface WorkspaceSignInOptions {
  forceConsent?: boolean;
  scopes?: string[];
}

export const signInWithGoogleWorkspace = async (
  options?: WorkspaceSignInOptions
): Promise<{ user: User; accessToken: string }> => {
  if (isSigningIn) {
    throw Object.assign(
      new Error('A Google sign-in window is already open. Please finish or close it first.'),
      { code: 'auth/cancelled-popup-request' }
    );
  }
  try {
    isSigningIn = true;
    const provider = new GoogleAuthProvider();
    const requestedScopes = options?.scopes && options.scopes.length > 0 ? options.scopes : SCOPES;
    for (const scope of requestedScopes) {
      provider.addScope(scope);
    }
    provider.setCustomParameters({
      prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
      include_granted_scopes: 'true',
    });

    const result = await safeSignInWithPopup(provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in completed, but no Google Workspace access token was returned.');
    }

    cachedWorkspaceAccessToken = credential.accessToken;
    cachedWorkspaceUser = result.user;
    return { user: result.user, accessToken: cachedWorkspaceAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const verifyWorkspaceTokenScopes = async (
  accessToken: string,
  requiredScopes: string[]
): Promise<{ ok: boolean; missingScopes: string[] }> => {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return { ok: true, missingScopes: [] };
    }
    const data = await res.json();
    const granted = new Set(String(data?.scope || '').split(/\s+/).filter(Boolean));
    const missingScopes = requiredScopes.filter((s) => !granted.has(s));
    return { ok: missingScopes.length === 0, missingScopes };
  } catch {
    return { ok: true, missingScopes: [] };
  }
};

export const isInsufficientScopeError = (err: any): boolean => {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    err?.status === 403 &&
    (msg.includes('insufficient') || msg.includes('scope') || msg.includes('permission'))
  ) || msg.includes('insufficient authentication scopes');
};

export const getWorkspaceAccessToken = (): string | null => {
  return cachedWorkspaceAccessToken;
};

export const clearWorkspaceAccessTokenCache = (): void => {
  cachedWorkspaceAccessToken = null;
};

export const getWorkspaceUser = (): User | null => {
  return cachedWorkspaceUser;
};

export const clearWorkspaceToken = async (signOutFirebase = false): Promise<void> => {
  cachedWorkspaceAccessToken = null;
  if (signOutFirebase) {
    await auth.signOut();
    cachedWorkspaceUser = null;
  }
};
