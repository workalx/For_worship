import { useRef, useState } from 'react';
import { checkKey } from '../ai/gemini';
import { exportAll, importAll } from '../db/backup';
import { DEFAULT_PHOTO_MODEL, loadSettings, saveSettings } from './settings';
import { SEARCH_ENGINES, type SearchEngine } from '../library/webSearch';
import './Settings.css';
import { Icon } from '../components/Icon';
import { X } from 'lucide-react';
import { bookmarkletHref, currentAppUrl } from '../songselect/bookmarklet';
import { firefoxIntentUrl, userscriptUrl } from '../songselect/userscriptLink';

function today(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const initial = loadSettings();
  const [key, setKey] = useState(initial.geminiKey);
  const [show, setShow] = useState(false);
  const [photoModel, setPhotoModel] = useState(initial.photoModel);
  const [searchEngine, setSearchEngine] = useState<SearchEngine>(initial.searchEngine);
  const [status, setStatus] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const save = () => {
    saveSettings({
      provider: 'gemini',
      geminiKey: key.trim(),
      photoModel: photoModel.trim() || DEFAULT_PHOTO_MODEL,
      searchEngine,
    });
    setStatus('Збережено');
  };

  const check = async () => {
    setChecking(true);
    setStatus(null);
    const ok = await checkKey(key.trim());
    setChecking(false);
    setStatus(ok ? 'Ключ працює ✓' : 'Ключ не підходить або немає інтернету');
  };

  const download = async () => {
    const json = await exportAll();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `for-worship-backup-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('Копію збережено в «Завантаження»');
  };

  const bookmarklet = bookmarkletHref(currentAppUrl());
  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarklet);
      setStatus('Код закладки скопійовано');
    } catch {
      setStatus('Не вдалося скопіювати — виділіть код у полі й скопіюйте вручну');
    }
  };

  const scriptUrl = userscriptUrl(currentAppUrl());
  const copyScriptUrl = async () => {
    try {
      await navigator.clipboard.writeText(scriptUrl);
      setStatus('Посилання на скрипт скопійовано');
    } catch {
      setStatus('Не вдалося скопіювати посилання на скрипт');
    }
  };

  const restore = async (file: File) => {
    try {
      const r = await importAll(await file.text());
      setStatus(`Відновлено: пісень ${r.songs}, служінь ${r.services}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Не вдалося відновити копію');
    }
  };

  return (
    <div className="settings">
      <header className="topbar">
        <div className="topbar-title">Налаштування</div>
        <button type="button" className="icon-btn" aria-label="Закрити налаштування" onClick={onClose}>
          <Icon as={X} />
        </button>
      </header>
      <div className="settings-body">
        <section className="panel">
          <h3>Розпізнавання фото (Google Gemini)</h3>
          <p className="hint">
            Безкоштовний ключ: відкрийте <b>aistudio.google.com</b>, увійдіть з Google-акаунтом, натисніть
            «Get API key» → «Create API key», скопіюйте ключ і вставте сюди. Ключ зберігається лише на цьому планшеті.
          </p>
          <div className="row">
            <input
              className="field"
              style={{ flex: 1 }}
              aria-label="Ключ Gemini"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="AIza…"
            />
            <button type="button" className="btn" onClick={() => setShow((v) => !v)}>
              {show ? 'Сховати' : 'Показати'}
            </button>
          </div>
          <details>
            <summary className="hint">Модель (для досвідчених)</summary>
            <label className="field-row">
              <span>Модель для фото</span>
              <input className="field" value={photoModel} onChange={(e) => setPhotoModel(e.target.value)} />
            </label>
          </details>
          <div className="row">
            <button type="button" className="btn primary" onClick={save}>
              Зберегти
            </button>
            <button type="button" className="btn" disabled={!key.trim() || checking} onClick={() => void check()}>
              {checking ? 'Перевіряю…' : 'Перевірити ключ'}
            </button>
          </div>
        </section>
        <section className="panel">
          <h3>Пошук в інтернеті</h3>
          <p className="hint">
            Кнопка «Шукати в інтернеті» відкриває в браузері пошук «назва chords». Скопіюйте там текст пісні з акордами
            й натисніть у програмі «Вставити з буфера».
          </p>
          <label className="field-row">
            <span>Пошукова система</span>
            <select
              className="field"
              aria-label="Пошукова система"
              value={searchEngine}
              onChange={(e) => setSearchEngine(e.target.value as SearchEngine)}
            >
              {SEARCH_ENGINES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button type="button" className="btn" onClick={save}>
              Зберегти вибір
            </button>
          </div>
        </section>
        <section className="panel">
          <h3>SongSelect на планшеті</h3>
          <p className="hint">
            <b>Android:</b> скрипт додає на SongSelect кнопку «Додати в For Worship». Один раз:
          </p>
          <ol className="hint">
            <li>Встановіть Firefox і доповнення Tampermonkey або Violentmonkey.</li>
            <li>
              Натисніть «Відкрити у Firefox» (або скопіюйте посилання й відкрийте його у Firefox) і підтвердьте
              встановлення скрипта.
            </li>
            <li>Увійдіть у SongSelect у Firefox.</li>
            <li>
              На вкладці <b>Chord Sheet</b> натисніть «Додати в For Worship» → «Поділитися» → <b>For Worship</b>.
            </li>
          </ol>
          <p className="hint">
            Якщо меню «Поділитися» не з’явилося, пісню скопійовано: відкрийте програму й натисніть «Вставити з
            буфера».
          </p>
          <div className="row">
            <a className="btn" href={firefoxIntentUrl(scriptUrl)}>
              Відкрити у Firefox
            </a>
            <button type="button" className="btn" onClick={() => void copyScriptUrl()}>
              Скопіювати посилання на скрипт
            </button>
          </div>
          <h4>iPad: закладка</h4>
          <p className="hint">
            На iPad розширення й скрипти недоступні, тому використовуйте закладку. Один раз:
            скопіюйте код нижче, додайте в браузері будь-яку сторінку в закладки, змініть назву закладки на
            <b> For Worship</b>, а адресу замініть скопійованим кодом.
          </p>
          <p className="hint">
            Далі: відкрийте пісню на songselect.ccli.com, вкладку <b>Chord Sheet</b>, оберіть тональність, наберіть в
            адресному рядку «For Worship» і торкніться закладки — пісня відкриється в програмі.
          </p>
          <textarea
            className="field"
            aria-label="Код закладки SongSelect"
            readOnly
            rows={3}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all', resize: 'vertical' }}
            value={bookmarklet}
            onFocus={(e) => e.currentTarget.select()}
          />
          <div className="row">
            <button type="button" className="btn" onClick={() => void copyBookmarklet()}>
              Скопіювати код закладки
            </button>
          </div>
        </section>
        <section className="panel">
          <h3>Резервна копія</h3>
          <p className="hint">Збережіть усі пісні й служіння в один файл, щоб не втратити їх.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => void download()}>
              Зберегти копію бази
            </button>
            <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
              Відновити з копії
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restore(f);
                e.target.value = '';
              }}
            />
          </div>
        </section>
        {status && <div className="settings-status">{status}</div>}
      </div>
    </div>
  );
}
