import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { MAX_BODY_BYTES, TOO_LARGE, allowCaller, readJson, reply, resetCallerAllowances } from "../src/http.js";

const post = (body: string, headers: Record<string, string> = {}) => new Request("http://localhost/api/chat", { method: "POST", body, headers });

describe("reading a request body", () => {
  it("reads a small JSON body", async () => {
    assert.deepEqual(await readJson(post('{"a":1}')), { a: 1 });
  });
  it("refuses a body that declares more than the limit, without reading it", async () => {
    assert.equal(await readJson(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) })), TOO_LARGE);
  });
  it("stops reading a body that grows past the limit even when it declares nothing", async () => {
    const big = JSON.stringify({ filler: "x".repeat(MAX_BODY_BYTES) });
    assert.equal(await readJson(post(big)), TOO_LARGE);
  });
  it("answers null for text that is not JSON", async () => {
    assert.equal(await readJson(post("not json")), null);
  });
});

describe("per-caller allowances", () => {
  beforeEach(() => resetCallerAllowances());
  const from = (ip: string) => new Request("http://localhost/api/approve", { method: "POST", headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } });

  it("lets one caller use a route ten times a minute and no more", () => {
    const results = Array.from({ length: 12 }, () => allowCaller("approve", from("1.2.3.4")));
    assert.equal(results.filter(Boolean).length, 10);
  });
  it("counts each caller and each route on its own", () => {
    for (let i = 0; i < 10; i++) allowCaller("approve", from("1.2.3.4"));
    assert.equal(allowCaller("approve", from("5.6.7.8")), true);
    assert.equal(allowCaller("instruct", from("1.2.3.4")), true);
  });
});

describe("answers", () => {
  it("are never cached and are not sniffed", () => {
    const res = reply({ ok: true });
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  });
});
