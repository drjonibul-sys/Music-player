// node tests/logic.test.js — проверка чистых функций и согласованности версий/списка файлов
const fs = require('fs'), path = require('path'), assert = require('assert');
const U = require('../docs/util.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', n, name); };
const docs = path.join(__dirname, '..', 'docs');

ok('cmpVersion: 1.10.0 новее 1.9.0', () => { assert.equal(U.cmpVersion('1.10.0', '1.9.0'), 1); assert.equal(U.cmpVersion('1.0.0', '1.0.0'), 0); assert.equal(U.cmpVersion('1.0', '1.0.1'), -1); });
ok('fmtTime', () => { assert.equal(U.fmtTime(0), '0:00'); assert.equal(U.fmtTime(65), '1:05'); assert.equal(U.fmtTime(3725), '1:02:05'); assert.equal(U.fmtTime(NaN), '0:00'); });
ok('fmtBytes', () => { assert.equal(U.fmtBytes(500), '500 Б'); assert.equal(U.fmtBytes(1572864), '1,5 МБ'); assert.equal(U.fmtBytes(2147483648), '2,00 ГБ'); });
ok('parseFilename', () => {
  assert.deepEqual(U.parseFilename('01 - Queen - Bohemian Rhapsody.flac'), { track: 1, artist: 'Queen', title: 'Bohemian Rhapsody' });
  assert.deepEqual(U.parseFilename('03. Просто название.mp3'), { track: 3, artist: '', title: 'Просто название' });
  assert.deepEqual(U.parseFilename('Artist - Title.m4a'), { track: 0, artist: 'Artist', title: 'Title' });
  assert.equal(U.parseFilename('track_name.wav').title, 'track name');
});
ok('folderOf', () => { assert.equal(U.folderOf('Альбом/CD1/01.flac'), 'Альбом/CD1'); assert.equal(U.folderOf('01.flac'), ''); assert.equal(U.folderOf(''), ''); });
ok('форматы файлов', () => { assert.ok(U.isAudioName('a.FLAC')); assert.ok(U.isAudioName('a.m4a')); assert.ok(!U.isAudioName('a.jpg')); assert.equal(U.mimeFor('x.flac'), 'audio/flac'); assert.ok(U.isCoverName('Cover.JPG')); assert.ok(!U.isCoverName('photo.jpg')); });
ok('rgRatio: только понижение', () => { assert.equal(U.rgRatio(null), 1); assert.equal(U.rgRatio(3), 1); assert.ok(Math.abs(U.rgRatio(-6) - 0.501) < 0.001); });
ok('eqPreDb: автозапас', () => {
  const eq = { on: true, pre: 0, auto: true, bands: [6, 0, -3, 0, 0, 0, 0, 0, 0, 0] };
  assert.equal(U.eqPreDb(eq), -6);
  assert.equal(U.eqPreDb({ ...eq, auto: false }), 0);
  assert.equal(U.eqPreDb({ ...eq, on: false }), 0);
  assert.equal(U.eqPreDb({ on: true, pre: 2, auto: true, bands: [-3, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), 2);
});
ok('shuffled: первый на месте, состав тот же', () => {
  const a = ['a', 'b', 'c', 'd', 'e', 'f']; const s = U.shuffled(a, 'd');
  assert.equal(s[0], 'd'); assert.deepEqual(s.slice().sort(), a.slice().sort()); assert.equal(a.length, 6);
});
ok('formatLabel / isHiRes', () => {
  assert.equal(U.formatLabel({ codec: 'FLAC', lossless: true, bitDepth: 24, sampleRate: 96000 }), 'FLAC · 24 бит / 96 кГц');
  assert.equal(U.formatLabel({ codec: 'FLAC', lossless: true, bitDepth: 16, sampleRate: 44100 }), 'FLAC · 16 бит / 44,1 кГц');
  assert.equal(U.formatLabel({ codec: 'MP3', bitrate: 320000 }), 'MP3 · 320 кбит/с');
  assert.ok(U.isHiRes({ lossless: true, bitDepth: 24, sampleRate: 48000 })); assert.ok(!U.isHiRes({ lossless: true, bitDepth: 16, sampleRate: 44100 })); assert.ok(!U.isHiRes({ lossless: false, bitDepth: 24 }));
});
ok('albumKey', () => { assert.equal(U.albumKey({ album: '' }), ''); assert.equal(U.albumKey({ artist: 'A', album: 'B' }), U.albumKey({ albumArtist: 'a', album: 'b' })); });

// согласованность версии в трёх местах
ok('cleanTag: «?????», кракозябры cp1251, реклама сайта', () => {
  assert.equal(U.cleanTag('? ??????? ?? ????? [muznova.co'), '');
  assert.equal(U.cleanTag('????????'), '');
  assert.equal(U.cleanTag('muznova.com'), '');
  assert.equal(U.cleanTag('Why?'), 'Why?');
  assert.equal(U.cleanTag('\u00cd\u00e5\u00f1\u00ec\u00e5\u00ff\u00ed\u00e0'), 'Несмеяна');
  assert.equal(U.cleanTag('Café'), 'Café');
  assert.equal(U.cleanTag(['Pop', 'Rock']), 'Pop, Rock');
  assert.equal(U.cleanTag([{ text: 'коммент' }]), 'коммент');
  assert.equal(U.cleanTag('Песня - site.ru'), 'Песня');
});
ok('parseFilename: имя с сайтом в конце', () => {
  assert.deepEqual(U.parseFilename('Несмеяна_-_С_Драйвом_По_Жизни_-_muznova.com.mp3'), { track: 0, artist: 'Несмеяна', title: 'С Драйвом По Жизни' });
});
ok('версия одна в util.js, sw.js, version.json', () => {
  const sw = fs.readFileSync(path.join(docs, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
  const vj = JSON.parse(fs.readFileSync(path.join(docs, 'version.json'), 'utf8')).version;
  assert.equal(sw, U.APP_VERSION); assert.equal(vj, U.APP_VERSION);
});
// список файлов для офлайна
ok('shell.js: все файлы существуют, все <script> и css перечислены', () => {
  const src = fs.readFileSync(path.join(docs, 'shell.js'), 'utf8');
  const list = new Function(src + '; return SHELL_FILES;')();
  list.forEach(f => { if (f !== './') assert.ok(fs.existsSync(path.join(docs, f)), 'нет файла ' + f); });
  const html = fs.readFileSync(path.join(docs, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(x => !/^https?:/.test(x));
  refs.forEach(r => assert.ok(list.includes(r), 'в shell.js нет ' + r));
  const man = JSON.parse(fs.readFileSync(path.join(docs, 'manifest.webmanifest'), 'utf8'));
  man.icons.forEach(i => assert.ok(list.includes(i.src), 'иконка не в shell.js: ' + i.src));
});
console.log('Все проверки пройдены:', n);
