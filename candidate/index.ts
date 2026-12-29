import type { Candidate } from "../lib/types.ts";
import { fragments } from "./knowledge.ts";
import { profile } from "./profile.ts";
import { texts } from "./texts.ts";

export const candidate: Candidate = { profile, fragments, texts };
