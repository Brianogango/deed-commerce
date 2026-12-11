import { ChromeMotion } from "@/components/ChromeMotion";
import { LangProvider } from "@/components/LangProvider";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { dict } from "@/lib/i18n";
import { setRequestLang } from "@/lib/i18n/request";

/**
 * The business portal sits inside the store: the same header, footer and
 * phone tab bar as every store page, so it reads as one site. The portal is in
 * English only, so the chrome is too.
 */
export function BizShell({ children }: { children: React.ReactNode }) {
  setRequestLang("en");
  return (
    <LangProvider lang="en">
      <div lang="en-KE" className="lang-root biz-app">
        <a href="#main" className="skip-link">
          {dict("en").chrome.skip}
        </a>
        <SiteHeader lang="en" />
        <main id="main">{children}</main>
        <SiteFooter lang="en" />
        <ChromeMotion />
      </div>
    </LangProvider>
  );
}
