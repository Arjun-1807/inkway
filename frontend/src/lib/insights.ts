/**
 * Cut the part after the # off an address before Vercel records it. On a room's page it holds
 * the key that opens everyone's maps, and it must never leave the browser.
 */
export function withoutHash<E extends { url: string }>(event: E): E {
  return { ...event, url: event.url.split("#")[0] };
}
