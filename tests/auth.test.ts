/**
 * Signing in with Accountant Genie: the pure rules (server/auth/oidc-core.ts) with real ES256 tokens signed
 * here, and who may open a business (server/auth/access-rules.ts).
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { before, describe, it } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK, type JWTVerifyGetKey } from "jose";
import { decideAccess, isClientId } from "../server/auth/access-rules.ts";
import {
  authorizeUrl,
  claimsFrom,
  endSessionUrl,
  LOGOUT_EVENT,
  newAuthRequest,
  safeReturnTo,
  userFromClaims,
  verifyIdToken,
  verifyLogoutToken,
} from "../server/auth/oidc-core.ts";

const ISSUER = "http://ag.test";
const CLIENT = "payroll";
let privateKey: CryptoKey;
let keys: JWTVerifyGetKey;
let otherKey: CryptoKey;

const identity = {
  email: "ana@firm-a.test",
  name: "Ana Lee",
  firm_id: "firm-a",
  firm_name: "Harbour Accountants",
  role: "ACCOUNTANT",
  platform_role: null,
  impersonated: false,
  read_only: false,
  apps: ["payroll"],
  sid: "sess-1",
};

async function token(
  claims: Record<string, unknown>,
  opts: { aud?: string; iss?: string; exp?: number; typ?: string; key?: CryptoKey } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "ES256", kid: "k1", typ: opts.typ ?? "JWT" })
    .setIssuer(opts.iss ?? ISSUER)
    .setAudience(opts.aud ?? CLIENT)
    .setSubject("user-1")
    .setIssuedAt(now)
    .setExpirationTime(now + (opts.exp ?? 300))
    .sign(opts.key ?? privateKey);
}

before(async () => {
  const pair = await generateKeyPair("ES256");
  privateKey = pair.privateKey;
  const pub = (await exportJWK(pair.publicKey)) as JWK;
  keys = createLocalJWKSet({ keys: [{ ...pub, kid: "k1", alg: "ES256" }] });
  otherKey = (await generateKeyPair("ES256")).privateKey;
});

describe("the trip to Accountant Genie", () => {
  it("uses a fresh PKCE S256 pair, state and nonce each time", () => {
    const a = newAuthRequest();
    const b = newAuthRequest();
    assert.equal(a.challenge, createHash("sha256").update(a.verifier).digest("base64url"));
    assert.ok(a.verifier.length >= 43);
    assert.notEqual(a.state, b.state);
    assert.notEqual(a.nonce, b.nonce);
  });

  it("asks for a code with PKCE, and only the scopes Payroll needs", () => {
    const url = new URL(authorizeUrl(`${ISSUER}/oauth/authorize`, { clientId: CLIENT, redirectUri: "http://localhost:3001/auth/callback", state: "s".repeat(16), nonce: "n".repeat(16), challenge: "c".repeat(43) }));
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("code_challenge_method"), "S256");
    assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3001/auth/callback");
    assert.equal(url.searchParams.get("scope"), "openid profile email clients:read accounts:read");
  });

  it("signs out at Accountant Genie with the id_token as proof", () => {
    const url = new URL(endSessionUrl(`${ISSUER}/oauth/end-session`, { idTokenHint: "abc", postLogoutRedirectUri: "http://localhost:3001/" }));
    assert.equal(url.searchParams.get("id_token_hint"), "abc");
    assert.equal(url.searchParams.get("post_logout_redirect_uri"), "http://localhost:3001/");
  });
});

describe("safeReturnTo", () => {
  it("keeps a path on this app", () => assert.equal(safeReturnTo("/o/abc/pay-runs?x=1"), "/o/abc/pay-runs?x=1"));
  for (const bad of ["https://evil.test/", "//evil.test/x", "/\\evil.test", "/a\nb", "", null, "o/abc", "/auth/login?returnTo=/x"]) {
    it(`sends ${JSON.stringify(bad)} home`, () => assert.equal(safeReturnTo(bad), "/"));
  }
});

describe("id_token", () => {
  it("is accepted when signed for Payroll, in date, with this sign-in's nonce", async () => {
    const claims = await verifyIdToken(await token({ ...identity, nonce: "n1" }), keys, { issuer: ISSUER, clientId: CLIENT, nonce: "n1" });
    assert.equal(claims?.sub, "user-1");
    assert.equal(claims?.firm_id, "firm-a");
    assert.equal(claims?.sid, "sess-1");
  });

  it("is refused for another app, another issuer, another nonce, out of date, or another key", async () => {
    const expect = { issuer: ISSUER, clientId: CLIENT, nonce: "n1" };
    assert.equal(await verifyIdToken(await token({ ...identity, nonce: "n1" }, { aud: "crm" }), keys, expect), null);
    assert.equal(await verifyIdToken(await token({ ...identity, nonce: "n1" }, { iss: "http://evil.test" }), keys, expect), null);
    assert.equal(await verifyIdToken(await token({ ...identity, nonce: "n2" }), keys, expect), null);
    assert.equal(await verifyIdToken(await token({ ...identity, nonce: "n1" }, { exp: -120 }), keys, expect), null);
    assert.equal(await verifyIdToken(await token({ ...identity, nonce: "n1" }, { key: otherKey }), keys, expect), null);
  });

  it("is refused when it does not name the person, their firm and the session", async () => {
    const { firm_id: _f, ...noFirm } = identity;
    assert.equal(await verifyIdToken(await token(noFirm), keys, { issuer: ISSUER, clientId: CLIENT }), null);
    const { sid: _s, ...noSid } = identity;
    assert.equal(await verifyIdToken(await token(noSid), keys, { issuer: ISSUER, clientId: CLIENT }), null);
  });
});

describe("back-channel logout token", () => {
  const logout = (claims: Record<string, unknown>, typ = "logout+jwt") => token(claims, { typ });

  it("names the Accountant Genie session to end", async () => {
    assert.equal(await verifyLogoutToken(await logout({ sid: "sess-1", events: { [LOGOUT_EVENT]: {} } }), keys, { issuer: ISSUER, clientId: CLIENT }), "sess-1");
  });

  it("is refused without the logout event, with a nonce, with another type, or for another app", async () => {
    const expect = { issuer: ISSUER, clientId: CLIENT };
    assert.equal(await verifyLogoutToken(await logout({ sid: "sess-1" }), keys, expect), null);
    assert.equal(await verifyLogoutToken(await logout({ sid: "sess-1", nonce: "x", events: { [LOGOUT_EVENT]: {} } }), keys, expect), null);
    assert.equal(await verifyLogoutToken(await logout({ sid: "sess-1", events: { [LOGOUT_EVENT]: {} } }, "JWT"), keys, expect), null);
    assert.equal(await verifyLogoutToken(await token({ sid: "sess-1", events: { [LOGOUT_EVENT]: {} } }, { aud: "crm", typ: "logout+jwt" }), keys, expect), null);
  });
});

describe("who the person is in Payroll", () => {
  const claims = claimsFrom({ sub: "user-1", ...identity })!;

  it("an accountant runs payroll", () => {
    const u = userFromClaims(claims);
    assert.equal(u.readOnly, false);
    assert.equal(u.staff, false);
    assert.equal(u.roleLabel, "Accountant");
  });
  it("an Accountant Genie viewer, or a read-only 'sign in as', only looks", () => {
    assert.equal(userFromClaims({ ...claims, role: "VIEWER" }).readOnly, true);
    assert.equal(userFromClaims({ ...claims, role: "OWNER", read_only: true, impersonated: true }).readOnly, true);
  });
  it("platform staff are staff", () => assert.equal(userFromClaims({ ...claims, platform_role: "SUPPORT" }).staff, true));
});

describe("who may open a business", () => {
  const person = { firmId: "firm-a", staff: false, readOnly: false };
  const own = { firmId: "firm-a", archived: false };

  it("its own firm edits it", () => assert.deepEqual(decideAccess(person, own), { canEdit: true, viaStaff: false }));
  it("a viewer only looks", () => assert.deepEqual(decideAccess({ ...person, readOnly: true }, own), { canEdit: false, viaStaff: false }));
  it("an archived business is look-only", () => assert.deepEqual(decideAccess(person, { ...own, archived: true }), { canEdit: false, viaStaff: false }));
  it("another firm's business does not exist for them (404)", () => assert.equal(decideAccess(person, { firmId: "firm-b", archived: false }), null));
  it("Accountant Genie staff look at any firm's, view only", () =>
    assert.deepEqual(decideAccess({ ...person, firmId: "ag-staff", staff: true }, { firmId: "firm-b", archived: false }), { canEdit: false, viaStaff: true }));
  it("an unknown business is 404 for everyone", () => assert.equal(decideAccess({ ...person, staff: true }, null), null));
  it("only plain ids are looked up", () => {
    assert.equal(isClientId("cmabc123_x-y"), true);
    assert.equal(isClientId("../etc"), false);
    assert.equal(isClientId("a".repeat(65)), false);
  });
});
