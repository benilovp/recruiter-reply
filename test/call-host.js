// Starts a host and talks to it the way Chrome does.
const assert = require("node:assert");
const { spawn } = require("child_process");

module.exports = function callHost(message, command, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, options);
    const chunks = [];
    let errors = "";
    child.on("error", reject);
    child.stdout.on("data", (d) => chunks.push(d));
    child.stderr.on("data", (d) => (errors += d));
    child.on("close", () => {
      try {
        const out = Buffer.concat(chunks);
        assert.ok(out.length > 4, `The host sent nothing back. ${errors}`);
        assert.equal(out.readUInt32LE(0), out.length - 4);
        resolve(JSON.parse(out.subarray(4)));
      } catch (e) {
        reject(e);
      }
    });
    child.stdin.on("error", () => {}); // A host that fails to start is reported on close.
    const body = Buffer.from(JSON.stringify(message));
    const header = Buffer.alloc(4);
    header.writeUInt32LE(body.length);
    // Split mid-message: Chrome doesn't promise one chunk. stdin stays open, as it does in Chrome.
    child.stdin.write(Buffer.concat([header, body.subarray(0, 5)]));
    setTimeout(() => child.stdin.write(body.subarray(5)), 50);
  });
};
