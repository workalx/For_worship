# Кнопка SongSelect на планшеті (користувацький скрипт) — план реалізації

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Кнопка «Додати в For Worship» на сторінці Chord Sheet SongSelect у Firefox для Android (Tampermonkey/Violentmonkey), що через системне «Поділитися» передає пісню в програму, встановлену з Chrome.

**Architecture:** Статичний `public/for-worship.user.js` (ES5 + Promise, без збирання) бере аркуш тим самим запитом, що й букмарклет, пакує його тим самим кодуванням (`z|r` + base64url) і ділиться текстом `for-worship:songselect=<payload>`. Програма шукає цей маркер у тому, що прийшло через `share_target` або буфер, і пропускає його наявним шляхом хешу букмарклета (`decodeSongSelectHash` → підтвердження за CCLI → `importSongSelect`).

**Tech Stack:** React 18, TypeScript, Vite 5 + vite-plugin-pwa (Workbox), Vitest + jsdom + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-02-songselect-userscript-design.md`

## Global Constraints

- Маркер у тексті: рівно `for-worship:songselect=`, за ним payload `[zr][A-Za-z0-9_-]+` (формат `hashImport.ts`).
- Запит аркуша: `/api/GetSongChordsHTML?songNumber=<n>&key=<key>&style=Standard&columns=1&enableFontCustomization=0`, `{ credentials: 'include' }`, успіх лише при `isSuccess === true` і непорожньому рядку `payload`.
- Тональність: `code.cproSongKey[data-chordname]`, інакше значення `#ChordSheetTransposeKeySelectInput`.
- Скрипт: `@match https://songselect.ccli.com/*`, `@grant none`, `@run-at document-idle`. Без `@updateURL`/`@downloadURL`: обидва менеджери оновлюють з адреси встановлення, тож файл не залежить від адреси програми (рішення виконавця плану).
- Жодних паролів чи cookie SongSelect у скрипті чи програмі; жодного запиту без дотику користувача.
- Весь текст інтерфейсу українською; тести — назви українською, як у наявних файлах.
- Нічого не ламати в розширенні Chrome і букмарклеті.

## Review Focus

1. Користувач закрив меню «Поділитися» (`AbortError`) — кнопка тихо повертається до «Додати в For Worship», без «Помилка». → тест у Task 3.
2. Відповідь SongSelect прийшла пізно й `share` кинув `NotAllowedError` — кнопка «Надіслати», другий дотик ділиться **без** повторного запиту. → тест у Task 3.
3. Користувач перейшов (SPA) з однієї пісні на іншу або зі сторінки акордів деінде — кнопка зникає/лишається одна, підготовлені дані старої пісні не надсилаються. → тест у Task 3.
4. Маркер прийшов пошкодженим (обрізаний текст) — програма показує «SongSelect: не вдалося додати пісню», а не редактор із сміттям. → тести в Task 1 і Task 2.
5. Android дописав до тексту адресу чи інший текст навколо маркера — маркер усе одно знаходиться. → тест у Task 1.

---

### Task 1: Розпізнавання маркера в поширеному вмісті

**Files:**
- Create: `src/songselect/shareImport.ts`
- Test: `src/songselect/shareImport.test.ts`
- Modify: `src/main.tsx`

**Interfaces:**
- Consumes: `Shared` з `src/library/shareTarget.ts`; `takeSongSelectHash()` з `hashImport.ts`.
- Produces:
  - `export const SONGSELECT_SHARE_PREFIX = 'for-worship:songselect='`
  - `export function findSongSelectPayload(text: string | null | undefined): string | null` — payload без префікса, або `null`.
  - `export function songSelectPayloadFromShared(shared: Shared | null): string | null` — шукає в `text` і `source` (для `kind: 'text'`) або в `url` (для `kind: 'url'`).

- [ ] **Step 1: Write the failing tests** (`shareImport.test.ts`)

```ts
test('знаходить payload у тексті з маркером', () => {
  expect(findSongSelectPayload('for-worship:songselect=zAbC-_9')).toBe('zAbC-_9');
});
test('маркер серед іншого тексту (Android дописав адресу)', () => {
  expect(findSongSelectPayload('Amazing Grace\nfor-worship:songselect=rQUJD\nhttps://songselect.ccli.com/x')).toBe('rQUJD');
});
test.each([[''], [null], ['Em C\nСвята любов'], ['for-worship:songselect='], ['for-worship:songselect=x123']])(
  'без коректного маркера %j → null', (t) => expect(findSongSelectPayload(t)).toBeNull());
test('songSelectPayloadFromShared: текст', () => {
  expect(songSelectPayloadFromShared({ kind: 'text', text: 'for-worship:songselect=zAA' })).toBe('zAA');
});
test('songSelectPayloadFromShared: посилання', () => {
  expect(songSelectPayloadFromShared({ kind: 'url', url: 'for-worship:songselect=zAA' })).toBe('zAA');
});
test('songSelectPayloadFromShared: звичайний текст пісні → null', () => {
  expect(songSelectPayloadFromShared({ kind: 'text', text: 'Em C\nСвята любов' })).toBeNull();
  expect(songSelectPayloadFromShared(null)).toBeNull();
});
```

Додатково — тест на `parseShared`: `parseShared('?text=' + encodeURIComponent('for-worship:songselect=zAA'))` разом із `songSelectPayloadFromShared` дає `'zAA'` (маркер переживає розбір параметрів share_target).

- [ ] **Step 2: Run** `npx vitest run src/songselect/shareImport.test.ts` — Expected: FAIL (модуля немає).

- [ ] **Step 3: Implement** `shareImport.ts`: регулярний вираз `/for-worship:songselect=([zr][A-Za-z0-9_-]+)/`. Примітка: `parseShared` може віднести рядок до `url`, якщо `isWebUrl` його прийме — тому перевіряємо всі поля.

- [ ] **Step 4: Wire `src/main.tsx`**: після `takeShared()` обчислити `payload = songSelectPayloadFromShared(shared)`; якщо є — `shared` для `App` стає `null`, а `songSelectHash` = `payload` (інакше як зараз, `takeSongSelectHash()`; викликати його завжди, щоб він прибрав хеш з адреси).

- [ ] **Step 5: Run** `npx vitest run src/songselect` — Expected: PASS. `npx tsc -b` — без помилок.

- [ ] **Step 6: Commit** — `feat(songselect): recognise songs shared from the userscript`

---

### Task 2: Маркер у «Вставити з буфера»

**Files:**
- Modify: `src/App.tsx` (виділити тіло ефекту хешу в функцію), `src/library/LibraryScreen.tsx` (`pasteFromClipboard`, новий prop)
- Test: `src/library/LibraryScreen.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `findSongSelectPayload` (Task 1).
- Produces: `LibraryScreen` prop `onSongSelectPayload?: (payload: string) => void`. У `App` — `handleSongSelectPayload(payload: string): Promise<void>`: те, що зараз робить ефект хешу (decode → помилка-тост / підтвердження, якщо CCLI вже є / імпорт). Ефект хешу викликає її; `LibraryScreen` отримує її як `onSongSelectPayload`.

- [ ] **Step 1: Write the failing tests**
  - `LibraryScreen.test.tsx`: «буфер із маркером SongSelect передає пісню на імпорт, а не в редактор» — `navigator.clipboard.writeText('for-worship:songselect=zAA')`, натиснути «Вставити з буфера»; `onSongSelectPayload` викликано з `'zAA'`; поля «Текст пісні» немає.
  - `App.test.tsx` (за зразком тестів букмарклета, з тим самим помічником `hashPayload`): «пісня з буфера (маркер SongSelect) імпортується й відкривається» — у буфері `SONGSELECT_SHARE_PREFIX + hashPayload('7654321', SONGSELECT_SAMPLE_HTML)`, натиснути «Вставити з буфера» → з'являється назва пісні з фікстури (як у тесті рядка 112).
  - `App.test.tsx`: «пошкоджений маркер показує помилку SongSelect» — `render(<App songSelectHash={'z!!!'} />)` → текст `SongSelect: не вдалося додати пісню`.

- [ ] **Step 2: Run** `npx vitest run src/library/LibraryScreen.test.tsx src/App.test.tsx` — Expected: нові тести FAIL.

- [ ] **Step 3: Implement**: у `pasteFromClipboard` після читання буфера — якщо `findSongSelectPayload(text)` є і передано `onSongSelectPayload`, викликати його й вийти (без зміни `mode`, без `browserHint`). У `App` — `handleSongSelectPayload` як описано; `hashHandled` лишається лише для початкового хешу.

- [ ] **Step 4: Run** `npm test` — Expected: усе PASS.

- [ ] **Step 5: Commit** — `feat(songselect): import a SongSelect song pasted from the clipboard`

---

### Task 3: Користувацький скрипт `for-worship.user.js`

**Files:**
- Create: `public/for-worship.user.js`
- Test: `src/songselect/userscript.test.ts`
- Modify: `vite.config.ts` (Workbox)

**Interfaces:**
- Consumes: формат payload з `hashImport.ts` (JSON `{ html, pageUrl, ccliNumber }`, `z` = deflate-raw, `r` = без стиснення, base64url без `=`); `SONGSELECT_SHARE_PREFIX` (значення копіюється в скрипт рядком — скрипт не імпортує модулі).
- Produces: кнопка `button#for-worship-ss-button`, плаваюча (`position:fixed; right:16px; bottom:16px; z-index:2147483647`, великий шрифт для дотику). Підписи (точно):
  - початковий — `Додати в For Worship`
  - запит — `Готую…`
  - чекає другого дотику — `Надіслати`
  - успіх — `Надіслано ✓` (через 3 с → початковий)
  - скопійовано в буфер — `Скопійовано ✓` + `alert('For Worship: пісню скопійовано. Відкрийте програму й натисніть «Вставити з буфера».')`
  - помилка — `Помилка` (через 3 с → початковий) + `alert('For Worship: не вдалося отримати акорди. Перевірте, що ви увійшли в SongSelect.')` для збою запиту; `alert('For Worship: не вдалося визначити тональність на сторінці.')` без тональності.

Поведінка:
- Заголовок `// ==UserScript==` з `@name For Worship — SongSelect`, `@namespace for-worship`, `@version 1.0.0`, `@description`, `@match`, `@grant none`, `@run-at document-idle`.
- `sync()` одразу й `setInterval(sync, 500)`: на шляху `/songs/<n>/…/viewchordsheet` кнопка є (рівно одна), деінде — прибрана. Зміна шляху скидає підготовлені дані й стан кнопки.
- Дотик у початковому стані: тональність → запит → payload (як у `bookmarklet.ts`) → `share({ title, text: 'for-worship:songselect=' + payload })`, де `title` — `.cproTitle` з отриманого HTML (через `DOMParser`), інакше `'SongSelect'`.
  - `NotAllowedError` → зберегти `{ path, key, title, text }`, стан «Надіслати»; наступний дотик ділиться ним без запиту (якщо шлях чи тональність змінилися — новий запит).
  - `AbortError` → тихо в початковий стан.
  - `navigator.share` немає → `navigator.clipboard.writeText(text)` → «Скопійовано ✓».
- Повторні дотики під час «Готую…» ігноруються.

- [ ] **Step 1: Write the failing tests** (`userscript.test.ts`, у шапці `// @vitest-environment-options {"url":"https://songselect.ccli.com/songs/1234567/test-song/viewchordsheet"}`). Помічник `load()`: читає `public/for-worship.user.js` (`fs.readFileSync`), вставляє в `document.body` `<code class="cproSongKey" data-chordname="G">`, підставляє `fetch` (`vi.stubGlobal`) з `{ json: async () => ({ isSuccess: true, payload: SONGSELECT_SAMPLE_HTML }) }`, `navigator.share`/`navigator.clipboard.writeText` (`Object.defineProperty(..., { configurable: true })`), `window.alert`, виконує код через `new Function(code)()`. `afterEach`: очистити `body`, `vi.clearAllTimers()`, повернути підставлені глобали; таймери скрипта — `vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout'] })`.

```ts
test('на сторінці акордів одна кнопка «Додати в For Worship»');          // getAllByRole('button', {name}) має довжину 1 навіть після кількох sync
test('дотик ділиться маркером з піснею у вибраній тональності', async () => {
  // fetch викликано з рядком, що містить '/api/GetSongChordsHTML?songNumber=1234567&key=G&', і { credentials: 'include' }
  // share викликано один раз; text починається з 'for-worship:songselect=z'
  // decodeSongSelectHash(text.slice(prefix.length)) → { type, version: 1, html: SONGSELECT_SAMPLE_HTML, pageUrl: location.href, ccliNumber: '1234567' }
  // кнопка «Надіслано ✓»
});
test('NotAllowedError → «Надіслати», другий дотик ділиться без нового запиту'); // fetch 1 раз, share 2 рази з тим самим text
test('AbortError → тихо повертається «Додати в For Worship»');                // alert не викликано
test('без navigator.share копіює маркер у буфер');                             // writeText(text із префіксом), «Скопійовано ✓», alert 1 раз
test('isSuccess: false → «Помилка» і підказка про вхід');                     // share не викликано
test('без тональності — підказка, запиту немає');                              // прибрати code.cproSongKey
test('перехід на іншу сторінку прибирає кнопку, повернення — повертає');      // history.pushState + advanceTimersByTime(500)
test('після переходу на іншу пісню «Надіслати» не надсилає стару пісню');      // NotAllowedError на пісні A, pushState на /songs/999/b/viewchordsheet, sync → кнопка початкова
```

- [ ] **Step 2: Run** `npx vitest run src/songselect/userscript.test.ts` — Expected: FAIL (файлу немає).

- [ ] **Step 3: Implement `public/for-worship.user.js`** — ES5 + Promise (як `bookmarklet.ts`, без `async`/стрілок/`let`), обгорнутий в IIFE; код, що залежить від SongSelect (шлях, селектори тональності й назви, адреса API), — зібраний угорі файлу в одному блоці констант.

- [ ] **Step 4: Run** `npx vitest run src/songselect/userscript.test.ts` — Expected: PASS.

- [ ] **Step 5: Workbox у `vite.config.ts`**: `globIgnores: ['**/*.user.js']` і `navigateFallbackDenylist: [/\.user\.js$/]`, щоб сервіс-воркер не підміняв файл скрипта на `index.html` і не кешував стару версію.

- [ ] **Step 6: Run** `npm run build` — Expected: успіх, `dist/for-worship.user.js` існує, рядка `for-worship.user.js` немає в `dist/sw.js`.

- [ ] **Step 7: Commit** — `feat(songselect): userscript button for SongSelect on Android tablets`

---

### Task 4: Налаштування і README

**Files:**
- Create: `src/songselect/userscriptLink.ts`, test `src/songselect/userscriptLink.test.ts`
- Modify: `src/settings/SettingsScreen.tsx` (розділ «SongSelect на планшеті»), `src/settings/SettingsScreen.test.tsx`, `README.md`

**Interfaces:**
- Consumes: `currentAppUrl()` з `bookmarklet.ts`.
- Produces:
  - `export function userscriptUrl(appUrl: string): string` — `new URL('for-worship.user.js', appUrl).href`.
  - `export function firefoxIntentUrl(url: string): string` — `intent://<host><path>#Intent;scheme=<http|https>;package=org.mozilla.firefox;end` (Chrome на Android відкриває так посилання у Firefox).

- [ ] **Step 1: Write the failing tests**
  - `userscriptUrl('https://workalx.github.io/For_worship/')` → `'https://workalx.github.io/For_worship/for-worship.user.js'`; `userscriptUrl('http://localhost:5173/')` → `'http://localhost:5173/for-worship.user.js'`.
  - `firefoxIntentUrl('https://workalx.github.io/For_worship/for-worship.user.js')` → `'intent://workalx.github.io/For_worship/for-worship.user.js#Intent;scheme=https;package=org.mozilla.firefox;end'`.
  - `SettingsScreen.test.tsx`: у розділі «SongSelect на планшеті» є посилання «Відкрити у Firefox» з `href`, що починається з `intent://` і містить `for-worship.user.js`; кнопка «Скопіювати посилання на скрипт» кладе в буфер `userscriptUrl(currentAppUrl())`; поле коду букмарклета й «Скопіювати код закладки» лишаються.

- [ ] **Step 2: Run** `npx vitest run src/songselect/userscriptLink.test.ts src/settings` — Expected: FAIL.

- [ ] **Step 3: Implement** `userscriptLink.ts` і розділ Налаштувань. Текст розділу (кроки): 1) встановіть Firefox і доповнення Tampermonkey або Violentmonkey; 2) натисніть «Відкрити у Firefox» (або скопіюйте посилання й відкрийте у Firefox) і підтвердьте встановлення скрипта; 3) увійдіть у SongSelect у Firefox; 4) на вкладці **Chord Sheet** натисніть «Додати в For Worship» → «Поділитися» → **For Worship**. Нижче, підзаголовком «iPad: закладка», — наявний текст і поле букмарклета.

- [ ] **Step 4: README**: розділ «Планшет (Android / iPad)» у `extension/README.md` і рядок про SongSelect у `README.md` — описати скрипт для Android (кроки як вище), букмарклет — для iPad.

- [ ] **Step 5: Run** `npm test` і `npm run build` — Expected: усе PASS, збірка без помилок.

- [ ] **Step 6: Commit** — `feat(settings): install the SongSelect userscript from settings`

---

## Перевірка на пристрої (після всіх задач, вручну користувачем)

Автотести не покривають: що менеджер скриптів у Firefox для Android перехоплює `.user.js` за адресою GitHub Pages; що `intent://` з встановленої програми відкриває Firefox; що меню «Поділитися» з Firefox показує For Worship і програма отримує повний текст маркера. Це перевіряється на планшеті після публікації.
