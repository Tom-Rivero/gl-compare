import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldAsk } from "../js/review-native.js";

test("l'avis est demandé à la 3e session de comparaison, puis toutes les 10", () => {
  const asked = Array.from({ length: 30 }, (_, i) => i + 1).filter(shouldAsk);
  assert.deepEqual(asked, [3, 13, 23]);
});
