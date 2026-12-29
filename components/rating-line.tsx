import { QUOTATION } from "../lib/note.ts";
import type { RatingCounts } from "../lib/ratings.ts";
import type { Language, Rating } from "../lib/types.ts";
import { uiText } from "../lib/ui-text.ts";

const { rating: heading, thumbs, counted_thumbs } = uiText.view;

/** What was thought of a version of an answer, under it. */
export function RatingLine({ rating, language }: {
  rating: Pick<Rating, "thumb" | "comment"> | undefined;
  language: Language;
}) {
  if (rating === undefined) return null;
  const { thumb, comment } = rating;
  return (
    <p className="rating-line">
      {heading[language]}: {thumbs[thumb][language]}
      {comment === null ? null : ` — ${QUOTATION[language](comment)}`}
    </p>
  );
}

/** The counts that are not zero, as "2 w górę" and "1 w dół", none of which breaks into two lines. */
export function ratingCounts(counts: RatingCounts, language: Language): string[] {
  return (["up", "down"] as const)
    .filter((thumb) => counts[thumb] > 0)
    .map((thumb) => `${counts[thumb]} ${counted_thumbs[thumb][language]}`.replaceAll(" ", "\u00a0"));
}
