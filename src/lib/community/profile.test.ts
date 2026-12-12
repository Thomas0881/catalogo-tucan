import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanUsername, formatCount, formatNumber, listJoin, normalizeWebsite, profileCompletion, validateProfile, websiteLabel, type ProfileInput } from "./profile.ts";

const base: ProfileInput = { name: "Ana", username: "ana_l", headline: "", bio: "", location: "", website: "", showEmail: false, isPublic: true };

test("cleanUsername keeps only what a username accepts", () => {
  assert.equal(cleanUsername("@Ana.Lucía Ferrer"), "analuciaferrer");
  assert.equal(cleanUsername("x".repeat(40)).length, 30);
});

test("normalizeWebsite adds the scheme and rejects non-addresses", () => {
  assert.equal(normalizeWebsite("belleza.studio"), "https://belleza.studio");
  assert.equal(normalizeWebsite("http://a.pe/x/"), "http://a.pe/x");
  assert.equal(normalizeWebsite("javascript:alert(1)"), "");
  assert.equal(normalizeWebsite("hola"), "");
  assert.equal(websiteLabel("https://www.belleza.studio/"), "belleza.studio");
});

test("validateProfile trims, checks and normalizes", () => {
  const ok = validateProfile({ ...base, name: "  Ana  ", username: "@Ana_L", website: "ana.pe" });
  assert.deepEqual(ok.ok && [ok.value.name, ok.value.username, ok.value.website], ["Ana", "ana_l", "https://ana.pe"]);
  assert.equal(validateProfile({ ...base, name: " " }).ok, false);
  assert.equal(validateProfile({ ...base, username: "an" }).ok, false);
  assert.equal(validateProfile({ ...base, username: "ana lucia" }).ok, false);
  assert.equal(validateProfile({ ...base, bio: "x".repeat(401) }).ok, false);
  assert.equal(validateProfile({ ...base, website: "nope" }).ok, false);
});

test("profileCompletion counts the filled fields", () => {
  const c = profileCompletion({ headline: "h", bio: "", location: "Lima", website: "" });
  assert.equal(c.percent, 50);
  assert.deepEqual(c.missing.map((m) => m.key), ["bio", "website"]);
  assert.equal(listJoin(c.missing.map((m) => m.label)), "una bio y tu sitio web");
  assert.equal(listJoin(["a", "b", "c"]), "a, b y c");
});

test("formatCount and formatNumber", () => {
  assert.equal(formatCount(980), "980");
  assert.equal(formatCount(3100), "3,1k");
  assert.equal(formatCount(5890), "5,8k");
  assert.equal(formatCount(128_000), "128k");
  assert.equal(formatCount(2_400_000), "2,4 M");
  assert.equal(formatNumber(1248), "1.248");
  assert.equal(formatNumber(86), "86");
});
