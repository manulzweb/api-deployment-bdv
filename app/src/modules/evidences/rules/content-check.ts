/** Verdict on the content of a file: accepted, or why not. */
export type ContentCheck = { ok: true } | { ok: false; problem: string };

export const CONTENT_OK: ContentCheck = { ok: true };

export const NOT_MATCHING: ContentCheck = {
  ok: false,
  problem: 'The content of the file does not match its extension.',
};

export function refused(problem: string): ContentCheck {
  return { ok: false, problem };
}

export function startsWith(content: Buffer, signature: Buffer): boolean {
  return (
    content.length >= signature.length &&
    content.subarray(0, signature.length).equals(signature)
  );
}
