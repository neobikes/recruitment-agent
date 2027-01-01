import type { Candidate } from "../lib/types.ts";
import { examples } from "./examples.ts";
import { judge } from "./judge.ts";
import { fragments } from "./knowledge.ts";
import { profile } from "./profile.ts";
import { texts } from "./texts.ts";
import { topics } from "./topics.ts";

export const candidate: Candidate = { profile, fragments, texts, topics, examples, judge, jobAd: null };
