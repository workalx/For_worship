// @vitest-environment-options {"url":"https://songselect.ccli.com/songs/1234567/test-song/viewchordsheet"}
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { decodeSongSelectHash } from './hashImport';
import { SONGSELECT_SAMPLE_HTML } from './fixtures';
import { SONGSELECT_SHARE_PREFIX } from './shareImport';

const PAGE = 'https://songselect.ccli.com/songs/1234567/test-song/viewchordsheet';
const CODE = readFileSync(resolve(__dirname, '../../public/for-worship.user.js'), 'utf-8');

const ADD = 'Додати в For Worship';
const LOGIN_HINT = 'For Worship: не вдалося отримати акорди. Перевірте, що ви увійшли в SongSelect.';
const KEY_HINT = 'For Worship: не вдалося визначити тональність на сторінці.';
const COPY_HINT = 'For Worship: пісню скопійовано. Відкрийте програму й натисніть «Вставити з буфера».';

function domError(name: string) {
  return new DOMException('test', name);
}

type ShareMock = ReturnType<typeof vi.fn<(data: { title?: string; text?: string }) => Promise<void>>>;

/** Запускає userscript на «сторінці акордів» з підставними fetch/share/clipboard/alert. */
function load(opts: { response?: unknown; share?: ShareMock | null; key?: boolean } = {}) {
  history.replaceState(null, '', PAGE);
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout'] });
  if (opts.key !== false) document.body.innerHTML = '<code class="cproSongKey" data-chordname="G">G</code>';
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    json: async () => opts.response ?? { isSuccess: true, payload: SONGSELECT_SAMPLE_HTML },
  }));
  vi.stubGlobal('fetch', fetchMock);
  const share: ShareMock = opts.share === undefined ? vi.fn(async () => {}) : (opts.share ?? vi.fn());
  if (opts.share !== null) Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  const writeText = vi.fn(async (_text: string) => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const alertMock = vi.fn();
  vi.stubGlobal('alert', alertMock);
  new Function(CODE)();
  return { fetchMock, share, writeText, alertMock };
}

function button() {
  return document.getElementById('for-worship-ss-button') as HTMLButtonElement | null;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (navigator as unknown as Record<string, unknown>).share;
  delete (navigator as unknown as Record<string, unknown>).clipboard;
  history.replaceState(null, '', PAGE);
});

test('на сторінці акордів одна кнопка «Додати в For Worship»', () => {
  load();
  vi.advanceTimersByTime(2000);
  expect(screen.getAllByRole('button', { name: ADD })).toHaveLength(1);
});

test('дотик ділиться маркером з піснею у вибраній тональності', async () => {
  const { fetchMock, share, alertMock } = load();
  button()!.click();
  await vi.waitFor(() => expect(share).toHaveBeenCalled());
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('/api/GetSongChordsHTML?songNumber=1234567&key=G&'),
    { credentials: 'include' },
  );
  expect(share).toHaveBeenCalledOnce();
  const data = share.mock.calls[0][0];
  expect(data.title).toBe('Тестова пісня');
  expect(data.text!.startsWith(SONGSELECT_SHARE_PREFIX + 'z')).toBe(true);
  expect(await decodeSongSelectHash(data.text!.slice(SONGSELECT_SHARE_PREFIX.length))).toEqual({
    type: 'for-worship/songselect-import',
    version: 1,
    html: SONGSELECT_SAMPLE_HTML,
    pageUrl: location.href,
    ccliNumber: '1234567',
  });
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслано ✓'));
  expect(alertMock).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(button()!.textContent).toBe(ADD);
});

test('NotAllowedError → «Надіслати», другий дотик ділиться без нового запиту', async () => {
  const share: ShareMock = vi.fn(async () => {});
  share.mockRejectedValueOnce(domError('NotAllowedError'));
  const { fetchMock } = load({ share });
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслати'));
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслано ✓'));
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(share).toHaveBeenCalledTimes(2);
  expect(share.mock.calls[1][0]).toEqual(share.mock.calls[0][0]);
});

test('AbortError → тихо повертається «Додати в For Worship»', async () => {
  const share: ShareMock = vi.fn(async () => {
    throw domError('AbortError');
  });
  const { alertMock } = load({ share });
  button()!.click();
  await vi.waitFor(() => expect(share).toHaveBeenCalled());
  await vi.waitFor(() => expect(button()!.textContent).toBe(ADD));
  expect(alertMock).not.toHaveBeenCalled();
});

test('без navigator.share копіює маркер у буфер', async () => {
  const { writeText, alertMock } = load({ share: null });
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Скопійовано ✓'));
  expect(writeText).toHaveBeenCalledOnce();
  expect(writeText.mock.calls[0][0].startsWith(SONGSELECT_SHARE_PREFIX)).toBe(true);
  expect(alertMock).toHaveBeenCalledOnce();
  expect(alertMock).toHaveBeenCalledWith(COPY_HINT);
});

test('isSuccess: false → «Помилка» і підказка про вхід', async () => {
  const { share, alertMock } = load({ response: { isSuccess: false, payload: null } });
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Помилка'));
  expect(alertMock).toHaveBeenCalledOnce();
  expect(alertMock).toHaveBeenCalledWith(LOGIN_HINT);
  expect(share).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3000);
  expect(button()!.textContent).toBe(ADD);
});

test('без тональності — підказка, запиту немає', () => {
  const { fetchMock, share, alertMock } = load({ key: false });
  button()!.click();
  expect(alertMock).toHaveBeenCalledOnce();
  expect(alertMock).toHaveBeenCalledWith(KEY_HINT);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(share).not.toHaveBeenCalled();
  expect(button()!.textContent).toBe('Помилка');
});

test('повторні дотики під час «Готую…» ігноруються', async () => {
  const { fetchMock, share } = load();
  button()!.click();
  expect(button()!.textContent).toBe('Готую…');
  button()!.click();
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслано ✓'));
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(share).toHaveBeenCalledOnce();
});

test('перехід на іншу сторінку прибирає кнопку, повернення — повертає', () => {
  load();
  history.pushState(null, '', '/songs/1234567/test-song');
  vi.advanceTimersByTime(500);
  expect(button()).toBeNull();
  history.pushState(null, '', '/search/results');
  vi.advanceTimersByTime(500);
  expect(button()).toBeNull();
  history.pushState(null, '', '/songs/1234567/test-song/viewchordsheet');
  vi.advanceTimersByTime(500);
  expect(screen.getAllByRole('button', { name: ADD })).toHaveLength(1);
});

test('після переходу на іншу пісню «Надіслати» не надсилає стару пісню', async () => {
  const share: ShareMock = vi.fn(async () => {});
  share.mockRejectedValueOnce(domError('NotAllowedError'));
  const { fetchMock } = load({ share });
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслати'));
  history.pushState(null, '', '/songs/999/b/viewchordsheet');
  vi.advanceTimersByTime(500);
  expect(button()!.textContent).toBe(ADD);
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Надіслано ✓'));
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[1][0]).toContain('songNumber=999&');
  const text = share.mock.calls[1][0].text!;
  expect(text).not.toBe(share.mock.calls[0][0].text);
  expect((await decodeSongSelectHash(text.slice(SONGSELECT_SHARE_PREFIX.length)))?.ccliNumber).toBe('999');
});

test('помилка поділитися (не NotAllowed/Abort) → копіює в буфер', async () => {
  const share: ShareMock = vi.fn(async () => {
    throw domError('DataError');
  });
  const { writeText } = load({ share });
  button()!.click();
  await vi.waitFor(() => expect(button()!.textContent).toBe('Скопійовано ✓'));
  expect(share).toHaveBeenCalledOnce();
  expect(writeText).toHaveBeenCalledOnce();
  expect(writeText.mock.calls[0][0].startsWith(SONGSELECT_SHARE_PREFIX)).toBe(true);
});

test('перехід на іншу пісню до відповіді запиту (без тика синхронізації) → нічого не надсилається', async () => {
  const { fetchMock, share, alertMock } = load();
  button()!.click();
  history.pushState(null, '', '/songs/999/b/viewchordsheet');
  // fetch і стиснення — мікрозадачі й макрозадачі; таймери синхронізації (фейкові) не рухаємо
  for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(share).not.toHaveBeenCalled();
  expect(alertMock).not.toHaveBeenCalled();
  expect(button()!.textContent).toBe(ADD);
});
