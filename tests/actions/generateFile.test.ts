import { jest } from '@jest/globals';
import path from 'path';

jest.unstable_mockModule('fs', () => ({
  default: {
    existsSync: jest.fn(),
    statSync: jest.fn(),
    writeFileSync: jest.fn(),
    readFileSync: jest.fn(() => {
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    }),
  },
}));

jest.unstable_mockModule('../../src/util/os.js', () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule('../../src/util/project.js', () => ({
  default: jest.fn(),
}));

describe('generateFile action', () => {
  const dir = path.resolve('dummy');
  const gitignore = path.join(dir, '.gitignore');
  let fs: typeof import('fs');
  let os: jest.Mock<() => string>;
  let project: jest.Mock<() => any[]>;
  let generateFile: typeof import('../../src/actions/generateFile.js').default;

  beforeAll(async () => {
    fs = (await import('fs')).default;
    os = (await import('../../src/util/os.js')).default as unknown as jest.Mock<() => string>;
    project = (await import('../../src/util/project.js')).default as unknown as jest.Mock<() => any[]>;
    generateFile = (await import('../../src/actions/generateFile.js')).default;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    console.info = jest.fn();
    console.warn = jest.fn();
    console.error = jest.fn();
  });

  it('should warn if directory does not exist', async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(false);

    const ok = await generateFile(path.resolve('invalid', 'dir'));

    expect(ok).toBe(false);
    expect(console.warn).toHaveBeenCalledWith('[gign] Directory does not exist');
  });

  it('should generate file with tags and manual ignores', async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.statSync as jest.Mock).mockReturnValue({ isDirectory: () => true });
    os.mockReturnValue('linux');
    project.mockReturnValue([['node', 'react'], { custom: { values: ['ignored_dir'] } }]);

    await generateFile(dir);

    expect(os).toHaveBeenCalled();
    expect(project).toHaveBeenCalledWith(dir);
    const [outputPath, content] = (fs.writeFileSync as jest.Mock).mock.calls[0] as [string, string];
    expect(outputPath).toBe(gitignore);
    expect(content).toContain('### linux ###');
    expect(content).toContain('### node ###\n');
    expect(content).toContain('node_modules');
    expect(content).toContain('### custom (project) ###\nignored_dir\n');
    expect(content).toContain('### Environment and secrets ###');
    expect(content).toContain('secrets/');
    expect(content).toContain('.env.*\n');
    expect(content).toContain('!.env.example');
    expect(content).toContain('id_rsa');

    expect(console.info).toHaveBeenCalledWith(`[gign] generated at ${gitignore}`);
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('[gign] tags: linux,node,react'));
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('[gign] manual tags: custom'));
  });

  it('should handle nothing detected', async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.statSync as jest.Mock).mockReturnValue({ isDirectory: () => true });
    os.mockReturnValue('linux');
    project.mockReturnValue([[], {}]);

    await generateFile(dir);

    expect(fs.writeFileSync).toHaveBeenCalledWith(gitignore, expect.stringContaining('*.pem'));
    // It should log security defaults
    expect(console.info).toHaveBeenCalledWith('[gign] nothing detected (only OS and security defaults applied)');
  });

  it('should handle errors gracefully', async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.statSync as jest.Mock).mockReturnValue({ isDirectory: () => true });
    os.mockImplementation(() => {
      throw new Error('OS Error');
    });

    const ok = await generateFile(dir);

    expect(ok).toBe(false);
    expect(console.error).toHaveBeenCalledWith('[gign] Error: OS Error');
  });

  it('should handle non-Error exceptions gracefully', async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.statSync as jest.Mock).mockReturnValue({ isDirectory: () => true });
    os.mockImplementation(() => {
      throw 'String Error';
    });

    await generateFile(dir);

    expect(console.error).toHaveBeenCalledWith('[gign] Error: String Error');
  });
});
