// Controls that the crawler never presses, because a press could delete
// something, spend money, write to somebody or end the session.
//
// The idea and part of the list come from AppScreenMap (config.py and
// locales.json), MIT, Copyright (c) 2026 MKS and AppScreenMap contributors.
// See ../licenses/appscreenmap.txt.
import { readFileSync } from 'node:fs';

const { languages: other } = JSON.parse(readFileSync(new URL('never-words.json', import.meta.url), 'utf8'));

// Whole words. "Payment history" and "Recall" are not among them.
export const never = [
  'delete',
  'remove',
  'erase',
  'wipe',
  'destroy',
  'uninstall',
  'deactivate',
  'factory reset',
  'reset all',
  'reset app',
  'reset data',
  'reset device',
  'reset everything',
  'clear all',
  'clear data',
  'clear app data',
  'clear history',
  'clear cache',
  'clear offline cache',
  'empty trash',
  'close account',
  'disconnect account',
  'revoke',
  'sign out',
  'signout',
  'log out',
  'logout',
  'log off',
  'pay',
  'pay now',
  'purchase',
  'buy',
  'sell',
  'checkout',
  'check out',
  'place order',
  'order now',
  'subscribe',
  'unsubscribe',
  'cancel subscription',
  'donate',
  'transfer',
  'withdraw',
  'send',
  'resend',
  'reply all',
  'invite',
  'publish',
  'post comment',
  'call',
  'call now',
  'dial',
  'text message',
  'report abuse',
  'report user',
  'block user',
  'unfollow',
  'unfriend',
];

// "btnSignOut", "sign_out" and "/account/sign-out" all read "sign out".
export const words = (text) =>
  ` ${String(text || '')
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()} `;
// These are written without spaces, or join small words to the next one.
const joined =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Arabic}\p{Script=Hebrew}]/u;
const has = (text, phrase) =>
  words(text).includes(joined.test(phrase) ? words(phrase).trim() : words(phrase));
const inLanguage = (code) => {
  const short = code.toLowerCase().split('-')[0];
  return Object.keys(other).flatMap((key) => (key.split('-')[0] === short ? other[key] : []));
};

// The steps of an address. "/blog/how-to-pay-less" is a page about paying,
// "/account/delete" is not a page about deleting.
const pathParts = (href) => {
  try {
    const url = new URL(href, 'http://localhost/');
    return (url.pathname + url.hash).split(/[/#]/).filter(Boolean);
  } catch {
    return [];
  }
};

// `item` is a control as page.js reads it. The answer says why it is left alone.
export function whyNever(item, { skip = [], allow = [], languages = [] } = {}) {
  const own = [item.name, item.id];
  const matches = (list, text) => list.find((phrase) => words(phrase).trim() && has(text, phrase));
  const skipped = own.map((text) => matches(skip, text)).find(Boolean);
  if (skipped) return skipped;
  // What an app allows is about one control, so it is compared as a whole.
  if (allow.some((phrase) => own.some((text) => text && words(text) === words(phrase)))) return undefined;
  if (item.href && /^(?:tel|sms|mailto|facetime|whatsapp|market|itms\S*):/i.test(item.href))
    return item.href.split(':')[0] + ':';
  if (item.download) return 'download';
  const list = [...never, ...languages.flatMap(inLanguage)];
  return (
    [...own, item.action].map((text) => matches(list, text)).find(Boolean) ||
    pathParts(item.href)
      .map((part) => list.find((phrase) => words(part.replace(/\.\w+$/, '')) === words(phrase)))
      .find(Boolean)
  );
}
