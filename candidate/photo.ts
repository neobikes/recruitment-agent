import type { StaticImageData } from "next/image";
import portrait from "./photo.svg";

// Apart from `index.ts`: only a page can import an image, and Node runs the scripts and the tests.

export const photo: StaticImageData = portrait;
