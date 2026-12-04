# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Firebase push bildirimleri

Uygulama `expo-notifications` ile cihazdan FCM/APNs token'ı alır, token'ı ve şirket bildirimlerini Firestore'da tutar. Yönetici bir bildirim gönderdiğinde aynı şirket koduna sahip tüm cihazlara Expo Push Service üzerinden push iletilir; uygulama açıkken bildirimler doğrudan bildirim merkezine eklenir.

Kurulum:

1. `app.json` dosyasına Expo proje kimliğinizi ekleyin:

   ```json
   "extra": { "eas": { "projectId": "PROJE-UUID" } }
   ```

2. Android için Firebase Cloud Messaging (FCM v1) kimlik bilgilerini, iOS için APNs anahtarını Expo Services'a tanımlayın. Bkz. https://docs.expo.dev/push-notifications/push-notifications-setup/
3. Push bildirimleri Android'de Expo Go içinde çalışmaz; development build veya production build gerekir (`eas build`).
4. Firestore'da demo için okuma/yazma kurallarını açın; production'da Firebase Auth/App Check ve `companyCode` bazlı kurallar kullanın:

   ```text
   match /pushTokens/{tokenId} { allow read, write: if true; }
   match /notifications/{notificationId} { allow read, write: if true; }
   match /users/{userId} { allow read, write: if true; }
   ```

5. Giriş yaptıktan sonra **Profil → Bildirim tercihleri → Test bildirimi gönder** ile hattı doğrulayın.

Kullanılan Firestore koleksiyonları: `pushTokens` (cihaz token'ları), `notifications` (şirket bildirim kutusu), `users` (kullanıcıya bağlı token referansı).

> Not: Token gönderimi şu an istemciden Expo Push Service'e yapılır. Production ortamında gizli FCM servis anahtarını istemcide tutmamak için gönderimi Cloud Functions'a taşıyın.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
