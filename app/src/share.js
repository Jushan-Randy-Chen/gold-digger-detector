export const BIO_MAX = 500;
const HOME = 'https://jushan-randy-chen.github.io/gold-digger-detector/';
const clip = text => text.slice(0, BIO_MAX).replace(/[\uD800-\uDBFF]$/, '');

export function encodeBio(text) {
  if (!text?.trim()) return '';
  const bytes = new TextEncoder().encode(clip(text));
  return '#bio=' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeBio(hash) {
  const payload = /^#?bio=([\w-]+)$/.exec(hash)?.[1];
  if (!payload || payload.length > BIO_MAX * 4) return null;
  try {
    const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const text = clip(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
    return text.trim() ? text : null;
  } catch { return null; }
}

// Hosts only this machine or its network can reach. A bare name like "localhost" has no dot.
const localHost = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$|^\[(::1?|f[cd].*|fe[89ab].*)\]$|^[^.[]*$|\.(local|localhost|lan|internal|home\.arpa)$/i;
export function shareUrl(hash = '', { protocol, hostname, origin, pathname } = location) {
  return (protocol === 'file:' || localHost.test(hostname) ? HOME : origin + pathname) + hash;
}

export const postUrl = (text, url) => 'https://x.com/intent/post?' + new URLSearchParams({ text, url });

let busy = false;
export async function openShare({ draw, text, hash = '' }) {
  if (busy) return;
  busy = true;
  try {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 });
    draw(canvas.getContext('2d'));
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not make the image.');
    showShare(blob, text, hash);
  } catch (error) {
    busy = false;
    throw error;
  }
}

function showShare(blob, text, hash) {
  const url = shareUrl(hash), src = URL.createObjectURL(blob);
  const file = new File([blob], 'gold-digger-detector.png', { type: 'image/png' });
  const native = { files: [file], text: text + ' ' + url };
  const dialog = document.createElement('dialog');
  dialog.className = 'share-dialog';
  dialog.setAttribute('aria-labelledby', 'share-title');
  dialog.innerHTML = `
    <form method="dialog"><h2 id="share-title">Share the evidence</h2><button aria-label="Close sharing">×</button></form>
    <img width="1600" height="900">
    <p class="share-text"></p>
    <div class="share-actions">
      <a class="share-save" download="gold-digger-detector.png" autofocus>Download PNG</a>
      <button class="share-image">Copy image</button>
      <a class="share-post" target="_blank" rel="noopener noreferrer">Post on X</a>
      <button class="share-link">Copy link</button>
      <button class="share-native">Share…</button>
    </div>
    <div class="share-status" role="status"></div>
    <p class="share-note">The X button can’t attach the image. Download or copy it first, then add it to your post.</p>
    <p class="share-note share-bio">The link includes the bio text you typed, so anyone who has it can read it. Your photo isn’t in it.</p>`;
  const $ = selector => dialog.querySelector(selector);
  const status = message => { $('.share-status').textContent = message; };
  $('img').src = $('.share-save').href = src;
  $('img').alt = 'Result card: ' + text;
  $('.share-text').textContent = text;
  $('.share-post').href = postUrl(text, url);
  $('.share-bio').hidden = !hash.startsWith('#bio=');
  $('.share-image').hidden = !(window.ClipboardItem && navigator.clipboard?.write);
  $('.share-native').hidden = !navigator.canShare?.(native);
  $('.share-image').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      status('Image copied. Paste it into your post.');
    } catch { status('Could not copy the image. Download it instead.'); }
  };
  $('.share-link').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status('Link copied.');
    } catch { status('Could not copy. Here is the link: ' + url); }
  };
  $('.share-native').onclick = async () => {
    try { await navigator.share(native); }
    catch (error) { if (error.name !== 'AbortError') status('Sharing failed. Download the image instead.'); }
  };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  };
  dialog.onclose = () => {
    busy = false;
    dialog.remove();
    setTimeout(() => URL.revokeObjectURL(src), 30000);
  };
  document.body.append(dialog);
  dialog.showModal();
}
