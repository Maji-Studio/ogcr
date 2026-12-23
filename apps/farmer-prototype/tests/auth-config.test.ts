import { describe, expect, it } from "vitest";
import { env } from "@/config/env";
import { auth } from "@/lib/auth/better-auth";

describe("Auth configuration", () => {
  it("enforces signup policy from ALLOW_SELF_SIGNUP", () => {
    expect(auth.options.emailAndPassword?.disableSignUp).toBe(
      !env.ALLOW_SELF_SIGNUP
    );
  });

  // Better Auth rejects every auth request when the Drizzle schema lacks a
  // column it expects. The build does not catch that.
  it("has a Drizzle schema that Better Auth accepts", async () => {
    const context = await auth.$context;
    expect(context.checkSchema).toBeDefined();
    await context.checkSchema?.();
  });
});
