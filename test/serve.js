// Serves the mock LinkedIn page and the extension files for testing.
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
http.createServer((req, res) => {
  const name = new URL(req.url, "http://x").pathname;
  const file = path.join(root, name === "/" ? "test/mock.html" : name);
  if (!file.startsWith(root) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : "text/html; charset=utf-8" });
  fs.createReadStream(file).pipe(res);
}).listen(4173, "127.0.0.1");
