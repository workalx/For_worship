import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SettingsScreen } from './SettingsScreen';
import { loadSettings } from './settings';
import { currentAppUrl } from '../songselect/bookmarklet';
import { userscriptUrl } from '../songselect/userscriptLink';

beforeEach(() => localStorage.clear());

test('зберігає ключ Gemini', async () => {
  render(<SettingsScreen onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('Ключ Gemini'), 'AIza-test');
  await userEvent.click(screen.getByRole('button', { name: 'Зберегти' }));
  expect(loadSettings().geminiKey).toBe('AIza-test');
  expect(screen.getByText('Збережено')).toBeInTheDocument();
});

test('ключ прихований, доки не натиснути «Показати»', async () => {
  render(<SettingsScreen onClose={() => {}} />);
  const input = screen.getByLabelText('Ключ Gemini');
  expect(input).toHaveAttribute('type', 'password');
  await userEvent.click(screen.getByRole('button', { name: 'Показати' }));
  expect(input).toHaveAttribute('type', 'text');
});

test('SongSelect на планшеті: посилання «Відкрити у Firefox» веде на intent зі скриптом', () => {
  render(<SettingsScreen onClose={() => {}} />);
  const link = screen.getByRole('link', { name: 'Відкрити у Firefox' });
  expect(link.getAttribute('href')).toMatch(/^intent:\/\//);
  expect(link.getAttribute('href')).toContain('for-worship.user.js');
  expect(link).not.toHaveAttribute('target');
});

test('«Скопіювати посилання на скрипт» кладе адресу скрипта в буфер', async () => {
  const user = userEvent.setup();
  render(<SettingsScreen onClose={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Скопіювати посилання на скрипт' }));
  expect(await navigator.clipboard.readText()).toBe(userscriptUrl(currentAppUrl()));
});

test('закладка для iPad лишається в налаштуваннях', () => {
  render(<SettingsScreen onClose={() => {}} />);
  expect(screen.getByLabelText('Код закладки SongSelect')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Скопіювати код закладки' })).toBeInTheDocument();
});
