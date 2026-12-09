import Constants from "expo-constants";
import { AndroidImportance, IosAuthorizationStatus } from "expo-notifications";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";

import { auth, db } from "../../firebase";
import { sha256 } from "../lib/utils";
import type { AppNotification, NotificationKind } from "../types";

const DEFAULT_CHANNEL = "fleet-default";

const CHANNEL_IDS: Record<NotificationKind, string> = {
  utts: DEFAULT_CHANNEL,
  fuel: DEFAULT_CHANNEL,
  maintenance: "fleet-maintenance",
  violation: "fleet-violations",
  status: DEFAULT_CHANNEL,
  break: DEFAULT_CHANNEL,
  coldchain: "fleet-coldchain",
  system: DEFAULT_CHANNEL,
};

const CHANNELS = [
  {
    id: DEFAULT_CHANNEL,
    name: "Operasyon bildirimleri",
    importance: AndroidImportance.DEFAULT,
  },
  {
    id: "fleet-violations",
    name: "İhlal ve güvenlik",
    importance: AndroidImportance.MAX,
  },
  {
    id: "fleet-coldchain",
    name: "Soğuk zincir uyarıları",
    importance: AndroidImportance.HIGH,
  },
  {
    id: "fleet-maintenance",
    name: "Bakım ve doküman",
    importance: AndroidImportance.DEFAULT,
  },
];

export type PushRegistration = {
  granted: boolean;
  expoToken?: string;
  nativeToken?: string;
  tokenType?: "expo" | "fcm" | "apns" | "web";
  tokenDocId?: string;
  reason?: string;
};

type PushData = {
  notificationId?: unknown;
  kind?: unknown;
  severity?: unknown;
  url?: unknown;
};

type PushTarget = {
  companyCode: string;
  notification: AppNotification;
};

let handlerConfigured = false;

function isNotificationKind(value: unknown): value is NotificationKind {
  return (
    value === "utts" ||
    value === "fuel" ||
    value === "maintenance" ||
    value === "violation" ||
    value === "status" ||
    value === "break" ||
    value === "coldchain" ||
    value === "system"
  );
}

function isSeverity(value: unknown): value is AppNotification["severity"] {
  return value === "info" || value === "warning" || value === "danger" || value === "success";
}

export function channelForKind(kind: NotificationKind) {
  return CHANNEL_IDS[kind] ?? DEFAULT_CHANNEL;
}

export function configureNotifications() {
  if (handlerConfigured || Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
  handlerConfigured = true;
}

async function setupChannels() {
  if (Platform.OS !== "android") return;
  await Promise.all(
    CHANNELS.map((channel) =>
      Notifications.setNotificationChannelAsync(channel.id, {
        name: channel.name,
        importance: channel.importance,
        vibrationPattern: channel.importance === AndroidImportance.MAX ? [0, 250, 250, 250] : undefined,
        lightColor: "#35E0E8",
      }),
    ),
  );
}

async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync();
  const alreadyGranted =
    current.granted || current.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  if (alreadyGranted) return true;

  const next = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  return next.granted || next.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

function getProjectId() {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

/**
 * Cihazı Firebase Cloud Messaging (Android) / APNs (iOS) üzerinden ulaşılabilir hale getirir.
 * Expo push token'ı Firestore'a yazılır; sunucu tarafı bu token ile Expo Push Service'e gönderir.
 */
export async function registerDeviceForPush(input: {
  userId: string;
  companyCode: string;
}): Promise<PushRegistration> {
  configureNotifications();

  if (Platform.OS === "web") {
    return { granted: false, reason: "Web sürümünde yerel push kaydı kullanılmaz." };
  }

  try {
    await setupChannels();
  } catch (error) {
    console.warn("[push] Android bildirim kanalı oluşturulamadı", error);
  }

  const permitted = await ensurePermission().catch((error) => {
    console.warn("[push] izin sorgulanamadı", error);
    return false;
  });
  if (!permitted) {
    return { granted: false, reason: "Bildirim izni verilmedi." };
  }

  let expoToken: string | undefined;
  const projectId = getProjectId();
  if (projectId) {
    try {
      expoToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    } catch (error) {
      console.warn("[push] Expo push token alınamadı", error);
    }
  } else {
    console.warn("[push] app.json içinde extra.eas.projectId tanımlı değil; Expo token atlanıyor.");
  }

  let nativeToken: string | undefined;
  let nativeType: "fcm" | "apns" | "web" | undefined;
  try {
    const native = await Notifications.getDevicePushTokenAsync();
    if (typeof native.data === "string") {
      nativeToken = native.data;
      nativeType = native.type === "fcm" || native.type === "apns" || native.type === "web" ? native.type : undefined;
    }
  } catch (error) {
    console.warn("[push] native FCM/APNs token alınamadı", error);
  }

  const primaryToken = expoToken ?? nativeToken;
  if (!primaryToken) {
    return { granted: true, reason: "Push token alınamadı. Development build kullanıyor musunuz?" };
  }

  const tokenDocId = await sha256(primaryToken);
  const tokenType: PushRegistration["tokenType"] = expoToken
    ? "expo"
    : nativeType === "fcm"
      ? "fcm"
      : nativeType === "apns"
        ? "apns"
        : "web";

  await setDoc(
    doc(db, "pushTokens", tokenDocId),
    {
      token: primaryToken,
      tokenType,
      userId: input.userId,
      companyCode: input.companyCode,
      expoToken: expoToken ?? null,
      nativeToken: nativeToken ?? null,
      platform: Platform.OS,
      active: true,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  await setDoc(
    doc(db, "users", input.userId),
    {
      pushTokenId: tokenDocId,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return {
    granted: true,
    expoToken,
    nativeToken,
    tokenType,
    tokenDocId,
  };
}

export async function unregisterDeviceForPush(userId?: string) {
  if (Platform.OS === "web" || !userId) return;

  try {
    const snapshot = await getDocs(query(collection(db, "pushTokens"), where("userId", "==", userId)));
    await Promise.all(snapshot.docs.map((item) => deleteDoc(item.ref)));
    await updateDoc(doc(db, "users", userId), {
      pushTokenId: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn("[push] token kaydı silinemedi", error);
  }
}

type ExpoMessage = {
  to: string;
  sound: "default";
  title: string;
  body: string;
  channelId: string;
  data: Record<string, string>;
};

export async function sendExpoPush(input: PushTarget & { tokens: string[] }) {
  configureNotifications();
  if (input.tokens.length === 0) return 0;

  const messages: ExpoMessage[] = input.tokens.map((token) => ({
    to: token,
    sound: "default",
    title: input.notification.title,
    body: input.notification.body,
    channelId: channelForKind(input.notification.kind),
    data: {
      notificationId: input.notification.id,
      kind: input.notification.kind,
      severity: input.notification.severity ?? "info",
      url: "/alerts",
    },
  }));

  let sent = 0;
  for (let index = 0; index < messages.length; index += 100) {
    const batch = messages.slice(index, index + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(batch),
    });
    if (!response.ok) {
      console.warn("[push] Expo Push Service yanıtı", response.status);
      continue;
    }
    sent += batch.length;
  }
  return sent;
}

export async function sendCompanyPush(_input: PushTarget) {
  // Device tokens must stay private. Company broadcasts require a trusted server endpoint.
  return 0;
}

export async function sendTestPush(token: string, notification?: Partial<AppNotification>) {
  const payload: AppNotification = {
    id: notification?.id ?? "push-test",
    kind: notification?.kind ?? "system",
    title: notification?.title ?? "Seferî push testi",
    body: notification?.body ?? "Firebase push hattı aktif. Bildirim başarıyla ulaştı.",
    createdAt: notification?.createdAt ?? new Date().toISOString(),
    read: false,
    severity: notification?.severity ?? "success",
  };
  await sendExpoPush({ companyCode: "", notification: payload, tokens: [token] });
}

export async function writeCompanyNotification(notification: AppNotification, companyCode: string) {
  const createdBy = auth.currentUser?.uid;
  if (!createdBy) {
    throw new Error("Bildirim göndermek için aktif Firebase oturumu gerekli.");
  }

  await setDoc(
    doc(db, "notifications", notification.id),
    {
      ...notification,
      readBy: notification.readBy ?? {},
      companyCode,
      createdBy,
      syncedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

function parseReadBy(raw: unknown): Record<string, boolean> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const result: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "boolean") result[key] = value;
  }
  return result;
}

function mapNotificationDoc(item: QueryDocumentSnapshot<DocumentData>): AppNotification | null {
  const data = item.data();
  let createdAt: string | null = null;
  try {
    const rawDate = data.createdAt as { toDate?: () => Date } | string | undefined;
    const date = rawDate && typeof rawDate === "object" && typeof rawDate.toDate === "function"
      ? rawDate.toDate()
      : typeof rawDate === "string" ? new Date(rawDate) : null;
    if (date && Number.isFinite(date.getTime())) createdAt = date.toISOString();
  } catch {
    return null;
  }

  // Ignore malformed remote documents instead of letting one bad timestamp
  // crash the entire real-time notification snapshot.
  if (
    !createdAt ||
    typeof data.title !== "string" || data.title.trim().length === 0 || data.title.length > 160 ||
    typeof data.body !== "string" || data.body.length > 4000
  ) return null;

  return {
    id: item.id,
    kind: isNotificationKind(data.kind) ? data.kind : "system",
    title: data.title,
    body: data.body,
    createdAt,
    read: data.read === true,
    readBy: parseReadBy(data.readBy),
    outgoing: data.outgoing === true,
    severity: isSeverity(data.severity) ? data.severity : "info",
  };
}

export function watchCompanyNotifications(
  companyCode: string,
  onNotifications: (notifications: AppNotification[]) => void,
  onError?: (error: Error) => void,
) {
  const notificationsQuery = query(
    collection(db, "notifications"),
    where("companyCode", "==", companyCode),
  );

  return onSnapshot(
    notificationsQuery,
    (snapshot) => {
      const notifications = snapshot.docs
        .map(mapNotificationDoc)
        .filter((item): item is AppNotification => item !== null);
      onNotifications(notifications);
    },
    (error) => {
      console.warn("[push] bildirimler dinlenemedi", error);
      onError?.(error);
    },
  );
}

export async function markCompanyNotificationRead(notificationId: string, uid: string) {
  if (!auth.currentUser?.uid || !notificationId || !uid || auth.currentUser.uid !== uid) return;
  await updateDoc(doc(db, "notifications", notificationId), {
    [`readBy.${uid}`]: true,
    syncedAt: serverTimestamp(),
  });
}

export async function markAllCompanyNotificationsRead(notificationIds: string[], uid: string) {
  if (!auth.currentUser?.uid || !uid || auth.currentUser.uid !== uid || notificationIds.length === 0) return;
  for (let index = 0; index < notificationIds.length; index += 450) {
    const chunk = notificationIds.slice(index, index + 450);
    const batch = writeBatch(db);
    chunk.forEach((id) => {
      batch.update(doc(db, "notifications", id), {
        [`readBy.${uid}`]: true,
        syncedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }
}

export function notificationFromPushData(
  data: Record<string, unknown>,
  identifier: string,
  content?: { title?: string | null; body?: string | null },
): AppNotification {
  const payload = data as PushData;
  const id = typeof payload.notificationId === "string" ? payload.notificationId : identifier;
  return {
    id,
    kind: isNotificationKind(payload.kind) ? payload.kind : "system",
    title: content?.title ?? (typeof data.title === "string" ? data.title : "Seferî bildirimi"),
    body: content?.body ?? (typeof data.body === "string" ? data.body : ""),
    createdAt: new Date().toISOString(),
    read: false,
    severity: isSeverity(payload.severity) ? payload.severity : "info",
  };
}
