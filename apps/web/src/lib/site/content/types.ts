export interface Section {
  h2: string;
  /** Abzatslar. [matn](/yoʻl) koʻrinishidagi havolalar qoʻllanadi. */
  paras?: string[];
  list?: string[];
  ordered?: boolean;
  /** Roʻyxatdan keyingi abzatslar */
  after?: string[];
  subs?: { h3: string; paras: string[] }[];
}

export interface PageContent {
  path: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  sections: Section[];
  /** Ichki havolalar (yoʻllar) */
  related: string[];
  ctaTitle: string;
  ctaText: string;
}
