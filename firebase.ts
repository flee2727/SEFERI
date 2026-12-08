import { getApp, getApps, initializeApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import type { Persistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const firebaseConfig = {
  apiKey: "AIzaSyATM7D7H3RXqyzRIa5UYqZ7Xz7QbjZsit8",
  authDomain: "seferi-fleet.firebaseapp.com",
  projectId: "seferi-fleet",
  storageBucket: "seferi-fleet.firebasestorage.app",
  messagingSenderId: "530441565711",
  appId: "1:530441565711:web:d691acea43f66a1522157a",
};

// Hot reload veya birden fazla modül importu aynı default app'i iki kez oluşturmasın.
export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// React Native must opt into persistent Auth storage. Web keeps the browser defaults.
export const auth = (() => {
  if (Platform.OS === "web") return FirebaseAuth.getAuth(firebaseApp);

  // Firebase 12.19.0 exposes this on its React Native conditional entrypoint,
  // but its root declaration file omits it from the shared public type surface.
  const getReactNativePersistence = (FirebaseAuth as typeof FirebaseAuth & {
    getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
  }).getReactNativePersistence;

  try {
    if (getReactNativePersistence) {
      return FirebaseAuth.initializeAuth(firebaseApp, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    }
    console.warn("[firebase] getReactNativePersistence unavailable; falling back to default Auth persistence.");
    return FirebaseAuth.initializeAuth(firebaseApp);
  } catch (error) {
    // Fast Refresh can evaluate this module after Auth was already initialized.
    if (error && typeof error === "object" && "code" in error && error.code === "auth/already-initialized") {
      return FirebaseAuth.getAuth(firebaseApp);
    }
    throw error;
  }
})();
export const db = getFirestore(firebaseApp);

export default firebaseApp;
