import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = readFileSync(new URL("../public/theme-init.js", import.meta.url), "utf8");

function initialTheme(saved, systemDark) {
  const document = { documentElement: { dataset: {} } };
  runInNewContext(script, {
    document,
    localStorage: {
      getItem(key) {
        assert.equal(key, "si-shop-theme");
        if (saved instanceof Error) throw saved;
        return saved;
      },
    },
    matchMedia: () => ({ matches: systemDark }),
  });
  return document.documentElement.dataset.theme;
}

test("first visit follows the system preference", () => {
  assert.equal(initialTheme(null, true), "dark");
  assert.equal(initialTheme(null, false), "light");
});

test("the saved theme takes priority", () => {
  assert.equal(initialTheme("light", true), "light");
  assert.equal(initialTheme("dark", false), "dark");
});

test("invalid or unavailable storage falls back to the system preference", () => {
  assert.equal(initialTheme("unknown", false), "light");
  assert.equal(initialTheme(new Error("Storage denied"), true), "dark");
});

