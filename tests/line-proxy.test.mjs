import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { afterEach, test } from "node:test";
import axios from "axios";

import lineProxy from "../src/pages/api/line.ts";

const botInfoTarget = "api.line.me/v2/bot/info";
const richMenuTarget = "api.line.me/v2/bot/richmenu";
const imageTarget = "api-data.line.me/v2/bot/richmenu/richmenu-test/content";
const originalAdapter = axios.defaults.adapter;

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
});

function mockLine({ status = 200, contentType = "application/json", data = Buffer.from("{}") } = {}) {
  const requests = [];
  axios.defaults.adapter = async config => {
    requests.push(config);
    return { status, data, headers: { "content-type": contentType }, config };
  };
  return requests;
}

async function callProxy({ method = "GET", target, headers = {}, body = [] }) {
  const request = Object.assign(Readable.from(body), { method, query: { target }, headers });
  const response = {
    headers: new Map(),
    setHeader(name, value) { this.headers.set(name.toLowerCase(), value); },
    status(code) { this.statusCode = code; return this; },
    send(data) { this.body = data; },
    json(data) { this.body = data; },
    end() {}
  };

  await lineProxy(request, response);
  return response;
}

test("returns the channel details from LINE without caching the response", async () => {
  const data = Buffer.from('{"basicId":"@mock"}');
  const requests = mockLine({ data });
  const response = await callProxy({
    target: botInfoTarget,
    headers: { authorization: "Bearer mock-channel-token", cookie: "session=test" }
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, `https://${botInfoTarget}`);
  assert.equal(requests[0].headers.get("Authorization"), "Bearer mock-channel-token");
  assert.equal(requests[0].headers.has("Cookie"), false);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(response.body, data);
});

test("forwards a rich menu creation request with its JSON body", async () => {
  const body = Buffer.from('{"name":"Mock menu"}');
  const requests = mockLine({ data: Buffer.from('{"richMenuId":"richmenu-test"}') });
  const response = await callProxy({
    method: "POST",
    target: richMenuTarget,
    headers: { "content-type": "application/json" },
    body: [body]
  });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "post");
  assert.equal(requests[0].url, `https://${richMenuTarget}`);
  assert.equal(requests[0].headers.get("Content-Type"), "application/json");
  assert.deepEqual(requests[0].data, body);
  assert.equal(response.statusCode, 200);
});

test("returns a rich menu image as binary data", async () => {
  const data = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const requests = mockLine({ contentType: "image/jpeg", data });
  const response = await callProxy({ target: imageTarget });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, `https://${imageTarget}`);
  assert.equal(requests[0].responseType, "arraybuffer");
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(response.body, data);
});

test("preserves a LINE API error status and body", async () => {
  const data = Buffer.from('{"message":"The request rate limit was exceeded"}');
  mockLine({ status: 429, data });
  const response = await callProxy({ target: botInfoTarget });

  assert.equal(response.statusCode, 429);
  assert.deepEqual(response.body, data);
});

test("rejects a missing target or unsupported method before contacting LINE", async () => {
  const requests = mockLine();

  assert.equal((await callProxy({})).statusCode, 403);
  assert.equal((await callProxy({ method: "PUT", target: botInfoTarget })).statusCode, 403);
  assert.equal(requests.length, 0);
});

test("rejects a redirect from LINE", async () => {
  const requests = mockLine({ status: 302 });
  const response = await callProxy({ target: botInfoTarget });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].maxRedirects, 0);
  assert.equal(response.statusCode, 502);
});

test("rejects a response with an unexpected content type", async () => {
  mockLine({ contentType: "text/plain", data: Buffer.from("unexpected response") });
  const response = await callProxy({ target: botInfoTarget });

  assert.equal(response.statusCode, 502);
});
