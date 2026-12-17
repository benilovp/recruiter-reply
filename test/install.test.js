const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const callHost = require("./call-host.js");

const repo = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(repo, file), "utf8");

// Chrome derives the extension's ID from the key in its manifest.
const keyBytes = Buffer.from(JSON.parse(read("extension/manifest.json")).key, "base64");
const extensionId = crypto.createHash("sha256").update(keyBytes).digest("hex").slice(0, 32)
  .replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)));

test("both installers allow this extension", () => {
  for (const file of ["install.ps1", "install.sh"]) assert.ok(read(file).includes(`'${extensionId}'`), file);
});

test("Mac installer sets up a working host", { skip: process.platform !== "darwin" && "needs a Mac" }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "recruiter install ")); // A space, to catch bad quoting.
  t.after(() => fs.rmSync(tmp, { recursive: true }));
  const source = path.join(tmp, "repo");
  const home = path.join(tmp, "home");
  const bin = path.join(tmp, "bin");
  for (const dir of [source, home, bin]) fs.mkdirSync(dir);
  for (const name of ["extension", "host", "install.sh"]) fs.cpSync(path.join(repo, name), path.join(source, name), { recursive: true });
  // Like an npm install of Claude Code, this one needs to find node on the PATH.
  fs.writeFileSync(path.join(bin, "claude"), "#!/usr/bin/env node\n" + read("test/fake-claude.js"), { mode: 0o755 });

  const env = { HOME: home, PATH: [bin, path.dirname(process.execPath), "/usr/bin", "/bin"].join(":") };
  const install = () => execFileSync("/bin/bash", [path.join(source, "install.sh")], { env, encoding: "utf8", stdio: "pipe" });
  assert.throws(install, /criteria\.json was not found/);
  fs.copyFileSync(path.join(repo, "criteria.example.json"), path.join(source, "criteria.json"));
  install();
  assert.match(install(), /Installed/); // Running it again is how you update.

  const hosts = path.join(home, "Library/Application Support/Google/Chrome/NativeMessagingHosts");
  const manifest = JSON.parse(fs.readFileSync(path.join(hosts, "com.recruiter_reply.host.json"), "utf8"));
  assert.deepEqual(manifest.allowed_origins, [`chrome-extension://${extensionId}/`]);
  assert.ok(fs.existsSync(path.join(home, "RecruiterReply/extension/manifest.json")));

  // Chrome opened from the Dock gets only the system PATH.
  const { facts, criteria, error } = await callHost({ transcript: "THEM: hello" }, manifest.path, [], {
    env: { HOME: home, PATH: "/usr/bin:/bin:/usr/sbin:/sbin" },
  });
  assert.equal(error, undefined);
  assert.ok(facts.input.includes("THEM: hello"));
  assert.deepEqual(criteria, JSON.parse(read("criteria.example.json")));
});
