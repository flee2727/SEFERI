import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';

const projectId = 'demo-seferi-rules';
let testEnv;

const profile = (companyCode, role = 'driver') => ({
  name: role === 'manager' ? 'Test Manager' : 'Test Driver',
  email: role + '@example.test',
  role,
  accountStatus: 'active',
  companyCode,
  companyName: companyCode,
});

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: await readFile('firestore.rules', 'utf8'),
    },
    storage: {
      host: '127.0.0.1',
      port: 9199,
      rules: await readFile('storage.rules', 'utf8'),
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'users/manager-a'), profile('ALPHA', 'manager'));
    await setDoc(doc(db, 'users/driver-a'), profile('ALPHA'));
    await setDoc(doc(db, 'users/driver-b'), profile('BETA'));
    await setDoc(doc(db, 'companies/ALPHA'), { code: 'ALPHA', name: 'ALPHA' });
    await setDoc(doc(db, 'companies/BETA'), { code: 'BETA', name: 'BETA' });
    await setDoc(doc(db, 'companyDocuments/doc-shared'), {
      companyCode: 'ALPHA',
      title: 'Policy',
      fileName: 'policy.pdf',
      storagePath: 'companies/ALPHA/documents/doc-shared/policy.pdf',
      contentType: 'application/pdf',
      sizeBytes: 12,
      sharedWithDrivers: true,
      uploadedBy: 'manager-a',
      status: 'available',
      createdAt: new Date(),
    });
    await setDoc(doc(db, 'companyDocuments/doc-private'), {
      companyCode: 'ALPHA',
      title: 'Private',
      fileName: 'private.pdf',
      storagePath: 'companies/ALPHA/documents/doc-private/private.pdf',
      contentType: 'application/pdf',
      sizeBytes: 12,
      sharedWithDrivers: false,
      uploadedBy: 'manager-a',
      status: 'available',
      createdAt: new Date(),
    });
    await setDoc(doc(db, 'companyDocuments/doc-pending'), {
      companyCode: 'ALPHA',
      title: 'Pending',
      fileName: 'pending.pdf',
      storagePath: 'companies/ALPHA/documents/doc-pending/pending.pdf',
      contentType: 'application/pdf',
      sizeBytes: 12,
      sharedWithDrivers: true,
      uploadedBy: 'manager-a',
      status: 'pending',
      createdAt: new Date(),
    });
    const storage = context.storage();
    const pdf = new Blob(['fixture'], { type: 'application/pdf' });
    await Promise.all([
      uploadBytes(ref(storage, 'companies/ALPHA/documents/doc-shared/policy.pdf'), pdf),
      uploadBytes(ref(storage, 'companies/ALPHA/documents/doc-private/private.pdf'), pdf),
      uploadBytes(ref(storage, 'companies/ALPHA/documents/doc-pending/pending.pdf'), pdf),
    ]);
  });
});

after(async () => {
  await testEnv?.cleanup();
});

describe('Firestore security rules', () => {
  it('allows a signed-in user to read only their own profile', async () => {
    const ownDb = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).firestore();
    const otherDb = testEnv.authenticatedContext('driver-b', {
      email: 'other@example.test',
      email_verified: true,
    }).firestore();

    await assertSucceeds(getDoc(doc(ownDb, 'users/driver-a')));
    await assertFails(getDoc(doc(ownDb, 'users/driver-b')));
    await assertSucceeds(getDoc(doc(otherDb, 'users/driver-b')));
  });

  it('allows a company manager to publish an announcement to their company', async () => {
    const managerDb = testEnv.authenticatedContext('manager-a', {
      email: 'manager@example.test',
      email_verified: true,
    }).firestore();
    await assertSucceeds(setDoc(doc(managerDb, 'notifications/announcement-manager'), {
      id: 'announcement-manager',
      kind: 'announcement',
      title: 'Operasyon duyurusu',
      body: 'Yarın şirket içi bilgilendirme yapılacaktır.',
      createdAt: new Date().toISOString(),
      read: false,
      readBy: {},
      outgoing: true,
      severity: 'info',
      companyCode: 'ALPHA',
      createdBy: 'manager-a',
      syncedAt: serverTimestamp(),
    }));
  });

  it('denies a driver from publishing a company announcement', async () => {
    const driverDb = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).firestore();
    await assertFails(setDoc(doc(driverDb, 'notifications/announcement-driver'), {
      id: 'announcement-driver',
      kind: 'announcement',
      title: 'Yetkisiz duyuru',
      body: 'Sürücü şirket geneline duyuru yayınlayamaz.',
      createdAt: new Date().toISOString(),
      read: false,
      readBy: {},
      outgoing: true,
      severity: 'info',
      companyCode: 'ALPHA',
      createdBy: 'driver-a',
      syncedAt: serverTimestamp(),
    }));
  });

  it('restricts company records to active members of the same company', async () => {
    const alphaDb = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).firestore();

    await assertSucceeds(getDoc(doc(alphaDb, 'companies/ALPHA')));
    await assertFails(getDoc(doc(alphaDb, 'companies/BETA')));
  });
});

describe('Storage security rules', () => {
  it('allows a company manager to upload a matching pending document', async () => {
    const managerStorage = testEnv.authenticatedContext('manager-a', {
      email: 'manager@example.test',
      email_verified: true,
    }).storage();

    const file = new Blob(['SEFERI test document'], { type: 'application/pdf' });
    await assertSucceeds(uploadBytes(
      ref(managerStorage, 'companies/ALPHA/documents/doc-pending/pending.pdf'),
      file,
      { contentType: 'application/pdf' },
    ));
  });

  it('denies drivers from uploading company documents', async () => {
    const driverStorage = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).storage();

    const file = new Blob(['not allowed'], { type: 'application/pdf' });
    await assertFails(uploadBytes(
      ref(driverStorage, 'companies/ALPHA/documents/doc-pending/pending.pdf'),
      file,
      { contentType: 'application/pdf' },
    ));
  });

  it('denies access to documents outside the driver share scope', async () => {
    const driverStorage = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).storage();

    await assertSucceeds(getDownloadURL(ref(driverStorage, 'companies/ALPHA/documents/doc-shared/policy.pdf')));
    await assertFails(getDownloadURL(ref(driverStorage, 'companies/ALPHA/documents/doc-private/private.pdf')));
    await assertFails(getDownloadURL(ref(driverStorage, 'companies/ALPHA/documents/doc-pending/pending.pdf')));
  });
});


describe('Manager company registration security rules', () => {
  it('allows a verified pending manager to create company, join-code directory, and activate their own profile atomically', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/manager-new'), {
        name: 'New Manager',
        email: 'new-manager@example.test',
        role: 'pending',
        accountStatus: 'pending',
        requestedRole: 'manager',
        requestedCompanyCode: '',
        requestedCompanyName: 'New Logistics',
        companyCode: '',
        companyName: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    });

    const managerDb = testEnv.authenticatedContext('manager-new', {
      email: 'new-manager@example.test',
      email_verified: true,
    }).firestore();
    const batch = writeBatch(managerDb);
    batch.set(doc(managerDb, 'companies/NEWLOG'), {
      code: 'NEWLOG',
      name: 'New Logistics',
      ownerUid: 'manager-new',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(managerDb, 'companyCodeDirectory/NEWLOG'), {
      code: 'NEWLOG',
      active: true,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(managerDb, 'users/manager-new'), {
      role: 'manager',
      accountStatus: 'active',
      companyCode: 'NEWLOG',
      companyName: 'New Logistics',
      updatedAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(doc(managerDb, 'companies/NEWLOG')));
    await assertSucceeds(getDoc(doc(managerDb, 'companyCodeDirectory/NEWLOG')));
  });

  it('denies company self-registration without verified email', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/unverified-manager'), {
        name: 'Unverified Manager',
        email: 'unverified@example.test',
        role: 'pending',
        accountStatus: 'pending',
        requestedRole: 'manager',
        requestedCompanyCode: '',
        requestedCompanyName: 'Unverified Logistics',
        companyCode: '',
        companyName: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    });

    const db = testEnv.authenticatedContext('unverified-manager', {
      email: 'unverified@example.test',
      email_verified: false,
    }).firestore();
    await assertFails(setDoc(doc(db, 'companies/UNVERIFIED'), {
      code: 'UNVERIFIED',
      name: 'Unverified Logistics',
      ownerUid: 'unverified-manager',
      createdAt: serverTimestamp(),
    }));
  });

  it('denies a manager from activating a different user or assigning a privileged role', async () => {
    const managerDb = testEnv.authenticatedContext('manager-a', {
      email: 'manager@example.test',
      email_verified: true,
    }).firestore();
    await assertFails(setDoc(doc(managerDb, 'users/driver-b'), {
      name: 'Driver B',
      email: 'other@example.test',
      role: 'manager',
      accountStatus: 'active',
      requestedRole: 'manager',
      requestedCompanyCode: '',
      requestedCompanyName: 'Injected Logistics',
      companyCode: 'INJECT',
      companyName: 'Injected Logistics',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));
  });
});


describe('Live GPS and driver performance data security', () => {
  it('allows a driver to publish their own live location and denies cross-company reads', async () => {
    const driverDb = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).firestore();
    const otherCompanyDb = testEnv.authenticatedContext('driver-b', {
      email: 'other@example.test',
      email_verified: true,
    }).firestore();

    await assertSucceeds(setDoc(doc(driverDb, 'companies/ALPHA/liveLocations/driver-a'), {
      driverId: 'driver-a',
      companyCode: 'ALPHA',
      driverName: 'Test Driver',
      tripId: 'trip-live-a',
      latitude: 37.0662,
      longitude: 37.3833,
      speedKmh: 64,
      heading: 90,
      accuracyMeters: 8,
      status: 'driving',
      score: 92,
      route: 'Gaziantep → Ankara',
      vehicleId: 'vehicle-a',
      plate: '27TEST27',
      vehicleLabel: 'Test Truck',
      recordedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));

    await assertFails(getDoc(doc(otherCompanyDb, 'companies/ALPHA/liveLocations/driver-a')));
  });

  it('allows a driver to save a scored trip for their assigned company vehicle and denies another company', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'vehicles/vehicle-a'), {
        id: 'vehicle-a',
        companyCode: 'ALPHA',
        driverId: 'driver-a',
        plate: '27TEST27',
        status: 'idle',
      });
    });

    const driverDb = testEnv.authenticatedContext('driver-a', {
      email: 'driver@example.test',
      email_verified: true,
    }).firestore();
    const otherCompanyDb = testEnv.authenticatedContext('driver-b', {
      email: 'other@example.test',
      email_verified: true,
    }).firestore();

    await assertSucceeds(setDoc(doc(driverDb, 'trips/trip-score-a'), {
      id: 'trip-score-a',
      driverId: 'driver-a',
      driverName: 'Test Driver',
      companyCode: 'ALPHA',
      vehicleId: 'vehicle-a',
      plate: '27TEST27',
      vehicleLabel: 'Test Truck',
      tripType: 'solo',
      routeFrom: 'Gaziantep',
      routeTo: 'Ankara',
      startTime: new Date().toISOString(),
      endTime: new Date().toISOString(),
      durationSeconds: 600,
      distanceKm: 10,
      maxSpeedKmh: 80,
      averageSpeedKmh: 60,
      trailerLocked: true,
      trailerSealed: true,
      coldChain: false,
      fuelLiters: 3,
      fuelCost: 100,
      carbonKg: 8,
      drivingScore: 92,
      deliveryStatus: 'delivered',
      events: [],
      signature: 'test-signature',
      createdAt: serverTimestamp(),
    }));

    await assertSucceeds(getDoc(doc(driverDb, 'trips/trip-score-a')));
    await assertFails(getDoc(doc(otherCompanyDb, 'trips/trip-score-a')));
  });
});
