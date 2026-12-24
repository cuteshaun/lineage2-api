import { describe, expect, it } from "vitest";
import { shownCounts } from "../scripts/check-site.mjs";

// `pnpm build:site` reads the counts from the finished landing and overview
// and compares them with the assembled API function. These tests are about the
// reading: a count that the build does not see is a count it cannot check.

const stat = ([label, shown]: string[]) => `<div class="a" style="b"> ${shown} </div> <div class="c"> ${label} </div>`;
const card = ([label, shown]: string[]) => `<div><h2 class="a">${label}</h2><span class="b">${shown}</span></div><p>Text.</p>`;

const LANDING = [
  ["Items", "8,771"],
  ["NPCs", "4,354"],
  ["Monsters", "2,519"],
  ["Drops &amp; Spoil", "29,531"],
  ["Quests", "329"],
  ["Locations", "209"],
];
const OVERVIEW = [
  ["Items", "8,771"],
  ["NPCs", "4,354"],
  ["Monsters", "2,519"],
  ["Quests", "329"],
  ["Classes", "89"],
  ["Armor Sets", "51"],
  ["Hennas", "180"],
  ["Locations", "209"],
];

function read(landing = LANDING, overview = OVERVIEW) {
  const pages: Record<string, string> = {
    "index.html": `<h1>Title</h1>${landing.map(stat).join("")}<footer>© 2026</footer>`,
    "explorer/interlude.html": `<h1>Title</h1>${overview.map(card).join("")}`,
  };
  return shownCounts((file: string) => pages[file]);
}

describe("counts on the landing and the overview", () => {
  it("reads every label with its number and knows what it counts", () => {
    const counts = read();
    expect(counts.map((c) => [c.label, c.shown])).toEqual([...LANDING, ...OVERVIEW]);
    expect(counts.filter((c) => c.file === "index.html").map((c) => c.list)).toEqual([
      "items",
      "npcs",
      "monsters",
      null, // drop rows of the dataset: no list of the API has them
      "quests",
      "locations",
    ]);
    expect(counts.filter((c) => c.file !== "index.html").map((c) => c.list)).toEqual([
      "items",
      "npcs",
      "monsters",
      "quests",
      "classes",
      "armor-sets",
      "hennas",
      "locations",
    ]);
  });

  it("refuses a page that lacks a count, repeats one or has an unknown one", () => {
    expect(() => read(LANDING.slice(1))).toThrow(/^site check: index\.html has counts for: Drops/);
    expect(() => read([])).toThrow("index.html has counts for: nothing");
    expect(() => read([...LANDING, ["Items", "8,771"]])).toThrow("index.html");
    expect(() => read([...LANDING, ["Recipes", "871"]])).toThrow("Recipes");
    expect(() => read(LANDING, OVERVIEW.slice(1))).toThrow(/^site check: explorer\/interlude\.html has counts for: Armor Sets/);
    // No number at all, e.g. after a failed calculation.
    expect(() => read([["Items", "NaN"], ...LANDING.slice(1)])).toThrow("index.html");
  });
});
