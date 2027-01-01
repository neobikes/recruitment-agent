import type { Topic } from "../lib/types.ts";

// What visitors ask about. The first lines of a topic are its strongest; the question of a topic is offered after an answer.

export const topics: readonly Topic[] = [
  {
    id: "project",
    question: { pl: "Najważniejszy projekt z AI?", en: "Her most important AI project?" },
    lines: ["2.1", "2.2", "2.3"],
    near: "work",
  },
  {
    id: "work",
    question: { pl: "Jak sprawdza swoją pracę?", en: "How does she check her work?" },
    lines: ["3.2", "3.1", "3.3"],
    near: "limits",
  },
  {
    id: "limits",
    question: { pl: "Czego nie umie?", en: "What can't she do?" },
    lines: ["4.1", "4.2", "4.3"],
    near: "start",
  },
  {
    id: "start",
    question: { pl: "Od kiedy może zacząć?", en: "When can she start?" },
    lines: ["5.1", "5.2"],
    near: "project",
  },
];
