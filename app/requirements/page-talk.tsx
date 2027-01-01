"use client";

import { useState } from "react";
import { TalkOffer } from "../../components/talk-offer.tsx";
import type { Language, TalkTexts } from "../../lib/types.ts";

/** The offer on the page of the job ad, where it stands from the first paint. */
export function PageTalk(props: { texts: TalkTexts; email: string; language: Language; served: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return <TalkOffer {...props} chosen={chosen} onChoose={setChosen} />;
}
