import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { marked } from 'marked';
import { PdfRenderer } from 'takumi-pdf';

const root = dirname(fileURLToPath(import.meta.url));
const output = join(root, 'dist');
const canvases = [
  ['ceramics', 'Ceramics', 'hypotheses'],
  ['gamma', 'Gamma', 'gamma'],
  ['eliseai', 'EliseAI', 'eliseai'],
  ['reflection', 'Reflection', 'reflection'],
];
const sections = [
  'Problem', 'Solution', 'Value Proposition', 'Unfair Advantage',
  'Customer Segments', 'Key Metrics', 'Channels', 'Cost Structure', 'Revenue Streams',
];

// A2 landscape at 96 CSS pixels per inch. Dimensions are explicit so every
// card can be measured before placing it on the fixed-size printable sheet.
const pageWidth = 2245;
const pageHeight = 1587;
const inset = 50;
const gap = 10;
const boardWidth = pageWidth - inset * 2;
const columnWidth = (boardWidth - gap * 4) / 5;
const halfWidth = (boardWidth - gap) / 2;
const boardHeight = 1350;

const css = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Geist, sans-serif; color: #202c34; }
  .page { width: ${pageWidth}px; height: ${pageHeight}px; padding: ${inset}px; background: #ffffff; }
  .header { height: 84px; display: flex; justify-content: space-between; align-items: flex-start; }
  .eyebrow { color: #a04d38; font-size: 12px; font-weight: 700; letter-spacing: 1.6px; text-transform: uppercase; }
  .title { font-size: 32px; line-height: 38px; font-weight: 700; color: #1d3037; }
  .header-right { text-align: right; color: #63747b; font-size: 13px; line-height: 20px; }
  .header-right strong { color: #1d3037; }
  .row { display: flex; gap: ${gap}px; }
  .column { display: flex; flex-direction: column; gap: ${gap}px; width: ${columnWidth}px; flex-shrink: 0; }
  .card { border: 1px solid #ccd5d3; border-radius: 6px; background: #fafbf9; padding: 14px 15px 12px; }
  .card-heading { display: flex; align-items: baseline; gap: 8px; border-bottom: 1px solid #dce4e1; padding-bottom: 8px; margin-bottom: 9px; }
  .number { color: #aa6149; font-size: 11px; font-weight: 700; }
  .card-title { color: #1f4246; font-size: 19px; line-height: 24px; font-weight: 700; }
  .content { color: #293a3d; font-size: 16px; line-height: 22px; overflow-wrap: anywhere; }
  .content p { margin: 0 0 7px; }
  .content ul, .content ol { margin: 0; padding-left: 17px; }
  .content li { margin: 0 0 6px; padding-left: 0; }
  .content li p { margin: 0; }
  .content strong { color: #20383b; font-weight: 700; }
  .content a { color: #286d79; text-decoration: underline; }
  .content > :last-child { margin-bottom: 0; }
  .footer { display: flex; justify-content: space-between; padding-top: 15px; color: #70807c; font-size: 11px; }
`;

function card(name, content, width, height = null) {
  const number = String(sections.indexOf(name) + 1).padStart(2, '0');
  const heightStyle = height === null ? '' : `height:${height}px;`;
  return `<div class="card" style="width:${width}px;${heightStyle}"><div class="card-heading"><span class="number">${number}</span><span class="card-title">${name}</span></div><div class="content">${content}</div></div>`;
}

const renderer = new PdfRenderer();
await mkdir(output, { recursive: true });
try {
  for (const [directory, title, filename] of canvases) {
    const notes = Object.fromEntries(await Promise.all(sections.map(async name => {
      const markdown = await readFile(join(root, 'case-studies', directory, `${name}.md`), 'utf8');
      return [name, marked.parse(markdown)];
    })));
    const heights = {};
    for (const name of sections) {
      const width = name === 'Cost Structure' || name === 'Revenue Streams' ? halfWidth : columnWidth;
      const measured = await renderer.measure(`<style>${css}</style>${card(name, notes[name], width)}`);
      heights[name] = Math.ceil(measured.height) + 4; // reserve rounding room
    }
    const minimumTop = Math.max(
      heights.Problem,
      heights.Solution + gap + heights['Key Metrics'],
      heights['Value Proposition'],
      heights['Unfair Advantage'] + gap + heights.Channels,
      heights['Customer Segments'],
    );
    const minimumBottom = Math.max(heights['Cost Structure'], heights['Revenue Streams']);
    if (minimumTop + gap + minimumBottom > boardHeight) {
      throw new Error(`${title} does not fit on the A2 canvas at the readable 16px body size (needs ${minimumTop + gap + minimumBottom}px, available ${boardHeight}px). Reduce note length or use a larger sheet; no PDF was clipped.`);
    }
    const bottomHeight = minimumBottom + Math.floor((boardHeight - gap - minimumTop - minimumBottom) * 0.2);
    const topHeight = boardHeight - gap - bottomHeight;
    const split = (a, b) => {
      const extra = topHeight - gap - heights[a] - heights[b];
      const first = heights[a] + Math.floor(extra / 2);
      return [first, topHeight - gap - first];
    };
    const [solutionHeight, metricsHeight] = split('Solution', 'Key Metrics');
    const [advantageHeight, channelsHeight] = split('Unfair Advantage', 'Channels');
    const cell = (name, width, height) => card(name, notes[name], width, height);
    const html = `<style>${css}</style><div class="page">
      <div class="header"><div><div class="eyebrow">Business model / Lean canvas</div><div class="title">${title}</div></div><div class="header-right"><strong>Strategy on one page</strong><br />Nine building blocks · A2 landscape</div></div>
      <div class="row" style="height:${topHeight}px">
        <div class="column">${cell('Problem', columnWidth, topHeight)}</div>
        <div class="column">${cell('Solution', columnWidth, solutionHeight)}${cell('Key Metrics', columnWidth, metricsHeight)}</div>
        <div class="column">${cell('Value Proposition', columnWidth, topHeight)}</div>
        <div class="column">${cell('Unfair Advantage', columnWidth, advantageHeight)}${cell('Channels', columnWidth, channelsHeight)}</div>
        <div class="column">${cell('Customer Segments', columnWidth, topHeight)}</div>
      </div>
      <div class="row" style="height:${bottomHeight}px;margin-top:${gap}px">${cell('Cost Structure', halfWidth, bottomHeight)}${cell('Revenue Streams', halfWidth, bottomHeight)}</div>
      <div class="footer"><span>LEAN CANVAS / ${title.toUpperCase()}</span><span>Source links are clickable in the digital PDF</span></div>
    </div>`;
    const pdf = await renderer.render(html, {
      viewport: { width: pageWidth, height: pageHeight },
      lang: 'en',
      tagged: false,
      metadata: { title: `${title} — Lean Canvas`, creator: 'Lean Canvas PDF export', creationDate: '2000-01-01' },
    });
    await writeFile(join(output, `${filename}.pdf`), pdf);
    console.log(`${filename}.pdf`);
  }
} finally {
  renderer.free();
}
