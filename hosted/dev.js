// Development adapter for the anonymous portfolio preview only.
// No visitor-supplied authentication headers are passed to the Worker.
import { createServer } from "node:http";
import worker from "../worker/index.js";
const args = process.argv.slice(2);
const port = Number(
  process.env.PORT ||
    (args.includes("--port") ? args[args.indexOf("--port") + 1] : 5173),
);
createServer(async (req, res) => {
  const result = await worker.fetch(
    new Request(new URL(req.url, "http://localhost")),
    {},
  );
  res.writeHead(result.status, Object.fromEntries(result.headers));
  res.end(Buffer.from(await result.arrayBuffer()));
}).listen(port, "0.0.0.0");
