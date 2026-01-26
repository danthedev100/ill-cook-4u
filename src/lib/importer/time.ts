export type TimeCandidate = {
  minutes: number | null;
  confidence: number;
  raw: string | null;
  source: "jsonld" | "label" | "heuristic";
};

export type TimeExtraction = {
  prep: TimeCandidate;
  cook: TimeCandidate;
  total: TimeCandidate;
  ready: TimeCandidate;
  raw_strings: Record<string, string[]>;
};

const NULL_CANDIDATE: TimeCandidate = {
  minutes: null,
  confidence: 0,
  raw: null,
  source: "heuristic",
};

export function parseIsoDurationToMinutes(value: string): number | null {
  if (!value) return null;
  const match = value.match(/P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  const total = Math.round(hours * 60 + minutes);
  return Number.isFinite(total) && total > 0 ? total : null;
}

function parseNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseHumanDurationToMinutes(value: string): number | null {
  if (!value) return null;
  const cleaned = value.toLowerCase().replace(/\s+/g, " ").trim();
  const rangeMatch = cleaned.match(
    /(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*(hour|hours|hr|hrs|h|minute|minutes|min|mins|m)/i
  );
  if (rangeMatch) {
    const min = parseNumber(rangeMatch[1]);
    const max = parseNumber(rangeMatch[2]);
    if (min !== null && max !== null) {
      const unit = rangeMatch[3];
      const multiplier = /h|hr|hour/.test(unit) ? 60 : 1;
      return Math.round(((min + max) / 2) * multiplier);
    }
  }

  const hourMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/);
  const minMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(m|min|mins|minute|minutes)\b/);
  const hours = hourMatch ? parseNumber(hourMatch[1]) : null;
  const minutes = minMatch ? parseNumber(minMatch[1]) : null;
  if (hours !== null || minutes !== null) {
    const total = Math.round((hours ?? 0) * 60 + (minutes ?? 0));
    return total > 0 ? total : null;
  }

  const compactMatch = cleaned.match(/(\d+(?:\.\d+)?)h\s*(\d+(?:\.\d+)?)m/);
  if (compactMatch) {
    const hoursVal = parseNumber(compactMatch[1]);
    const minutesVal = parseNumber(compactMatch[2]);
    if (hoursVal !== null || minutesVal !== null) {
      const total = Math.round((hoursVal ?? 0) * 60 + (minutesVal ?? 0));
      return total > 0 ? total : null;
    }
  }

  return null;
}

function extractLabelValue(text: string, label: RegExp) {
  const match = text.match(new RegExp(`${label.source}\\s*[:\\-]?\\s*([^\\n\\r]+)`, "i"));
  return match ? match[1].trim() : null;
}

export function extractTimesFromText(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return {
    prep: extractLabelValue(normalized, /prep(?:aration)?\s*time/),
    cook: extractLabelValue(normalized, /cook\s*time/),
    total: extractLabelValue(normalized, /total\s*time/),
    ready: extractLabelValue(normalized, /ready\s*in/),
  };
}

export function buildTimeExtraction(options: {
  jsonld?: Record<string, unknown> | null;
  labelText: string;
  heuristicText: string;
}): TimeExtraction {
  const rawStrings: Record<string, string[]> = {
    prep: [],
    cook: [],
    total: [],
    ready: [],
  };

  const jsonld = options.jsonld ?? {};
  const jsonPrep = typeof jsonld["prepTime"] === "string" ? jsonld["prepTime"] : null;
  const jsonCook = typeof jsonld["cookTime"] === "string" ? jsonld["cookTime"] : null;
  const jsonTotal = typeof jsonld["totalTime"] === "string" ? jsonld["totalTime"] : null;
  const jsonReady = typeof jsonld["timeRequired"] === "string" ? jsonld["timeRequired"] : null;

  if (jsonPrep) rawStrings.prep.push(jsonPrep);
  if (jsonCook) rawStrings.cook.push(jsonCook);
  if (jsonTotal) rawStrings.total.push(jsonTotal);
  if (jsonReady) rawStrings.ready.push(jsonReady);

  const labelTimes = extractTimesFromText(options.labelText);
  if (labelTimes.prep) rawStrings.prep.push(labelTimes.prep);
  if (labelTimes.cook) rawStrings.cook.push(labelTimes.cook);
  if (labelTimes.total) rawStrings.total.push(labelTimes.total);
  if (labelTimes.ready) rawStrings.ready.push(labelTimes.ready);

  const heuristicTimes = extractTimesFromText(options.heuristicText);
  if (heuristicTimes.prep) rawStrings.prep.push(heuristicTimes.prep);
  if (heuristicTimes.cook) rawStrings.cook.push(heuristicTimes.cook);
  if (heuristicTimes.total) rawStrings.total.push(heuristicTimes.total);
  if (heuristicTimes.ready) rawStrings.ready.push(heuristicTimes.ready);

  const jsonPrepMinutes = jsonPrep ? parseIsoDurationToMinutes(jsonPrep) : null;
  const jsonCookMinutes = jsonCook ? parseIsoDurationToMinutes(jsonCook) : null;
  const jsonTotalMinutes = jsonTotal ? parseIsoDurationToMinutes(jsonTotal) : null;
  const jsonReadyMinutes = jsonReady ? parseIsoDurationToMinutes(jsonReady) : null;

  const labelPrepMinutes = labelTimes.prep ? parseHumanDurationToMinutes(labelTimes.prep) : null;
  const labelCookMinutes = labelTimes.cook ? parseHumanDurationToMinutes(labelTimes.cook) : null;
  const labelTotalMinutes = labelTimes.total ? parseHumanDurationToMinutes(labelTimes.total) : null;
  const labelReadyMinutes = labelTimes.ready ? parseHumanDurationToMinutes(labelTimes.ready) : null;

  const heuristicPrepMinutes = heuristicTimes.prep
    ? parseHumanDurationToMinutes(heuristicTimes.prep)
    : null;
  const heuristicCookMinutes = heuristicTimes.cook
    ? parseHumanDurationToMinutes(heuristicTimes.cook)
    : null;
  const heuristicTotalMinutes = heuristicTimes.total
    ? parseHumanDurationToMinutes(heuristicTimes.total)
    : null;
  const heuristicReadyMinutes = heuristicTimes.ready
    ? parseHumanDurationToMinutes(heuristicTimes.ready)
    : null;

  const prep: TimeCandidate =
    jsonPrepMinutes !== null
      ? {
          minutes: jsonPrepMinutes,
          confidence: 0.95,
          raw: jsonPrep,
          source: "jsonld",
        }
      : labelPrepMinutes !== null
        ? {
            minutes: labelPrepMinutes,
            confidence: 0.6,
            raw: labelTimes.prep,
            source: "label",
          }
        : heuristicPrepMinutes !== null
          ? {
              minutes: heuristicPrepMinutes,
              confidence: 0.3,
              raw: heuristicTimes.prep,
              source: "heuristic",
            }
          : { ...NULL_CANDIDATE, source: "heuristic" };

  const cook: TimeCandidate =
    jsonCookMinutes !== null
      ? {
          minutes: jsonCookMinutes,
          confidence: 0.95,
          raw: jsonCook,
          source: "jsonld",
        }
      : labelCookMinutes !== null
        ? {
            minutes: labelCookMinutes,
            confidence: 0.6,
            raw: labelTimes.cook,
            source: "label",
          }
        : heuristicCookMinutes !== null
          ? {
              minutes: heuristicCookMinutes,
              confidence: 0.3,
              raw: heuristicTimes.cook,
              source: "heuristic",
            }
          : { ...NULL_CANDIDATE, source: "heuristic" };

  const total: TimeCandidate =
    jsonTotalMinutes !== null
      ? {
          minutes: jsonTotalMinutes,
          confidence: 0.95,
          raw: jsonTotal,
          source: "jsonld",
        }
      : labelTotalMinutes !== null
        ? {
            minutes: labelTotalMinutes,
            confidence: 0.6,
            raw: labelTimes.total,
            source: "label",
          }
        : heuristicTotalMinutes !== null
          ? {
              minutes: heuristicTotalMinutes,
              confidence: 0.3,
              raw: heuristicTimes.total,
              source: "heuristic",
            }
          : { ...NULL_CANDIDATE, source: "heuristic" };

  const ready: TimeCandidate =
    jsonReadyMinutes !== null
      ? {
          minutes: jsonReadyMinutes,
          confidence: 0.95,
          raw: jsonReady,
          source: "jsonld",
        }
      : labelReadyMinutes !== null
        ? {
            minutes: labelReadyMinutes,
            confidence: 0.6,
            raw: labelTimes.ready,
            source: "label",
          }
        : heuristicReadyMinutes !== null
          ? {
              minutes: heuristicReadyMinutes,
              confidence: 0.3,
              raw: heuristicTimes.ready,
              source: "heuristic",
            }
          : { ...NULL_CANDIDATE, source: "heuristic" };

  return {
    prep,
    cook,
    total,
    ready,
    raw_strings: rawStrings,
  };
}
