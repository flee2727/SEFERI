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
import { doc, getDoc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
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
import { normalizeAccountEmail, normalizeCompanyCode, runRegistrationSteps } from '../lib/authRecovery';
import { sha256 } from '../lib/utils';
import { registerCompanyWithManager } from '../services/companies';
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
  verificationIssue: string | null;
  registrationIssue: string | null;
  refreshProfile: () => void;
  login: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  loginDemo: (role: Role) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  resendVerificationEmail: () => Promise<'sent' | 'verified'>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeEmail(email: string) {
  return normalizeAccountEmail(email);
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
  if (code === 'auth/quota-exceeded') return authError('Firebase e-posta gönderim sınırına ulaşıldı. Daha sonra tekrar deneyin.');
  if (code === 'auth/user-disabled') return authError('Hesabınız devre dışı bırakılmış. Destek ekibiyle iletişime geçin.');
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
  const [verificationIssue, setVerificationIssue] = useState<string | null>(null);
  const [registrationIssue, setRegistrationIssue] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const refreshProfile = useCallback(() => { setStatus('loading'); setRefreshVersion((version) => version + 1); }, []);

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
        setUser(null);
        setProfileIssue(null);
        setEmailVerified(false);
        setStatus('signedOut');
        return;
      }

      try {
        await firebaseUser.reload();
        if (!mounted || requestId !== currentRequest) return;
        setEmailVerified(firebaseUser.emailVerified);
        if (!firebaseUser.emailVerified) {
          setUser(null);
          setProfileIssue('E-posta adresinize gelen doğrulama bağlantısını açın. Ardından aşağıdaki yeniden kontrol düğmesine dokunun. Mesaj gelmediyse spam klasörünü kontrol edin veya yeniden gönderin.');
          setStatus('profileRequired');
          return;
        }

        await firebaseUser.getIdToken(true);
        if (!mounted || requestId !== currentRequest) return;
        setVerificationIssue(null);
        const profileSnapshot = await getDocFromServer(doc(db, 'users', firebaseUser.uid));
        if (!mounted || requestId !== currentRequest) return;
        const profile = profileSnapshot.data();
        if (profileSnapshot.exists()) setRegistrationIssue(null);

        if (profile?.accountStatus === 'pending' && profile?.requestedRole === 'manager') {
          const requestedCompanyName =
            typeof profile.requestedCompanyName === 'string' ? profile.requestedCompanyName.trim() : '';
          if (requestedCompanyName.length < 2) {
            console.warn('[auth] yönetici başvurusu eksik şirket adı içeriyor', {
              profileExists: profileSnapshot.exists(),
              accountStatus: profile.accountStatus,
              requestedRole: profile.requestedRole,
              hasRequestedCompanyName: requestedCompanyName.length > 0,
            });
            setUser(null);
            setProfileIssue('Şirket yetkilisi başvurunuz bulundu ancak şirket adı kaydı eksik. Hesabınız korunuyor; destek ekibinin şirket profilinizi düzeltmesi gerekiyor.');
            setStatus('profileRequired');
            return;
          }

          try {
            await registerCompanyWithManager({
              managerUid: firebaseUser.uid,
              managerName: profile.name ?? firebaseUser.displayName ?? 'Şirket Yetkilisi',
              companyName: requestedCompanyName,
            });
            const refreshedSnap = await getDocFromServer(doc(db, 'users', firebaseUser.uid));
            if (!mounted || requestId !== currentRequest) return;
            const refreshedData = refreshedSnap.data();
            const refreshedCode =
              typeof refreshedData?.companyCode === 'string' ? refreshedData.companyCode.trim() : '';
            const refreshedName =
              typeof refreshedData?.companyName === 'string' ? refreshedData.companyName.trim() : '';
            const refreshedManagerName =
              typeof refreshedData?.name === 'string' ? refreshedData.name.trim() : '';
            if (
              refreshedSnap.exists()
              && refreshedData?.accountStatus === 'active'
              && refreshedData?.role === 'manager'
              && refreshedCode.length >= 3
              && refreshedName.length >= 2
              && refreshedManagerName.length >= 2
            ) {
              setProfileIssue(null);
              setUser({
                id: firebaseUser.uid,
                name: refreshedManagerName,
                email: firebaseUser.email ?? '',
                role: 'manager',
                companyCode: refreshedCode,
                companyName: refreshedName,
                createdAt: refreshedData.createdAt ?? new Date().toISOString(),
              });
              setStatus('signedIn');
              return;
            }

            console.warn('[auth] şirket oluşturuldu ancak yönetici profili eksik', {
              profileExists: refreshedSnap.exists(),
              accountStatus: refreshedData?.accountStatus ?? null,
              role: refreshedData?.role ?? null,
              hasCompanyCode: refreshedCode.length >= 3,
              hasCompanyName: refreshedName.length >= 2,
              hasManagerName: refreshedManagerName.length >= 2,
            });
            setUser(null);
            setProfileIssue('Şirket kaydı tamamlandı ancak yönetici profilinizde eksik bilgi var. Hesabınız korunuyor; destek ekibinin profil kaydını tamamlaması gerekiyor.');
            setStatus('profileRequired');
            return;
          } catch (companyInitErr) {
            if (!mounted || requestId !== currentRequest) return;
            const errorCode = companyInitErr && typeof companyInitErr === 'object' && 'code' in companyInitErr
              ? String(companyInitErr.code)
              : 'unknown';
            console.warn('[auth] yönetici şirketi kurulamadı', { code: errorCode, error: companyInitErr });
            setUser(null);
            setProfileIssue(
              errorCode === 'permission-denied'
                ? 'Şirket kaydı Firebase güvenlik kuralları tarafından reddedildi. Kuralların güncel sürümünün yayımlanması gerekiyor. Hesabınız korunuyor; tekrar giriş yaptığınızda yeniden denenecek.'
                : 'Şirket kaydı tamamlanamadı. Hesabınız korunuyor; bağlantınızı kontrol edip tekrar giriş yaptığınızda işlem yeniden denenecek.',
            );
            setStatus('profileRequired');
            return;
          }
        }

        const role = profile?.role;
        const companyCode = typeof profile?.companyCode === 'string' ? profile.companyCode.trim() : '';
        let companyName = typeof profile?.companyName === 'string' ? profile.companyName.trim() : '';
        const name = (typeof profile?.name === 'string' ? profile.name.trim() : '') || firebaseUser.displayName?.trim() || '';
        const accountIsActive = profile?.accountStatus === 'active';
        const roleIsValid = role === 'driver' || role === 'manager';

        // Only an already-authorized active user may read their assigned company.
        // Recover presentation fields, never grant or infer role/company membership.
        if (accountIsActive && roleIsValid && companyCode && !companyName) {
          const company = (await getDocFromServer(doc(db, 'companies', companyCode))).data();
          if (!mounted || requestId !== currentRequest) return;
          companyName = typeof company?.name === 'string' ? company.name.trim() : '';
        }

        if (!profileSnapshot.exists() || !accountIsActive || !roleIsValid || !companyCode || !companyName || !name) {
          console.warn('[auth] etkin kullanıcı profili doğrulanamadı', {
            profileExists: profileSnapshot.exists(),
            accountStatus: profile?.accountStatus ?? null,
            role: profile?.role ?? null,
            hasCompanyCode: companyCode.length > 0,
            hasCompanyName: companyName.length > 0,
            hasName: name.length > 0,
            requestedRole: profile?.requestedRole ?? null,
            hasRequestedCompanyName:
              typeof profile?.requestedCompanyName === 'string' && profile.requestedCompanyName.trim().length > 0,
          });
          setUser(null);
          const isPendingApproval = profile?.accountStatus === 'pending';
          let issue = 'Hesabınız doğrulandı ancak etkin şirket profili bulunamadı. Şirket yetkilinizle iletişime geçin.';
          if (!profileSnapshot.exists()) {
            issue = 'Firebase hesabınız doğrulandı ancak kullanıcı profil kaydınız bulunamadı. Hesabınız korunuyor; destek ekibinin profil kaydını oluşturması gerekiyor.';
          } else if (isPendingApproval && profile?.requestedRole === 'manager') {
            issue = 'Şirket yetkilisi başvurunuz henüz tamamlanmadı. Şirket adı kaydı eksik veya şirket oluşturma işlemi beklemede.';
          } else if (isPendingApproval) {
            issue = 'E-posta adresiniz doğrulandı. Şirket yetkilisi başvurunuzu onayladığında filoya erişiminiz açılacaktır.';
          } else if (!accountIsActive) {
            issue = 'Kullanıcı profiliniz henüz etkin değil. Şirket yetkilinizin veya destek ekibinin hesabınızı kontrol etmesi gerekiyor.';
          } else if (!roleIsValid) {
            issue = 'Kullanıcı profilinizde geçerli bir şirket rolü bulunamadı. Destek ekibinin rol kaydınızı kontrol etmesi gerekiyor.';
          } else if (!companyCode || !companyName) {
            issue = 'Şirket profilinizde şirket kodu veya şirket adı eksik. Hesabınız korunuyor; destek ekibinin şirket kaydını tamamlaması gerekiyor.';
          } else if (!name) {
            issue = 'Kullanıcı profilinizde ad soyad bilgisi eksik. Destek ekibinin profil kaydınızı tamamlaması gerekiyor.';
          }
          setProfileIssue(issue);
          setStatus('profileRequired');
          return;
        }

        setProfileIssue(null);
        setUser({
          id: firebaseUser.uid,
          name,
          email: firebaseUser.email ?? '',
          role,
          companyCode,
          companyName,
          createdAt: typeof profile.createdAt === 'string'
            ? profile.createdAt
            : firebaseUser.metadata.creationTime ?? new Date().toISOString(),
        });
      } catch (error) {
        const errorCode = error && typeof error === 'object' && 'code' in error
          ? String(error.code)
          : 'unknown';
        console.warn('[auth] Firestore kullanıcı profili doğrulanamadı', {
          code: errorCode,
          message: error instanceof Error ? error.message : 'unknown',
        });
        if (!mounted || requestId !== currentRequest) return;
        setUser(null);
        const issue = errorCode === 'auth/network-request-failed'
          ? 'Oturum yenilenemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.'
          : errorCode === 'permission-denied' || errorCode === 'firestore/permission-denied'
          ? 'Firebase güvenlik kuralları kullanıcı profilinizi okumaya izin vermedi. Hesabınız korunuyor; güvenlik kurallarının canlı projede kontrol edilmesi gerekiyor.'
          : errorCode === 'unavailable' || errorCode === 'firestore/unavailable'
            ? 'Firebase sunucusuna şu anda ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.'
            : 'Kullanıcı profiliniz doğrulanamadı. Hesabınız korunuyor; hata kaydı destek ekibinin sorunu belirlemesine yardımcı olacak.';
        setProfileIssue(issue);
        setStatus('profileRequired');
        return;
      }
      setStatus('signedIn');
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [refreshVersion]);

  const login = useCallback(async (emailInput: string, password: string) => {
    const email = normalizeEmail(emailInput);
    if (!email || !password) throw authError('E-posta ve şifre alanlarını doldurun.');

    setVerificationIssue(null);
    setRegistrationIssue(null);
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

    if (name.length < 2 || name.length > 100) throw authError('Ad soyad 2–100 karakter olmalı.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw authError('Geçerli bir e-posta adresi girin.');
    if (password.length < 6) throw authError('Şifre en az 6 karakter olmalı.');

    const requestedCompanyCode = normalizeCompanyCode(input.companyCode ?? '');
    const requestedCompanyName = input.companyName?.trim() ?? '';
    if (input.role === 'driver') {
      if (!requestedCompanyCode) throw authError('Şirket katılım kodunu girin.');
      const checkSnap = await getDoc(doc(db, 'companyCodeDirectory', requestedCompanyCode));
      if (!checkSnap.exists() || checkSnap.data().active !== true) {
        throw authError('Girdiğiniz şirket kodu sistemde bulunamadı veya aktif değil. Şirket yetkilinizden kodu teyit edin.');
      }
    }
    if (input.role === 'manager' && (requestedCompanyName.length < 2 || requestedCompanyName.length > 120)) {
      throw authError('Şirket adını girin.');
    }

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = credential.user;
      setVerificationIssue(null);
      setRegistrationIssue(null);
      const results = await runRegistrationSteps(
        () => setDoc(doc(db, 'users', newUser.uid), {
        name,
        email: newUser.email ?? email,
        role: 'pending',
        accountStatus: 'pending',
        requestedRole: input.role,
        requestedCompanyCode: input.role === 'driver' ? requestedCompanyCode : '',
        requestedCompanyName: input.role === 'manager' ? requestedCompanyName : '',
        companyCode: '',
        companyName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        }),
        () => sendEmailVerification(newUser),
      );
      if (auth.currentUser?.uid !== newUser.uid) return;
      if (results.verification.status === 'rejected') {
        setVerificationIssue(friendlyAuthError(results.verification.reason).message);
      }
      if (results.profile.status === 'rejected') {
        setRegistrationIssue('Hesabınız oluşturuldu ancak şirket başvurusu kaydedilemedi. E-postanızı doğruladıktan sonra profilinizi yeniden kontrol edin; kayıt eksikse destek ekibiyle iletişime geçin.');
      }
      void updateProfile(newUser, { displayName: name }).catch(() => undefined);
    } catch (error) {
      throw friendlyAuthError(error);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw authError('Doğrulama e-postası göndermek için önce giriş yapın.');
    try {
      await currentUser.reload();
      if (auth.currentUser?.uid !== currentUser.uid) throw authError('Oturum değişti. Tekrar giriş yapın.');
      if (currentUser.emailVerified) {
        setVerificationIssue(null);
        refreshProfile();
        return 'verified' as const;
      }
      await sendEmailVerification(currentUser);
      setVerificationIssue(null);
      return 'sent' as const;
    } catch (error) {
      const friendly = friendlyAuthError(error);
      setVerificationIssue(friendly.message);
      throw friendly;
    }
  }, [refreshProfile]);

  const logout = useCallback(async () => {
    await removeKey('@seferi/demo-session:v1');
    await signOut(auth);
    await removeKey(storageKeys.session);
    setUser(null);
    setProfileIssue(null);
    setEmailVerified(false);
    setVerificationIssue(null);
    setRegistrationIssue(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      profileIssue,
      emailVerified,
      verificationIssue,
      registrationIssue,
      refreshProfile,
      login,
      resetPassword,
      loginDemo,
      register,
      resendVerificationEmail,
      logout,
    }),
    [status, user, profileIssue, emailVerified, verificationIssue, registrationIssue, refreshProfile, login, resetPassword, loginDemo, register, resendVerificationEmail, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return value;
}