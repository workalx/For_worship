import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

test('показує 4 вкладки', () => {
  render(<App />);
  for (const name of ['Пісні', 'Служіння', 'Тюнер', 'Метроном']) {
    expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
  }
});

test('перемикає вкладку', async () => {
  render(<App />);
  const tuner = screen.getByRole('button', { name: /Тюнер/ });
  expect(tuner).not.toHaveAttribute('aria-current');
  await userEvent.click(tuner);
  expect(tuner).toHaveAttribute('aria-current', 'page');
});

test('вкладка «Служіння» показує список служінь', async () => {
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: /Служіння/ }));
  expect(await screen.findByRole('button', { name: 'Нове служіння' })).toBeInTheDocument();
});

test('вкладка «Пісні» відкривається першою і показує бібліотеку', async () => {
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Нова пісня' })).toBeInTheDocument();
});

test('вкладка «Тюнер» показує тюнер', async () => {
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: /Тюнер/ }));
  expect(screen.getByRole('button', { name: 'Увімкнути мікрофон' })).toBeInTheDocument();
});

test('метроном бере темп з останньої відкритої пісні', async () => {
  const { db, saveSong } = await import('./db/db');
  await db.songs.clear();
  await saveSong({ title: 'Ти гідний', body: '[E]Гідний', originalKey: 'E', bpm: 80 });
  render(<App />);
  await userEvent.click(await screen.findByText('Ти гідний'));
  await screen.findByText('Гідний');
  await userEvent.click(screen.getByRole('button', { name: /Метроном/ }));
  await userEvent.click(screen.getByRole('button', { name: /З пісні: Ти гідний · 80/ }));
  expect(screen.getByTestId('bpm')).toHaveTextContent('80');
});

test('після переходу на іншу вкладку служіння продовжується з тієї ж пісні', async () => {
  const { db, saveSong, saveService } = await import('./db/db');
  const { fireEvent } = await import('@testing-library/react');
  await db.songs.clear();
  await db.services.clear();
  const a = await saveSong({ title: 'Перша', body: '[C]а', originalKey: 'C' });
  const b = await saveSong({ title: 'Друга', body: '[G]б', originalKey: 'G' });
  await saveService({ title: 'Неділя', date: '2999-01-01', items: [{ songId: a.id }, { songId: b.id }] });
  render(<App />);
  await userEvent.click(screen.getByRole('button', { name: /Служіння/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Почати' }));
  await screen.findByText(/пісня 1 з 2/);
  const area = screen.getByTestId('swipe-area');
  fireEvent.pointerDown(area, { clientX: 400, clientY: 300 });
  fireEvent.pointerUp(area, { clientX: 200, clientY: 300 });
  await screen.findByText(/пісня 2 з 2/);
  await userEvent.click(screen.getByRole('button', { name: /Тюнер/ }));
  await userEvent.click(screen.getByRole('button', { name: /Служіння/ }));
  expect(await screen.findByText(/пісня 2 з 2/)).toBeInTheDocument();
});

test('при старті просить браузер зберігати базу постійно', async () => {
  const persist = vi.fn(async () => true);
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { persisted: async () => false, persist } });
  render(<App />);
  await vi.waitFor(() => expect(persist).toHaveBeenCalled());
  Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
});

test('імпортована пісня відкривається один раз: повернення на «Пісні» показує список', async () => {
  const { db } = await import('./db/db');
  const { SONGSELECT_SAMPLE_HTML } = await import('./songselect/fixtures');
  await db.songs.clear();
  render(<App />);
  window.dispatchEvent(
    new MessageEvent('message', {
      origin: window.location.origin,
      data: {
        type: 'for-worship/songselect-import',
        version: 1,
        html: SONGSELECT_SAMPLE_HTML,
        pageUrl: 'https://songselect.ccli.com/songs/1234567/test',
        ccliNumber: '1234567',
      },
    }),
  );
  expect(await screen.findByRole('button', { name: 'До списку пісень' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Тюнер/ }));
  await userEvent.click(screen.getByRole('button', { name: /Пісні/ }));
  expect(await screen.findByLabelText('Пошук пісні')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'До списку пісень' })).not.toBeInTheDocument();
});

const hashPayload = (ccliNumber: string, html: string) =>
  'r' +
  btoa(
    String.fromCharCode(
      ...new TextEncoder().encode(
        JSON.stringify({ html, pageUrl: `https://songselect.ccli.com/songs/${ccliNumber}/test/viewchordsheet`, ccliNumber }),
      ),
    ),
  );

test('пісня з букмарклета (хеш адреси) імпортується й відкривається', async () => {
  const { db } = await import('./db/db');
  const { SONGSELECT_SAMPLE_HTML } = await import('./songselect/fixtures');
  await db.songs.clear();
  render(<App songSelectHash={hashPayload('7654321', SONGSELECT_SAMPLE_HTML)} />);
  expect(await screen.findByRole('button', { name: 'До списку пісень' })).toBeInTheDocument();
  expect(await db.songs.filter((s) => s.ccliNumber === '7654321').count()).toBe(1);
});

// Маркер несе base64url (без «+», «/», «=»), а помічник дає звичайний base64.
const toUrlSafe = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

test('пісня з буфера (маркер SongSelect) імпортується й відкривається', async () => {
  const { db } = await import('./db/db');
  const { SONGSELECT_SAMPLE_HTML } = await import('./songselect/fixtures');
  const { SONGSELECT_SHARE_PREFIX } = await import('./songselect/shareImport');
  await db.songs.clear();
  const user = userEvent.setup();
  render(<App />);
  await screen.findByLabelText('Пошук пісні');
  await navigator.clipboard.writeText(SONGSELECT_SHARE_PREFIX + toUrlSafe(hashPayload('7654321', SONGSELECT_SAMPLE_HTML)));
  await user.click(screen.getByRole('button', { name: 'Вставити з буфера' }));
  expect(await screen.findByRole('button', { name: 'До списку пісень' })).toBeInTheDocument();
  expect(await db.songs.filter((s) => s.ccliNumber === '7654321').count()).toBe(1);
});

test('пошкоджений маркер показує помилку SongSelect', async () => {
  render(<App songSelectHash={'z!!!'} />);
  expect(await screen.findByText('SongSelect: не вдалося додати пісню')).toBeInTheDocument();
});

test('букмарклет не замінює наявну пісню без підтвердження', async () => {
  const { db, saveSong } = await import('./db/db');
  const { SONGSELECT_SAMPLE_HTML } = await import('./songselect/fixtures');
  const { parseSongSelectHtml } = await import('./songselect/parseSongSelectHtml');
  await db.songs.clear();
  const page = 'https://songselect.ccli.com/songs/7654321/test/viewchordsheet';
  const existing = await saveSong({ ...parseSongSelectHtml(SONGSELECT_SAMPLE_HTML, page, '7654321'), title: 'Моя назва' });
  render(<App songSelectHash={hashPayload('7654321', SONGSELECT_SAMPLE_HTML)} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));
  expect((await db.songs.get(existing.id))?.title).toBe('Моя назва');

  await db.songs.clear();
  const again = await saveSong({ ...parseSongSelectHtml(SONGSELECT_SAMPLE_HTML, page, '7654321'), title: 'Моя назва' });
  render(<App songSelectHash={hashPayload('7654321', SONGSELECT_SAMPLE_HTML)} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Оновити' }));
  await vi.waitFor(async () => expect((await db.songs.get(again.id))?.title).not.toBe('Моя назва'));
});
