import test from 'node:test';
import assert from 'node:assert/strict';
import { BIO_MAX, encodeBio, decodeBio, shareUrl, postUrl } from '../src/share.js';

test('bio links round-trip emoji, newlines and punctuation', () => {
  for (const text of ['yacht', 'Fiancée 💎🥂\nline two\r\n\ttab', '👩🏽‍💻 日本語 ñ', '???>>>~~~ÿÿÿ', '<img src=x onerror=1>&#%+/=', '\uFEFFbom']) {
    const hash = encodeBio(text);
    assert.match(hash, /^#bio=[\w-]+$/);
    assert.equal(decodeBio(hash), text);
    assert.equal(decodeBio(hash.slice(1)), text);
  }
});

test('blank bios make no link', () => {
  for (const text of ['', ' \n ', undefined, null]) assert.equal(encodeBio(text), '');
});

test('long bios are capped without splitting an emoji', () => {
  assert.equal(decodeBio(encodeBio('a'.repeat(9000))), 'a'.repeat(BIO_MAX));
  assert.equal(decodeBio(encodeBio('a' + '💎'.repeat(400))), 'a' + '💎'.repeat(249));
  assert.equal(decodeBio(encodeBio('語'.repeat(BIO_MAX))), '語'.repeat(BIO_MAX));
});

test('malformed links return null and never throw', () => {
  const bad = ['', '#', '#talk', '#bio=', '#bio=a', '#bio=%%%', '#bio=a b', '#bio=____', '#bio=wyg', '#bio=ICAg',
    '#bio=YQ==', 'x#bio=YWJj', '#bio=' + 'YWJj'.repeat(2000), undefined, null, 7, {}];
  for (const hash of bad) assert.equal(decodeBio(hash), null, String(hash).slice(0, 30));
});

test('local pages share the public address and hosted pages share their own', () => {
  const home = 'https://jushan-randy-chen.github.io/gold-digger-detector/';
  for (const url of ['http://localhost:8123/', 'http://127.0.0.1:9/index.html', 'http://[::1]:80/', 'file:///tmp/index.html',
    'http://0.0.0.0:8000/', 'http://192.168.1.20:8000/', 'http://10.0.0.4/', 'http://172.20.3.1/', 'http://169.254.1.1/',
    'http://[::]:80/', 'http://[fd00::1]/', 'http://[fe80::1]/', 'http://my-laptop:8000/', 'http://my-laptop.local/']) {
    assert.equal(shareUrl('#talk', new URL(url)), home + '#talk');
  }
  assert.equal(shareUrl('', new URL('https://example.com/app/?seed=4#radar')), 'https://example.com/app/');
  for (const url of ['https://10.example.com/', 'https://172.32.0.1/', 'https://8.8.8.8/', 'https://local.dev/', 'https://[2606:4700::1]/']) {
    assert.equal(shareUrl('', new URL(url)), url);
  }
});

test('post intent keeps text and link intact', () => {
  const link = shareUrl(encodeBio('yacht & 💎'), new URL('http://localhost/'));
  const post = new URL(postUrl('88/100. A & B #1', link));
  assert.equal(post.origin + post.pathname, 'https://x.com/intent/post');
  assert.equal(post.searchParams.get('text'), '88/100. A & B #1');
  assert.equal(post.searchParams.get('url'), link);
});
