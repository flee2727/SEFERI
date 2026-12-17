import * as Notifications from "expo-notifications";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, Platform } from "react-native";

import { createId } from "../lib/utils";
import {
  configureNotifications,
  notificationFromPushData,
  registerDeviceForPush,
  sendTestPush,
  unregisterDeviceForPush,
  type PushRegistration,
} from "../services/pushNotifications";
import { useAuth } from "./AuthProvider";
import { useFleet } from "./FleetProvider";

type PushContextValue = {
  registration: PushRegistration | null;
  registering: boolean;
  refresh: () => Promise<PushRegistration | null>;
  setEnabled: (enabled: boolean) => Promise<void>;
  sendTest: () => Promise<void>;
};

const PushContext = createContext<PushContextValue | null>(null);

const DEMO_PUSH_REGISTRATION: PushRegistration = {
  granted: false,
  reason: "Demo modunda Firebase push kaydı kullanılmaz.",
};

export function PushProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { upsertNotification } = useFleet();
  const isDemoUser = user?.id.startsWith("usr_demo_") ?? false;
  const [registrationState, setRegistrationState] = useState<{ userId: string; value: PushRegistration } | null>(null);
  const [registering, setRegistering] = useState(false);
  const registration = useMemo<PushRegistration | null>(() => {
    if (registrationState && user && registrationState.userId === user.id) {
      return registrationState.value;
    }
    return isDemoUser ? DEMO_PUSH_REGISTRATION : null;
  }, [isDemoUser, registrationState, user]);
  const setRegistration = useCallback((value: PushRegistration | null) => {
    if (user) setRegistrationState(value ? { userId: user.id, value } : null);
  }, [user]);

  const refresh = useCallback(async (): Promise<PushRegistration | null> => {
    if (!user) return null;
    if (isDemoUser) {
      const result: PushRegistration = {
        granted: false,
        reason: "Demo modunda Firebase push kaydı kullanılmaz.",
      };
      setRegistration(result);
      return result;
    }
    setRegistering(true);
    try {
      const result = await registerDeviceForPush({
        userId: user.id,
        companyCode: user.companyCode,
      });
      setRegistration(result);
      return result;
    } catch (error) {
      console.warn("[push] kayıt başarısız", error);
      const result: PushRegistration = {
        granted: false,
        reason: error instanceof Error ? error.message : "Push kaydı oluşturulamadı.",
      };
      setRegistration(result);
      return result;
    } finally {
      setRegistering(false);
    }
  }, [user, isDemoUser, setRegistration]);

  useEffect(() => {
    if (!user || isDemoUser) {
      return;
    }
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [user, isDemoUser, refresh]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    // Notification native modules are optional to the core app experience.
    // A device-specific notification initialization failure must not terminate startup.
    let received: Notifications.EventSubscription | null = null;
    let response: Notifications.EventSubscription | null = null;
    try {
      configureNotifications();

      const seen = new Set<string>();
      function handle(notification: Notifications.Notification) {
        const data = notification.request.content.data as Record<string, unknown>;
        const identifier = typeof data.notificationId === "string" ? data.notificationId : notification.request.identifier;
        if (seen.has(identifier)) return;
        seen.add(identifier);

        upsertNotification(
          notificationFromPushData(data, identifier, {
            title: notification.request.content.title,
            body: notification.request.content.body,
          }),
        );
      }

      received = Notifications.addNotificationReceivedListener(handle);
      const initial = Notifications.getLastNotificationResponse();
      if (initial?.notification) handle(initial.notification);
      response = Notifications.addNotificationResponseReceivedListener((event) => handle(event.notification));
    } catch (error) {
      console.warn("[push] yerel bildirim modülü başlatılamadı; uygulama bildirimsiz devam edecek.", error);
    }

    return () => {
      received?.remove();
      response?.remove();
    };
  }, [upsertNotification]);

  const setEnabled = useCallback(
    async (enabled: boolean) => {
      if (!user) return;
      if (isDemoUser) {
        setRegistration({
          granted: false,
          reason: enabled
            ? "Demo modunda Firebase push kaydı kullanılmaz."
            : "Demo modunda push bildirimleri kapalıdır.",
        });
        return;
      }
      if (!enabled) {
        await unregisterDeviceForPush(user.id);
        setRegistration({ granted: false, reason: "Push bildirimleri kapatıldı." });
        return;
      }
      await refresh();
    },
    [user, isDemoUser, refresh, setRegistration],
  );

  const sendTest = useCallback(async () => {
    try {
      let current = registration;
      if (!current?.expoToken) current = await refresh();
      if (!current?.expoToken) {
        Alert.alert(
          "Push hazır değil",
          current?.reason ?? "Bildirim izni veya Expo proje kimliği bulunamadı. Development build ile tekrar deneyin.",
        );
        return;
      }
      await sendTestPush(current.expoToken, { id: createId("ntf") });
    } catch (error) {
      console.warn("[push] test bildirimi gönderilemedi", error);
      Alert.alert("Gönderilemedi", "Test bildirimi Expo Push Service'e iletilemedi.");
    }
  }, [registration, refresh]);

  const value = useMemo<PushContextValue>(
    () => ({ registration, registering, refresh, setEnabled, sendTest }),
    [registration, registering, refresh, setEnabled, sendTest],
  );

  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}

export function usePush() {
  const value = useContext(PushContext);
  if (!value) throw new Error("usePush, PushProvider içinde kullanılmalıdır.");
  return value;
}
