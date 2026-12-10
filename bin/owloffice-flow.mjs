#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const dist = resolve(fileURLToPath(new URL("../dist", import.meta.url)));
const host = "127.0.0.1";
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
};

async function serve(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let url;
  try {
    url = new URL(request.url, `http://${host}`);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (url.pathname === "/en") {
    response.writeHead(308, { Location: `/en/${url.search}` }).end();
    return;
  }

  const pathname = url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname;
  const file = resolve(dist, "." + pathname);
  if (!file.startsWith(dist + sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream",
      "Content-Length": body.length,
    }).end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    response.writeHead(["ENOENT", "ENOTDIR", "EISDIR"].includes(error.code) ? 404 : 500).end();
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      port: { type: "string", short: "p", default: "4173" },
    },
  });
  if (values.help) {
    console.log("Usage: owloffice-flow [--port 4173]\nStarts the OwlOffice Flow VSDX editor on 127.0.0.1. Use port 0 to choose a free port.");
    return;
  }
  if (values.version) {
    const manifest = await readFile(new URL("../package.json", import.meta.url), "utf8");
    console.log(JSON.parse(manifest).version);
    return;
  }

  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port > 65535) {
    throw new Error("The port must be an integer from 0 to 65535.");
  }
  await readFile(resolve(dist, "index.html")).catch(() => {
    throw new Error("OwlOffice Flow build files are missing. Run npm run build when starting from a source checkout.");
  });

  const server = createServer(serve);
  server.on("error", error => {
    const message = error.code === "EADDRINUSE" ? `Port ${port} is in use. Choose another with --port.` : error.message;
    console.error(message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log(`OwlOffice Flow is ready at http://${host}:${server.address().port}/`);
  });
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
