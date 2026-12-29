import { jest } from '@jest/globals';
import path from 'path';

jest.unstable_mockModule('fs', () => ({
  default: {
    readdirSync: jest.fn(),
    existsSync: jest.fn(),
    readFileSync: jest.fn(),
    realpathSync: jest.fn(),
    statSync: jest.fn(),
  },
}));

describe('project utility', () => {
  const dir = path.resolve('dummy', 'dir');
  let project: typeof import('../../src/util/project.js').default;
  let fs: typeof import('fs');

  beforeAll(async () => {
    fs = (await import('fs')).default;
    project = (await import('../../src/util/project.js')).default;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    console.warn = jest.fn();
    console.error = jest.fn();

    // Reset mocks
    (fs.readdirSync as jest.Mock).mockReturnValue([]);
    (fs.existsSync as jest.Mock).mockReturnValue(false);
    (fs.readFileSync as jest.Mock).mockReturnValue('{}');
    (fs.realpathSync as jest.Mock).mockImplementation((filepath: unknown) => filepath);
    (fs.statSync as jest.Mock).mockReturnValue({ size: 100 });
  });

  it('should detect tags based on pattern.json and warn if .git is missing', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['package.json']);
    const [tags, ignorePaths] = project(dir);

    expect(console.warn).toHaveBeenCalledWith('[gign] Initialize a git repository, use "git init" command');
    // Assuming pattern.json matches package.json to node
    expect(tags).toContain('node');
  });

  it('should not enable flatpak (whose template ignores `repo` and `builddir`) for any JSON or YAML file', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', 'package.json', 'ci.yml']);
    const [tags] = project(dir);

    expect(tags).not.toContain('flatpak');
  });

  it('should enable flatpak when .flatpak-builder exists', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.flatpak-builder']);
    const [tags] = project(dir);

    expect(tags).toContain('flatpak');
  });

  it('should support .gignrc.json', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'custom.txt']);
    (fs.existsSync as jest.Mock).mockImplementation(
      (filepath: unknown) => typeof filepath === 'string' && filepath.endsWith('.gignrc.json'),
    );
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({ pattern: [{ customtag: ['custom.txt'] }] });
      }
      return '';
    });

    const [tags, ignorePaths] = project(dir);

    expect(tags).toContain('customtag');
  });

  it('matches nested filenames with the native path separator', () => {
    const filename = path.join('config', 'app.json');
    (fs.existsSync as jest.Mock).mockImplementation(
      (file) => file === path.join(dir, '.gignrc.json') || file === path.join(dir, filename),
    );
    (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify({ pattern: [{ nested: [filename] }] }));

    const [tags] = project(dir);

    expect(tags).toContain('nested');
  });

  it('should support package.json gign config', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', 'package.json']);
    (fs.existsSync as jest.Mock).mockImplementation(
      (filepath: unknown) => typeof filepath === 'string' && filepath.endsWith('package.json'),
    );
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('package.json')) {
        return JSON.stringify({ gign: { pattern: [{ pkgtag: ['package.json'] }] } });
      }
      return '';
    });

    const [tags, ignorePaths] = project(dir);

    expect(tags).toContain('pkgtag');
    expect(tags).toContain('node'); // from the default pattern.json
  });

  it('should catch error when reading invalid JSON', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'package.json']);
    (fs.existsSync as jest.Mock).mockImplementation(() => true);
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) return 'invalid-json';
      if (typeof filepath === 'string' && filepath.endsWith('package.json')) return 'invalid-json';
      return '';
    });

    const [tags, ignorePaths] = project(dir);

    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[gign] Failed to parse .gignrc.json'));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('[gign] Failed to parse package.json'));
  });

  it('should catch error when reading invalid struct JSON', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'dummy.json']);
    (fs.existsSync as jest.Mock).mockImplementation(() => true);
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({
          manual: [
            {
              tag: 'custommanual',
              search: [{ filename: 'dummy.json', struct: 'foo.bar' }],
            },
          ],
        });
      }
      if (typeof filepath === 'string' && filepath.endsWith('dummy.json')) {
        return 'invalid-json'; // To cause JSON.parse failure in manual processing
      }
      return '';
    });

    project(dir);

    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('[gign] error on model of custommanual'));
  });

  it('should handle struct and paths in manual.json', () => {
    // Inject custom config to act as manual since we can't easily mock the original required json without jest.mock
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'dummy.json']);
    (fs.existsSync as jest.Mock).mockImplementation(
      (filepath: unknown) =>
        typeof filepath === 'string' && (filepath.endsWith('.gignrc.json') || filepath.endsWith('dummy.json')),
    );
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({
          manual: [
            {
              tag: 'custommanual',
              search: [{ filename: 'dummy.json', struct: 'foo.bar' }],
            },
            {
              tag: 'pathmanual',
              search: [{ filename: 'dummy.json', path: 'ignored_dir' }],
            },
          ],
        });
      }
      if (typeof filepath === 'string' && filepath.endsWith('dummy.json')) {
        return JSON.stringify({ foo: { bar: 'some_ignored_value' } });
      }
      return '';
    });

    const [tags, ignorePaths] = project(dir);

    expect(ignorePaths.custommanual.values).toContain('some_ignored_value');
    expect(ignorePaths.pathmanual.values).toContain('ignored_dir');
  });

  it('should match glob patterns anywhere in the file name', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'app.config.prod.js']);
    (fs.existsSync as jest.Mock).mockImplementation(
      (filepath: unknown) => typeof filepath === 'string' && filepath.endsWith('.gignrc.json'),
    );
    (fs.readFileSync as jest.Mock).mockReturnValue(
      JSON.stringify({ pattern: [{ globtag: ['app.*.prod.js'] }, { nomatch: ['app.*.dev.js'] }] }),
    );

    const [tags] = project(dir);

    expect(tags).toContain('globtag');
    expect(tags).not.toContain('nomatch');
  });

  it('should collect string arrays from struct, ignoring non-string values and duplicates', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'dummy.json']);
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({
          manual: [
            { tag: 'list', search: [{ filename: 'dummy.json', struct: 'out' }] },
            { tag: 'missing', search: [{ filename: 'dummy.json', struct: 'nope' }] },
            { tag: 'list', search: [{ filename: 'dummy.json', path: 'build' }] },
          ],
        });
      }
      return JSON.stringify({ out: ['build', 'dist', 42] });
    });

    const [, ignorePaths] = project(dir);

    expect(ignorePaths.list.values).toEqual(['build', 'dist']);
    expect(ignorePaths.missing.values).toEqual([]);
  });

  it('ignores JSON files larger than 1 MiB', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json', 'huge.json']);
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.statSync as jest.Mock).mockImplementation((filepath: unknown) => ({
      size: typeof filepath === 'string' && filepath.endsWith('huge.json') ? 1024 * 1024 + 1 : 100,
    }));
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({
          manual: [{ tag: 'huge', search: [{ filename: 'huge.json', struct: 'secret' }] }],
        });
      }
      return JSON.stringify({ secret: 'leaked' });
    });

    const [, ignorePaths] = project(dir);

    expect(ignorePaths.huge?.values).toEqual([]);
    expect(fs.readFileSync).not.toHaveBeenCalledWith(expect.stringContaining('huge.json'), 'utf8');
  });

  it('should not read files outside the project through manual search paths', () => {
    (fs.readdirSync as jest.Mock).mockReturnValue(['.git', '.gignrc.json']);
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockImplementation((filepath: unknown) => {
      if (typeof filepath === 'string' && filepath.endsWith('.gignrc.json')) {
        return JSON.stringify({
          manual: [
            { tag: 'leak', search: [{ filename: '../../home/user/.config/creds.json', struct: 'refresh_token' }] },
            { tag: 'abs', search: [{ filename: '/etc/creds.json', struct: 'refresh_token' }] },
          ],
        });
      }
      return JSON.stringify({ refresh_token: 'super-secret' });
    });

    const [, ignorePaths] = project(dir);

    expect(ignorePaths.leak).toBeUndefined();
    expect(ignorePaths.abs).toBeUndefined();
    expect(fs.readFileSync).not.toHaveBeenCalledWith(expect.stringContaining('creds.json'), 'utf8');
  });
});
