import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyHtml, unsafeUrlReason, urlScheme } from './safety.mjs';

test('urlScheme sees schemes the way browsers do', () => {
  assert.equal(urlScheme('https://a.example'), 'https:');
  assert.equal(urlScheme('JavaScript:alert(1)'), 'javascript:');
  assert.equal(urlScheme('java\tscr\nipt:alert(1)'), 'javascript:');
  assert.equal(urlScheme(' \u0001javascript:x'), 'javascript:');
  assert.equal(urlScheme('/articles/x'), null);
  assert.equal(urlScheme('#top'), null);
  assert.equal(urlScheme('/a:b'), null);
});

test('unsafeUrlReason allows https, mailto, tel, paths and anchors only', () => {
  for (const ok of ['https://a.example/x?y=1', 'mailto:a@b.example', 'tel:+331', '/articles/x', '#top', '/media/a/b.webp']) {
    assert.equal(unsafeUrlReason(ok), null, ok);
  }
  for (const bad of ['http://a.example', 'javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', 'ftp://a.example']) {
    assert.match(String(unsafeUrlReason(bad)), /disallowed scheme/, bad);
  }
  for (const bad of ['//evil.example', '\\\\evil.example', '/\\evil.example', ' //evil.example']) {
    assert.match(String(unsafeUrlReason(bad)), /protocol-relative/, bad);
  }
  assert.match(String(unsafeUrlReason('/a\\b')), /backslash/);
});

test('classifyHtml flags script-capable markup and anything outside the allowlist', () => {
  assert.deepEqual(classifyHtml('<script>alert(1)</script>'), { level: 'dangerous', reason: 'active element' });
  assert.deepEqual(classifyHtml('<img src=x onerror=alert(1)>'), { level: 'dangerous', reason: 'event handler attribute' });
  assert.deepEqual(classifyHtml('<a href="javascript:alert(1)">'), { level: 'dangerous', reason: 'script URL' });
  assert.deepEqual(classifyHtml('<a href = " data:text/html,x">'), { level: 'dangerous', reason: 'script URL' });
  assert.deepEqual(classifyHtml('<svg><circle/></svg>'), { level: 'dangerous', reason: 'active element' });
  // ALLOWED_HTML_TAGS is empty: every other tag is disallowed.
  assert.deepEqual(classifyHtml('<sup>'), { level: 'disallowed' });
  assert.deepEqual(classifyHtml('<br>'), { level: 'disallowed' });
  assert.deepEqual(classifyHtml('<!-- comment -->'), { level: 'disallowed' });
  assert.deepEqual(classifyHtml('<div>\ntext\n</div>'), { level: 'disallowed' });
});
