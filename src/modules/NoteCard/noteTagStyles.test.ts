import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { preprocessCSS, resolveConfig } from 'vite';
import { compileStyle } from 'vue/compiler-sfc';
import { beforeAll, describe, expect, it } from 'vitest';

let config: Awaited<ReturnType<typeof resolveConfig>>;

beforeAll(async () => {
  config = await resolveConfig({ mode: 'utools', css: { preprocessorMaxWorkers: 0 } }, 'build');
});

const compileScopedStyle = async (name: string) => {
  const filename = fileURLToPath(new URL(name, import.meta.url));
  const source = await readFile(filename, 'utf8');
  const { code } = await preprocessCSS(source, filename, config);
  const result = compileStyle({ source: code, filename, id: 'data-v-test', scoped: true });
  expect(result.errors).toEqual([]);
  return result.rawResult?.root;
};

describe('便签标签背景色', () => {
  it('在特性检测外保留浅色回退，并为暗色主题使用独立配色', async () => {
    const root = await compileScopedStyle('./NoteCard.scss');
    const declarations: Array<[string, string, string, string]> = [];
    root?.walkDecls(/^--card-tag-/, decl => {
      const rule = decl.parent;
      if (rule?.type !== 'rule') return;
      const scope = rule.parent?.type === 'atrule' ? `${rule.parent.name} ${rule.parent.params}` : '';
      declarations.push([scope, rule.selector, decl.prop, decl.value]);
    });

    const card = '.note-card[data-v-test]';
    const darkCard = `.dark-theme ${card}`;
    const supports = 'supports (background-color: color-mix(in srgb, black 65%, transparent))';
    expect(declarations).toEqual([
      ['', card, '--card-tag-bg', 'var(--card-btn-hover-bg)'],
      ['', card, '--card-tag-hover-bg', 'var(--card-border)'],
      ['', card, '--card-tag-hover-color', 'var(--card-btn-hover-color)'],
      [supports, card, '--card-tag-bg', 'color-mix(in srgb, var(--card-btn-hover-bg) 65%, transparent)'],
      [supports, card, '--card-tag-hover-bg', 'color-mix(in srgb, var(--card-border) 65%, transparent)'],
      ['', darkCard, '--card-tag-bg', 'var(--card-btn-hover-bg-dark)'],
      ['', darkCard, '--card-tag-hover-bg', 'var(--card-border-dark)'],
      ['', darkCard, '--card-tag-hover-color', 'var(--card-btn-hover-color-dark)']
    ]);
  });

  it.each([
    ['./NoteCardBody.scss', '.note-tag-badge[data-v-test]', 'var(--card-tag-bg)'],
    ['./NoteCardBody.scss', '.note-tag-badge[data-v-test]:hover', 'var(--card-tag-hover-bg)'],
    ['./NoteCardTagEditor.scss', '.edit-tag-badge[data-v-test]', 'var(--card-tag-bg)']
  ])('%s 的 %s 使用共享背景色', async (file, selector, color) => {
    const root = await compileScopedStyle(file);
    const backgrounds: string[] = [];
    root?.walkDecls('background-color', decl => {
      if (decl.parent?.type === 'rule' && decl.parent.selector === selector) {
        backgrounds.push(decl.value);
      }
    });
    expect(backgrounds).toEqual([color]);
  });
});
