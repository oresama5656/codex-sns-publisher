import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { checkChromeDebug } from "../src/chrome-debug.js";

function startCdpFixtureServer() {
  return new Promise((resolve) => {
    const server = createServer((request, response) => {
      if (request.url === "/json/version") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            Browser: "Chrome/136.0.0.0",
            webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/browser/demo",
          }),
        );
        return;
      }

      if (request.url === "/json/list") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify([
            {
              id: "page-1",
              title: "X Home",
              type: "page",
              url: "https://x.com/home",
            },
          ]),
        );
        return;
      }

      response.writeHead(404);
      response.end("not found");
    });

    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((error) => {
              if (error) {
                closeReject(error);
                return;
              }

              closeResolve();
            });
          }),
        url: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

test("checkChromeDebug reads browser version and open targets", async () => {
  const fixture = await startCdpFixtureServer();

  try {
    const result = await checkChromeDebug(fixture.url);

    assert.equal(result.browser, "Chrome/136.0.0.0");
    assert.equal(result.targetCount, 1);
    assert.equal(result.targets[0].title, "X Home");
  } finally {
    await fixture.close();
  }
});
