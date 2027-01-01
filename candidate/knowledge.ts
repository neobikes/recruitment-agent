import type { Fragment } from "../lib/types.ts";

// The only text the assistant answers from, one closed thought a line, each with its English. A line keeps its id for good:
// the topics, the examples and stored conversations name it.

export const fragments: readonly Fragment[] = [
  {
    id: 1,
    title: { pl: "Kim jest Ada", en: "Who Ada is" },
    kind: "fact",
    lines: [
      {
        id: "1.1",
        pl: "Ada Przykładowa buduje automatyzacje dla małych firm od marca 2021.",
        en: "Ada Przykładowa has been building automations for small companies since March 2021.",
      },
      {
        id: "1.2",
        pl: "Ada mieszka w Toruniu.",
        en: "Ada lives in Toruń.",
      },
      {
        id: "1.3",
        pl: "Ada przedstawia się tytułem Automation Engineer.",
        en: "Ada presents herself as an Automation Engineer.",
      },
    ],
  },
  {
    id: 2,
    title: { pl: "Magazyn roślin", en: "Plant Store" },
    kind: "fact",
    lines: [
      {
        id: "2.1",
        pl: "Najważniejszy projekt Ady to Magazyn roślin, program do zamówień dla hurtowni kwiatów.",
        en: "Ada's most important project is Plant Store, an order program for flower wholesalers.",
      },
      {
        id: "2.2",
        pl: "Z Magazynu roślin od maja 2024 korzystają na co dzień 3 hurtownie.",
        en: "3 wholesalers have used Plant Store every day since May 2024.",
      },
      {
        id: "2.3",
        pl: "W Magazynie roślin agent AI czyta zamówienia z maili, a człowiek zatwierdza każde z nich.",
        en: "In Plant Store an AI agent reads the orders from emails, and a person approves each of them.",
      },
      {
        id: "2.4",
        pl: "Pierwsza wersja Magazynu roślin powstała w 6 tygodni.",
        en: "The first version of Plant Store was built in 6 weeks.",
      },
    ],
  },
  {
    id: 3,
    title: { pl: "Sposób pracy", en: "The way she works" },
    kind: "fact",
    lines: [
      {
        id: "3.1",
        pl: "Ada najpierw siada na godzinę obok kogoś, kto dziś robi daną pracę.",
        en: "Ada first sits for an hour beside whoever does the job today.",
      },
      {
        id: "3.2",
        pl: "Każdą zmianę Ada sprawdza na prawdziwych przypadkach, zanim zobaczy ją klient.",
        en: "Ada checks every change on real cases before the client sees it.",
      },
      {
        id: "3.3",
        pl: "Ada pisze w TypeScripcie i Pythonie.",
        en: "Ada writes in TypeScript and Python.",
      },
    ],
  },
  {
    id: 4,
    title: { pl: "Ograniczenia", en: "Limits" },
    kind: "limitation",
    lines: [
      {
        id: "4.1",
        pl: "Ada nie prowadziła zespołu.",
        en: "Ada has not led a team.",
      },
      {
        id: "4.2",
        pl: "Ada zna Kubernetes na poziomie podstaw.",
        en: "Ada knows Kubernetes at a basic level.",
      },
      {
        id: "4.3",
        pl: "Ada nie ma certyfikatu AWS.",
        en: "Ada does not have an AWS certificate.",
      },
    ],
  },
  {
    id: 5,
    title: { pl: "Logistyka", en: "Logistics" },
    kind: "fact",
    lines: [
      {
        id: "5.1",
        pl: "Ada może zacząć pracę po miesięcznym wypowiedzeniu.",
        en: "Ada can start work after a month's notice.",
      },
      {
        id: "5.2",
        pl: "O wynagrodzeniu Ada rozmawia po poznaniu zakresu pracy.",
        en: "Ada talks about pay once she knows the scope of the work.",
      },
    ],
  },
  {
    id: 6,
    title: { pl: "O tym asystencie", en: "About this assistant" },
    kind: "fact",
    lines: [
      {
        id: "6.1",
        pl: "Ten asystent to program AI, nie człowiek.",
        en: "This assistant is an AI program, not a human.",
      },
      {
        id: "6.2",
        pl: "Innego agenta można podłączyć do tego asystenta przez REST, MCP albo A2A, z tokenem; opis i przykłady są na stronie /docs.",
        en: "Another agent can be connected to this assistant through REST, MCP or A2A, with a token; a description and examples are on the /docs page.",
      },
    ],
  },
  {
    id: 7,
    title: { pl: "Praca z klientami", en: "Work with clients" },
    kind: "fact",
    lines: [
      {
        id: "7.1",
        pl: "Od lutego 2023 Ada prowadzi program lojalnościowy szkoły pływania.",
        en: "Since February 2023 Ada has been running the loyalty program of a swimming school.",
      },
    ],
  },
];
