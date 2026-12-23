const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1)(:\d+)?$/iu;
const FALLBACK_LOCAL_ORIGIN = "http://localhost:3000";

function parseHttpOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function resolveResetRedirectUrl(options: {
  appUrl?: string;
  publicAppUrl?: string;
  forwardedHost?: string | null;
  host?: string | null;
}): string {
  const configuredOrigin =
    parseHttpOrigin(options.appUrl) ?? parseHttpOrigin(options.publicAppUrl);

  if (configuredOrigin) {
    return `${configuredOrigin}/reset-password`;
  }

  const candidateHost = (options.forwardedHost ?? options.host ?? "").trim();
  if (LOCAL_HOST_PATTERN.test(candidateHost)) {
    return `http://${candidateHost}/reset-password`;
  }

  return `${FALLBACK_LOCAL_ORIGIN}/reset-password`;
}
