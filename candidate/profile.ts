import type { Profile } from "../lib/types.ts";

// An invented candidate at an invented company: nobody of this name is meant.

// The address of your own server stands here when it is not this computer.
const SITE_URL = "http://localhost:3000";

export const profile: Profile = {
  name: "Ada Przykładowa",
  pronoun: { pl: "ona", en: "she" },
  nameForms: ["ada", "ady", "adzie", "adę", "adą", "ado", "przykładowa", "przykładowej", "przykładową"],
  company: "Firma Przykładowa",
  companyForms: ["firma przykładowa", "firmy przykładowej", "firmie przykładowej"],
  role: "Automation Engineer",
  roleForms: ["automation engineer"],
  spokenNames: ["Ada Przykładowa", "Firma Przykładowa", "Magazyn roślin"],
  english: { "Magazyn roślin": "Plant Store", "Magazynu roślin": "Plant Store", "Magazynie roślin": "Plant Store" },
  unfinished: [],
  once: [],
  companySide: { opens: ["Według strony firmaprzykladowa.example"], names: [] },
  siteUrl: SITE_URL,
  email: "ada@example.com",
  slug: "ada-przykladowa",
  accessEndsAt: 4102444799, // the end of 2099
  ownerAccessEndsAt: 4102444799,
  notifies: {},
  mailFrom: "assistant@example.com",
  links: [
    {
      id: "docs",
      url: `${SITE_URL}/docs`,
      englishUrl: `${SITE_URL}/docs?lang=en`,
      label: { pl: "Jak podłączyć agenta", en: "How to connect an agent" },
    },
  ],
  autoLinks: [{ fragment: 6, includes: "/docs", link: "docs" }],
};
