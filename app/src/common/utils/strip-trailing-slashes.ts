/** Removes every trailing slash, so a path can be appended to a base URL. */
export function stripTrailingSlashes(url: string): string {
  let end = url.length;
  while (url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
}
