// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { compareFormatting, docxToHtml, htmlToText, sanitizeHtml, wordFormats } from './formatText';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
async function makeDocx(body) {
  const zip = new JSZip();
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`);
  zip.file('word/styles.xml', `<?xml version="1.0"?><w:styles ${W}><w:style w:type="paragraph" w:styleId="Head"><w:rPr><w:b/></w:rPr><w:pPr><w:jc w:val="center"/></w:pPr></w:style></w:styles>`);
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('docxToHtml', () => {
  it('keeps bold, underline, italic, colour and alignment', async () => {
    const html = await docxToHtml(await makeDocx(
      '<w:p><w:pPr><w:pStyle w:val="Head"/></w:pPr><w:r><w:t>TITLE</w:t></w:r></w:p>' +
      '<w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:rPr><w:b/><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">The appellant </w:t></w:r><w:r><w:rPr><w:i/><w:color w:val="FF0000"/></w:rPr><w:t>said</w:t></w:r></w:p>'));
    const words = wordFormats(html);
    expect(htmlToText(html)).toBe('TITLE\nThe appellant said');
    expect(words[0].fmt).toMatchObject({ bold: true, align: 'center' });
    expect(words[1].fmt).toMatchObject({ bold: true, underline: true, align: 'justify' });
    expect(words[3].fmt).toMatchObject({ italic: true, color: '#ff0000', bold: false });
  });
});

describe('compareFormatting', () => {
  const ref = wordFormats('<p><b>Hello</b> <i>big</i> world</p>');
  it('is clean when the formatting matches (however the editor wrote it)', () => {
    const typed = wordFormats('<div><span style="font-weight: bold;">Hello</span> <em>big</em> world</div>');
    expect(compareFormatting(ref, typed).total).toBe(0);
  });
  it('counts each word whose formatting differs, by kind', () => {
    const typed = wordFormats('<p>Hello <i>big</i> <u>world</u></p>');
    const r = compareFormatting(ref, typed);
    expect([...r.refMistakes.keys()]).toEqual([0, 2]);
    expect(r.byAttr).toEqual({ bold: 1, underline: 1 });
  });
  it('a missing word does not shift the formatting of the rest', () => {
    const typed = wordFormats('<p><b>Hello</b> world</p>');
    expect(compareFormatting(ref, typed).total).toBe(0);
  });
  it('judges alignment once per paragraph, not per word', () => {
    const two = wordFormats('<p style="text-align:center">One two</p><p>Three four</p>');
    const typed = wordFormats('<p>One two</p><p>Three four</p>');
    expect(compareFormatting(two, typed).byAttr).toEqual({ align: 1 });
  });
  it('checks alignment', () => {
    const typed = wordFormats('<div style="text-align:center"><b>Hello</b> <i>big</i> world</div>');
    expect(compareFormatting(ref, typed).byAttr).toEqual({ align: 1 });
  });
});

describe('sanitizeHtml', () => {
  it('drops scripts and handlers', () => {
    expect(sanitizeHtml('<p onclick="x()">a<script>1</script><img src=x onerror=y><b>b</b></p>')).toBe('<p>a<b>b</b></p>');
  });
});
