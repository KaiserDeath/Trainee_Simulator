import { HubError } from './HubError.js';

const maxTrackBytes = 30000;
const languages = new Set(['en', 'es']);
const timestamp = '((?:[0-9]{2,}:)?[0-5][0-9]:[0-5][0-9]\\.[0-9]{3})';
const timing = new RegExp(`^${timestamp}[ \\t]+-->[ \\t]+${timestamp}(?:[ \\t]+[^\\n]*)?$`);

function milliseconds(value) {
  return value.split(':').reduce((total, segment) => total * 60 + Number(segment), 0) * 1000;
}

function captionError() {
  return new HubError(400, 'HUB_VALIDATION_ERROR', 'Choose valid WebVTT caption files of up to 30 KB each.');
}

function normalizeTrack(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > maxTrackBytes || source.includes('\0')) throw captionError();
  const vtt = `${source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd()}\n`;
  if (Buffer.byteLength(vtt) > maxTrackBytes) throw captionError();
  const [header, ...blocks] = vtt.split(/\n[ \t]*\n+/);
  if (!/^WEBVTT(?:[ \t][^\n]*)?$/.test(header.split('\n')[0])) throw captionError();

  let lastStart = -1;
  for (const block of blocks) {
    if (!block.trim() || /^NOTE(?:[ \t\n]|$)/.test(block)) continue;
    if (lastStart < 0 && /^(?:STYLE|REGION)[ \t]*\n/.test(block)) continue;
    const lines = block.split('\n');
    const timeLine = lines[0].includes('-->') ? 0 : 1;
    const match = timing.exec(lines[timeLine] || '');
    const payload = lines.slice(timeLine + 1).join('\n').trim();
    if (!match || !payload || payload.includes('-->')) throw captionError();
    const start = milliseconds(match[1]);
    const end = milliseconds(match[2]);
    if (!Number.isFinite(end) || start < lastStart || end <= start) throw captionError();
    lastStart = start;
  }
  if (lastStart < 0) throw captionError();
  return vtt;
}

export function normalizeMediaCaptions(value, mimeType) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw captionError();
  const entries = Object.entries(value);
  if (entries.length && !['video/mp4','video/webm'].includes(mimeType)) {
    throw new HubError(400, 'HUB_VALIDATION_ERROR', 'Caption files can only be attached to videos.');
  }
  return Object.fromEntries(entries.map(([locale, source]) => {
    if (!languages.has(locale)) throw captionError();
    return [locale, normalizeTrack(source)];
  }));
}
