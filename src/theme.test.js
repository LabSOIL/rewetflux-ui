import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FONT, FONT_SIZE, RADIUS, RAIL_WIDTH, TEXT_PAIRS, applyTheme, cssVariables, theme } from './theme';

const channel = value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const lookup = path => path.split('.').reduce((node, key) => node[key], theme);

describe('theme', () => {
  it.each(TEXT_PAIRS)('$text on $background reaches 4.5:1', ({ text, background, large }) => {
    const ratio = contrast(lookup(text), lookup(background));
    expect(ratio).toBeGreaterThanOrEqual(large ? 3 : 4.5);
  });

  it('draws the soil column lighter at the surface and darker at depth, both 3:1 against the rail', () => {
    expect(luminance(theme.soilDepth)).toBeLessThan(luminance(theme.soilSurface));
    expect(contrast(theme.soilSurface, theme.rail)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.soilDepth, theme.rail)).toBeGreaterThanOrEqual(3);
  });

  it('sets the depth section apart from the buttons and the empty rail, with text and dots readable on it', () => {
    expect(contrast(theme.depthSection, theme.button)).toBeGreaterThanOrEqual(1.15);
    expect(contrast(theme.depthSection, theme.rail)).toBeGreaterThanOrEqual(1.15);
    expect(contrast(theme.text, theme.depthSection)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.muted, theme.depthSection)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.accentText, theme.depthSection)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.textStrong, theme.depthSection)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.accent, theme.depthSection)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.soilSurface, theme.depthSection)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.soilDepth, theme.depthSection)).toBeGreaterThanOrEqual(3);
  });

  it('holds the depth dots and the selected dot to 3:1 against the rail', () => {
    expect(contrast(theme.text, theme.rail)).toBeGreaterThanOrEqual(3);
    expect(contrast(theme.accent, theme.rail)).toBeGreaterThanOrEqual(3);
  });

  it('exposes the flat colours as custom properties', () => {
    expect(cssVariables()['--accent-text']).toBe(theme.accentText);
    expect(cssVariables()['--panel']).toBe(theme.panel);
    expect(cssVariables()['--soil-surface']).toBe(theme.soilSurface);
  });

  it('sets the rail width and the typeface as custom properties', () => {
    const root = document.createElement('div');
    applyTheme(root);
    expect(root.style.getPropertyValue('--rail-width')).toBe(`${RAIL_WIDTH}px`);
    expect(root.style.getPropertyValue('--font')).toBe(FONT);
    expect(root.style.getPropertyValue('--radius')).toBe(`${RADIUS.panel}px`);
    expect(root.style.getPropertyValue('--font-size')).toBe(`${FONT_SIZE.body}px`);
  });

  it('exposes the shadows and the landing shades as custom properties', () => {
    expect(cssVariables()['--shadow-panel']).toBe(theme.shadowPanel);
    expect(cssVariables()['--veil']).toBe(theme.veil);
  });
});

const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

describe('sources', () => {
  // The model files under src/data are content, not styling.
  const sources = walk('src').filter(
    path => /\.(jsx?|tsx?|css)$/.test(path)
      && !/\.test\./.test(path)
      && path !== join('src', 'theme.js')
      && !path.startsWith(join('src', 'data')),
  );

  it.each(sources)('%s holds no colour literal', path => {
    const text = readFileSync(path, 'utf8');
    expect(text.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([]);
  });

  // A corner is a theme radius, a circle (50%) or a pill (999px, or em on text); a rule giving each
  // corner its own radius holds to the same, corner by corner, quoted or not.
  it.each(sources)('%s sets no corner radius of its own', path => {
    const text = readFileSync(path, 'utf8');
    const literals = [
      ...text.matchAll(/border-radius:\s*([^;"]+)/g),
      ...text.matchAll(/borderRadius:\s*([^,}\n]+)/g),
    ]
      .flatMap(m => m[1].trim().replace(/^(['"])(.*)\1$/, '$2').split(/\s+(?![^(]*\))/))
      .filter(value => !/^(var\(--radius(-small|-large)?\)|RADIUS\.\w+|50%|999px|0|[\d.]+em)$/.test(value));
    expect(literals).toEqual([]);
  });

  // A type size is a theme size, or relative (rem, em, %, clamp) on the landing page and MUI titles.
  it.each(sources)('%s sets no type size in px of its own', path => {
    const text = readFileSync(path, 'utf8');
    const literals = [
      ...text.matchAll(/font-size:\s*([^;"]+)/g),
      ...text.matchAll(/fontSize:\s*([^,}\n]+)/g),
      ...text.matchAll(/\.font = `([^`]+)`/g),
    ].map(m => m[1].trim()).filter(value => /\d\s*(px)?['`]?$|\d+px/.test(value) && !/^var\(--font-size/.test(value));
    expect(literals).toEqual([]);
  });

  it.each(sources)('%s names no typeface', path => {
    const text = readFileSync(path, 'utf8');
    expect(text.match(/Barlow|Arial|Helvetica|Roboto|system-ui|sans-serif|monospace/g) ?? []).toEqual([]);
  });
});

describe('index.html', () => {
  const html = readFileSync('index.html', 'utf8');

  it('draws the loading page in the theme page colour, the spinner in the accent', () => {
    const colours = new Set(html.match(/#[0-9a-fA-F]{6}\b/g));
    expect(colours).toEqual(new Set([theme.page, theme.accent]));
  });
});
