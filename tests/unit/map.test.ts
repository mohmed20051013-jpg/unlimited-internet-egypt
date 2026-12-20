import test from "node:test";
import assert from "node:assert/strict";
import { EGYPT_MAP, EGYPT_MAP_HEIGHT, EGYPT_MAP_WIDTH } from "../../src/lib/geo/egypt-map.ts";
import { GOVERNORATES } from "../../src/lib/constants.ts";

test("the map has exactly the 27 governorates in the option list", () => {
  assert.equal(EGYPT_MAP.length, 27);
  assert.deepEqual(
    EGYPT_MAP.map((g) => g.slug).sort(),
    GOVERNORATES.map((g) => g.slug).sort()
  );
});

test("every governorate has a real path and a label anchor inside the canvas", () => {
  for (const g of EGYPT_MAP) {
    assert.match(g.d, /^M[-\d.,\s]+Z/, `${g.slug} path`);
    assert.ok(g.d.length > 30, `${g.slug} path too short to be a real outline`);
    assert.ok(g.cx > 0 && g.cx < EGYPT_MAP_WIDTH, `${g.slug} cx`);
    assert.ok(g.cy > 0 && g.cy < EGYPT_MAP_HEIGHT, `${g.slug} cy`);
    assert.ok(g.nameAr.length >= 3, `${g.slug} arabic name`);
  }
});

test("Egypt's aspect ratio stays geographic (roughly 1000 x 891)", () => {
  assert.ok(EGYPT_MAP_HEIGHT > 800 && EGYPT_MAP_HEIGHT < 950);
  assert.equal(EGYPT_MAP_WIDTH, 1000);
});
