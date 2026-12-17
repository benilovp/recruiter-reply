const test = require("node:test");
const assert = require("node:assert");
require("../extension/rules.js");
const { decide, firstName } = globalThis.RecruiterRules;

const full = {
  is_recruiter: true, jd_present: true, salary_min: 110000, salary_max: 130000, salary_currency: "EUR",
  salary_period: "year", location_present: true, work_mode: "hybrid", days_in_office: 2,
};
const ctx = { recruiterName: "Sarah Byrne", iHaveReplied: false };
const minSalary = { remote: 100000, hybrid: 120000, office: null };
const run = (facts, criteria, c = ctx) => decide({ ...full, ...facts }, c, { currency: "", minSalary, ...criteria });
const none = { salary_min: null, salary_max: null, salary_currency: null, salary_period: "unknown" };

const cases = [
  ["all details, meets minimum", {}, "chat"],
  ["hybrid exactly at minimum", { salary_max: 120000 }, "chat"],
  ["hybrid just under minimum", { salary_max: 119999 }, "decline"],
  ["remote exactly at minimum", { work_mode: "remote", days_in_office: null, salary_max: 100000 }, "chat"],
  ["remote just under minimum", { work_mode: "remote", days_in_office: null, salary_max: 99999 }, "decline"],
  ["office, even with high pay", { work_mode: "office", salary_max: 400000 }, "decline"],
  ["office with no salary", { work_mode: "office", ...none }, "decline"],
  ["unknown mode between minimums could still fit", { work_mode: "unknown", salary_max: 110000 }, "ask"],
  ["unknown mode under both minimums", { work_mode: "unknown", salary_max: 90000 }, "decline"],
  ["no salary", none, "ask"],
  ["no JD", { jd_present: false }, "ask"],
  ["hybrid without days", { days_in_office: null }, "ask"],
  ["no location", { location_present: false }, "ask"],
  ["day rate", { salary_max: 900, salary_period: "day" }, "review"],
  ["not a recruiter", { is_recruiter: false }, "none"],
];
for (const [name, facts, kind] of cases) test(name, () => assert.equal(run(facts).kind, kind));

test("currency mismatch needs review", () => {
  assert.equal(run({}, { currency: "GBP" }).kind, "review");
  assert.equal(run({}, { currency: "EUR" }).kind, "chat");
});
test("office is allowed if given a minimum", () => {
  const criteria = { minSalary: { ...minSalary, office: 150000 } };
  assert.equal(run({ work_mode: "office", salary_max: 150000 }, criteria).kind, "chat");
  assert.equal(run({ work_mode: "office", salary_max: 140000 }, criteria).kind, "decline");
});
test("draft wording", () => {
  assert.equal(
    run({ ...none, days_in_office: null }).draft,
    "Hi Sarah, Thanks for reaching out! Before we set up a call, could you please share the salary range and how many days a week are in the office?".replace("Thanks", "thanks")
  );
  assert.match(run(none, {}, { ...ctx, iHaveReplied: true }).draft, /^Hi Sarah, thanks for getting back to me\./);
  assert.match(run({}, {}, {}).draft, /^Hi, thanks for reaching out!/);
});
test("first names", () => {
  assert.equal(firstName("Aoífe O'Neill"), "Aoífe");
  assert.equal(firstName("🚀 Dan"), "");
});
