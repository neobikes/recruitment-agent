import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesIn, saidTurn, searchTalks } from "../lib/search.ts";
import type { Talk } from "../lib/types.ts";

/** A conversation of turns, each a question and the versions of its answer. */
function talk(id: string, ...turns: [question: string, ...answers: string[]][]): Talk {
  return {
    id,
    title: turns[0][0],
    at: "2026-01-01T12:00:00.000Z",
    turns: turns.map(([question, ...answers], place) => saidTurn(place, question, answers.map((text) => ({ text })))),
  };
}

const placesOf = (talks: readonly Talk[], query: string) => searchTalks(talks, query).map(({ talk: { id }, place }) => [id, place]);

/** The words that are marked in `text`. */
const markedIn = (text: string, query: string) => matchesIn(text, query).map(({ start, end }) => text.slice(start, end));

test("a query without a word gives the whole list, with nothing found in it", () => {
  const talks = [talk("a", ["Pierwsze?", "Tak."]), talk("b", ["Drugie?", "Nie."])];
  for (const query of ["", "  ", " ?! „” "]) {
    assert.deepEqual(
      searchTalks(talks, query),
      talks.map((each) => ({ talk: each, place: null, snippet: null })),
    );
    assert.deepEqual(matchesIn("Pierwsze? Tak.", query), []);
  }
});

test("a word is found in another form, without its Polish letters and without the marks around it", () => {
  const talks = [
    talk("a", ["Gdzie mieszka?", "W mieście Łódź."]),
    talk("b", ["Co zna?", "Kotlin i c++."]),
    talk("c", ["Co buduje?", "Buduje Zenotekę w next.js."]),
  ];
  assert.deepEqual(placesOf(talks, "lodz"), [["a", 0]]);
  assert.deepEqual(placesOf(talks, "Kotlina?"), [["b", 0]]);
  assert.deepEqual(placesOf(talks, "„C++”"), [["b", 0]]);
  assert.deepEqual(placesOf(talks, "zenoteka"), [["c", 0]]);
  assert.deepEqual(placesOf(talks, "(next.js)"), [["c", 0]]);
  assert.deepEqual(placesOf(talks, "scala"), []);
});

test("all the words stand in one turn, and a conversation opens at the first such turn", () => {
  const apart = talk("apart", ["Zna Kotlin?", "Tak."], ["A Docker?", "Też."]);
  const together = talk("together", ["Zna Kotlin?", "Tak."], ["A co jeszcze?", "Docker, obok Kotlina."], ["Docker i Kotlin?", "Tak."]);
  assert.deepEqual(placesOf([apart, together], "kotlin docker"), [["together", 1]]);
  assert.deepEqual(placesOf([together, apart], "docker"), [["together", 1], ["apart", 1]]);
});

test("every version given to the search, and an answer of the old process shape, are searched", () => {
  const rewritten = talk("rewritten", ["Czym się zajmuje?", "Buduje aplikacje.", "Programuje."]);
  // Such an answer has its words in its whole text alone.
  const process = { points: [], process: { questions: ["Kto?"] }, text: "Najpierw spisz etapy." };
  const old: Talk = { ...talk("old", ["Opisz proces.", ""]), turns: [saidTurn(0, "Opisz proces.", [process])] };
  assert.deepEqual(placesOf([rewritten, old], "programuje"), [["rewritten", 0]]);
  assert.deepEqual(placesOf([rewritten, old], "etapy"), [["old", 0]]);
});

test("a snippet shows the words around the hit, unless the title holds them all", () => {
  const long =
    "Na co dzień pisze serwisy i testy, a całe środowisko uruchamia lokalnie w Dockerze jako kilka usług, które startują jednym poleceniem.";
  const talks = [talk("a", ["Zna Docker?", long]), talk("b", ["Jak\n pracuje?", long]), talk("c", ["Jak pracuje?", "Sam."], ["W Dockerze?", "Tak."])];
  const [inTitle, inAnswer, inQuestion] = searchTalks(talks, "docker").map(({ snippet }) => snippet);
  assert.equal(inTitle, null);
  assert.deepEqual(inQuestion, { from: "question", text: "W Dockerze?" });
  assert.equal(inAnswer?.from, "answer");
  const { text } = inAnswer;
  assert.match(text, /^…\S.* w Dockerze .*\S…$/);
  assert.ok(text.length <= 72, `${text.length} characters`);
  // Whole words alone.
  assert.ok(` ${long} `.includes(` ${text.slice(1, -1)} `));

  // Words apart: it is of the text that holds them all, or else of the first one with the first word.
  const parted = talk("d", ["Opowiedz o sobie"], ["Zna Docker?", "Kotlina też."], ["Kotlin?", "Kotlin obok Dockera."]);
  const snippetOf = (query: string) => searchTalks([parted], query)[0].snippet;
  assert.deepEqual(snippetOf("docker kotlin"), { from: "question", text: "Zna Docker?" });
  assert.deepEqual(snippetOf("kotlin docker"), { from: "answer", text: "Kotlina też." });
  assert.deepEqual(snippetOf("docker obok"), { from: "answer", text: "Kotlin obok Dockera." });
});

test("the marks stand in the text as it is written, though folding changes its length", () => {
  assert.deepEqual(markedIn("Zna Kotlina i KOTLIN.", "Kotlina?"), ["Kotlina", "KOTLIN"]);
  // Letters written as a letter and its mark, and one that folding makes longer.
  assert.deepEqual(markedIn("Mio\u0301d, 한 i Ło\u0301dz\u0301!", "łódź"), ["Ło\u0301dz\u0301"]);
  assert.deepEqual(markedIn("👍 Łódź, łodzie", "lodz"), ["Łódź", "łodz"]);
  assert.deepEqual(markedIn("Docker, potem Kotlin", "kotlin docker"), ["Docker", "Kotlin"]);
});
