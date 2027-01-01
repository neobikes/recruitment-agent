import assert from "node:assert/strict";
import { test } from "node:test";
import { type Note, noteOf, noteText } from "../lib/note.ts";
import type { Answer, ShownTurn, Source } from "../lib/types.ts";
import { candidate } from "./fixture.ts";

const { fragments, texts } = candidate;

/** The source an answer in `language` has for the line `id`. */
function source(id: string, language: "pl" | "en" = "pl"): Source {
  const fragment = fragments.find(({ lines }) => lines.some((line) => line.id === id)) ?? assert.fail(id);
  const { pl, en } = fragment.lines.find((line) => line.id === id) ?? assert.fail(id);
  const shown = language === "en" ? { quote: en ?? assert.fail(id), original: pl } : { quote: pl };
  return { id: fragment.id, title: fragment.title[language], kind: fragment.kind, ...shown };
}

function turn(place: number, question: string, { language = "pl", sources, missing = [] }: Partial<Answer>): ShownTurn {
  const answer: Answer = {
    status: "answered",
    language,
    opening: [],
    points: [],
    estimates: [],
    missing,
    notices: [],
    question_back: null,
    order: null,
    next: null,
    sources: sources ?? [],
    grounds: null,
    links: [],
    process: null,
    text: "",
  };
  return { conversationId: "c1", place, question, answer, style: { concise: false, friendly: false }, noted: false, restyled: null };
}

test("three turns that share a fragment, a quote and a question give no heading, quote or question twice", () => {
  const note = noteOf([
    turn(0, "Zna Javę?", { sources: [source("2.1"), source("4.1"), source("3.3")], missing: ["Nie wiem nic o Javie."] }),
    turn(1, "What did she build?", { language: "en", sources: [source("2.1", "en"), source("2.2", "en"), source("4.1", "en")] }),
    turn(2, " zna  javę? ", {
      sources: [source("2.2"), source("4.2")],
      missing: ["Nie wiem nic o Javie.", "Nie wiem nic o certyfikacie."],
    }),
  ]);

  const project = "Najważniejszy projekt Ady to Magazyn roślin, program do zamówień dla hurtowni kwiatów.";
  const users = "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie.";
  assert.deepEqual(note, {
    established: [
      { title: "Magazyn roślin", titleLanguage: "pl", quotes: [project, users] },
      { title: "Sposób pracy", titleLanguage: "pl", quotes: ["Ada pisze w TypeScripcie i Pythonie."] },
    ],
    limits: ["Ada nie prowadziła zespołu.", "Ada zna Kubernetes na poziomie podstaw."],
    toAsk: [{ question: "Zna Javę?", gaps: ["Nie wiem nic o Javie.", "Nie wiem nic o certyfikacie."], language: "pl" }],
  } satisfies Note);

  assert.equal(
    noteText(note, { title: texts.note_title.pl, toAsk: texts.note_to_ask.pl }, "pl"),
    `Notatka z rozmowy, asystent AI Ady Przykładowej

Co wiadomo
- Magazyn roślin
  „${project}”
  „${users}”
- Sposób pracy
  „Ada pisze w TypeScripcie i Pythonie.”

Ograniczenia
- „Ada nie prowadziła zespołu.”
- „Ada zna Kubernetes na poziomie podstaw.”

O co zapytać Adę
- „Zna Javę?” Nie wiem nic o Javie. Nie wiem nic o certyfikacie.`,
  );
});
