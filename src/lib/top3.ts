// "Your Top 3" sidebar group — the customer's picks (discovery-context.json -> top3).
// Phase 4C-7 rewrites this file. Each pick links to the page that covers it:
//   source "industry" -> an Industry Specific page, "core" -> a core planning/report page,
//   "extra" -> a dedicated page generated under /top3/<slug> from _industry-template.
// Empty array = section hidden (Step 2 top 3 not captured).
export interface Top3Pick {
  rank: 1 | 2 | 3;
  pickId: string;      // slide-11 card number, e.g. "02"
  title: string;       // slide-11 card title, shown as the sidebar label
  slug: string;        // page that covers the pick
  icon: string;        // ICON_MAP key
  source: "industry" | "core" | "extra";
}

export const TOP3: Top3Pick[] = [];
