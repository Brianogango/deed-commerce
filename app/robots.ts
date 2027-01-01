import type { MetadataRoute } from "next";

import { absoluteUrl, site } from "@/lib/site";

/** Welcomes search and AI crawlers; keeps cart, checkout, accounts and the API closed (§17). */
const AI_AND_SEARCH_CRAWLERS = [
  "Googlebot",
  "Google-Extended",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

// "/xpress/app" alone would also shut out /xpress/apply, the public page for new agents: rules match by prefix.
const PRIVATE = ["/api/", "/cart", "/checkout", "/account", "/orders", "/sign-in", "/compare", "/reserve/", "/xpress/app$", "/xpress/app/", "/xpress/pay/", "/b/"];

export default function robots(): MetadataRoute.Robots {
  if (!site.indexable) {
    // Staging and previews: keep everyone out until launch.
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      { userAgent: AI_AND_SEARCH_CRAWLERS, allow: "/", disallow: PRIVATE },
      { userAgent: "*", allow: "/", disallow: PRIVATE },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: site.url,
  };
}
