import assert from "node:assert/strict";
import { test } from "node:test";
import { candidate } from "../candidate/index.ts";
import { chooseVoice, lacksVoice, type Place, readingOf, SPOKEN_MAX_CHARS, voicePiecesOf } from "../lib/speech.ts";
import type { Answer, Language } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

const { texts } = candidate;

function answerWith(parts: Partial<Answer>): Answer {
  return {
    status: "answered",
    language: "pl",
    points: [],
    estimates: [],
    missing: [],
    opening: [],
    notices: [],
    question_back: null,
    order: null,
    next: null,
    sources: [],
    grounds: null,
    links: [],
    process: null,
    text: "",
    ...parts,
  };
}

const read = (parts: Partial<Answer>) => readingOf(answerWith(parts), texts);
const said = (parts: Partial<Answer>) =>
  read(parts)
    .map(({ said }) => said)
    .join(" ");
const saidOf = (point: string, language: Language = "pl") => said({ points: [point], language });

function assertInOrder(text: string, parts: readonly string[]) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    assert.notEqual(at, -1, `„${part}” is not said in its place in: ${text}`);
    from = at + part.length;
  }
}

test("an estimate is said after its label, a gap after its heading, and a notice at the end", () => {
  const parts = {
    points: ["Buduje programy."],
    estimates: ["To jest realne.", "To potrwa krócej."],
    missing: ["Nie mam informacji o AWS."],
    notices: ["O kwocie porozmawiacie osobno."],
  };
  for (const language of ["pl", "en"] as const) {
    const label = texts.estimate_label[language];
    assertInOrder(said({ ...parts, language }), [
      parts.points[0],
      label,
      parts.estimates[0],
      label,
      parts.estimates[1],
      uiText.missing_heading[language],
      parts.missing[0],
      parts.notices[0],
    ]);
  }
});

test("in a list the label of an estimate is said before it, from its place after the text", () => {
  const estimates = ["b) To jest realne."];
  const label = texts.estimate_label.pl;
  const order = [{ kind: "points", index: 0 }, { kind: "estimates", index: 0 }] as const;
  const [, sentence] = read({ points: ["a) Buduje programy."], estimates, order: [...order] });
  assertInOrder(sentence.said, [label, "To jest realne."]);
  const [place] = sentence.places;
  assert.equal(`${estimates[0]} (${label})`.slice(place.start, place.end), label);
});

test("neither a quote nor a source nor a link is said", () => {
  const spoken = said({
    points: ["Buduje programy."],
    sources: [{ id: 1, title: "Tytuł źródła", kind: "fact", quote: "Dosłowny cytat." }],
    grounds: { points: [[0]], estimates: [] },
    links: [{ label: "Opis", url: "https://example.com/docs" }],
  });
  assert.equal(spoken, "Buduje programy.");
});

test("an answer of the process mode, stored before it went, is read from its whole text", () => {
  const spoken = said({ process: { stage: "questions" }, text: "[Przykład]\nIle ich jest?\n- Od 02.2022" });
  // The brackets, which ElevenLabs takes for a direction, go.
  assertInOrder(spoken, ["Przykład", "Ile ich jest?", "lutego 2022 roku"]);
  assert.doesNotMatch(spoken, /[[\]]/);
});

test("each sentence knows the words it is written in, and the first after a label the label too", () => {
  const parts = {
    points: ["Od 05.2023 uczy pływania. Zna np. Redis i skrót m.in. Do 2021 r. Ada testowała.\nDruga linia bez kropki"],
    estimates: ["To jest realne. Potrwa tydzień."],
    missing: ["Nie mam informacji o AWS.", "Nie mam informacji o Go."],
    notices: ["„Tak.” O kwocie porozmawiacie osobno."],
  };
  const label = texts.estimate_label.pl;
  const heading = uiText.missing_heading.pl;
  const written: Record<string, string> = {
    "points-0": parts.points[0],
    "estimates-label": label,
    "estimates-0": parts.estimates[0],
    "missing-label": heading,
    "missing-0": parts.missing[0],
    "missing-1": parts.missing[1],
    "notices-0": parts.notices[0],
  };
  const words = ({ part, start, end }: Place) => written[part].slice(start, end);
  const sentences = read(parts);
  assert.deepEqual(
    sentences.map(({ places }) => places.map(words)),
    [
      ["Od 05.2023 uczy pływania."],
      ["Zna np. Redis i skrót m.in. Do 2021 r. Ada testowała."],
      ["Druga linia bez kropki"],
      [label, "To jest realne."],
      ["Potrwa tydzień."],
      [heading, "Nie mam informacji o AWS."],
      ["Nie mam informacji o Go."],
      ["„Tak.”"],
      ["O kwocie porozmawiacie osobno."],
    ],
  );
  assert.equal(sentences[0].said, "Od maja 2023 roku uczy pływania.");
  assert.equal(sentences[3].said, `${label}: To jest realne.`);
});

test("a date is said in words, in the case its preposition asks for", () => {
  const spoken: [string, string][] = [
    ["Działa od 10.2023.", "Działa od października 2023 roku."],
    ["Od 06.2022 prowadzi sklep.", "Od czerwca 2022 roku prowadzi sklep."],
    ["W 04.2021 zaczęła.", "W kwietniu 2021 roku zaczęła."],
    ["Skończyła przed 02.2022.", "Skończyła przed lutym 2022 roku."],
    ["Między 2021 a 06.2023 uczyła się.", "Między 2021 a czerwcem 2023 roku uczyła się."],
    ["W opisie podano 05.2021.", "W opisie podano maj 2021 roku."],
    ["Zbudowała to 07.12.2022.", "Zbudowała to 7 grudnia 2022 roku."],
    ["Umowa z 01.11.2022, na rok.", "Umowa z 1 listopada 2022 roku, na rok."],
    ["W okresie 03–09.2023 uczyła.", "W okresie od marca do września 2023 roku uczyła."],
    ["W 03-09.2023 uczyła.", "W okresie od marca do września 2023 roku uczyła."],
  ];
  for (const [written, expected] of spoken) assert.equal(saidOf(written), expected);
  assert.equal(saidOf("Live since 10.2023.", "en"), "Live since October 2023.");
  assert.equal(saidOf("Built on 07.12.2022.", "en"), "Built on 7 December 2022.");
  assert.equal(saidOf("In 03–09.2023 she taught.", "en"), "From March to September 2023 she taught.");
});

test("figures, marks and names are said as they are read", () => {
  const spoken: [string, string][] = [
    ["Ma ponad 7 000 zadań.", "Ma ponad 7000 zadań."],
    ["W latach 2001–2004 testowała.", "W latach 2001 do 2004 testowała."],
    ["Sprzedaje róże / tulipany.", "Sprzedaje róże, tulipany."],
    ["Zna Redis/MySQL.", "Zna Redis, MySQL."],
    ["Opis jest na stronie /docs.", "Opis jest na stronie docs."],
    ["Przycisk „Nowa rozmowa” działa.", "Przycisk Nowa rozmowa działa."],
    ["Dział: Research & Development.", "Dział: Research i Development."],
    ["Strona w Next.js wysyła maile przez Make.com.", "Strona w Next JS wysyła maile przez Make com."],
    ["Czytaj https://example.com/a?b=1.", "Czytaj link."],
    ["Wydanie z 2026-07-28 działa.", "Wydanie z 2026-07-28 działa."],
  ];
  for (const [written, expected] of spoken) assert.equal(saidOf(written), expected);
  assert.equal(saidOf("Research & Development, 20–40 people.", "en"), "Research and Development, 20 to 40 people.");
});

test("no piece is over 150 characters, and no word is lost", () => {
  const long = `${"Program czyta zamówienia, a człowiek zatwierdza każde z nich ".repeat(8).trim()}.`;
  const sentences = "Pierwsze zdanie jest krótkie. Drugie zdanie też nie jest długie. ".repeat(6).trim();
  const unbroken = "a".repeat(400);
  for (const point of [long, sentences, unbroken]) {
    const pieces = read({ points: [point] }).flatMap(({ said: sentence }) => voicePiecesOf(sentence));
    assert.ok(pieces.every((piece) => piece.length > 0 && piece.length <= SPOKEN_MAX_CHARS));
    assert.equal(pieces.join("").replaceAll(" ", ""), point.replaceAll(" ", ""));
  }
  assert.equal(SPOKEN_MAX_CHARS, 150);
  assert.ok(voicePiecesOf(sentences).every((piece) => piece.endsWith(".")));
});

test("the best voice of the language is chosen, not the first", () => {
  const voice = (name: string, lang: string) => ({ name, lang });
  const paulina = voice("Microsoft Paulina - Polish (Poland)", "pl-PL");
  const google = voice("Google polski", "pl-PL");
  const online = voice("Microsoft Paulina Online - Polish (Poland)", "pl-PL");
  const zofia = voice("Microsoft Zofia Online (Natural) - Polish (Poland)", "pl-PL");
  const albert = voice("Albert", "en-US");
  const samantha = voice("Samantha", "en-US");
  const premium = voice("Ava (Premium)", "en-US");
  const android = voice("polski Polska", "PL_pl");

  assert.equal(chooseVoice([albert, paulina, google, online, zofia], "pl"), zofia);
  assert.equal(chooseVoice([paulina, google, online], "pl"), online);
  assert.equal(chooseVoice([paulina, google], "pl"), google);
  assert.equal(chooseVoice([albert, samantha, premium], "en"), premium);
  assert.equal(chooseVoice([albert, samantha, zofia], "en"), samantha);
  assert.equal(chooseVoice([samantha, android], "pl"), android);
  assert.equal(chooseVoice([samantha, voice("Play", "plt-MG")], "pl"), null);
});

test("an empty list is not a missing voice", () => {
  const english = [{ name: "Samantha", lang: "en-US" }];
  assert.equal(lacksVoice([], "pl"), false);
  assert.equal(lacksVoice(english, "pl"), true);
  assert.equal(lacksVoice(english, "en"), false);
});
