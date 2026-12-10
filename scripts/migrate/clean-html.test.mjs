import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertHtml, fixControlChars, htmlToText } from './clean-html.mjs';

test('REF [^n^] markers become GFM footnotes with their reference lines', () => {
  const html = `
    <p>Screens affect sleep REF [^1^]. Also mood REF [^2^]<a href="https://chat.openai.com/c/abc#fnref-2" data-footnote-ref="true"></a>.</p>
    <p><strong>References</strong></p>
    <section class="footnotes" data-footnotes="true">
      <h2 id="footnote-label" class="sr-only">Footnotes</h2>
      <p><span style="font-size: 13px">REF [^1^] : </span><a href="https://doi.org/10.1/x">Sleep paper</a> <a class="data-footnote-backref" href="https://chat.openai.com/c/abc#fnref-1" data-footnote-backref="true">↩</a></p>
      <p>REF [^2^]. Doe, J. (2020). Mood study. <a href="https://doi.org/10.1/y">Link</a></p>
    </section>`;
  const { markdown, flags } = convertHtml(html);
  assert.match(markdown, /Screens affect sleep\[\^1\]\. Also mood\[\^2\]\./);
  assert.match(markdown, /^\[\^1\]: \[Sleep paper\]\(https:\/\/doi\.org\/10\.1\/x\)$/m);
  assert.match(markdown, /^\[\^2\]: Doe, J\. \(2020\)\. Mood study\. \[Link\]\(https:\/\/doi\.org\/10\.1\/y\)$/m);
  assert.doesNotMatch(markdown, /chat\.openai|REF|References|Footnotes|↩/);
  assert.deepEqual(flags, []);
});

test('markers without a source are removed and flagged', () => {
  const { markdown, flags } = convertHtml('<p>Claim REF [^3^] here.</p>');
  assert.equal(markdown.trim(), 'Claim here.');
  assert.ok(flags.some((f) => f.includes('without a source removed: 3')));
});

test('unlabelled reference list after a References heading is matched by order', () => {
  const html = `<p>One REF [^1^] and two REF [^2^].</p><p><strong>Références</strong></p>
    <ol><li>First, A. (2019). <a href="https://doi.org/1">Paper one</a></li><li>Second, B. (2020). Paper two.</li></ol>`;
  const { markdown, fixes } = convertHtml(html);
  assert.match(markdown, /^\[\^1\]: First, A\. \(2019\)\. \[Paper one\]\(https:\/\/doi\.org\/1\)$/m);
  assert.match(markdown, /^\[\^2\]: Second, B\. \(2020\)\. Paper two\.$/m);
  assert.doesNotMatch(markdown, /Références/);
  assert.ok(fixes.some((f) => f.includes('by order')));
});

test('localized REF words (Arabic) are recognised', () => {
  const { markdown } = convertHtml('<p>نص مرجع [^1^].</p><p>المصدر [^1^]. Author (2021). <a href="https://doi.org/z">Title</a></p>');
  assert.match(markdown, /نص\[\^1\]\./);
  assert.match(markdown, /^\[\^1\]: Author \(2021\)\. \[Title\]/m);
});

test('sources that are never cited are listed under a localized heading, not hidden footnotes', () => {
  const html = '<p>Text REF [^1^].</p><p>REF [^1^]. A (2020). One.</p><p>REF [^2^]. B (2021). Two.</p>';
  const { markdown, flags } = convertHtml(html, { locale: 'fr' });
  assert.match(markdown, /## Sources\n\n- B \(2021\)\. Two\./);
  assert.doesNotMatch(markdown, /\[\^2\]/);
  assert.ok(flags.some((f) => f.includes('never cited')));
});

test('ChatGPT UI wrappers, data-* attributes and classes are stripped without losing content', () => {
  const html = `<div class="w-full text-token-text-primary" data-testid="conversation-turn-3"><div class="agent-turn" data-message-author-role="assistant">
    <div class="markdown prose"><h2 data-start="1">Title</h2><p data-start="2" class="wp-block-paragraph has-text-align-right">Body <strong data-end="9">bold</strong>.</p>
    <div class="pointer-events-none h-px w-px" aria-hidden="true"><p>Real paragraph trapped in an unclosed decorative div, long enough to keep.</p></div></div></div></div>`;
  const { markdown } = convertHtml(html);
  assert.equal(markdown.trim(), '## Title\n\nBody **bold**.\n\nReal paragraph trapped in an unclosed decorative div, long enough to keep.');
});

test('backslash-escaped HTML is unescaped before parsing', () => {
  const { markdown, fixes } = convertHtml('<p class=\\"wp-block-paragraph\\">Hello<\\/p>\\n<h2 class=\\"x\\">Next</h2>');
  assert.equal(markdown.trim(), 'Hello\n\n## Next');
  assert.ok(fixes.includes('unescaped backslash-escaped HTML'));
});

test('control characters that replaced apostrophes and dashes are repaired', () => {
  assert.equal(fixControlChars('children\u0019s and child\u0002s \u0013 ok'), "children's and child's – ok");
  assert.equal(fixControlChars('children´s'), "children's");
  assert.equal(htmlToText('L&rsquo;enfant &amp; l&#8217;écran'), 'L’enfant & l’écran');
});

test('images and links go through the resolvers; dropped images are flagged', () => {
  const html = `<figure><img src="https://cms.curosee.com/wp-content/uploads/a-1024x683.jpg" srcset="x 1x" alt="Kid" class="wp-image-1"><figcaption>Caption</figcaption></figure>
    <p><img src="https://pub.example.org/fig.jpg" alt="fig"></p><p><a href="https://cms.curosee.com/articles/cat/old/">read</a> <a href="https://chatgpt.com/c/x">chat</a></p>`;
  const { markdown, flags } = convertHtml(html, {
    resolveImage: (src) => (src.includes('cms.curosee.com') ? '/media/articles/k/a.webp' : null),
    resolveLink: (href) => (href.includes('/articles/cat/old') ? '/articles/new' : href),
  });
  assert.match(markdown, /!\[Kid\]\(\/media\/articles\/k\/a\.webp\)\n\n_Caption_/);
  assert.match(markdown, /\[read\]\(\/articles\/new\) chat/);
  assert.doesNotMatch(markdown, /pub\.example|chatgpt/);
  assert.ok(flags.some((f) => f.includes('dropped 1 image')));
});

test('a reference split across two pasted ChatGPT messages is joined into one source entry', () => {
  const html = `<p>Body text REF [^1^].</p><p><strong>Références</strong></p>
    <div data-message-author-role="assistant"><div class="markdown prose">
      <p>REF [^1^]. Robidoux, H. (2019). <strong>Screen Time</strong>. <a href="https://doi.org/10.1/a">Lien</a></p>
      <p>REF [^2^]. Sadowski, H., &amp; Eklund, L. (2021). **Children’s Rights to ‘</p>
    </div></div>
    <div data-message-author-role="assistant"><div class="markdown prose">
      <p>‘Good’ and ‘Bad’ Screen Time: Parental Narratives of How Children Do Family Online**. <a href="https://doi.org/10.1/b">Lien</a></p>
      <p>REF [^3^]. Grané, M. (2023). <strong>It depends on you</strong>. <a href="https://doi.org/10.1/c">Lien</a></p>
    </div></div>`;
  const { markdown, fixes } = convertHtml(html, { locale: 'fr' });
  assert.match(
    markdown,
    /^- Sadowski, H\., & Eklund, L\. \(2021\)\. \*\*Children’s Rights to ‘Good’ and ‘Bad’ Screen Time: Parental Narratives of How Children Do Family Online\*\*\. \[Lien\]\(https:\/\/doi\.org\/10\.1\/b\)$/m,
  );
  assert.doesNotMatch(markdown, /\\\*/);
  assert.equal(markdown.match(/Good’ and/g)?.length, 1);
  assert.match(markdown, /^## Sources$/m);
  assert.ok(fixes.some((f) => f.includes('joined 1 reference')));
});

test('a complete reference is not joined with the following block', () => {
  const html = `<p>Text REF [^1^].</p><p>REF [^1^]. Doe, J. (2020). Study. <a href="https://doi.org/1">Link</a></p><p>Next paragraph.</p>`;
  const { markdown } = convertHtml(html);
  assert.match(markdown, /^Next paragraph\.$/m);
  assert.match(markdown, /^\[\^1\]: Doe, J\. \(2020\)\. Study\. \[Link\]\(https:\/\/doi\.org\/1\)$/m);
});

test('quote/backtick-only paste residue paragraphs are dropped', () => {
  const { markdown, fixes } = convertHtml('<p>Real text « here ».</p><p>« `</p><p>“</p>');
  assert.equal(markdown.trim(), 'Real text « here ».');
  assert.ok(fixes.some((f) => f.includes('quote/backtick-only')));
});
