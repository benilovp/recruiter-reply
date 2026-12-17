#!/bin/bash
# Copies Recruiter Reply to your home folder and lets Chrome on a Mac start its local script.
set -euo pipefail

extension_id='lianlikbdcmmcohmdoehobokiieoklhc'
host_name='com.recruiter_reply.host'
source_dir="$(cd "$(dirname "$0")" && pwd)"
target="$HOME/RecruiterReply"
chrome_dir="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"

fail() { echo "$1" >&2; exit 1; }

[ "$(uname)" = Darwin ] || fail 'This installer is for macOS. On Windows, run install.ps1.'
node="$(command -v node)" || fail 'Node.js was not found.'
claude="$(command -v claude)" || fail 'Claude Code was not found.'
[ -f "$source_dir/criteria.json" ] ||
  fail 'criteria.json was not found. Copy criteria.example.json to criteria.json and fill in your own numbers.'

mkdir -p "$target" "$chrome_dir"
cp -R "$source_dir/extension" "$source_dir/host" "$target/"
cp "$source_dir/criteria.json" "$target/host/"

# Chrome started from the Dock has a bare PATH, so record where Node is. An npm-installed Claude needs it too.
{
  echo '#!/bin/bash'
  printf 'export PATH=%q:"$PATH"\n' "$(dirname "$node")"
  echo 'exec node "$(dirname "$0")/host.js"'
} > "$target/host/host.sh"
chmod +x "$target/host/host.sh"

# Node writes the JSON so that unusual characters in paths are escaped properly.
"$node" - "$target/host" "$claude" "$chrome_dir/$host_name.json" "$host_name" "$extension_id" <<'JS'
const fs = require("fs");
const [hostDir, claude, manifest, name, id] = process.argv.slice(2);
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
write(`${hostDir}/config.json`, { claude, model: "haiku" });
write(manifest, {
  name,
  description: "Recruiter Reply local script",
  path: `${hostDir}/host.sh`,
  type: "stdio",
  allowed_origins: [`chrome-extension://${id}/`],
});
JS

echo "Installed. Now load this folder in Chrome: $target/extension"
