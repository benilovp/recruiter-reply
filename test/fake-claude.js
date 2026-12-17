// Stands in for Claude Code: checks how it was called and returns fixed facts.
const args = process.argv.slice(2);
let input = "";
process.stdin.on("data", (d) => (input += d)).on("end", () => {
  if (input.includes("SIGNED_OUT"))
    return console.log(JSON.stringify({ is_error: true, result: "Failed to authenticate: run `claude auth login`" }));
  const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
  const noTools = args[args.indexOf("--tools") + 1] === "";
  console.log(JSON.stringify({ is_error: false, structured_output: { input, noTools, fields: schema.required.length } }));
});
