import type { JudgeExamples } from "../lib/types.ts";

// What the second model is shown: parts and gaps with the right verdict.

export const judge: JudgeExamples = {
  parts: [
    {
      kind: "fact",
      text: "Ada zawsze pracuje w TypeScripcie.",
      lines: ["3.3"],
      words: "zawsze",
      against: "pisze w TypeScripcie i Pythonie",
      verdict: "wider",
    },
    {
      kind: "fact",
      text: "Ada zna Kubernetes.",
      lines: ["4.2"],
      words: "zna Kubernetes",
      against: "na poziomie podstaw",
      verdict: "limit_lost",
    },
    {
      kind: "fact",
      text: "She sits beside whoever does the job today, for an hour, before anything else.",
      lines: ["3.1"],
      words: "",
      against: "",
      verdict: "carried",
    },
  ],
  gaps: [
    {
      gap: "Nie mam informacji, czy Ada kierowała ludźmi.",
      line: "4.1",
      words: "nie prowadziła zespołu",
      verdict: "answered",
    },
    { gap: "I have no information whether Ada knows Java.", line: "", words: "", verdict: "open" },
  ],
};
