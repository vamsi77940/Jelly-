import { describe, expect, it } from 'vitest';
import { sanitizeNoteHtml } from '@/lib/sanitizeNoteHtml';

describe('sanitizeNoteHtml', () => {
  it('keeps formatting while stripping scripts, unsafe tags, event handlers, and dangerous links', () => {
    const safe = sanitizeNoteHtml(
      '<p onclick="run()"><strong>Keep</strong><script>alert(1)</script><img src=x onerror="run()"><a href="javascript:run()" onclick="run()">bad</a><a href="https://example.com">good</a></p>'
    );

    expect(safe).toContain('<strong>Keep</strong>');
    expect(safe).toContain('>good</a>');
    expect(safe).not.toContain('<script');
    expect(safe).not.toContain('<img');
    expect(safe).not.toContain('onclick');
    expect(safe).not.toContain('onerror');
    expect(safe).not.toContain('javascript:');
  });
});

