const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require("@firebase/rules-unit-testing");
const {
  doc,
  setDoc,
  writeBatch,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} = require("firebase/firestore");

const PROJECT_ID = "demo-seferi-rules";
let env;

const manager = {
  uid: "manager-1",
  token: { email: "manager@example.test", email_verified: true },
};
const driver = {
  uid: "driver-1",
  token: { email: "driver@example.test", email_verified: true },
};

async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/manager-1"), {
      role: "manager", accountStatus: "active", companyCode: "ACME",
      name: "Manager", email: "manager@example.test",
    });
    await setDoc(doc(db, "users/driver-1"), {
      role: "driver", accountStatus: "active", companyCode: "ACME",
      name: "Driver", email: "driver@example.test",
    });
    await setDoc(doc(db, "companies/ACME"), {
      code: "ACME", name: "Acme Fleet", ownerUid: "manager-1",
    });
    await setDoc(doc(db, "vehicles/vehicle-1"), {
      companyCode: "ACME", driverId: "driver-1", driverName: "Driver",
      plate: "27 ABC 123", vehicleLabel: "Truck", status: "idle",
    });
  });
}

function assignmentData() {
  return {
    id: "assignment-1",
    companyCode: "ACME",
    driverId: "driver-1",
    driverName: "Driver",
    vehicleId: "vehicle-1",
    plate: "27 ABC 123",
    vehicleLabel: "Truck",
    routeFrom: "Gaziantep",
    routeTo: "Ankara",
    plannedAt: "2026-12-10T10:00:00.000Z",
    status: "assigned",
    createdAt: "2026-12-10T09:00:00.000Z",
  };
}

async function createReservation(db) {
  const batch = writeBatch(db);
  batch.set(doc(db, "companies/ACME/assignments/assignment-1"), assignmentData());
  const lock = {
    assignmentId: "assignment-1",
    companyCode: "ACME",
    driverId: "driver-1",
    vehicleId: "vehicle-1",
  };
  batch.set(doc(db, "companies/ACME/assignmentLocks/vehicle_vehicle-1"), lock);
  batch.set(doc(db, "companies/ACME/assignmentLocks/driver_driver-1"), lock);
  await batch.commit();
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: fs.readFileSync("firestore.rules", "utf8"),
    },
  });
});

test.after(async () => {
  await env.cleanup();
});

test("pending verified manager can create company, code directory and active profile atomically", async () => {
  await seed();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/manager-1"), {
      role: "pending",
      accountStatus: "pending",
      requestedRole: "manager",
      requestedCompanyCode: "",
      requestedCompanyName: "Acme Fleet",
      companyCode: "",
      companyName: "",
      name: "Manager",
      email: "manager@example.test",
    });
  });

  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "companies/ACM123"), {
    code: "ACM123",
    name: "Acme Fleet",
    ownerUid: manager.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "companyCodeDirectory/ACM123"), {
    code: "ACM123",
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, "users/manager-1"), {
    role: "manager",
    accountStatus: "active",
    companyCode: "ACM123",
    companyName: "Acme Fleet",
    updatedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());
});

test("a manager cannot reject a pending manager registration as if it were a driver", async () => {
  await seed();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/pending-manager"), {
      role: "pending",
      accountStatus: "pending",
      requestedRole: "manager",
      requestedCompanyCode: "ACME",
      requestedCompanyName: "Other Fleet",
      companyCode: "",
      companyName: "",
      name: "Pending Manager",
      email: "pending-manager@example.test",
    });
  });
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await assertFails(updateDoc(doc(db, "users/pending-manager"), {
    accountStatus: "rejected",
    requestedCompanyCode: "",
    updatedAt: serverTimestamp(),
  }));
});

test("a manager can reject a pending driver application in their own company", async () => {
  await seed();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/pending-driver"), {
      role: "pending",
      accountStatus: "pending",
      requestedRole: "driver",
      requestedCompanyCode: "ACME",
      requestedCompanyName: "",
      companyCode: "",
      companyName: "",
      name: "Pending Driver",
      email: "pending-driver@example.test",
    });
  });
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await assertSucceeds(updateDoc(doc(db, "users/pending-driver"), {
    accountStatus: "rejected",
    requestedCompanyCode: "",
    updatedAt: serverTimestamp(),
  }));
});

test("manager can atomically create an assignment and both reservation locks", async () => {
  await seed();
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await assertSucceeds(createReservation(db));
});

test("a driver cannot create a company assignment", async () => {
  await seed();
  const db = env.authenticatedContext(driver.uid, driver.token).firestore();
  await assertFails(setDoc(
    doc(db, "companies/ACME/assignments/assignment-1"),
    assignmentData(),
  ));
});

test("a manager cannot delete a vehicle while its assignment lock is active", async () => {
  await seed();
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await createReservation(db);
  await assertFails(deleteDoc(doc(db, "vehicles/vehicle-1")));
});

test("a manager cannot release reservation locks before completing the assignment", async () => {
  await seed();
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await createReservation(db);
  await assertFails(deleteDoc(
    doc(db, "companies/ACME/assignmentLocks/vehicle_vehicle-1"),
  ));
});

test("a manager cannot reassign a vehicle while its reservation lock is active", async () => {
  await seed();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/driver-2"), {
      role: "driver", accountStatus: "active", companyCode: "ACME",
      name: "Second Driver", email: "driver2@example.test",
    });
  });
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await createReservation(db);
  await assertFails(updateDoc(doc(db, "vehicles/vehicle-1"), {
    driverId: "driver-2",
    driverName: "Second Driver",
  }));
});

test("the assigned driver can complete the assignment and release its own locks atomically", async () => {
  await seed();
  const db = env.authenticatedContext(driver.uid, driver.token).firestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const managerDb = context.firestore();
    await setDoc(doc(managerDb, "companies/ACME/assignments/assignment-1"), assignmentData());
    const lock = {
      assignmentId: "assignment-1",
      companyCode: "ACME",
      driverId: "driver-1",
      vehicleId: "vehicle-1",
    };
    await setDoc(doc(managerDb, "companies/ACME/assignmentLocks/vehicle_vehicle-1"), lock);
    await setDoc(doc(managerDb, "companies/ACME/assignmentLocks/driver_driver-1"), lock);
  });
  const batch = writeBatch(db);
  batch.update(doc(db, "companies/ACME/assignments/assignment-1"), {
    status: "completed",
  });
  batch.delete(doc(db, "companies/ACME/assignmentLocks/vehicle_vehicle-1"));
  batch.delete(doc(db, "companies/ACME/assignmentLocks/driver_driver-1"));
  await assertSucceeds(batch.commit());
});

test("a lock cannot be created without its matching assigned assignment", async () => {
  await seed();
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await assertFails(setDoc(
    doc(db, "companies/ACME/assignmentLocks/vehicle_vehicle-1"),
    {
      assignmentId: "missing-assignment",
      companyCode: "ACME",
      driverId: "driver-1",
      vehicleId: "vehicle-1",
    },
  ));
});

test("manager can complete an assignment and release both locks atomically", async () => {
  await seed();
  const db = env.authenticatedContext(manager.uid, manager.token).firestore();
  await createReservation(db);
  const batch = writeBatch(db);
  batch.update(doc(db, "companies/ACME/assignments/assignment-1"), {
    status: "completed",
  });
  batch.delete(doc(db, "companies/ACME/assignmentLocks/vehicle_vehicle-1"));
  batch.delete(doc(db, "companies/ACME/assignmentLocks/driver_driver-1"));
  await assertSucceeds(batch.commit());
});

test("a manager from another company cannot reject a driver application", async () => {
  await seed();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/other-manager"), {
      role: "manager", accountStatus: "active", companyCode: "OTHER",
      name: "Other Manager", email: "other-manager@example.test",
    });
    await setDoc(doc(context.firestore(), "users/pending-driver"), {
      role: "pending",
      accountStatus: "pending",
      requestedRole: "driver",
      requestedCompanyCode: "ACME",
      requestedCompanyName: "",
      companyCode: "",
      companyName: "",
      name: "Pending Driver",
      email: "pending-driver@example.test",
    });
  });
  const db = env.authenticatedContext("other-manager", {
    email: "other-manager@example.test",
    email_verified: true,
  }).firestore();
  await assertFails(updateDoc(doc(db, "users/pending-driver"), {
    accountStatus: "rejected",
    requestedCompanyCode: "",
    updatedAt: serverTimestamp(),
  }));
});
