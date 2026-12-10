import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase';

import {
  DEMO_COMPANY_CODE,
  DEMO_DRIVER_EMAIL,
  DEMO_DRIVER_ID,
  DEMO_MANAGER_EMAIL,
  DEMO_MANAGER_ID,
  DEMO_PASSWORD,
  demoCompanies,
} from '../data/seed';
import { sha256 } from '../lib/utils';
import { registerCompanyWithManager } from '../services/companies';
import { stopBackgroundLiveLocation } from '../services/liveLocations';
import { readJson, removeKey, storageKeys, writeJson } from '../services/storage';
import type { Company, Role, SessionUser, UserRecord } from '../types';

type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'profileRequired';

type RegisterInput = {
  name: string;
  email: string;
  password: string;
  role: Role;
  companyCode?: string;
  companyName?: string;
};

type AuthContextValue = {
  status: AuthStatus;
  user: SessionUser | null;
  profileIssue: string | null;
  emailVerified: boolean;
  login: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  loginDemo: (role: Role) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeEmail(email: string) {
  return email.trim().toLocaleLowerCase('tr-TR');
}

async function hashPassword(password: string, salt: string) {
  return sha256(`${salt}::${password}`);
}

async function buildSeedUser(input: {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyCode: string;
  companyName: string;
}): Promise<UserRecord> {
  const salt = `seed-${input.id}`;
  return {
    ...input,
    passwordHash: await hashPassword(DEMO_PASSWORD, salt),
    salt,
    verified: true,
    createdAt: new Date().toISOString(),
  };
}

async function ensureSeedData() {
  const companies = await readJson<Company[]>(storageKeys.companies, []);
  if (companies.length === 0) {
    await writeJson(storageKeys.companies, demoCompanies);
  }

  const users = await readJson<UserRecord[]>(storageKeys.users, []);
  if (users.length > 0) return;

  const seedUsers = await Promise.all([
    buildSeedUser({
      id: DEMO_DRIVER_ID,
      name: 'Emre Yılmaz',
      email: DEMO_DRIVER_EMAIL,
      role: 'driver',
      companyCode: DEMO_COMPANY_CODE,
      companyName: 'Seferî Lojistik',
    }),
    buildSeedUser({
      id: DEMO_MANAGER_ID,
      name: 'Deniz Kaya',
      email: DEMO_MANAGER_EMAIL,
      role: 'manager',
      companyCode: DEMO_COMPANY_CODE,
      companyName: 'Seferî Lojistik',
    }),
  ]);

  await writeJson(storageKeys.users, seedUsers);
}

function toSession(user: UserRecord): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyCode: user.companyCode,
    companyName: user.companyName,
    createdAt: user.createdAt,
  };
}

function authError(message: string) {
  return new Error(message);
}

function friendlyAuthError(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return authError('E-posta veya şifre hatalı. Bilgilerinizi kontrol edin.');
  }
  if (code === 'auth/too-many-requests') return authError('Çok fazla deneme yapıldı. Bir süre sonra tekrar deneyin.');
  if (code === 'auth/network-request-failed') return authError('Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.');
  if (code === 'auth/weak-password') return authError('Şifre en az 6 karakter olmalı.');
  if (code === 'auth/operation-not-allowed') return authError('Firebase Console üzerinde e-posta ve şifre girişi etkin değil.');
  if (code === 'auth/email-already-in-use') return authError('Bu e-posta ile zaten bir hesap var.');
  if (code === 'auth/invalid-email') return authError('Geçerli bir e-posta adresi girin.');
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return authError('Hesap açıldı ancak şirket profiliniz kaydedilemedi. Yöneticiyle iletişime geçin.');
  }
  if (code === 'unavailable' || code === 'firestore/unavailable') {
    return authError('Firebase bağlantısı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.');
  }
  return error instanceof Error ? error : authError('Kimlik doğrulama işlemi tamamlanamadı.');
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profileIssue, setProfileIssue] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);

  useEffect(() => {
    let mounted = true;
    let currentRequest = 0;
    void ensureSeedData();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const requestId = ++currentRequest;
      const demoId = await readJson<string | null>('@seferi/demo-session:v1', null);
      if (!mounted || requestId !== currentRequest) return;

      if (demoId) {
        const users = await readJson<UserRecord[]>(storageKeys.users, []);
        if (!mounted || requestId !== currentRequest) return;
        const demo = users.find((item) => item.id === demoId && item.id.startsWith('usr_demo_'));
        if (demo) {
          setProfileIssue(null);
          setEmailVerified(true);
          setUser(toSession(demo));
          setStatus('signedIn');
          return;
        }
      }

      if (!firebaseUser) {
        await stopBackgroundLiveLocation().catch((error) => {
          console.warn('[auth] çıkış sonrası arka plan konumu durdurulamadı', error);
        });
        if (!mounted || requestId !== currentRequest) return;
        setUser(null);
        setProfileIssue(null);
        setEmailVerified(false);
        setStatus('signedOut');
        return;
      }

      try {
        await firebaseUser.reload();
        const verifiedUser = auth.currentUser ?? firebaseUser;
        if (!mounted || requestId !== currentRequest) return;
        setEmailVerified(verifiedUser.emailVerified);
        if (!verifiedUser.emailVerified) {
          setUser(null);
          setProfileIssue('E-posta adresinizi doğrulamak için gönderdiğimiz bağlantıyı açın. Ardından yeniden giriş yapın.');
          setStatus('profileRequired');
          return;
        }

        await verifiedUser.getIdToken(true);
        const profileSnapshot = await getDoc(doc(db, 'users', verifiedUser.uid));
        if (!mounted || requestId !== currentRequest) return;
        const profile = profileSnapshot.data();

        let managerSetupError: string | null = null;
        if (profile?.accountStatus === 'pending' && profile?.requestedRole === 'manager' && profile?.requestedCompanyName) {
          try {
            await registerCompanyWithManager({
              managerUid: verifiedUser.uid,
              managerName: profile.name ?? verifiedUser.displayName ?? 'Şirket Yetkilisi',
              companyName: profile.requestedCompanyName,
            });
            const refreshedSnap = await getDoc(doc(db, 'users', verifiedUser.uid));
            const refreshedData = refreshedSnap.data();
            if (refreshedData?.accountStatus === 'active') {
              setProfileIssue(null);
              setUser({
                id: verifiedUser.uid,
                name: refreshedData.name,
                email: verifiedUser.email ?? '',
                role: 'manager',
                companyCode: refreshedData.companyCode,
                companyName: refreshedData.companyName,
                createdAt: refreshedData.createdAt ?? new Date().toISOString(),
              });
              setStatus('signedIn');
              return;
            }
          } catch (companyInitErr) {
            managerSetupError = companyInitErr instanceof Error
              ? companyInitErr.message
              : 'Şirket profili oluşturulamadı.';
            console.warn('[auth] yönetici şirketi kurulamadı', companyInitErr);
          }
        }

        const role = profile?.role;
        const companyCode = typeof profile?.companyCode === 'string' ? profile.companyCode.trim() : '';
        const companyName = typeof profile?.companyName === 'string' ? profile.companyName.trim() : '';
        const name = typeof profile?.name === 'string' ? profile.name.trim() : '';
        const accountIsActive = profile?.accountStatus === 'active';
        const roleIsValid = role === 'driver' || role === 'manager';

        if (!profileSnapshot.exists() || !accountIsActive || !roleIsValid || !companyCode || !companyName || !name) {
          setUser(null);
          const isPendingApproval = profile?.accountStatus === 'pending';
          setProfileIssue(isPendingApproval && profile?.requestedRole === 'manager'
            ? `Şirket kaydı tamamlanamadı: ${managerSetupError ?? 'Şirket profili henüz etkinleştirilemedi.'}`
            : isPendingApproval
              ? 'E-posta adresiniz doğrulandı. Şirket yetkilisi başvurunuzu onayladığında filoya erişiminiz açılacaktır.'
              : 'Hesabınız doğrulandı ancak etkin şirket profili bulunamadı. Şirket yetkilinizle iletişime geçin.');
          setStatus('profileRequired');
          return;
        }

        setProfileIssue(null);
        setUser({
          id: verifiedUser.uid,
          name,
          email: verifiedUser.email ?? '',
          role,
          companyCode,
          companyName,
          createdAt: typeof profile.createdAt === 'string'
            ? profile.createdAt
            : verifiedUser.metadata.creationTime ?? new Date().toISOString(),
        });
      } catch {
        if (!mounted || requestId !== currentRequest) return;
        setUser(null);
        setProfileIssue('Şirket profiliniz güvenli biçimde doğrulanamadı. Bağlantınızı kontrol edip yeniden giriş yapın.');
        setStatus('profileRequired');
        return;
      }
      setStatus('signedIn');
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (emailInput: string, password: string) => {
    const email = normalizeEmail(emailInput);
    if (!email || !password) throw authError('E-posta ve şifre alanlarını doldurun.');

    await stopBackgroundLiveLocation().catch((error) => {
      console.warn('[auth] gerçek oturum öncesi arka plan konumu durdurulamadı', error);
    });
    await removeKey('@seferi/demo-session:v1');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      setUser(null);
      setStatus('signedOut');
      throw friendlyAuthError(error);
    }
  }, []);

  const resetPassword = useCallback(async (emailInput: string) => {
    const email = normalizeEmail(emailInput);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw authError('Şifre sıfırlama bağlantısı için geçerli bir e-posta girin.');
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (code === 'auth/user-not-found') return;
      throw friendlyAuthError(error);
    }
  }, []);

  const loginDemo = useCallback(
    async (role: Role) => {
      await stopBackgroundLiveLocation().catch((error) => {
        console.warn('[auth] demo oturumu öncesi arka plan konumu durdurulamadı', error);
      });
      await signOut(auth);
      await ensureSeedData();
      const email = role === 'manager' ? DEMO_MANAGER_EMAIL : DEMO_DRIVER_EMAIL;
      const users = await readJson<UserRecord[]>(storageKeys.users, []);
      const demo = users.find((item) => normalizeEmail(item.email) === email);
      if (!demo) throw authError('Demo hesabı bulunamadı.');
      await writeJson('@seferi/demo-session:v1', demo.id);
      setUser(toSession(demo));
      setStatus('signedIn');
    },
    [],
  );

  const register = useCallback(async (input: RegisterInput) => {
    const name = input.name.trim();
    const email = normalizeEmail(input.email);
    const password = input.password;

    if (name.length < 2) throw authError('Ad soyad en az 2 karakter olmalı.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw authError('Geçerli bir e-posta adresi girin.');
    if (password.length < 6) throw authError('Şifre en az 6 karakter olmalı.');

    const requestedCompanyCode = (input.companyCode ?? '').trim().toLocaleUpperCase('tr-TR');
    const requestedCompanyName = input.companyName?.trim() ?? '';
    if (input.role === 'driver') {
      if (!requestedCompanyCode) throw authError('Şirket katılım kodunu girin.');
      const checkSnap = await getDoc(doc(db, 'companyCodeDirectory', requestedCompanyCode));
      if (!checkSnap.exists() || checkSnap.data().active !== true) {
        throw authError('Girdiğiniz şirket kodu sistemde bulunamadı veya aktif değil. Şirket yetkilinizden kodu teyit edin.');
      }
    }
    if (input.role === 'manager' && (requestedCompanyName.length < 2 || requestedCompanyName.length > 120)) {
      throw authError('Şirket adı 2 ile 120 karakter arasında olmalıdır.');
    }

    await stopBackgroundLiveLocation().catch((error) => {
      console.warn('[auth] kayıt öncesi arka plan konumu durdurulamadı', error);
    });

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: name });
      await setDoc(doc(db, 'users', credential.user.uid), {
        name,
        email,
        role: 'pending',
        accountStatus: 'pending',
        requestedRole: input.role,
        requestedCompanyCode: input.role === 'driver' ? requestedCompanyCode : '',
        requestedCompanyName: input.role === 'manager' ? requestedCompanyName : '',
        companyCode: '',
        companyName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await sendEmailVerification(credential.user);
    } catch (error) {
      throw friendlyAuthError(error);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw authError('Doğrulama e-postası göndermek için önce giriş yapın.');
    if (currentUser.emailVerified) throw authError('E-posta adresiniz zaten doğrulanmış. Şirket onayını bekleyin.');
    await sendEmailVerification(currentUser);
  }, []);

  const logout = useCallback(async () => {
    await stopBackgroundLiveLocation().catch((error) => {
      console.warn('[auth] çıkış sırasında arka plan konumu durdurulamadı', error);
    });
    await removeKey('@seferi/demo-session:v1');
    await signOut(auth);
    await removeKey(storageKeys.session);
    setUser(null);
    setProfileIssue(null);
    setEmailVerified(false);
    setStatus('signedOut');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      profileIssue,
      emailVerified,
      login,
      resetPassword,
      loginDemo,
      register,
      resendVerificationEmail,
      logout,
    }),
    [status, user, profileIssue, emailVerified, login, resetPassword, loginDemo, register, resendVerificationEmail, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return value;
}