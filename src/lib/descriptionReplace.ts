/**
 * Find & replace over transaction titles and descriptions.
 *
 * Dependency-free and shared: the search bar's preview and the server action
 * both call replaceInDescription(), so what the user is shown is exactly what
 * gets written. A transaction keeps ONE stored string - the first line is the
 * title, the rest the description (see transactionDescription.ts).
 *
 * Matching is literal text, never a pattern: what is typed is what is found,
 * including characters like . * ( $. Case-insensitive unless asked otherwise.
 */
import { composeDescription, parseDescription } from '@/lib/transactionDescription';

export type ReplaceScope = 'title' | 'description' | 'both';

export const MAX_FIND_LENGTH = 200;
export const MAX_REPLACEMENT_LENGTH = 200;
/** The longest a stored title + description may become (the detail form allows 4000 of description). */
export const MAX_STORED_LENGTH = 4200;

export interface ReplaceOptions {
  scope: ReplaceScope;
  matchCase: boolean;
}

export type ReplaceOutcome =
  /** The text does not contain the search (in the chosen part). */
  | { kind: 'none' }
  | { kind: 'change'; next: string; count: number }
  /** Replacing would leave the transaction without a title. Left alone. */
  | { kind: 'emptyTitle' }
  /** The result would be longer than a transaction may store. Left alone. */
  | { kind: 'tooLong' };

const escapeForRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function replacePart(text: string, find: string, replacement: string, matchCase: boolean): { text: string; count: number } {
  if (!find) return { text, count: 0 };
  const pattern = new RegExp(escapeForRegExp(find), matchCase ? 'g' : 'gi');
  let count = 0;
  // A function, not a string: "$&" and "$1" in the replacement stay literal.
  const next = text.replace(pattern, () => { count++; return replacement; });
  return { text: next, count };
}

/** The search and replacement are valid to run (non-empty, within limits). */
export function validReplaceInput(find: string, replacement: string): boolean {
  return find.length > 0 && find.length <= MAX_FIND_LENGTH && replacement.length <= MAX_REPLACEMENT_LENGTH
    && !find.includes('\0') && !replacement.includes('\0');
}

export function replaceInDescription(stored: string, find: string, replacement: string, options: ReplaceOptions): ReplaceOutcome {
  if (!validReplaceInput(find, replacement)) return { kind: 'none' };
  const { title, description } = parseDescription(stored);
  const inTitle = options.scope !== 'description';
  const inDescription = options.scope !== 'title';
  const newTitle = inTitle ? replacePart(title, find, replacement, options.matchCase) : { text: title, count: 0 };
  const newDescription = inDescription ? replacePart(description, find, replacement, options.matchCase) : { text: description, count: 0 };
  const count = newTitle.count + newDescription.count;
  if (count === 0) return { kind: 'none' };
  // A replacement with a line break must not push text from the title into
  // the description; composeDescription turns title line breaks into spaces.
  const next = composeDescription(newTitle.text, newDescription.text);
  if (next === stored) return { kind: 'none' };
  if (!parseDescription(next).title.trim()) return { kind: 'emptyTitle' };
  if (next.length > MAX_STORED_LENGTH) return { kind: 'tooLong' };
  return { kind: 'change', next, count };
}
