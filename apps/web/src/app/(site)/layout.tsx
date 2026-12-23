import { SiteShell } from "@/components/site/shell";

/** Ochiq sayt: login yoʻq, obuna bloki yoʻq, provayder yoʻq — toza server HTML. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
