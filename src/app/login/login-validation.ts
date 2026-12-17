import type { FieldErrors } from "react-hook-form";

// Mirrors NativeLoginView.swift: one "Account" field accepts email or phone and
// the method is inferred from "@" (AuthCoordinator.loginMethod(for:)).
export type LoginInput = { identifier: string; password: string };

// zod's z.email() pattern.
const EMAIL_RE = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

/** Field errors for the login form; same rules and messages as the zod schema it replaced. */
export function validateLogin(values: LoginInput): FieldErrors<LoginInput> {
  const errors: FieldErrors<LoginInput> = {};
  const identifier = values.identifier.trim();
  if (!identifier) errors.identifier = { type: "too_small", message: "validation.required" };
  if (values.password.length < 6) errors.password = { type: "too_small", message: "validation.passwordTooShort" };
  if (errors.identifier) return errors;
  if (loginMethodFor(identifier) === "email") {
    if (!EMAIL_RE.test(identifier)) errors.identifier = { type: "custom", message: "validation.email" };
  } else if (!normalizePhone(identifier)) {
    errors.identifier = { type: "custom", message: "validation.phone" };
  }
  return errors;
}

export function loginMethodFor(identifier: string): "email" | "phone" {
  return identifier.trim().includes("@") ? "email" : "phone";
}

export function normalizePhone(value: string) {
  const compact = value.replace(/[\s().-]/g, "");
  if (/^0\d{9,10}$/.test(compact)) return `+84${compact.slice(1)}`;
  if (/^84\d{9,10}$/.test(compact)) return `+${compact}`;
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}
