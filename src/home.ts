// Every other name for the site, such as www or the Fly address, sends people to the one in PUBLIC_URL.
// Fly's health check asks by an internal number address, so numbers and localhost are answered. Only the name counts: a port must not send someone to where they already are.
export function elsewhere(url: URL, home: string | undefined): string | null {
  if (!home) return null;
  const to = new URL(home);
  return url.hostname === to.hostname || /^(localhost|[\d.]+|\[[\da-f:.]+\])$/i.test(url.hostname) ? null : to.origin + url.pathname + url.search;
}
