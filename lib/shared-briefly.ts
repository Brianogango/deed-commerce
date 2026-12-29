/**
 * Seconds our own Nginx may hand one answer to everyone (scripts/nginx-page-cache.sh). Sent as the
 * X-Accel-Expires header, which is a note to Nginx only: Nginx never passes it on to the browser.
 * Put it ONLY on an answer that is the same for every visitor who could be given it.
 */
export const SHARED_SECONDS = "10";
