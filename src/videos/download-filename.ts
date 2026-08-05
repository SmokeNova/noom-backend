/** Extensions we are willing to hand a downloader, keyed by what we record in. */
const EXTENSION_BY_MIME: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
};

const DEFAULT_EXTENSION = 'mp4';

/** Long enough for any real title, short of the 255-byte limit every filesystem has. */
const MAX_BASE_LENGTH = 80;

/** Path separators, the Windows-reserved set, and the quote that closes the header. */
const UNSAFE_CHARS = /[\\/:*?"<>|]/g;

/**
 * Drops C0 controls and DEL — any one of them truncates a header line.
 *
 * A codepoint filter rather than a regex: the character class would have to
 * contain the control characters themselves, which makes the source file
 * unreadable in an editor and fragile under any tool that rewrites it.
 */
function stripControlChars(value: string): string {
  return [...value]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
}

/**
 * The name a downloaded recording lands on disk as.
 *
 * This is a tested function rather than a template literal at the call site
 * because the result is **signed into a response header**, and a title is
 * arbitrary text an owner typed. Three things it has to survive:
 *
 * - a `"` closes the quoted string in `Content-Disposition` early, which is
 *   header injection with extra steps;
 * - a `/`, `\` or a leading `.` is a path, and a downloader that honours one
 *   writes somewhere the user did not choose;
 * - a control character truncates the header outright.
 *
 * Everything else survives, including spaces and non-ASCII, because those are
 * the common case and mangling them would make every download from a
 * non-English library unreadable. Encoding them safely for the wire is the
 * provider's job — see `signDownloadUrl`.
 *
 * A title made entirely of stripped characters falls back to the slug, which is
 * generated and therefore always a usable name.
 */
export function downloadFilename(title: string, slug: string, mimeType: string): string {
  const base =
    stripControlChars(title)
      // Replaced with a dash rather than dropped, so "Q3: results" stays two
      // words instead of collapsing into "Q3 results" — a different title.
      .replace(UNSAFE_CHARS, '-')
      .replace(/\s+/g, ' ')
      // Leading dots hide a file on Unix; trailing dots and spaces are silently
      // trimmed by Windows, which would leave the file named something other
      // than what we told the browser to call it.
      .replace(/^[.\s]+/, '')
      .replace(/[.\s]+$/, '')
      .slice(0, MAX_BASE_LENGTH)
      .trim() || slug;

  return `${base}.${EXTENSION_BY_MIME[mimeType] ?? DEFAULT_EXTENSION}`;
}
