import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import * as fs from 'fs';

let testEnv: RulesTestEnvironment;

const verifiedClaims = { email_verified: true, email: 'manager@example.com' };

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'seferi-security-emulator-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });

  // Seed data is written with rules disabled. Profiles mirror the fields
  // required by the current firestore.rules (accountStatus, not status).
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await db.doc('users/manager_alpha').set({
      uid: 'manager_alpha',
      name: 'Alpha Manager',
      email: 'manager@example.com',
      companyCode: 'ALPHA01',
      role: 'manager',
      accountStatus: 'active',
    });

    await db.doc('users/driver_alpha').set({
      uid: 'driver_alpha',
      name: 'Alpha Driver',
      email: 'driver@example.com',
      companyCode: 'ALPHA01',
      role: 'driver',
      accountStatus: 'active',
    });

    await db.doc('users/manager_beta').set({
      uid: 'manager_beta',
      name: 'Beta Manager',
      email: 'beta@example.com',
      companyCode: 'BETA99',
      role: 'manager',
      accountStatus: 'active',
    });

    await db.doc('vehicles/veh_alpha_1').set({
      companyCode: 'ALPHA01',
      driverId: 'driver_alpha',
      plate: '27 SFR 001',
      status: 'idle',
    });

    await db.doc('vehicles/veh_beta_1').set({
      companyCode: 'BETA99',
      driverId: 'driver_beta',
      plate: '34 BTA 999',
      status: 'idle',
    });
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

describe('SEFERÎ Firestore security and companyCode isolation', () => {
  test('1. Unauthenticated users cannot read or write company data', async () => {
    const db = testEnv.unauthenticatedContext().firestore();

    await assertFails(db.doc('vehicles/veh_alpha_1').get());
    await assertFails(
      db.doc('vehicles/veh_demo').set({
        companyCode: 'DEMO01',
        plate: '00 DEMO 00',
      }),
    );
  });

  test('2. ALPHA01 manager can read an ALPHA01 vehicle', async () => {
    const db = testEnv.authenticatedContext('manager_alpha', verifiedClaims).firestore();
    await assertSucceeds(db.doc('vehicles/veh_alpha_1').get());
  });

  test('3. ALPHA01 manager cannot read or modify a BETA99 vehicle', async () => {
    const db = testEnv.authenticatedContext('manager_alpha', verifiedClaims).firestore();

    await assertFails(db.doc('vehicles/veh_beta_1').get());
    await assertFails(
      db.doc('vehicles/veh_beta_1').update({ status: 'maintenance' }),
    );
  });

  test('4. A manager cannot create a vehicle with another companyCode', async () => {
    const db = testEnv.authenticatedContext('manager_alpha', verifiedClaims).firestore();

    await assertFails(
      db.doc('vehicles/veh_spoofed').set({
        companyCode: 'BETA99',
        plate: '27 HACK 01',
      }),
    );
  });
});
