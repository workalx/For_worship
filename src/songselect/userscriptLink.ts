/** Адреса скрипта для менеджера скриптів: лежить поруч із програмою. */
export function userscriptUrl(appUrl: string): string {
  return new URL('for-worship.user.js', appUrl).href;
}

/**
 * Посилання, яке Chrome на Android відкриває у Firefox
 * (програму відкривають у Chrome, а скрипт треба встановити у Firefox).
 */
export function firefoxIntentUrl(url: string): string {
  const u = new URL(url);
  const scheme = u.protocol.replace(':', '');
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${scheme};package=org.mozilla.firefox;end`;
}
