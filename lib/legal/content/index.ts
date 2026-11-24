/**
 * The approved text of each published policy version, keyed by `contentKey` (lib/legal/policies.ts).
 *
 * Each entry is the founder-approved wording, unchanged, in the plain format of lib/legal/markdown.ts (headings,
 * paragraphs, lists, bold). Add one file per version (for example `terms-1.0.ts` exporting the text) and register
 * it here; never edit a published version's text in place: publish a new version instead.
 *
 * EMPTY on 23 November 2026: the approved texts have not been supplied yet (see docs/phase2/L1_POLICY_PUBLISHING.md).
 */
export const POLICY_CONTENT: Readonly<Record<string, string>> = {};

export const hasPolicyContent = (key: string) =>
  Object.prototype.hasOwnProperty.call(POLICY_CONTENT, key) &&
  POLICY_CONTENT[key]!.trim().length > 0;
