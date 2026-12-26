// Exercise both of Cheerio's entry points. An incompatible DOM adapter loads
// successfully, then fails with "adapter.isTag is not a function" on selection.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { load } from "cheerio";

const commonJs: typeof import("cheerio") = createRequire(import.meta.url)("cheerio");

test("article selectors and text survive both parser entry points", () => {
  for (const parse of [load, commonJs.load]) {
    const $ = parse("<article>Intro<p>One</p><!-- gap --><p>Two &amp; 三</p></article>");
    const paragraphs = $("article").contents().filter("p");
    assert.equal(paragraphs.length, 2);
    assert.equal($("article > p + p").text(), "Two & 三");
    assert.equal(paragraphs.first().next().text(), "Two & 三");
  }
});
