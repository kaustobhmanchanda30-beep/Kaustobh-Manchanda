import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

const authGate = document.getElementById('authGate');
const appShell = document.getElementById('appShell');
const authChecking = document.getElementById('authChecking');
const authSignInBox = document.getElementById('authSignInBox');
const googleLoginBtn = document.getElementById('googleLoginBtn') as HTMLButtonElement | null;
const googleBtnLabel = document.getElementById('googleBtnLabel');
const authErrorBox = document.getElementById('authErrorBox');
const authThemeToggle = document.getElementById('authThemeToggle') as HTMLButtonElement | null;
const mainThemeToggle = document.getElementById('themeToggleBtn') as HTMLButtonElement | null;
const authUserName = document.getElementById('authUserName');
const authUserAvatar = document.getElementById('authUserAvatar') as HTMLImageElement | null;
const authUserFallback = document.getElementById('authUserFallback');
const signOutBtn = document.getElementById('signOutBtn') as HTMLButtonElement | null;

let isSigningIn = false;

function setAuthError(message: string | null): void {
  if (!authErrorBox) return;
  if (!message) {
    authErrorBox.hidden = true;
    authErrorBox.textContent = '';
  } else {
    authErrorBox.hidden = false;
    authErrorBox.textContent = message;
  }
}

function setButtonLoading(loading: boolean): void {
  isSigningIn = loading;
  if (!googleLoginBtn) return;
  googleLoginBtn.disabled = loading;
  googleLoginBtn.classList.toggle('is-loading', loading);
  if (googleBtnLabel) {
    googleBtnLabel.textContent = loading ? 'Connecting to Google...' : 'Continue with Google';
  }
}

function getFriendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing Google authentication.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'A Google sign-in window is already open. Please finish signing in there.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network connection failed while contacting Google Sign-In. Check your connection and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Firebase Google Sign-In.';
  }
  return err instanceof Error && err.message
    ? err.message
    : 'Unable to sign in with Google right now. Please try again.';
}

async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const uid = user.uid.slice(0, 128);
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const displayName = (user.displayName || user.email.split('@')[0] || 'HR User').slice(0, 120);
  const email = user.email.slice(0, 254);
  const photoURL = (user.photoURL || '').slice(0, 500);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        lastLoginAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}

function updateUserBadge(user: User): void {
  const label = user.displayName || user.email || 'Signed in';
  if (authUserName) {
    authUserName.textContent = label;
    authUserName.title = user.email || label;
  }
  const initial = label.trim().charAt(0).toUpperCase() || 'U';
  if (authUserFallback) {
    authUserFallback.textContent = initial;
  }
  if (authUserAvatar && authUserFallback) {
    if (user.photoURL) {
      authUserAvatar.src = user.photoURL;
      authUserAvatar.alt = label;
      authUserAvatar.hidden = false;
      authUserFallback.hidden = true;
      authUserAvatar.onerror = () => {
        authUserAvatar.hidden = true;
        authUserFallback.hidden = false;
      };
    } else {
      authUserAvatar.hidden = true;
      authUserFallback.hidden = false;
    }
  }
}

function setCheckingVisible(visible: boolean): void {
  if (!authChecking) return;
  authChecking.hidden = !visible;
  authChecking.style.display = visible ? 'flex' : 'none';
}

function showLoggedOutView(): void {
  setCheckingVisible(false);
  if (authSignInBox) {
    authSignInBox.hidden = false;
    authSignInBox.style.display = 'block';
  }
  if (authGate) authGate.hidden = false;
  if (appShell) appShell.hidden = true;
  document.body.classList.remove('is-authenticated');
}

function showAuthenticatedView(user: User): void {
  updateUserBadge(user);
  setCheckingVisible(false);
  if (authGate) authGate.hidden = true;
  if (appShell) appShell.hidden = false;
  document.body.classList.add('is-authenticated');
  window.dispatchEvent(new CustomEvent('attritionlens:unlocked'));
}

if (googleLoginBtn) {
  googleLoginBtn.addEventListener('click', async () => {
    if (isSigningIn) return;
    setAuthError(null);
    setButtonLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(getFriendlyAuthError(err));
    } finally {
      setButtonLoading(false);
    }
  });
}

if (signOutBtn) {
  signOutBtn.addEventListener('click', async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  });
}

if (authThemeToggle && mainThemeToggle) {
  authThemeToggle.addEventListener('click', () => {
    mainThemeToggle.click();
    const isDark = document.documentElement.classList.contains('dark');
    authThemeToggle.textContent = isDark ? '☀️' : '🌙';
  });
}

let authResolved = false;
const authCheckFallbackTimer = window.setTimeout(() => {
  if (!authResolved) {
    showLoggedOutView();
  }
}, 1200);

onAuthStateChanged(
  auth,
  (user) => {
    authResolved = true;
    window.clearTimeout(authCheckFallbackTimer);
    if (mainThemeToggle && authThemeToggle) {
      const isDark = document.documentElement.classList.contains('dark');
      authThemeToggle.textContent = isDark ? '☀️' : '🌙';
    }
    if (!user) {
      showLoggedOutView();
      return;
    }
    setAuthError(null);
    showAuthenticatedView(user);
    void syncUserProfile(user).catch((err) => {
      console.error('Profile sync error:', err);
    });
  },
  (err) => {
    authResolved = true;
    window.clearTimeout(authCheckFallbackTimer);
    showLoggedOutView();
    setAuthError(getFriendlyAuthError(err));
  },
);

