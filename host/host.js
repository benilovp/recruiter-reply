// Chrome native messaging host: gets a conversation, asks Claude Code for the facts, and returns
// them with your criteria. The criteria never go to Claude.
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const MAX_CHARS = 20000;
const TIMEOUT_MS = 60000;

const nullable = (type) => ({ anyOf: [{ type }, { type: "null" }] });
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    is_recruiter: { type: "boolean" },
    jd_present: { type: "boolean" },
    salary_min: nullable("number"),
    salary_max: nullable("number"),
    salary_currency: nullable("string"),
    salary_period: { type: "string", enum: ["year", "month", "day", "hour", "unknown"] },
    location_present: { type: "boolean" },
    work_mode: { type: "string", enum: ["remote", "hybrid", "office", "unknown"] },
    days_in_office: nullable("number"),
  },
};
SCHEMA.required = Object.keys(SCHEMA.properties);

function loadConfig() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "config.json"), "utf8"));
}

function loadCriteria() {
  let criteria;
  try {
    criteria = JSON.parse(fs.readFileSync(path.join(__dirname, "criteria.json"), "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error(`Couldn't read criteria.json: ${e.message}`);
  }
  const { remote, hybrid, office = null } = criteria?.minSalary || {};
  const isSalary = (n) => typeof n === "number" && n >= 0;
  if (!isSalary(remote) || !isSalary(hybrid) || !(office === null || isSalary(office)))
    throw new Error("criteria.json needs minSalary numbers for remote and hybrid, and a number or null for office.");
  return {
    currency: String(criteria.currency || "").trim().toUpperCase(),
    minSalary: { remote, hybrid, office },
  };
}

function claudeArgs(model) {
  return [
    "-p",
    "--model", model || "haiku",
    "--output-format", "json",
    "--json-schema", JSON.stringify(SCHEMA),
    "--system-prompt", fs.readFileSync(path.join(__dirname, "prompt.txt"), "utf8"),
    // The messages are untrusted, so Claude gets no tools, MCP servers, skills or user settings.
    "--tools", "",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--disable-slash-commands",
    "--no-session-persistence",
  ];
}

function parseResult(stdout) {
  let out;
  try {
    out = JSON.parse(stdout);
  } catch {
    return { error: "Claude Code returned something unexpected." };
  }
  if (out.is_error) {
    const text = String(out.result || "Claude Code reported an error.");
    if (/authenticat|log ?in|logged/i.test(text))
      return { error: "Claude Code isn't signed in. Run `claude auth login` in a terminal, then try again." };
    return { error: text.slice(0, 300) };
  }
  if (!out.structured_output) return { error: "Claude Code didn't return the job details." };
  return { facts: out.structured_output };
}

function extract(transcript, config = loadConfig()) {
  return new Promise((resolve) => {
    const child = spawn(config.claude, [...(config.claudeArgs || []), ...claudeArgs(config.model)], {
      cwd: os.tmpdir(),
      windowsHide: true,
      timeout: TIMEOUT_MS,
    });
    let stdout = "";
    child.stdout.setEncoding("utf8").on("data", (d) => (stdout += d));
    child.stderr.resume();
    child.stdin.on("error", () => {}); // Claude may exit before reading; "close" reports it.
    child.on("error", (e) => resolve({ error: `Couldn't start Claude Code: ${e.message}` }));
    child.on("close", (_code, signal) =>
      resolve(signal ? { error: "Claude Code took too long to answer." } : parseResult(stdout))
    );
    child.stdin.end(`<conversation>\n${transcript.slice(-MAX_CHARS)}\n</conversation>`);
  });
}

function send(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([header, body]), () => process.exit(0));
}

function main() {
  let buffer = Buffer.alloc(0);
  let started = false;
  process.stdin.on("data", async (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    if (started || buffer.length < 4) return;
    const length = buffer.readUInt32LE(0);
    if (buffer.length < 4 + length) return;
    started = true;
    try {
      const { transcript } = JSON.parse(buffer.subarray(4, 4 + length).toString("utf8"));
      if (typeof transcript !== "string" || !transcript.trim()) throw new Error("No conversation was sent.");
      const criteria = loadCriteria(); // First, so a broken file fails before the slow part.
      send({ ...(await extract(transcript)), criteria });
    } catch (e) {
      send({ error: e.message });
    }
  });
}

if (require.main === module) main();
module.exports = { extract, parseResult };
