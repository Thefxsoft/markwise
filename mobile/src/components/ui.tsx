import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Calm and clear, not childish: large tap targets and high contrast.
export const colours = {
  ink: "#0F172A",
  muted: "#475569",
  line: "#94A3B8",
  brand: "#4338CA",
  brandSoft: "#E0E7FF",
  bg: "#F8FAFC",
  card: "#FFFFFF",
  danger: "#991B1B",
  dangerSoft: "#FEE2E2",
  ok: "#166534",
  warnSoft: "#FEF3C7",
};

export function Screen({ title, children, scroll = true }: { title?: string; children: ReactNode; scroll?: boolean }) {
  const inner = (
    <View style={s.inner}>
      {title ? (
        <Text style={s.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
  return (
    <SafeAreaView style={s.screen} edges={["top", "bottom"]}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

export function P({ children, muted, bold, style }: { children: ReactNode; muted?: boolean; bold?: boolean; style?: object }) {
  return <Text style={[s.p, muted && s.muted, bold && s.bold, style]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  busy,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        s.button,
        variant === "secondary" && s.secondary,
        variant === "danger" && s.dangerBtn,
        (pressed || off) && { opacity: 0.6 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={variant === "secondary" ? colours.brand : "#fff"} />
      ) : (
        <Text style={[s.buttonText, variant === "secondary" && { color: colours.brand }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colours.line}
        style={s.input}
        accessibilityLabel={label}
        accessibilityHint={hint}
        {...props}
      />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

// A row of choices, e.g. year group or tier.
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={s.chips}>
        {options.map((o) => (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === o.value }}
            onPress={() => onChange(o.value)}
            style={[s.chip, value === o.value && s.chipOn]}
          >
            <Text style={[s.chipText, value === o.value && { color: "#fff" }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Tick({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={s.tick}
    >
      <View style={[s.box, value && s.boxOn]}>{value ? <Text style={{ color: "#fff", fontWeight: "700" }}>✓</Text> : null}</View>
      <Text style={[s.p, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" | "warn" }) {
  return (
    <View
      accessibilityRole="alert"
      style={[s.notice, tone === "info" && { backgroundColor: colours.brandSoft }, tone === "warn" && { backgroundColor: colours.warnSoft }]}
    >
      <Text style={[s.p, tone === "error" && { color: colours.danger }]}>{children}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colours.bg }}>
      <ActivityIndicator size="large" color={colours.brand} accessibilityLabel="Loading" />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.bg },
  inner: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: "700", color: colours.ink },
  p: { fontSize: 17, lineHeight: 24, color: colours.ink },
  muted: { color: colours.muted, fontSize: 15 },
  bold: { fontWeight: "700" },
  button: { minHeight: 52, borderRadius: 12, backgroundColor: colours.brand, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  secondary: { backgroundColor: colours.card, borderWidth: 2, borderColor: colours.brand },
  dangerBtn: { backgroundColor: colours.danger },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  field: { gap: 6 },
  label: { fontSize: 16, fontWeight: "600", color: colours.ink },
  hint: { fontSize: 14, color: colours.muted },
  input: { minHeight: 52, borderWidth: 1.5, borderColor: colours.line, borderRadius: 10, paddingHorizontal: 14, fontSize: 17, backgroundColor: "#fff", color: colours.ink },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: colours.line, justifyContent: "center", backgroundColor: "#fff" },
  chipOn: { backgroundColor: colours.brand, borderColor: colours.brand },
  chipText: { fontSize: 16, color: colours.ink, fontWeight: "600" },
  tick: { flexDirection: "row", gap: 12, alignItems: "flex-start", minHeight: 44 },
  box: { width: 28, height: 28, borderRadius: 6, borderWidth: 2, borderColor: colours.brand, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  boxOn: { backgroundColor: colours.brand },
  notice: { padding: 14, borderRadius: 10, backgroundColor: colours.dangerSoft },
  card: { backgroundColor: colours.card, borderRadius: 14, padding: 16, gap: 10, borderWidth: 1, borderColor: "#E2E8F0" },
});
