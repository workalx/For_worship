import { firefoxIntentUrl, userscriptUrl } from './userscriptLink';

test('userscriptUrl: адреса скрипта поруч із програмою', () => {
  expect(userscriptUrl('https://workalx.github.io/For_worship/')).toBe(
    'https://workalx.github.io/For_worship/for-worship.user.js',
  );
  expect(userscriptUrl('http://localhost:5173/')).toBe('http://localhost:5173/for-worship.user.js');
});

test('firefoxIntentUrl: intent-посилання для відкриття у Firefox', () => {
  expect(firefoxIntentUrl('https://workalx.github.io/For_worship/for-worship.user.js')).toBe(
    'intent://workalx.github.io/For_worship/for-worship.user.js#Intent;scheme=https;package=org.mozilla.firefox;end',
  );
  expect(firefoxIntentUrl('http://localhost:5173/for-worship.user.js')).toBe(
    'intent://localhost:5173/for-worship.user.js#Intent;scheme=http;package=org.mozilla.firefox;end',
  );
});
