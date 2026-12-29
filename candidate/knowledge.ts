import type { Fragment } from "../lib/types.ts";

// The only text the assistant answers from, one sentence a line. Quotes are checked against it character for character
// (`lib/grounding.ts`).

export const fragments: readonly Fragment[] = [
  {
    id: 1,
    title: "Kim jest Ada",
    kind: "fact",
    text:
      "Ada Przykładowa buduje automatyzacje dla małych firm od 03.2021.\n" +
      "Ada mieszka w Toruniu.\n" +
      "Ada przedstawia się tytułem Automation Engineer.",
  },
  {
    id: 2,
    title: "Magazyn roślin",
    kind: "fact",
    text:
      "Najważniejszy projekt Ady to Magazyn roślin, program do zamówień dla hurtowni kwiatów.\n" +
      "Z Magazynu roślin od 05.2024 korzystają na co dzień 3 hurtownie.\n" +
      "W Magazynie roślin agent AI czyta zamówienia z maili, a człowiek zatwierdza każde z nich.\n" +
      "Pierwsza wersja Magazynu roślin powstała w 6 tygodni.",
  },
  {
    id: 3,
    title: "Sposób pracy",
    kind: "fact",
    text:
      "Ada najpierw siada na godzinę obok kogoś, kto dziś robi daną pracę.\n" +
      "Każdą zmianę Ada sprawdza na prawdziwych przypadkach, zanim zobaczy ją klient.\n" +
      "Ada pisze w TypeScripcie i Pythonie.",
  },
  {
    id: 4,
    title: "Ograniczenia",
    kind: "limitation",
    text:
      "Ada nie prowadziła zespołu.\n" +
      "Ada zna Kubernetes na poziomie podstaw.\n" +
      "Ada nie ma certyfikatu AWS.",
  },
  {
    id: 5,
    title: "Logistyka",
    kind: "fact",
    text:
      "Ada może zacząć pracę po miesięcznym wypowiedzeniu.\n" +
      "O wynagrodzeniu Ada rozmawia po poznaniu zakresu pracy.",
  },
  {
    id: 6,
    title: "O tym asystencie",
    kind: "fact",
    text:
      "Ten asystent to program AI, nie człowiek.\n" +
      "Innego agenta można podłączyć do tego asystenta przez REST, MCP albo A2A, z tokenem; opis i przykłady są na stronie /docs.",
  },
  {
    id: 7,
    title: "Praca z klientami",
    kind: "fact",
    text: "Od 02.2023 Ada prowadzi program lojalnościowy szkoły pływania.",
  },
];
