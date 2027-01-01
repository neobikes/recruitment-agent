import type { ExampleReply } from "../lib/types.ts";

// Replies the model is shown: it says much the same when it is asked the same.

export const examples: readonly ExampleReply[] = [
  {
    question: "Co ona właściwie robi?",
    reply: {
      language: "pl",
      asks: [{ words: "Co ona właściwie robi?", kind: "who" }],
      no_data: "",
      parts: [
        {
          type: "fact",
          lines: ["1.1", "2.1"],
          text: "Ada buduje automatyzacje dla małych firm. Najważniejszy jest dla niej Magazyn roślin, program do zamówień dla hurtowni kwiatów.",
          answers: [1],
        },
      ],
      question_back: null,
      links: [],
    },
  },
  {
    question: "Has she led people, and does she know Java?",
    reply: {
      language: "en",
      asks: [
        { words: "Has she led people", kind: "yes_no" },
        { words: "does she know Java", kind: "yes_no" },
      ],
      no_data: "",
      parts: [
        { type: "fact", lines: ["4.1"], text: "No, Ada hasn't led a team.", answers: [1] },
        { type: "gap", lines: [], text: "I have no information whether Ada knows Java.", answers: [2] },
      ],
      question_back: null,
      links: [],
    },
  },
];
