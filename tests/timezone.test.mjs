import test from "node:test";
import assert from "node:assert/strict";
import { timezoneLabel, deviceTimezoneLabel } from "../dist/core.mjs";
test("India time is a positive half-hour offset", () => {
  assert.equal(timezoneLabel(-330, "Asia/Kolkata"), "Asia/Kolkata (UTC+05:30)");
});
test("US Eastern shows standard and daylight offsets", () => {
  assert.equal(
    timezoneLabel(300, "America/New_York"),
    "America/New_York (UTC-05:00)",
  );
  assert.equal(
    timezoneLabel(240, "America/New_York"),
    "America/New_York (UTC-04:00)",
  );
});
test("UTC is zero padded with a plus sign", () => {
  assert.equal(timezoneLabel(0, "UTC"), "UTC (UTC+00:00)");
});
test("falls back to a UTC offset when the zone name is missing", () => {
  assert.equal(timezoneLabel(-330, ""), "UTC+05:30");
  assert.equal(timezoneLabel(-330), "UTC+05:30");
  assert.equal(timezoneLabel(-330, null), "UTC+05:30");
});
test("falls back to plain wording when the offset is unknown", () => {
  assert.equal(timezoneLabel(NaN, ""), "your device’s local time");
  assert.equal(timezoneLabel(NaN, "Asia/Kolkata"), "Asia/Kolkata");
});
test("device label reads the chosen date without changing it", () => {
  const d = new Date("2026-07-01T12:00:00Z");
  const t = d.getTime();
  assert.match(deviceTimezoneLabel(d), /UTC[+-]\d{2}:\d{2}\)?$/);
  assert.equal(d.getTime(), t);
});
test("invalid date falls back to the current time", () => {
  assert.match(deviceTimezoneLabel(new Date("nope")), /UTC[+-]\d{2}:\d{2}/);
});
