import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';

import { auth, db } from '../../firebase';
import { generateCompanyCode } from '../lib/utils';
import type { Company } from '../types';

export type PendingDriver = {
  id: string;
  name: string;
  email: string;
  requestedCompanyCode: string;
  createdAt: string;
};

export async function registerCompanyWithManager(input: {
  managerUid: string;
  managerName: string;
  companyName: string;
}): Promise<Company> {
  const companyName = input.companyName.trim();
  if (companyName.length < 2) {
    throw new Error('Şirket adı en az 2 karakter olmalıdır.');
  }

  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== input.managerUid) {
    throw new Error('Şirket kaydı için yönetici oturumu doğrulanamadı.');
  }
  await currentUser.getIdToken(true);
  if (!currentUser.emailVerified) {
    throw new Error('Şirketi etkinleştirmeden önce e-posta adresinizi doğrulayın.');
  }

  const managerUserRef = doc(db, 'users', input.managerUid);

  for (let attempts = 0; attempts < 10; attempts += 1) {
    const candidate = generateCompanyCode(companyName);
    const directoryRef = doc(db, 'companyCodeDirectory', candidate);
    const companyRef = doc(db, 'companies', candidate);

    try {
      await runTransaction(db, async (transaction) => {
        const [managerSnap, directorySnap, companySnap] = await Promise.all([
          transaction.get(managerUserRef),
          transaction.get(directoryRef),
          transaction.get(companyRef),
        ]);

        if (!managerSnap.exists()) {
          throw new Error('Yönetici başvuru profili bulunamadı. Lütfen yeniden kayıt olun.');
        }

        const manager = managerSnap.data();
        if (
          manager?.requestedRole !== 'manager'
          || manager?.requestedCompanyName !== companyName
          || !['pending', 'active'].includes(String(manager?.accountStatus ?? ''))
        ) {
          throw new Error('Şirket kaydı için yönetici başvuru bilgileri eşleşmiyor.');
        }

        if (manager?.accountStatus === 'active') {
          if (
            manager?.role === 'manager'
            && typeof manager?.companyCode === 'string'
            && manager.companyCode.length > 0
            && manager?.companyName === companyName
          ) {
            throw new Error('COMPANY_ALREADY_REGISTERED');
          }
          throw new Error('Yönetici hesabı etkin ancak şirket bilgileri tutarsız. Destek gerekebilir.');
        }

        if (directorySnap.exists() || companySnap.exists()) {
          throw new Error('COMPANY_CODE_TAKEN');
        }

        transaction.set(companyRef, {
          code: candidate,
          name: companyName,
          createdAt: serverTimestamp(),
          ownerUid: input.managerUid,
        });

        transaction.set(directoryRef, {
          code: candidate,
          active: true,
          createdAt: serverTimestamp(),
        });

        transaction.update(managerUserRef, {
          role: 'manager',
          accountStatus: 'active',
          companyCode: candidate,
          companyName,
          updatedAt: serverTimestamp(),
        });
      });

      return {
        code: candidate,
        name: companyName,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      if (error instanceof Error && error.message === 'COMPANY_CODE_TAKEN') {
        continue;
      }
      if (error instanceof Error && error.message === 'COMPANY_ALREADY_REGISTERED') {
        const managerSnap = await import('firebase/firestore').then(({ getDoc }) => getDoc(managerUserRef));
        const manager = managerSnap.data();
        if (manager?.companyCode && manager?.companyName === companyName) {
          return {
            code: String(manager.companyCode),
            name: companyName,
            createdAt: new Date().toISOString(),
          };
        }
      }
      throw error;
    }
  }

  throw new Error('Benzersiz şirket kodu üretilemedi. Lütfen tekrar deneyin.');
}

export function watchPendingDrivers(
  companyCode: string,
  onDrivers: (drivers: PendingDriver[]) => void,
  onError: (error: Error) => void,
) {
  const q = query(
    collection(db, 'users'),
    where('requestedCompanyCode', '==', companyCode),
    where('role', '==', 'pending'),
    where('accountStatus', '==', 'pending'),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: PendingDriver[] = [];
      snapshot.forEach((itemDoc) => {
        const data = itemDoc.data();
        if (typeof data.name === 'string' && typeof data.email === 'string') {
          list.push({
            id: itemDoc.id,
            name: data.name,
            email: data.email,
            requestedCompanyCode: String(data.requestedCompanyCode ?? companyCode),
            createdAt:
              typeof data.createdAt === 'string'
                ? data.createdAt
                : data.createdAt?.toDate?.()?.toISOString() ?? new Date().toISOString(),
          });
        }
      });
      onDrivers(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    },
    onError,
  );
}

export async function approveDriver(input: {
  driverUid: string;
  companyCode: string;
  companyName: string;
}) {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error('Yönetici oturumu doğrulanamadı.');

  const managerRef = doc(db, 'users', currentUid);
  const driverRef = doc(db, 'users', input.driverUid);

  await runTransaction(db, async (transaction) => {
    const [managerSnap, driverSnap] = await Promise.all([
      transaction.get(managerRef),
      transaction.get(driverRef),
    ]);

    const manager = managerSnap.data();
    const driver = driverSnap.data();

    if (
      !managerSnap.exists()
      || manager?.role !== 'manager'
      || manager?.accountStatus !== 'active'
      || manager?.companyCode !== input.companyCode
      || manager?.companyName !== input.companyName
    ) {
      throw new Error('Bu şirket için yönetici yetkiniz doğrulanamadı.');
    }

    if (
      !driverSnap.exists()
      || driver?.role !== 'pending'
      || driver?.accountStatus !== 'pending'
      || driver?.requestedRole !== 'driver'
      || driver?.requestedCompanyCode !== input.companyCode
    ) {
      throw new Error('Başvuru artık beklemede değil veya bu şirkete ait değil.');
    }

    transaction.update(driverRef, {
      role: 'driver',
      accountStatus: 'active',
      companyCode: input.companyCode,
      companyName: input.companyName,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function rejectDriver(driverUid: string, companyCode: string) {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error('Yönetici oturumu doğrulanamadı.');

  const managerRef = doc(db, 'users', currentUid);
  const driverRef = doc(db, 'users', driverUid);

  await runTransaction(db, async (transaction) => {
    const [managerSnap, driverSnap] = await Promise.all([
      transaction.get(managerRef),
      transaction.get(driverRef),
    ]);

    const manager = managerSnap.data();
    const driver = driverSnap.data();

    if (
      !managerSnap.exists()
      || manager?.role !== 'manager'
      || manager?.accountStatus !== 'active'
      || manager?.companyCode !== companyCode
    ) {
      throw new Error('Bu şirket için yönetici yetkiniz doğrulanamadı.');
    }

    if (
      !driverSnap.exists()
      || driver?.role !== 'pending'
      || driver?.accountStatus !== 'pending'
      || driver?.requestedRole !== 'driver'
      || driver?.requestedCompanyCode !== companyCode
    ) {
      throw new Error('Başvuru artık beklemede değil veya bu şirkete ait değil.');
    }

    transaction.update(driverRef, {
      accountStatus: 'rejected',
      requestedCompanyCode: '',
      updatedAt: serverTimestamp(),
    });
  });
}