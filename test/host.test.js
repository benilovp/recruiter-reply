const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const callHost = require("./call-host.js");

// Run a copy of the host whose config points at the fake Claude.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recruiter-host-"));
for (const f of ["host.js", "prompt.txt"]) fs.copyFileSync(path.join(__dirname, "../host", f), path.join(dir, f));
const config = (c) => fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(c));
const example = JSON.parse(fs.readFileSync(path.join(__dirname, "../criteria.example.json"), "utf8"));
const criteriaFile = path.join(dir, "criteria.json");
test.beforeEach(() => fs.writeFileSync(criteriaFile, JSON.stringify(example)));
const fake = { claude: process.execPath, claudeArgs: [path.join(__dirname, "fake-claude.js")] };
test.after(() => fs.rmSync(dir, { recursive: true }));

const call = (message) => callHost(message, process.execPath, [path.join(dir, "host.js")]);

test("passes the conversation through with tools off", async () => {
  config(fake);
  const { facts, criteria } = await call({ transcript: 'THEM: €90k "remote" 🚀 & more' });
  assert.ok(facts.input.includes('€90k "remote" 🚀 & more'));
  assert.equal(facts.noTools, true);
  assert.deepEqual(criteria, example);
  assert.equal(facts.fields, 9);
});
test("explains an expired login", async () => {
  config(fake);
  assert.match((await call({ transcript: "SIGNED_OUT" })).error, /claude auth login/);
});
test("reports a missing Claude", async () => {
  config({ claude: "C:/nope/claude.exe" });
  assert.match((await call({ transcript: "x" })).error, /Couldn't start/);
});
test("rejects an empty conversation", async () => {
  config(fake);
  assert.match((await call({ transcript: " " })).error, /No conversation/);
});
test("explains missing or incomplete criteria", async () => {
  config(fake);
  fs.rmSync(criteriaFile);
  assert.match((await call({ transcript: "x" })).error, /Couldn't read criteria\.json/);
  fs.writeFileSync(criteriaFile, JSON.stringify({ minSalary: { remote: 100000 } }));
  assert.match((await call({ transcript: "x" })).error, /needs minSalary/);
});
