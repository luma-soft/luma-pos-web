import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { loginMethodFor, normalizePhone, validateLogin } from "./login-validation.ts";

// The zod schema the login page used before; validateLogin must agree with it.
const loginSchema = z.object({
  identifier: z.string().trim().min(1, { error: "validation.required" }),
  password: z.string().min(6, { error: "validation.passwordTooShort" }),
}).superRefine((value, ctx) => {
  if (loginMethodFor(value.identifier) === "email") {
    if (!z.email().safeParse(value.identifier.trim()).success) {
      ctx.addIssue({ code: "custom", path: ["identifier"], message: "validation.email" });
    }
  } else if (!normalizePhone(value.identifier)) {
    ctx.addIssue({ code: "custom", path: ["identifier"], message: "validation.phone" });
  }
});

function zodErrors(values) {
  const result = loginSchema.safeParse(values);
  const errors = {};
  if (!result.success) {
    for (const issue of result.error.issues) errors[issue.path[0]] ??= issue.message;
  }
  return errors;
}

function handErrors(values) {
  return Object.fromEntries(Object.entries(validateLogin(values)).map(([field, error]) => [field, error.message]));
}

describe("login validation", () => {
  const identifiers = ["", "   ", "a@b.co", " Owner@Shop.vn ", "a@b", "a..b@c.com", ".a@b.com", "a.@b.com", "x@-a.com", "x@a-.com",
    "0912345678", "091 234 5678", "84912345678", "+84912345678", "+1234567", "12345", "abc", "@", "a@b.c", "a+tag@ex-ample.org"];
  const passwords = ["", "12345", "123456", "      ", "secret-password"];
  for (const identifier of identifiers) {
    for (const password of passwords) {
      test(`${JSON.stringify(identifier)} / ${password.length} chars`, () => {
        expect(handErrors({ identifier, password })).toEqual(zodErrors({ identifier, password }));
      });
    }
  }
});
