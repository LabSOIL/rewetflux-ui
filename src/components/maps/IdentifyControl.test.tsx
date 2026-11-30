import { describe, expect, it } from 'vitest';
import { identifyPopupContent } from './IdentifyControl';

describe('identifyPopupContent', () => {
  it('shows response text as text, never as markup', () => {
    const payload = '<img src=x onerror=alert(1)>';
    const node = identifyPopupContent({
      litho_de: payload,
      description_de: '<b>bold</b>',
      litho_fr: payload,
      description_fr: '<script>alert(1)</script>',
    });
    expect(node.querySelector('img')).toBeNull();
    expect(node.querySelector('script')).toBeNull();
    expect(node.querySelector('b')).toBeNull();
    expect(node.textContent).toContain(payload);
    expect(node.textContent).toContain('<script>alert(1)</script>');
  });

  it('falls back to a dash for a missing title and keeps the source link', () => {
    const node = identifyPopupContent({});
    expect(node.textContent).toContain('–');
    const link = node.querySelector('a');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
