import fs from 'fs';
import templates from '../data/templates.json' with { type: 'json' };
import rules from '../data/rules.json' with { type: 'json' };
import type { Section } from './templates.js';

export const CUSTOM_TITLE = 'Custom rules (preserved)';
export const SECURITY_TITLE = 'Environment and secrets';

const HEADER = /^### (.+) ###$/;
const gignTitles = new Set([...Object.keys(templates), ...Object.keys(rules), SECURITY_TITLE]);

/**
 * Only headers gign itself writes mark a regenerated section. gitignore.io ("### Node ###") and
 * hand-written files use the same shape, and their rules must not be dropped.
 */
const isGeneratedHeader = (line: string): boolean => {
  const title = HEADER.exec(line)?.[1];
  return title !== undefined && (gignTitles.has(title) || title.endsWith(' (project)'));
};
const isPattern = (line: string): boolean => line.trim() !== '' && !line.trimStart().startsWith('#');

/**
 * Returns the lines of an existing .gitignore that gign would otherwise destroy: the rules and
 * comments of a hand-written file (no gign section header yet), those kept under the preserved
 * section of a previous run, and rules the user added inside a section that `generated` writes again
 * (e.g. appended at the end of the file). Sections not regenerated in this run are dropped entirely,
 * and so is a comment whose rules are all generated now.
 */
export function readCustomRules(file: string, generated: Section[] = []): string[] {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return [];
    throw error;
  }

  // Two sections may share a title: an "amplify" folder and the paths of the amplify tag are both "amplify (project)"
  const regenerated = new Map<string, Set<string>>();
  for (const { title, lines: known } of generated)
    regenerated.set(title, new Set([...(regenerated.get(title) ?? []), ...known.map((r) => r.trim())]));
  const emitted = new Set([...regenerated.values()].flatMap((known) => [...known]));
  // Negations depend on position, so an equal generated line does not replace the user's one
  const isNew = (line: string): boolean => line.trimStart().startsWith('!') || !emitted.has(line.trim());

  const custom: string[] = [];
  // A group is a run of comments and the rules right below it: they are kept or dropped together
  let comments: string[] = [];
  let rules: string[] = [];
  let handWritten = true;
  // Decides whether a line under the current header is the user's; regenerated lines are not.
  let isCustom = (_line: string): boolean => true;

  const endGroup = (): void => {
    const keep = rules.length > 0 ? rules.some(isNew) : handWritten && comments.some(isNew);
    if (keep) custom.push(...comments, ...rules);
    comments = [];
    rules = [];
  };

  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const isPreserved = line === `### ${CUSTOM_TITLE} ###`;
    if (line.trim() === '' || isPreserved || HEADER.test(line)) {
      endGroup();
      if (custom.length > 0 && custom.at(-1) !== '') custom.push('');
    }
    if (isPreserved || (HEADER.test(line) && !isGeneratedHeader(line))) {
      handWritten = true;
      isCustom = () => true;
      if (!isPreserved) comments.push(line);
    } else if (isGeneratedHeader(line)) {
      const known = regenerated.get(HEADER.exec(line)?.[1] ?? '');
      handWritten = false;
      isCustom = known ? (text) => !known.has(text) : () => false;
    } else if (isPattern(line)) {
      if (isCustom(line.trim())) rules.push(line);
      else {
        if (rules.length > 0) endGroup();
        comments = [];
      }
    } else if (line.trim() !== '' && isCustom(line.trim())) {
      if (rules.length > 0) endGroup();
      comments.push(line);
    }
  }
  endGroup();
  if (custom.at(-1) === '') custom.pop();
  return custom;
}
