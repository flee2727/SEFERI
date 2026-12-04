// Eski import yolları kırılmasın diye tek Firebase yapılandırmasını yeniden dışa aktarır.
// Gerçek tanım proje kökündeki firebase.ts dosyasındadır.
import { Redirect } from 'expo-router';
import { createElement } from 'react';

export { auth, db, firebaseApp } from "../../firebase";

// Expo Router scans every module below src/app as a route. Keep this legacy
// re-export usable by named imports while preventing it from becoming a page.
export default function FirebaseRoute() {
  return createElement(Redirect, { href: '/' });
}
