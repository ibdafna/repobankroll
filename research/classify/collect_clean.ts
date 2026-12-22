// Trailers (Co-authored-by, Signed-off-by, Entire-Checkpoint, Change-Id ...) and agent footers say who wrote it: drop them.
export function clean(body: string) {
  const lines = body.replace(/\r/g, "").split("\n");
  while (lines.length && (/^\s*$/.test(lines.at(-1)!) || /^[A-Za-z][\w-]*:\s?\S/.test(lines.at(-1)!))) lines.pop();
  return lines.filter((l) => !/generated with|co-?authored|entire-checkpoint|claude|codex|copilot|cursor|devin/i.test(l)).join("\n").trim();
}
