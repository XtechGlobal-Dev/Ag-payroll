import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cutPage, pageButtons, readPageSize } from "../src/lib/paging";

describe("a list shown a page at a time", () => {
  it("reads the rows per page from the address, or uses 10", () => {
    assert.equal(readPageSize("25"), 25);
    assert.equal(readPageSize("50"), 50);
    for (const v of [null, "", "0", "7", "abc", "1000"]) assert.equal(readPageSize(v), 10);
  });

  it("cuts 26 rows into pages of 10", () => {
    assert.deepEqual(cutPage(26, 1, 10), { page: 1, pages: 3, from: 0, to: 10 });
    assert.deepEqual(cutPage(26, "2", 10), { page: 2, pages: 3, from: 10, to: 20 });
    assert.deepEqual(cutPage(26, 3, 10), { page: 3, pages: 3, from: 20, to: 26 });
  });

  it("a page past the end is the last one, and junk is the first", () => {
    assert.equal(cutPage(26, 9, 10).page, 3);
    assert.equal(cutPage(26, "-4", 10).page, 1);
    assert.equal(cutPage(26, "two", 10).page, 1);
    assert.equal(cutPage(26, null, 10).page, 1);
    assert.equal(cutPage(26, "2.9", 10).page, 2);
  });

  it("an empty list is one empty page, and a full last page has no page after it", () => {
    assert.deepEqual(cutPage(0, 1, 10), { page: 1, pages: 1, from: 0, to: 0 });
    assert.deepEqual(cutPage(20, 2, 10), { page: 2, pages: 2, from: 10, to: 20 });
    assert.equal(cutPage(20, 3, 10).page, 2);
  });

  it("draws every page up to seven, then the ends and the pages around the open one", () => {
    assert.deepEqual(pageButtons(1, 1), [1]);
    assert.deepEqual(pageButtons(3, 7), [1, 2, 3, 4, 5, 6, 7]);
    assert.deepEqual(pageButtons(1, 12), [1, 2, 3, 4, 5, 0, 12]);
    assert.deepEqual(pageButtons(4, 12), [1, 2, 3, 4, 5, 0, 12]);
    assert.deepEqual(pageButtons(6, 12), [1, 0, 5, 6, 7, 0, 12]);
    assert.deepEqual(pageButtons(9, 12), [1, 0, 8, 9, 10, 11, 12]);
    assert.deepEqual(pageButtons(12, 12), [1, 0, 8, 9, 10, 11, 12]);
  });
});
