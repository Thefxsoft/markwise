import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import type { PurchasesPackage } from "react-native-purchases";
import { Button, Card, Loading, Notice, P, Screen } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { openPrivacy, openTerms } from "@/lib/legal";
import { buy, ensurePurchases, kindOf, label, loadPackages, manageSubscription, purchasesAvailable, restore, type Kind } from "@/lib/purchases";
import { useSession } from "@/lib/session";
import type { Billing } from "@/lib/types";

const PLAN = { standard: "Standard", premium: "Premium" } as const;
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");
const hours = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;

// Plan and billing for the account holder: start the free trial, change plan,
// add an extra child, buy voice hours, restore, manage or cancel.
export default function BillingScreen() {
  const { me, refresh } = useSession();
  const accountId = me?.role === "parent" ? me.accountId : me?.role === "adult" ? me.accountId : undefined;
  const [billing, setBilling] = useState<Billing | null>(null);
  const [packages, setPackages] = useState<PurchasesPackage[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [showPlans, setShowPlans] = useState(false);

  const load = useCallback(() => {
    void api<Billing>("/api/v1/billing").then(setBilling, (e) => setMsg({ tone: "error", text: errorText(e) }));
    if (accountId && purchasesAvailable()) {
      void ensurePurchases(accountId)
        .then(loadPackages)
        .then(setPackages, (e) => setMsg({ tone: "error", text: errorText(e) }));
    }
  }, [accountId]);
  useFocusEffect(load);

  if (!accountId) return null;
  if (!billing) return <Loading />;

  const sync = async (text: string) => {
    const b = await api<Billing>("/api/v1/billing/sync", { method: "POST" });
    setBilling(b);
    await refresh();
    setMsg({ tone: "info", text });
  };

  const purchase = async (p: PurchasesPackage) => {
    setBusy(p.identifier);
    setMsg(null);
    try {
      if ((await buy(p)) === "bought") await sync("Thank you. That's all set.");
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    setBusy("restore");
    try {
      await ensurePurchases(accountId);
      await restore();
      await sync("Purchases restored.");
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const of = (...kinds: Kind[]) => (packages ?? []).filter((p) => kinds.includes(kindOf(p)!));
  const buttons = (list: PurchasesPackage[], variant: "primary" | "secondary" = "secondary") =>
    list.map((p) => <Button key={p.identifier} label={label(p)} variant={variant} busy={busy === p.identifier} onPress={() => void purchase(p)} />);
  const store = Platform.OS === "ios" ? "Apple ID" : "Google account";

  return (
    <Screen title="Plan and billing">
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

      {billing.hasAccess && billing.plan ? (
        <Card>
          <P bold>
            {PLAN[billing.plan]}
            {billing.interval === "exam_pass" ? " exam pass" : billing.interval === "year" ? ", yearly" : ", monthly"}
          </P>
          {billing.status === "trialing" ? <P>Free trial until {date(billing.trialEndsAt)}.</P> : null}
          {billing.status === "past_due" ? <Notice tone="warn">There&apos;s a problem with the payment. Please check it in your {store} settings.</Notice> : null}
          <P muted>{billing.renews ? `Renews on ${date(billing.periodEnd)}.` : `Ends on ${date(billing.periodEnd)}.`}</P>
          {me?.role === "parent" ? <P muted>Covers {billing.seats} {billing.seats === 1 ? "child" : "children"}.</P> : null}
        </Card>
      ) : (
        <Card>
          <P bold>Start your 14-day free trial</P>
          <P>Lessons start once the trial begins. You won&apos;t be charged for 14 days, and you can cancel any time before then.</P>
        </Card>
      )}

      {billing.hasAccess ? (
        <Card>
          <P bold>Voice lessons this month</P>
          <P>
            {hours(billing.voice.leftMinutes)} left of {hours(billing.voice.allowedMinutes + billing.voice.topupMinutes)}
          </P>
          <P muted>Hours reset on the 1st of each month. When they run out, lessons carry on by typing.</P>
        </Card>
      ) : null}

      {!purchasesAvailable() ? (
        <Notice tone="info">Purchases aren&apos;t set up in this version of the app yet.</Notice>
      ) : packages === null ? (
        <Loading />
      ) : (
        <>
          {!billing.hasAccess || showPlans ? (
            <>
              {buttons(of("plan"), "primary")}
              {buttons(of("exam_pass"))}
            </>
          ) : (
            <Button label="Change plan" variant="secondary" onPress={() => setShowPlans(true)} />
          )}
          {billing.hasAccess && me?.role === "parent" && me.children.length > billing.seats ? (
            <Card>
              <P bold>Add your other children</P>
              <P muted>Each extra child is half price and adds their own voice hours.</P>
              {buttons(of("extra_child").filter((p) => p.product.identifier.includes(billing.interval === "year" ? "annual" : "monthly")))}
            </Card>
          ) : null}
          {billing.hasAccess ? buttons(of("topup")) : null}
          {billing.hasAccess && billing.interval !== "exam_pass" ? (
            <Button label="Manage or cancel" variant="secondary" onPress={() => void manageSubscription().catch((e) => setMsg({ tone: "error", text: errorText(e) }))} />
          ) : null}
          <Button label="Restore purchases" variant="secondary" busy={busy === "restore"} onPress={() => void doRestore()} />
        </>
      )}

      <P muted>
        Payment is taken from your {store}. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the
        period, in your {store} settings. Prices include VAT.
      </P>
      <Button label="Terms" variant="secondary" onPress={openTerms} />
      <Button label="Privacy notice" variant="secondary" onPress={openPrivacy} />
    </Screen>
  );
}
