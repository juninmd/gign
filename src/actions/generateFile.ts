import fs from 'fs';
import path from 'path';
import getOS from '../util/os.js';
import getProjectTags from '../util/project.js';
import { readCustomRules, CUSTOM_TITLE, SECURITY_TITLE } from '../util/preserve.js';
import { buildSections, renderSections, resolveTag, type Section } from '../util/templates.js';
import {
  DEFAULT_DEPTH,
  findSubprojects,
  ignoredFolders,
  isMissingFrom,
  scopePaths,
  scopeRules,
} from '../util/subprojects.js';

const SECURITY_LINES = [
  '.env',
  '.env.*',
  '!.env.example',
  '!.env.sample',
  '!.env.template',
  '.env.local',
  '.env.*.local',
  '*.key',
  '*.pem',
  '*.p12',
  '*.pfx',
  '*.jks',
  '*.keystore',
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'service-account*.json',
  'secrets/',
  'config/secrets.yml',
  '*.tfvars',
];

/** One logo or patch at the top of a package must not hide every image or patch that it ships. */
const CONTENT_TAGS = new Set(['images', 'diff']);

interface Subproject {
  folder: string;
  tags: string[];
  section: Section;
}

/** Rules that each project below the root needs and that the root sections do not already cover. */
function describeSubprojects(root: string, depth: number, covered: Set<string>, custom: string[]): Subproject[] {
  return findSubprojects(root, depth, ignoredFolders([...covered, ...custom])).flatMap((folder) => {
    const isNew = isMissingFrom(covered, root, folder);
    const [tags, manual] = getProjectTags(path.join(root, folder), { nested: true });
    const newTags = tags.filter(
      (tag) => !CONTENT_TAGS.has(tag) && resolveTag(tag).some((rule) => /^[^#!\s]/.test(rule) && isNew(rule)),
    );
    const lines = [
      ...newTags.flatMap((tag) => scopeRules(folder, resolveTag(tag).filter(isNew))),
      ...Object.values(manual).flatMap(({ values }) => scopePaths(folder, values.filter(isNew))),
    ];
    return lines.length > 0 ? [{ folder, tags: newTags, section: { title: `${folder} (project)`, lines } }] : [];
  });
}

/** Writes the .gitignore for `dir`. Resolves to false when the run failed. */
export default async function generateFile(dir: string, depth = DEFAULT_DEPTH): Promise<boolean> {
  try {
    if (!dir || typeof dir !== 'string') {
      console.warn('[gign] Invalid directory path');
      return false;
    }

    const resolvedDir = path.resolve(dir);

    if (!fs.existsSync(resolvedDir)) {
      console.warn('[gign] Directory does not exist');
      return false;
    }

    if (!fs.statSync(resolvedDir).isDirectory()) {
      console.warn('[gign] Path is not a directory');
      return false;
    }

    const [projectTags, ignoreManual] = getProjectTags(resolvedDir);
    const tags = [getOS(), ...projectTags];

    const { sections, missing } = buildSections(tags);
    const manualTags = Object.keys(ignoreManual);
    for (const tag of manualTags) {
      sections.push({ title: `${tag} (project)`, lines: ignoreManual[tag]?.values ?? [] });
    }
    const covered = new Set(sections.flatMap(({ lines }) => lines.map((line) => line.trim())));
    const outputPath = path.join(resolvedDir, '.gitignore');
    const security = { title: SECURITY_TITLE, lines: SECURITY_LINES };
    const handWritten = readCustomRules(outputPath, [...sections, security]);
    const subprojects = describeSubprojects(resolvedDir, depth, covered, handWritten);
    sections.push(...subprojects.map(({ section }) => section), security);

    // Rules the user wrote by hand must survive regeneration; renderSections drops the ones already generated
    const custom = readCustomRules(outputPath, sections);
    if (custom.length > 0) sections.push({ title: CUSTOM_TITLE, lines: custom });
    fs.writeFileSync(outputPath, renderSections(sections));

    if (manualTags.length === 0 && projectTags.length === 0 && subprojects.length === 0) {
      console.info(`[gign] nothing detected (only OS and security defaults applied)`);
      return true;
    }

    console.info(`[gign] generated at ${outputPath}`);
    if (projectTags.length > 0) console.info(`[gign] tags: ${tags.join(',')}`);
    if (manualTags.length > 0) console.info(`[gign] manual tags: ${manualTags.join(',')}`);
    for (const { folder, tags: found } of subprojects)
      console.info(`[gign] ${folder}: ${found.join(',') || 'own paths'}`);
    if (missing.length > 0) console.info(`[gign] no bundled rules for: ${missing.join(',')}`);
    return true;
  } catch (ex: unknown) {
    console.error(`[gign] Error: ${ex instanceof Error ? ex.message : String(ex)}`);
    return false;
  }
}
