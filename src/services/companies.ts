import {
  collection,
  doc,
  getDoc,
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

  let chosenCode = '';

  const managerUserRef = doc(db, 'users', input.managerUid);

  for (let attempts = 0; attempts < 10; attempts += 1) {
    const candidate = generateCompanyCode(companyName);
    const directoryRef = doc(db, 'companyCodeDirectory', candidate);
    const companyRef = doc(db, 'companies', candidate);

    try {
      await runTransaction(db, async (transaction) => {
        const directorySnap = await transaction.get(directoryRef);

        if (directorySnap.exists()) {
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

      chosenCode = candidate;
      break;
    } catch (error) {
      if (error instanceof Error && error.message === 'COMPANY_CODE_TAKEN') {
        continue;
      }
      throw error;
    }
  }

  if (!chosenCode) {
    throw new Error('Benzersiz şirket kodu üretilemedi. Lütfen tekrar deneyin.');
  }

  return {
    code: chosenCode,
    name: companyName,
    createdAt: new Date().toISOString(),
  };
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