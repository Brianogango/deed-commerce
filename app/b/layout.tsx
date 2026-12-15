import "./business.css";

// Made per visit, never at build, so a build needs no ERP (see app/[lang]/layout.tsx).
export const dynamic = "force-dynamic";

/** Deed Business: loads the portal's own styles (only these pages need them). */
export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return children;
}
