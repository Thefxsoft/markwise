import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { Platform } from "react-native";
import { api } from "./api";

// Lesson reminders arrive as push notifications. The phone's token is sent to
// Markwise so the scheduler can reach it; it is forgotten on sign-out.

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let currentToken: string | null = null;

export async function registerForReminders() {
  if (!Device.isDevice) return; // simulators can't receive push
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("lessons", {
      name: "Lesson reminders",
      importance: AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const status = current.granted ? current : await Notifications.requestPermissionsAsync();
  if (!status.granted) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  currentToken = data;
  await api("/api/v1/push-tokens", { json: { token: data, platform: Platform.OS === "ios" ? "ios" : "android" } });
}

export async function forgetThisPhone() {
  if (!currentToken) return;
  await api("/api/v1/push-tokens", { method: "DELETE", json: { token: currentToken } }).catch(() => undefined);
  currentToken = null;
}

// Tapping a reminder opens the app's home screen, where the lesson starts.
export function listenForTaps() {
  const sub = Notifications.addNotificationResponseReceivedListener(() => router.replace("/"));
  return () => sub.remove();
}
