// Podstawowe klocki interfejsu: tekst, przycisk, pole, komunikat.
import Ionicons from "@expo/vector-icons/Ionicons";
import { forwardRef, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { color, font, radius } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];
export const Icon = ({ name, size = 20, tint = color.ink }: { name: IconName; size?: number; tint?: string }) => (
  <Ionicons name={name} size={size} color={tint} />
);

type Variant = "title" | "heading" | "body" | "label" | "small" | "caption";
const textStyles: Record<Variant, TextStyle> = {
  title: { fontFamily: font.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: color.ink },
  heading: { fontFamily: font.semibold, fontSize: 19, lineHeight: 25, letterSpacing: -0.2, color: color.ink },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23, color: color.ink },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: color.ink },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: color.muted },
  caption: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: color.muted },
};

export function T({ v = "body", style, ...rest }: TextProps & { v?: Variant }) {
  // Większa czcionka bez własnej wysokości linii: liczymy ją, żeby cyfry się nie ucinały.
  const own = StyleSheet.flatten(style) as TextStyle | undefined;
  const fix = own?.fontSize && !own.lineHeight ? { lineHeight: Math.round(own.fontSize * 1.25) } : null;
  return <Text {...rest} style={[textStyles[v], style, fix]} />;
}

export function Button({
  title,
  onPress,
  kind = "primary",
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "ghost" | "danger";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || loading;
  const palette = {
    primary: { bg: color.ink, fg: "#fff", border: color.ink },
    secondary: { bg: color.surface, fg: color.ink, border: color.lineStrong },
    ghost: { bg: "transparent", fg: color.ink, border: "transparent" },
    danger: { bg: color.surface, fg: color.danger, border: color.line },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.5 : pressed ? 0.85 : 1 },
        pressed && { transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Icon name={icon} size={19} tint={palette.fg} />}
          <Text style={[s.buttonText, { color: palette.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export const Field = forwardRef<TextInputInstance, TextInputProps & { label: string; hint?: string; error?: string | null }>(
  function Field({ label, hint, error, style, ...rest }, ref) {
    return (
      <View style={{ gap: 6 }}>
        <T v="label" style={{ fontSize: 14 }}>
          {label}
        </T>
        <TextInput
          ref={ref}
          placeholderTextColor={color.muted}
          {...rest}
          style={[s.input, error ? { borderColor: color.danger } : null, style]}
        />
        {error ? (
          <T v="small" style={{ color: color.danger }}>
            {error}
          </T>
        ) : hint ? (
          <T v="small">{hint}</T>
        ) : null}
      </View>
    );
  },
);

export function Notice({ tone = "info", children }: { tone?: "info" | "danger" | "ok" | "warn"; children: ReactNode }) {
  const c = {
    info: [color.info, color.infoBg],
    danger: [color.danger, color.dangerBg],
    ok: [color.ok, color.okBg],
    warn: [color.warn, color.warnBg],
  }[tone];
  const icon: IconName = { info: "information-circle", danger: "alert-circle", ok: "checkmark-circle", warn: "warning" }[tone] as IconName;
  return (
    <View style={[s.notice, { backgroundColor: c[1] }]} accessibilityRole="alert">
      <Icon name={icon} size={18} tint={c[0]} />
      <T v="small" style={{ color: c[0], flex: 1, fontFamily: font.medium }}>
        {children}
      </T>
    </View>
  );
}

export const s = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: { fontFamily: font.semibold, fontSize: 16 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: color.lineStrong,
    borderRadius: radius.control,
    backgroundColor: color.surface,
    paddingHorizontal: 14,
    fontFamily: font.regular,
    fontSize: 16,
    color: color.ink,
  },
  notice: { flexDirection: "row", gap: 8, padding: 12, borderRadius: radius.control, alignItems: "flex-start" },
  panel: { backgroundColor: color.surface, borderRadius: radius.panel, borderWidth: 1, borderColor: color.line },
});
