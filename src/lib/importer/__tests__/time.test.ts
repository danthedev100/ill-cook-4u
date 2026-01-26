import { describe, expect, it } from "vitest";

import {
  parseHumanDurationToMinutes,
  parseIsoDurationToMinutes,
  extractTimesFromText,
  buildTimeExtraction,
} from "../time";

describe("parseIsoDurationToMinutes", () => {
  it("parses ISO 8601 durations", () => {
    expect(parseIsoDurationToMinutes("PT30M")).toBe(30);
    expect(parseIsoDurationToMinutes("PT1H15M")).toBe(75);
    expect(parseIsoDurationToMinutes("PT2H")).toBe(120);
  });
});

describe("parseHumanDurationToMinutes", () => {
  it("parses hour + minute strings", () => {
    expect(parseHumanDurationToMinutes("1 hr 20 mins")).toBe(80);
    expect(parseHumanDurationToMinutes("2 hours")).toBe(120);
    expect(parseHumanDurationToMinutes("45 minutes")).toBe(45);
    expect(parseHumanDurationToMinutes("1h 30m")).toBe(90);
  });

  it("parses ranges and averages", () => {
    expect(parseHumanDurationToMinutes("30-40 minutes")).toBe(35);
    expect(parseHumanDurationToMinutes("1 to 2 hours")).toBe(90);
  });
});

describe("extractTimesFromText", () => {
  it("extracts labeled times", () => {
    const text = "Prep Time: 15 minutes Cook Time: 25 minutes Total Time: 40 minutes";
    const result = extractTimesFromText(text);
    expect(result.prep).toContain("15");
    expect(result.cook).toContain("25");
    expect(result.total).toContain("40");
  });
});

describe("buildTimeExtraction", () => {
  it("prefers jsonld but falls back", () => {
    const extraction = buildTimeExtraction({
      jsonld: { prepTime: "PT10M", cookTime: "PT20M" },
      labelText: "Prep Time: 12 minutes Cook Time: 30 minutes",
      heuristicText: "",
    });
    expect(extraction.prep.minutes).toBe(10);
    expect(extraction.cook.minutes).toBe(20);
  });
});
