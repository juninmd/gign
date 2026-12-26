import fs from 'fs';
import path from 'path';
import pattern from '../../pattern.json' with { type: 'json' };
import manual from '../../manual.json' with { type: 'json' };

export interface IgnorePaths {
  [key: string]: { values: string[] };
}

export interface PatternConfig {
  [key: string]: string[];
}

export interface ManualSearch {
  filename: string;
  path?: string;
  struct?: string;
}

export interface ManualConfig {
  tag: string;
  search: ManualSearch[];
}

interface CustomConfig {
  pattern: PatternConfig[];
  manual: ManualConfig[];
}

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const MAX_JSON_BYTES = 1024 * 1024;
const globCache = new Map<string, RegExp>();

/** True when `target` is strictly below `root` (not root itself). */
function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Resolves `query` to a real path inside `root`, rejecting escapes through relative paths or symlinks. */
function resolveInside(dir: string, realDir: string, query: string): string | undefined {
  const candidate = path.resolve(dir, query);
  if (!isInside(path.resolve(dir), candidate) || !fs.existsSync(candidate)) return undefined;
  try {
    const real = fs.realpathSync(candidate);
    return isInside(realDir, real) ? real : undefined;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Converts a simple glob (`*` and `?`) into an anchored regular expression. */
function globToRegExp(glob: string): RegExp {
  let regex = globCache.get(glob);
  if (!regex) {
    const source = glob
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    regex = new RegExp(`^${source}$`);
    globCache.set(glob, regex);
  }
  return regex;
}

/** Returns the entries of `dir` matching `query` (glob on names, or exact relative path when it has a slash). */
function findMatches(dir: string, realDir: string, files: string[], query: string): string[] {
  if (query.includes('/') || query.includes('\\')) {
    // Queries come from the scanned repo's own config: never let them reach outside it
    return resolveInside(dir, realDir, query) ? [query] : [];
  }
  if (query.includes('*') || query.includes('?')) {
    const regex = globToRegExp(query);
    return files.filter((f) => regex.test(f));
  }
  return files.includes(query) ? [query] : [];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** Keeps the usable entries of a hand-written config and warns about each one it has to ignore. */
function checkConfig(config: Record<string, unknown>, label: string): CustomConfig {
  const valid: CustomConfig = { pattern: [], manual: [] };
  const ignore = (where: string, expected: string): void =>
    console.warn(`[gign] ${label}: ignoring ${where}, expected ${expected}`);
  const list = (key: 'pattern' | 'manual'): unknown[] => {
    const value = config[key];
    if (Array.isArray(value)) return value;
    if (value !== undefined) ignore(`"${key}"`, 'a list');
    return [];
  };

  list('pattern').forEach((entry, i) => {
    if (!isRecord(entry)) return ignore(`pattern[${i}]`, 'an object like { "tag": ["file"] }');
    // One entry per tag: detection reads only the first key of each entry
    for (const [tag, files] of Object.entries(entry)) {
      if (!Array.isArray(files)) ignore(`pattern[${i}].${tag}`, 'a list of file names');
      else {
        if (!files.every(isText)) ignore(`part of pattern[${i}].${tag}`, 'only file names');
        valid.pattern.push({ [tag]: files.filter(isText) });
      }
    }
  });

  list('manual').forEach((entry, i) => {
    if (!isRecord(entry) || !isText(entry.tag) || !Array.isArray(entry.search)) {
      return ignore(`manual[${i}]`, 'an object with "tag" and a "search" list');
    }
    const search = entry.search.filter((query, j): query is ManualSearch => {
      const ok = isRecord(query) && isText(query.filename) && (isText(query.path) || isText(query.struct));
      if (!ok) ignore(`manual[${i}].search[${j}]`, '"filename" with "path" or "struct"');
      return ok;
    });
    valid.manual.push({ tag: entry.tag, search });
  });

  return valid;
}

function readCustomConfig(
  dir: string,
  realDir: string,
  file: string,
  label: string,
  pick: (json: any) => unknown,
): CustomConfig {
  const none: CustomConfig = { pattern: [], manual: [] };
  const target = resolveInside(dir, realDir, file);
  if (!target) return none;
  try {
    if (fs.statSync(target).size > MAX_JSON_BYTES) return none;
    const config = pick(JSON.parse(fs.readFileSync(target, 'utf8')));
    return isRecord(config) ? checkConfig(config, label) : none;
  } catch (error: unknown) {
    console.warn(`[gign] Failed to parse ${label}: ${errorMessage(error)}`);
    return none;
  }
}

function accessAttrObj(obj: Record<string, unknown>, struct: string): unknown {
  return struct.split('.').reduce<unknown>((current, attr) => {
    return current && typeof current === 'object' ? (current as Record<string, unknown>)[attr] : undefined;
  }, obj);
}

export default function getProjectTags(dir: string, { nested = false } = {}): [string[], IgnorePaths] {
  const tags = new Set<string>();
  const ignorePaths: IgnorePaths = {};

  const files = fs.readdirSync(dir);
  const realDir = fs.realpathSync(dir);

  if (!nested && !files.includes('.git')) {
    console.warn('[gign] Initialize a git repository, use "git init" command');
  }

  const customConfigs = [
    readCustomConfig(dir, realDir, '.gignrc.json', '.gignrc.json', (json) => json),
    readCustomConfig(dir, realDir, 'package.json', 'package.json', (json) => json?.gign),
  ];
  const customPatterns = customConfigs.flatMap((c) => c.pattern);
  const customManuals = customConfigs.flatMap((c) => c.manual);

  const allPatterns = [...pattern, ...customPatterns] as PatternConfig[];
  const allManuals = [...manual, ...customManuals] as ManualConfig[];

  for (const entry of allPatterns) {
    const key = Object.keys(entry)[0];
    if (!key || tags.has(key) || !Array.isArray(entry[key])) continue;
    if (entry[key].some((query) => findMatches(dir, realDir, files, query).length > 0)) tags.add(key);
  }

  const addValue = (tag: string, value: string) => {
    const bucket = (ignorePaths[tag] ??= { values: [] });
    if (!bucket.values.includes(value)) bucket.values.push(value);
  };

  for (const item of allManuals) {
    if (!item?.tag || !Array.isArray(item.search)) continue;
    for (const query of item.search) {
      const matchedFiles = findMatches(dir, realDir, files, query.filename);
      if (matchedFiles.length === 0) continue;

      // Register the tag even when nothing is collected, mirroring the detection result
      ignorePaths[item.tag] ??= { values: [] };

      if (query.struct) {
        for (const file of matchedFiles) {
          try {
            const target = resolveInside(dir, realDir, file);
            if (!target || fs.statSync(target).size > MAX_JSON_BYTES) continue;
            const obj = JSON.parse(fs.readFileSync(target, 'utf8'));
            const found = accessAttrObj(obj as Record<string, unknown>, query.struct);
            const values = Array.isArray(found) ? found : [found];
            values
              .filter((v): v is string => typeof v === 'string' && v.length > 0)
              .forEach((v) => addValue(item.tag, v));
          } catch (error: unknown) {
            console.error(
              `[gign] error on model of ${item.tag}, struct: ${query.struct}, file: ${file}: ${errorMessage(error)}`,
            );
          }
        }
      } else if (query.path) {
        addValue(item.tag, query.path);
      }
    }
  }

  return [[...tags], ignorePaths];
}
