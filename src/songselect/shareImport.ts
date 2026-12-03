import type { Shared } from '../library/shareTarget';

/** Маркер, яким userscript на songselect.ccli.com позначає поширену пісню. */
export const SONGSELECT_SHARE_PREFIX = 'for-worship:songselect=';

const MARKER_RE = /for-worship:songselect=([zr][A-Za-z0-9_-]+)/;

/** Знаходить у тексті маркер і повертає payload (без префікса) або null. */
export function findSongSelectPayload(text: string | null | undefined): string | null {
  if (!text) return null;
  return MARKER_RE.exec(text)?.[1] ?? null;
}

/** Шукає маркер в усіх полях поширеного вмісту (parseShared може віднести рядок до url). */
export function songSelectPayloadFromShared(shared: Shared | null): string | null {
  if (!shared) return null;
  const fields = shared.kind === 'text' ? [shared.text, shared.source] : [shared.url];
  for (const f of fields) {
    const p = findSongSelectPayload(f);
    if (p) return p;
  }
  return null;
}
