import assert from "node:assert/strict";
import { test } from "node:test";
import { KEYBOARD, PRESETS, STEPS, bassNote, blankGrid, freqFor, isBlackKey, toggleStep } from "./patterns.ts";

test("a preset is sixteen steps and a toggle does not rewrite the original", () => {
  for (const preset of PRESETS) {
    assert.equal(preset.grid.kick.length, STEPS);
    assert.equal(preset.grid.bass.length, STEPS);
  }
  const grid = blankGrid();
  const next = toggleStep(grid, "kick", 0);
  assert.equal(next.kick[0], true);
  assert.equal(grid.kick[0], false);
  assert.equal(bassNote(0), bassNote(1));
  assert.notEqual(bassNote(0), bassNote(4));
  assert.equal(KEYBOARD[0].label, "A");
  assert.equal(KEYBOARD[0].semi, 0);
  assert.equal(isBlackKey(KEYBOARD[1].semi), true);
  assert.equal(new Set(KEYBOARD.map((key) => key.code)).size, KEYBOARD.length);
  assert.ok(freqFor(12, 4) > freqFor(0, 4));
});
