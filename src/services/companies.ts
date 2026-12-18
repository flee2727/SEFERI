import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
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
  let chosenName = companyName;

  const managerUserRef = doc(db, 'users', input.managerUid);

  for (let attempts = 0; attempts < 10; attempts += 1) {
    const candidate = generateCompanyCode(companyName);
    const directoryRef = doc(db, 'companyCodeDirectory', candidate);
    const companyRef = doc(db, 'companies', candidate);

    try {
      const selected = await runTransaction(db, async (transaction) => {
        const manager = (await transaction.get(managerUserRef)).data();
        if (manager?.accountStatus === 'active' && manager.role === 'manager'
          && typeof manager.companyCode === 'string' && manager.companyCode.length > 0
          && typeof manager.companyName === 'string' && manager.companyName.length > 0) {
          return { code: manager.companyCode, name: manager.companyName };
        }
        if (manager?.accountStatus !== 'pending' || manager.role !== 'pending'
          || manager.requestedRole !== 'manager' || manager.requestedCompanyName !== companyName) {
          throw new Error('Şirket başvurusu değişti veya geçersiz. Profilinizi yeniden kontrol edin.');
        }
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
        return { code: candidate, name: companyName };
      });

      chosenCode = selected.code;
      chosenName = selected.name;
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
    name: chosenName,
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

  const driverRef = doc(db, 'users', input.driverUid);
  await updateDoc(driverRef, {
    role: 'driver',
    accountStatus: 'active',
    companyCode: input.companyCode,
    companyName: input.companyName,
    updatedAt: serverTimestamp(),
  });
}

export async function rejectDriver(driverUid: string) {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error('Yönetici oturumu doğrulanamadı.');

  const driverRef = doc(db, 'users', driverUid);
  await updateDoc(driverRef, {
    accountStatus: 'rejected',
    requestedCompanyCode: '',
    updatedAt: serverTimestamp(),
  });
}