import * as cheerio from "cheerio";

export function sanitizeHtml(html: string) {
  const $ = cheerio.load(html);
  $("script, iframe, object, noscript").remove();
  return $.html();
}
