import type { Photo } from "../lib/types.ts";

/** The candidate's photograph; the title beside it says that an AI answers. */
export function Portrait({ photo }: { photo: Photo }) {
  // A plain <img>: next/image writes a style attribute, which the page's policy blocks.
  return <img className="photo" src={photo.src} width={photo.width} height={photo.height} alt={photo.alt} />;
}
