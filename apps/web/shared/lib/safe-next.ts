/** Only same-site paths: "//host", "/\host" and control characters (browsers strip tabs/newlines) would leave the site. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return /[\\\u0000-\u001f\u007f]/.test(value) ? "/account" : value;
}
