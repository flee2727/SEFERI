import {
  collection,
  doc,
  getDoc,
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
  let attempts = 0;

  while (attempts < 5) {
    const candidate = generateCompanyCode(companyName);
    const existingSnap = await getDoc(doc(db, 'companies', candidate));
    if (!existingSnap.exists()) {
      chosenCode = candidate;
      break;
    }
    attempts += 1;
  }

  if (!chosenCode) {
    throw new Error('Benzersiz şirket kodu üretilemedi. Lütfen tekrar deneyin.');
  }

  const companyRef = doc(db, 'companies', chosenCode);
  const managerUserRef = doc(db, 'users', input.managerUid);

  await runTransaction(db, async (transaction) => {
    transaction.set(companyRef, {
      code: chosenCode,
      name: companyName,
      createdAt: serverTimestamp(),
      ownerUid: input.managerUid,
    });

    transaction.update(managerUserRef, {
      role: 'manager',
      accountStatus: 'active',
      companyCode: chosenCode,
      companyName,
      updatedAt: serverTimestamp(),
    });
  });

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