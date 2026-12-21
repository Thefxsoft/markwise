import { Platform } from "react-native";
import Purchases, { type PurchasesPackage } from "react-native-purchases";
import { REVENUECAT_ANDROID_KEY, REVENUECAT_IOS_KEY } from "./config";

// In-app purchases through Apple and Google, managed by RevenueCat. Only the
// account holder (parent or adult) ever reaches this: children's logins never
// load the store.

const KEY = Platform.OS === "ios" ? REVENUECAT_IOS_KEY : REVENUECAT_ANDROID_KEY;
export const purchasesAvailable = () => !!KEY && (Platform.OS === "ios" || Platform.OS === "android");

let configuredFor: string | null = null;

// Purchases are recorded against the Markwise account id, which the server
// uses to unlock lessons.
export async function ensurePurchases(accountId: string) {
  if (!purchasesAvailable()) throw new Error("Purchases aren't set up in this version of the app yet.");
  if (configuredFor === accountId) return;
  if (await Purchases.isConfigured()) await Purchases.logIn(accountId);
  else Purchases.configure({ apiKey: KEY, appUserID: accountId });
  configuredFor = accountId;
}

export async function forgetPurchasesUser() {
  if (configuredFor && (await Purchases.isConfigured())) await Purchases.logOut().catch(() => undefined);
  configuredFor = null;
}

export type Kind = "plan" | "exam_pass" | "extra_child" | "topup";
// Google Play subscriptions are "product:base-plan".
const id = (p: PurchasesPackage) => p.product.identifier.split(":")[0];

export function kindOf(p: PurchasesPackage): Kind | null {
  const i = id(p);
  if (/^markwise\.(standard|premium)\.(monthly|annual)$/.test(i)) return "plan";
  if (i === "markwise.exampass") return "exam_pass";
  if (i.startsWith("markwise.extrachild.")) return "extra_child";
  if (i.startsWith("markwise.voice.")) return "topup";
  return null;
}

// Every package from every offering set up in RevenueCat, one per product.
export async function loadPackages() {
  const offerings = await Purchases.getOfferings();
  const seen = new Map<string, PurchasesPackage>();
  for (const o of Object.values(offerings.all)) for (const p of o.availablePackages) if (!seen.has(id(p))) seen.set(id(p), p);
  const order = ["standard.monthly", "standard.annual", "premium.monthly", "premium.annual"];
  return [...seen.values()].sort((a, b) => order.findIndex((o) => id(a).endsWith(o)) - order.findIndex((o) => id(b).endsWith(o)));
}

export async function buy(p: PurchasesPackage): Promise<"bought" | "cancelled"> {
  try {
    await Purchases.purchasePackage(p);
    return "bought";
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return "cancelled";
    throw e;
  }
}

export const restore = () => Purchases.restorePurchases();

// Cancelling happens in the App Store or Google Play; this opens the right page.
export async function manageSubscription() {
  const info = await Purchases.getCustomerInfo();
  if (info.managementURL) {
    const { openURL } = await import("expo-linking");
    await openURL(info.managementURL);
  } else {
    await Purchases.showManageSubscriptions();
  }
}

export const label = (p: PurchasesPackage) => {
  const i = id(p);
  const names: Record<string, string> = {
    "markwise.standard.monthly": "Standard, monthly",
    "markwise.standard.annual": "Standard, yearly (20% off)",
    "markwise.premium.monthly": "Premium, monthly",
    "markwise.premium.annual": "Premium, yearly (20% off)",
    "markwise.exampass": "Exam pass, to the end of the summer exams",
    "markwise.voice.5h": "5 more voice hours this month",
  };
  const extra = i.match(/^markwise\.extrachild\.(\d)\.(monthly|annual)$/);
  const name = names[i] ?? (extra ? `${extra[1]} extra ${extra[1] === "1" ? "child" : "children"}, ${extra[2] === "annual" ? "yearly" : "monthly"} (50% off)` : p.product.title);
  return `${name}: ${p.product.priceString}`;
};
