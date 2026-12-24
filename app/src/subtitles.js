// Reads .srt and .vtt files into plain text lines. Bad cues are skipped, not fatal.
export const MAX_BYTES = 1e6;
const MAX_CUES = 3000, MAX_TEXT = 300;

export function decodeSubtitles(buffer) {
  const bytes = new Uint8Array(buffer), [a,b] = bytes;
  if (a === 0xFF && b === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
  if (a === 0xFE && b === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const stamp = '(?:(\\d{1,3}):)?(\\d{1,2}):(\\d{2})[.,](\\d{1,3})';
const timing = new RegExp(`^\\s*${stamp}\\s*-->\\s*${stamp}(?:\\s|$)`);
function seconds(h = 0, m, s, ms) {
  return m > 59 || s > 59 ? NaN : h*3600+m*60+Number(s)+Number(ms.padEnd(3,'0'))/1000;
}

const entities = {amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"',lrm:'',rlm:''};
const plain = text => text.replace(/<\/?[a-z][^<>]*>|<[\d:.]+>|\{\\[^}]*\}/gi,'')
  .replace(/&(amp|lt|gt|nbsp|quot|lrm|rlm);/g,(_,name) => entities[name])
  .replace(/[\p{Cc}\s]+/gu,' ').trim();

/** Returns [{at, end, lines}] in time order, in seconds. */
export function parseSubtitles(text) {
  if (text.length > MAX_BYTES) return [];
  const cues = [];
  let cue = null;
  const rows = text.split(/\r\n?|\n/);
  rows.forEach((row,i) => {
    if (row.includes('-->')) {
      const found = timing.exec(row);
      const at = found ? seconds(...found.slice(1,5)) : NaN, end = found ? seconds(...found.slice(5,9)) : NaN;
      cue = end > at ? {at,end,lines:[]} : null;
      if (cue) cues.push(cue);
    } else if (!row.trim()) cue = null;
    // Some files leave out the blank line, so the next cue's number sits under this text.
    else if (cue && !(/^\s*\d+\s*$/.test(row) && rows[i+1]?.includes('-->'))) {
      const line = Array.from(plain(row)).slice(0,MAX_TEXT).join('');
      if (line && cue.lines.length < 6) cue.lines.push(line);
    }
  });
  return cues.filter(({lines}) => lines.length).sort((a,b) => a.at-b.at).slice(0,MAX_CUES);
}
