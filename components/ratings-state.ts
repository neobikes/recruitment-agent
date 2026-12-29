"use client";

import { useRef, useState } from "react";
import { placeKey } from "../lib/ratings.ts";
import type { RatedPlace, Rating, Ratings, RateRequest } from "../lib/types.ts";
import { NO_ANSWER, readError, type RequestError } from "./error-text.ts";

/** What a visitor chose for a version of an answer; null is no rating. */
export type Choice = Pick<Rating, "thumb" | "comment"> | null;

export interface ShownRating {
  choice: Choice;
  /** How its last save ended; null before there was one, and while one is on its way. */
  outcome: "saved" | RequestError | null;
}

export interface RatingsOfPage {
  of: (place: RatedPlace) => ShownRating;
  /** Shows the choice at once and saves it; returns whether the last choice made meanwhile was saved. */
  rate: (place: RatedPlace, choice: Choice) => Promise<boolean>;
  /** Takes away that the last choice was saved. That one was not saved stays, for it still holds. */
  dismissSaved: (place: RatedPlace) => void;
}

/** The saving of one place, which has at most one request on its way. */
interface Saving {
  /** What the server holds, as far as this page knows. */
  held: Choice;
  /** The choice to send next; undefined when the last one has been sent. */
  next: Choice | undefined;
  running: Promise<boolean> | null;
}

async function save({ conversationId, turn, style }: RatedPlace, choice: Choice): Promise<"saved" | RequestError> {
  const body: RateRequest = {
    conversation_id: conversationId,
    turn,
    concise: style === "concise" || style === "both",
    friendly: style === "friendly" || style === "both",
    thumb: choice?.thumb ?? null,
    comment: choice?.comment ?? null,
  };
  try {
    const response = await fetch("/api/rate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.ok ? "saved" : await readError(response);
  } catch {
    return NO_ANSWER;
  }
}

/**
 * The ratings of the page, kept beside its turns: each belongs to one version, so another style begins with its own.
 * `initial` counts once, as the turns do: a later load of the page may bring those of another conversation.
 */
export function useRatings(initial: Ratings): RatingsOfPage {
  const [stored] = useState(initial);
  const [shown, setShown] = useState<Partial<Record<string, ShownRating>>>({});
  const savings = useRef(new Map<string, Saving>());

  const storedChoice = (key: string): Choice => {
    const rating = stored[key];
    return rating === undefined ? null : { thumb: rating.thumb, comment: rating.comment };
  };

  /** Sends one choice after another, so that the last one pressed is the last to arrive. */
  async function run(place: RatedPlace, key: string, saving: Saving): Promise<boolean> {
    let outcome: "saved" | RequestError = "saved";
    while (saving.next !== undefined) {
      const choice = saving.next;
      saving.next = undefined;
      outcome = await save(place, choice);
      if (outcome === "saved") saving.held = choice;
    }
    saving.running = null;
    setShown((current) => ({ ...current, [key]: { choice: saving.held, outcome } }));
    return outcome === "saved";
  }

  return {
    of: (place) => shown[placeKey(place)] ?? { choice: storedChoice(placeKey(place)), outcome: null },
    rate: (place, choice) => {
      const key = placeKey(place);
      const saving = savings.current.get(key) ?? { held: storedChoice(key), next: undefined, running: null };
      savings.current.set(key, saving);
      saving.next = choice;
      setShown((current) => ({ ...current, [key]: { choice, outcome: null } }));
      return (saving.running ??= run(place, key, saving));
    },
    dismissSaved: (place) => {
      const key = placeKey(place);
      setShown((current) => {
        const rating = current[key];
        return rating?.outcome === "saved" ? { ...current, [key]: { ...rating, outcome: null } } : current;
      });
    },
  };
}
