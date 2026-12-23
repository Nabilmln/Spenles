import { describe, expect, it } from "vitest";
import { resolveResetRedirectUrl } from "./reset-redirect";

describe("resolveResetRedirectUrl", () => {
  it("uses the configured APP_URL or NEXT_PUBLIC_APP_URL and ignores spoofed host headers", () => {
    expect(
      resolveResetRedirectUrl({
        appUrl: "https://app.spenles.example/dashboard",
        forwardedHost: "evil.example",
        host: "evil.example",
      }),
    ).toBe("https://app.spenles.example/reset-password");

    expect(
      resolveResetRedirectUrl({
        publicAppUrl: "https://spenles.vercel.app/",
        forwardedHost: "attacker.example",
      }),
    ).toBe("https://spenles.vercel.app/reset-password");
  });

  it("allows localhost headers only when no configured origin exists", () => {
    expect(
      resolveResetRedirectUrl({
        host: "localhost:3000",
      }),
    ).toBe("http://localhost:3000/reset-password");

    expect(
      resolveResetRedirectUrl({
        forwardedHost: "127.0.0.1:3001",
      }),
    ).toBe("http://127.0.0.1:3001/reset-password");
  });

  it("rejects untrusted external hosts when unconfigured", () => {
    expect(
      resolveResetRedirectUrl({
        forwardedHost: "evil.example",
        host: "another-evil.example",
      }),
    ).toBe("http://localhost:3000/reset-password");
  });
});
