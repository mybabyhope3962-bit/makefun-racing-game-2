// A pocket static server for the game folder, so Dustline Circuit can be
// played and screenshotted on this machine with no build step:
//
//   node serve.ts [--port 8080]
//
// then open http://localhost:8080 in desktop Chrome. It answers only with
// files from game/, using the content types a browser game needs, and it
// refuses anything that would wander outside that folder.

import {
  createReadStream,
  existsSync,
  statSync,
} from 'node:fs';
import {
  createServer,
} from 'node:http';
import {
  extname,
  join,
  normalize,
  resolve,
  sep,
} from 'node:path';
import {
  fileURLToPath,
} from 'node:url';

const gameDir = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const cliArgs = process.argv.slice(2);
const portFlagAt = cliArgs.indexOf('--port');
const wantedPort = portFlagAt === -1 ? 8080 : Number(cliArgs[portFlagAt + 1]);

function pickPort(candidate: number): number {
  if (!Number.isInteger(candidate)) return 8080;
  if (candidate <= 0 || candidate >= 65536) return 8080;
  return candidate;
}

const listenPort = pickPort(wantedPort);

function contentTypeFor(filePath: string): string {
  const byExtension: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
  };
  return byExtension[extname(filePath)] ?? "application/octet-stream";
}

function fileInsideGame(requestPath: string): string {
  const cleaned = normalize(decodeURIComponent(requestPath)).replace(/^[/\\]+/, "");
  return join(gameDir, cleaned === "" ? "index.html" : cleaned);
}

const server = createServer((request, response) => {
  const target = new URL(request.url ?? "/", "http://localhost");
  const filePath = fileInsideGame(target.pathname);
  if (filePath !== gameDir && !filePath.startsWith(gameDir + sep)) {
    response.writeHead(403, { "content-type": "text/plain" }).end("forbidden");
    return;
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "content-type": "text/plain" }).end("no such file");
    return;
  }
  response.writeHead(200, { "content-type": contentTypeFor(filePath) });
  createReadStream(filePath).pipe(response);
});

server.listen(listenPort, () => {
  console.log(`Dustline Circuit at http://localhost:${listenPort}`);
});
