// ==UserScript==
// @name         For Worship — SongSelect
// @namespace    for-worship
// Версію треба підвищувати при кожній зміні скрипта: без @updateURL Tampermonkey/Violentmonkey не оновлять його самі.
// @version      1.0.1
// @description  Кнопка «Додати в For Worship» на сторінці акордів SongSelect: ділиться піснею у вибраній тональності з програмою For Worship.
// @match        https://songselect.ccli.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * Для планшетів Android (Firefox + Tampermonkey/Violentmonkey), де Chrome-розширення не працюють.
 * Робить те саме, що букмарклет (src/songselect/bookmarklet.ts): бере аркуш акордів у вибраній тональності,
 * стискає його й передає програмі — тільки через системне меню «Поділитися» (маркер
 * `for-worship:songselect=…`, див. src/songselect/shareImport.ts), а без нього — через буфер обміну.
 * Запит іде лише після дотику до кнопки; паролі й cookies скрипт не читає й не зберігає.
 *
 * Код навмисно на ES5 + Promise: його виконує браузер планшета як є, без збирання.
 */
(function () {
  'use strict';

  // ---- Усе, що залежить від SongSelect (змінюйте тут, якщо сайт оновиться) ----
  var SONG_PATH_RE = /^\/songs\/(\d+)(?:\/|$)/;
  var CHORD_SHEET_RE = /\/viewchordsheet\/?$/i;
  var KEY_SELECTOR = 'code.cproSongKey[data-chordname]';
  var KEY_INPUT_ID = 'ChordSheetTransposeKeySelectInput';
  var TITLE_SELECTOR = '.cproTitle';
  function apiUrl(songNumber, key) {
    return '/api/GetSongChordsHTML?songNumber=' + encodeURIComponent(songNumber) +
      '&key=' + encodeURIComponent(key) + '&style=Standard&columns=1&enableFontCustomization=0';
  }
  // ---------------------------------------------------------------------------

  var SHARE_PREFIX = 'for-worship:songselect=';
  var BUTTON_ID = 'for-worship-ss-button';
  var LABEL_IDLE = 'Додати в For Worship';
  var LABEL_BUSY = 'Готую…';
  var LABEL_READY = 'Надіслати';
  var LABEL_SENT = 'Надіслано ✓';
  var LABEL_COPIED = 'Скопійовано ✓';
  var LABEL_ERROR = 'Помилка';
  var MSG_COPIED = 'For Worship: пісню скопійовано. Відкрийте програму й натисніть «Вставити з буфера».';
  var MSG_FETCH = 'For Worship: не вдалося отримати акорди. Перевірте, що ви увійшли в SongSelect.';
  var MSG_NO_KEY = 'For Worship: не вдалося визначити тональність на сторінці.';
  var RESET_MS = 3000;

  var button = null;
  var state = 'idle'; // idle | busy | ready | done
  var prepared = null; // { path, key, title, text } після NotAllowedError
  var lastPath = null;
  var generation = 0; // зміна шляху робить застарілими відповіді на попередні запити
  var resetTimer = null;

  /** Номер пісні, якщо це сторінка акордів, інакше null. */
  function chordSheetSong(path) {
    var m = SONG_PATH_RE.exec(path);
    return m && CHORD_SHEET_RE.test(path) ? m[1] : null;
  }

  function currentKey() {
    var el = document.querySelector(KEY_SELECTOR);
    var key = el && el.getAttribute('data-chordname');
    if (!key) {
      var inp = document.getElementById(KEY_INPUT_ID);
      key = inp && inp.value;
    }
    return key || null;
  }

  function titleOf(html) {
    try {
      var el = new DOMParser().parseFromString(html, 'text/html').querySelector(TITLE_SELECTOR);
      var t = el && el.textContent.replace(/\s+/g, ' ').trim();
      return t || 'SongSelect';
    } catch (e) {
      return 'SongSelect';
    }
  }

  function b64(u) {
    var s = '';
    for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function pack(text) {
    var bytes = new TextEncoder().encode(text);
    if (typeof CompressionStream === 'undefined') return Promise.resolve('r' + b64(bytes));
    return new Response(new Response(bytes).body.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
      .then(function (b) { return 'z' + b64(new Uint8Array(b)); });
  }

  function setState(next, label) {
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = null;
    }
    state = next;
    if (button) button.textContent = label;
  }

  function reset() {
    generation++;
    prepared = null;
    setState('idle', LABEL_IDLE);
  }

  /** Показує підсумок і через 3 с повертає кнопку в початковий стан. */
  function finish(label) {
    prepared = null;
    setState('done', label);
    resetTimer = setTimeout(function () {
      resetTimer = null;
      setState('idle', LABEL_IDLE);
    }, RESET_MS);
  }

  function fail(message) {
    finish(LABEL_ERROR);
    if (message) alert(message);
  }

  function copy(item) {
    var clip = navigator.clipboard;
    if (!clip || typeof clip.writeText !== 'function') {
      fail(null);
      return;
    }
    var gen = generation;
    setState('busy', LABEL_BUSY);
    clip.writeText(item.text).then(function () {
      if (gen !== generation) return;
      finish(LABEL_COPIED);
      alert(MSG_COPIED);
    }, function () {
      if (gen === generation) fail(null);
    });
  }

  function share(item) {
    if (typeof navigator.share !== 'function') {
      copy(item);
      return;
    }
    var gen = generation;
    setState('busy', LABEL_BUSY);
    var result;
    try {
      result = Promise.resolve(navigator.share({ title: item.title, text: item.text }));
    } catch (e) {
      result = Promise.reject(e);
    }
    result.then(function () {
      if (gen === generation) finish(LABEL_SENT);
    }, function (err) {
      if (gen !== generation) return;
      var name = err && err.name;
      if (name === 'NotAllowedError') {
        // Браузер вимагає свіжого дотику: дані готові, наступний дотик ділиться одразу.
        prepared = item;
        setState('ready', LABEL_READY);
      } else if (name === 'AbortError') {
        reset();
      } else {
        copy(item);
      }
    });
  }

  function onClick() {
    if (state === 'busy') return;
    var path = location.pathname;
    var pageUrl = location.href;
    var song = chordSheetSong(path);
    if (!song) return;
    var key = currentKey();
    if (state === 'ready' && prepared && prepared.path === path && prepared.key === key) {
      share(prepared);
      return;
    }
    prepared = null;
    if (!key) {
      fail(MSG_NO_KEY);
      return;
    }
    var gen = generation;
    setState('busy', LABEL_BUSY);
    fetch(apiUrl(song, key), { credentials: 'include' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || d.isSuccess !== true || typeof d.payload !== 'string' || !d.payload) throw new Error('empty');
        var title = titleOf(d.payload);
        return pack(JSON.stringify({ html: d.payload, pageUrl: pageUrl, ccliNumber: song }))
          .then(function (p) { return { path: path, key: key, title: title, text: SHARE_PREFIX + p }; });
      })
      .then(function (item) {
        if (gen !== generation) return;
        if (location.pathname !== path) {
          reset(); // сторінка змінилась до того, як відповідь прийшла
          return;
        }
        share(item);
      }, function () {
        if (gen === generation) fail(MSG_FETCH);
      });
  }

  function createButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = BUTTON_ID;
    b.textContent = LABEL_IDLE;
    b.style.cssText = [
      'position:fixed', 'right:16px', 'bottom:16px', 'z-index:2147483647',
      'min-height:56px', 'padding:14px 22px', 'border:none', 'border-radius:28px',
      'background:#1f6feb', 'color:#fff', 'font:600 20px/1.2 system-ui,sans-serif',
      'box-shadow:0 4px 14px rgba(0,0,0,.35)', 'cursor:pointer', 'touch-action:manipulation'
    ].join(';');
    b.addEventListener('click', onClick);
    return b;
  }

  /** Кнопка є (рівно одна) лише на сторінці акордів; зміна шляху скидає підготовлені дані. */
  function sync() {
    var path = location.pathname;
    if (path !== lastPath) {
      lastPath = path;
      reset();
    }
    if (chordSheetSong(path)) {
      if (!button) button = createButton();
      if (button.parentNode !== document.body) document.body.appendChild(button);
    } else if (button && button.parentNode) {
      button.parentNode.removeChild(button);
    }
  }

  sync();
  setInterval(sync, 500);
})();
