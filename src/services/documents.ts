import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';

import { firebaseApp, db } from '../../firebase';
import type { CompanyDocument, CompanyDocumentCategory } from '../types';

const storage = getStorage(firebaseApp);
const allowedTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

export function watchCompanyDocuments(
  companyCode: string,
  role: 'driver' | 'manager',
  onDocuments: (documents: CompanyDocument[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const filters = role === 'manager'
    ? [where('companyCode', '==', companyCode)]
    : [where('companyCode', '==', companyCode), where('sharedWithDrivers', '==', true), where('status', '==', 'available')];
  return onSnapshot(query(collection(db, 'companyDocuments'), ...filters, orderBy('createdAt', 'desc')), (snapshot) => {
    const documents = snapshot.docs.flatMap((item) => {
      const data = item.data();
      const stamp = data.createdAt as { toDate?: () => Date } | string | undefined;
      const createdAt = stamp && typeof stamp === 'object' && typeof stamp.toDate === 'function'
        ? stamp.toDate().toISOString() : typeof stamp === 'string' ? stamp : null;
      if (!createdAt || typeof data.companyCode !== 'string' || typeof data.title !== 'string' ||
          typeof data.fileName !== 'string' || typeof data.storagePath !== 'string' ||
          typeof data.contentType !== 'string' || typeof data.sizeBytes !== 'number' ||
          typeof data.uploadedBy !== 'string' || typeof data.sharedWithDrivers !== 'boolean' ||
          !['pending', 'available'].includes(String(data.status))) return [];
      return [{
        id: item.id, companyCode: data.companyCode, category: data.category as CompanyDocumentCategory,
        title: data.title, fileName: data.fileName, storagePath: data.storagePath,
        contentType: data.contentType, sizeBytes: data.sizeBytes,
        sharedWithDrivers: data.sharedWithDrivers, uploadedBy: data.uploadedBy,
        createdAt, status: data.status as CompanyDocument['status'],
      }];
    });
    onDocuments(documents);
  }, onError);
}

export async function uploadCompanyDocument(input: {
  companyCode: string;
  uploadedBy: string;
  category: CompanyDocumentCategory;
  title: string;
  fileName: string;
  contentType: string;
  bytes: Blob | Uint8Array;
  sharedWithDrivers: boolean;
}) {
  const title = input.title.trim();
  const fileName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const sizeBytes = input.bytes instanceof Blob ? input.bytes.size : input.bytes.byteLength;
  if (!input.companyCode || !input.uploadedBy || title.length < 2 || title.length > 120 ||
      !fileName || sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024 || !allowedTypes.has(input.contentType)) {
    throw new Error('Belge türü, adı veya boyutu uygun değil. PDF/JPEG/PNG/WebP ve en fazla 10 MB kabul edilir.');
  }
  const documentRef = doc(collection(db, 'companyDocuments'));
  const storagePath = 'companies/' + input.companyCode + '/documents/' + documentRef.id + '/' + fileName;
  await setDoc(documentRef, {
    companyCode: input.companyCode, category: input.category, title, fileName, storagePath,
    contentType: input.contentType, sizeBytes, sharedWithDrivers: input.sharedWithDrivers,
    uploadedBy: input.uploadedBy, status: 'pending', createdAt: serverTimestamp(),
  });
  try {
    const objectRef = ref(storage, storagePath);
    await uploadBytes(objectRef, input.bytes, {
      contentType: input.contentType,
      customMetadata: { companyCode: input.companyCode, documentId: documentRef.id, uploadedBy: input.uploadedBy },
    });
    await updateDoc(documentRef, { status: 'available' });
    return { id: documentRef.id, downloadUrl: await getDownloadURL(objectRef) };
  } catch (error) {
    throw error;
  }
}

export async function getCompanyDocumentUrl(storagePath: string) {
  if (!storagePath.startsWith('companies/') || storagePath.includes('..')) {
    throw new Error('Belge yolu geçersiz.');
  }
  return getDownloadURL(ref(storage, storagePath));
}
