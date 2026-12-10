import assert from "node:assert/strict";
import { test } from "node:test";
import { awardInitials, awardLetters, awardUrl, findAwards, FIND_MY_AWARD_URL, MODERN_AWARDS, payGuideUrl, suggestAward, WAGE_REVIEW } from "../server/payroll/modern-awards";

const codes = (query: string) => findAwards(query).map((a) => a.code);

test("The list is the 121 modern awards in force, MA000001 to MA000122 without the revoked MA000037, once each", () => {
  assert.equal(MODERN_AWARDS.length, 121);
  const numbers = MODERN_AWARDS.map((a) => Number(a.code.slice(2))).sort((a, b) => a - b);
  assert.deepEqual(
    numbers,
    Array.from({ length: 122 }, (_, i) => i + 1).filter((n) => n !== 37),
  );
  for (const a of MODERN_AWARDS) {
    assert.match(a.code, /^MA\d{6}$/);
    assert.match(a.name, /Award 20\d\d$/, a.name);
  }
  assert.equal(new Set(MODERN_AWARDS.map((a) => a.name)).size, 121);
  // the Quarrying Award 2010 was revoked: quarries are under the Cement, Lime and Quarrying Award 2020
  assert.equal(MODERN_AWARDS.some((a) => a.code === "MA000037"), false);
  assert.equal(MODERN_AWARDS.find((a) => a.code === "MA000055")?.name, "Cement, Lime and Quarrying Award 2020");
});

test("The list is in A to Z order by name", () => {
  const key = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const names = MODERN_AWARDS.map((a) => key(a.name));
  assert.deepEqual(names, [...names].sort());
  assert.equal(MODERN_AWARDS[0].name.startsWith("Aboriginal and Torres Strait Islander"), true);
});

test("Well-known awards have the code Fair Work gives them", () => {
  const codeOf = (name: string) => MODERN_AWARDS.find((a) => a.name === name)?.code;
  assert.equal(codeOf("General Retail Industry Award 2020"), "MA000004");
  assert.equal(codeOf("Clerks—Private Sector Award 2020"), "MA000002");
  assert.equal(codeOf("Hospitality Industry (General) Award 2020"), "MA000009");
  assert.equal(codeOf("Fast Food Industry Award 2020"), "MA000003");
  assert.equal(codeOf("Restaurant Industry Award 2020"), "MA000119");
  assert.equal(codeOf("Miscellaneous Award 2020"), "MA000104");
  assert.equal(codeOf("Seagoing Industry Award 2020"), "MA000122");
});

test("A blank search lists every award", () => {
  assert.equal(findAwards("").length, 121);
  assert.equal(findAwards("   ").length, 121);
});

test("Search by name: any case, every word, dashes and apostrophes ignored", () => {
  assert.deepEqual(codes("general retail"), ["MA000004"]);
  assert.deepEqual(codes("RETAIL general"), ["MA000004"]);
  assert.deepEqual(codes("clerks private"), ["MA000002"]);
  assert.deepEqual(codes("clerks-private"), ["MA000002"]);
  assert.deepEqual(codes("childrens"), ["MA000120"]);
  assert.deepEqual(codes("children's services"), ["MA000120"]);
  assert.equal(codes("nurs").includes("MA000034"), true);
  assert.equal(codes("nurs").includes("MA000033"), true);
  assert.deepEqual(codes("no such award"), []);
});

test("Search by number: the whole code, part of it, or the number alone", () => {
  assert.deepEqual(codes("MA000004"), ["MA000004"]);
  assert.deepEqual(codes("ma000004"), ["MA000004"]);
  assert.deepEqual(codes("000004"), ["MA000004"]);
  assert.deepEqual(codes("4"), ["MA000004"]);
  assert.deepEqual(codes("119"), ["MA000119"]);
  assert.equal(codes("MA0001").length, 23);
  assert.deepEqual(codes("37"), []);
  assert.deepEqual(codes("123"), []);
});

test("A year finds the awards with that year in their name", () => {
  const still2010 = findAwards("2010");
  assert.equal(still2010.length > 0, true);
  for (const a of still2010) assert.match(a.name, /2010$/);
  assert.equal(still2010.some((a) => a.code === "MA000018"), true);
});

test("Initials for an award's tile skip the filler words", () => {
  assert.equal(awardInitials("General Retail Industry Award 2020"), "GR");
  assert.equal(awardInitials("Nurses Award 2020"), "NU");
  assert.equal(awardInitials("Clerks—Private Sector Award 2020"), "CP");
  assert.equal(awardInitials("Children's Services Award 2010"), "CS");
  assert.equal(awardInitials("Hospitality Industry (General) Award 2020"), "HG");
  assert.equal(awardInitials("Award 2020"), "MA");
  for (const a of MODERN_AWARDS) assert.match(awardInitials(a.name), /^[A-Z]{2}$/, a.name);
});

test("Links go to Fair Work: the award, its pay guide and the award finder", () => {
  assert.equal(awardUrl("MA000004"), "https://awards.fairwork.gov.au/MA000004.html");
  assert.equal(payGuideUrl("MA000004"), "https://calculate.fairwork.gov.au/payguides/fairwork/ma000004/pdf");
  assert.equal(FIND_MY_AWARD_URL, "https://services.fairwork.gov.au/find-my-award");
});

test("The letter buttons are the first letters the awards start with, in order", () => {
  const letters = awardLetters();
  assert.deepEqual(letters, [...letters].sort());
  assert.equal(letters[0], "A");
  for (const l of letters) assert.equal(MODERN_AWARDS.some((a) => a.name.startsWith(l)), true);
  // no award starts with these, so they get no button
  for (const l of ["I", "K", "Q", "U", "X", "Y", "Z"]) assert.equal(letters.includes(l), false, l);
  assert.deepEqual(letters, "ABCDEFGHJLMNOPRSTVW".split(""));
  assert.equal(
    letters.reduce((n, l) => n + MODERN_AWARDS.filter((a) => a.name.startsWith(l)).length, 0),
    121,
  );
});

test("A business's name suggests its award when a whole word of it names one", () => {
  const code = (name: string) => suggestAward(name)?.code ?? null;
  assert.equal(code("Cleaning Services Pty Ltd"), "MA000022");
  assert.equal(code("Harbour Cleaning Co"), "MA000022");
  assert.equal(code("Bondi Fitness"), "MA000094");
  assert.equal(code("Joe's Pharmacy"), "MA000012");
  assert.equal(code("Smith Legal Pty Ltd"), "MA000116");
  assert.equal(code("Sydney Real Estate"), "MA000106");
  assert.equal(code("Green Thumb Nursery"), "MA000033");
  assert.equal(code("City Retail Group"), "MA000004");
  assert.equal(code("Northside Restaurants"), "MA000119");
  assert.equal(code("ABC SECURITY"), "MA000016");
});

test("No suggestion from company words, shared words or a name two awards fit equally", () => {
  assert.equal(suggestAward(""), null);
  assert.equal(suggestAward("Acme Pty Ltd"), null);
  assert.equal(suggestAward("General Services Australia"), null);
  assert.equal(suggestAward("Industry Award Group"), null);
  // "Professional Diving Industry (Industrial)" and "(Recreational)" fit "diving" equally
  assert.equal(suggestAward("Deep Sea Diving"), null);
  // part of a word is not a match: "Hospital" is not "Hospitality"
  assert.equal(suggestAward("City Hospital"), null);
});

test("The wage review note holds the 2026 decision's figures", () => {
  assert.equal(WAGE_REVIEW.fromText, "1 July 2026");
  assert.equal(WAGE_REVIEW.awardsUp, "4.75");
  assert.equal(WAGE_REVIEW.minimumHourly, "26.44");
  assert.equal(WAGE_REVIEW.source.startsWith("https://www.fairwork.gov.au/"), true);
});
