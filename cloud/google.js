import { base64url, createRemoteJWKSet, jwtVerify } from "jose";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export const random = () =>
  base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (value) =>
  base64url.encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );

export function loginUrl(env, state, nonce, challenge, profile = false) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.ORIGIN + "/beta/callback",
    response_type: "code",
    scope: profile ? "openid email profile" : "openid email",
    nonce,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return url.href;
}

export async function verifyIdentity(token, client, nonce, resolver = keys, suggestions, contact) {
  const { payload } = await jwtVerify(token, resolver, {
    algorithms: ["RS256"],
    audience: client,
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    requiredClaims: ["exp", "iat", "sub", "nonce"],
    maxTokenAge: "5m",
    clockTolerance: 5,
  });
  if (
    payload.nonce !== nonce ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.sub.length > 255 ||
    payload.aud !== client ||
    (payload.azp !== undefined && payload.azp !== client)
  )
    throw Error("Invalid identity");
  // Keep admin metadata separate from optional browser profile suggestions.
  if (contact && (payload.email_verified === true || payload.email_verified === "true") &&
      typeof payload.email === "string" && payload.email.length <= 254 &&
      /^[^\s@\p{C}<>]+@[^\s@\p{C}<>]+$/u.test(payload.email))
    contact.email = payload.email;
  if (suggestions) {
    for (const [key, claim] of [["firstName", "given_name"], ["lastName", "family_name"]]) {
      const value = payload[claim];
      if (typeof value === "string" && !value.includes("@") && value.length <= 40)
        suggestions[key] = value.trim();
    }
  }
  return digest("google:" + payload.sub);
}

export async function exchange(env, code, verifier, nonce, suggestions, contact) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      grant_type: "authorization_code",
      redirect_uri: env.ORIGIN + "/beta/callback",
    }).toString(),
  });
  if (res.status >= 300 && res.status < 400) throw Error("G4");
  const result = await res.json();
  if (!res.ok)
    throw Error(
      result.error === "invalid_client"
        ? "G2"
        : result.error === "invalid_grant"
          ? "G3"
          : "G4",
    );
  if (!result.id_token) throw Error("G5");
  return verifyIdentity(result.id_token, env.GOOGLE_CLIENT_ID, nonce, keys, suggestions, contact);
}
