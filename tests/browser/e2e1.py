"""Импорт, метаданные, список, воспроизведение, эквалайзер, избранное, плейлисты."""
import json, sys, os, time
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/'
FX = '/tmp/fx'
errors = []
def check(name, cond, extra=''):
    print(('OK  ' if cond else 'FAIL'), name, extra)
    if not cond: errors.append(name)

with sync_playwright() as p:
    try:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    except Exception as e:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    logs = []
    page.on('console', lambda m: logs.append((m.type, m.text)) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    page.goto(BASE)
    page.wait_for_selector('.empty')
    check('пустая библиотека показывает приглашение', 'Библиотека пуста' in page.inner_text('#view'))
    page.screenshot(path='/tmp/s0-empty.png')

    # импорт папки
    page.set_input_files('#in-folder', FX + '/Test Album')
    page.wait_for_function('App.lib.tracks.size >= 2', timeout=20000)
    # импорт отдельных файлов, включая не-аудио
    page.set_input_files('#in-files', [FX + '/single/lossless16.flac', FX + '/single/04 - Wav Tone.wav', FX + '/single/aac.m4a', FX + '/single/readme.txt'])
    page.wait_for_function('App.lib.tracks.size >= 5', timeout=20000)
    time.sleep(0.4)
    tr = page.evaluate('Array.from(App.lib.tracks.values()).map(t=>({title:t.title,artist:t.artist,album:t.album,codec:t.codec,bd:t.bitDepth,sr:t.sampleRate,dur:Math.round(t.duration),rgT:t.rgTrack,rgA:t.rgAlbum,cover:!!t.coverKey,folder:t.folder,lossless:t.lossless,no:t.trackNo,year:t.year}))')
    for t in tr: print('   ', t)
    by = {t['title']: t for t in tr}
    check('5 треков добавлено (txt пропущен)', len(tr) == 5, str(len(tr)))
    hi = by.get('Hi-Res Tone', {})
    check('FLAC 24/96: формат', hi.get('codec') == 'FLAC' and hi.get('bd') == 24 and hi.get('sr') == 96000, str(hi))
    check('теги FLAC: артист/альбом/номер/год', hi.get('artist') == 'Test Artist' and hi.get('album') == 'Test Album' and hi.get('no') == 1 and hi.get('year') == 2024)
    check('ReplayGain из FLAC', hi.get('rgT') == -6.5 and hi.get('rgA') == -5.0, f"{hi.get('rgT')} {hi.get('rgA')}")
    check('обложка из FLAC', hi.get('cover'))
    check('длительность ~8 с', abs(hi.get('dur', 0) - 8) <= 1, str(hi.get('dur')))
    check('папка запомнена', hi.get('folder', '').endswith('Test Album'), hi.get('folder'))
    mp3 = by.get('MP3 Tone', {})
    check('MP3: формат и обложка', mp3.get('codec') == 'MP3' and mp3.get('cover') and mp3.get('album') == 'Test Album', str(mp3))
    wav = by.get('Wav Tone', {})
    check('WAV: название из имени файла', wav.get('codec') == 'WAV' and wav.get('no') == 4, str(wav))
    aac = by.get('AAC Tone', {})
    check('M4A: AAC и теги', aac.get('codec') in ('AAC',) and aac.get('artist') == 'Другой Артист', str(aac))
    l16 = by.get('Lossless 16', {})
    check('FLAC 16/44.1', l16.get('bd') == 16 and l16.get('sr') == 44100)

    # повторный импорт — дубли
    page.set_input_files('#in-files', [FX + '/single/lossless16.flac'])
    time.sleep(1.2)
    check('дубль не добавляется', page.evaluate('App.lib.tracks.size') == 5)

    # списки
    page.wait_for_selector('.row')
    check('вкладка «Треки»: 5 строк', page.locator('.row').count() == 5)
    page.screenshot(path='/tmp/s1-tracks.png')
    page.click('.seg button[data-s=albums]')
    check('альбомы: 3 (Test Album, Второй альбом, Без альбома)', page.locator('.alb').count() == 3, str(page.locator('.alb').count()))
    page.screenshot(path='/tmp/s2-albums.png')
    page.click('.seg button[data-s=artists]')
    check('исполнители: 3', page.locator('.row2').count() == 3, str(page.locator('.row2').count()))
    page.click('.seg button[data-s=folders]')
    check('папки: Test Album и «Выбранные файлы»', page.locator('.row2').count() == 2, page.inner_text('#list'))
    page.click('.seg button[data-s=tracks]')
    page.fill('#q', 'mp3')
    check('поиск по названию', page.locator('.row').count() == 1)
    page.fill('#q', '')
    check('поиск сброшен', page.locator('.row').count() == 5)

    # воспроизведение
    page.locator('.row', has_text='Hi-Res Tone').click()
    page.wait_for_function('App.engine.playing && App.engine.curEl().currentTime > 0.6', timeout=15000)
    check('идёт воспроизведение FLAC 24/96', True)
    st = page.evaluate('({ctx:App.engine.ctx&&App.engine.ctx.state, sr:App.engine.ctx&&App.engine.ctx.sampleRate, rg:App.engine.nodes.per[App.engine.cur].rg.gain.value, q:App.engine.queue.length, qi:App.engine.qi})')
    print('   ', st)
    check('AudioContext запущен', st['ctx'] == 'running')
    check('ReplayGain применён (−6,5 дБ ≈ 0,473)', abs(st['rg'] - 0.4732) < 0.01, str(st['rg']))
    check('очередь = весь список', st['q'] == 5)
    check('мини-плеер показан', page.locator('#mini.on').count() == 1 and 'Hi-Res Tone' in page.inner_text('#mini'))
    ms = page.evaluate("navigator.mediaSession.metadata ? {t:navigator.mediaSession.metadata.title,a:navigator.mediaSession.metadata.artist,art:navigator.mediaSession.metadata.artwork.length} : null")
    check('Media Session: название, артист, обложка', ms and ms['t'] == 'Hi-Res Tone' and ms['a'] == 'Test Artist' and ms['art'] == 1, str(ms))
    page.screenshot(path='/tmp/s3-mini.png')

    # полный плеер
    page.click('.m-main')
    page.wait_for_selector('#player.open')
    time.sleep(0.5)
    check('полный плеер: формат Hi-Res', 'FLAC · 24 бит / 96 кГц' in page.inner_text('#player') and 'Hi-Res' in page.inner_text('#player'))
    page.screenshot(path='/tmp/s4-player.png')
    page.click('#player [data-act=toggle]')
    page.wait_for_function('!App.engine.playing')
    check('пауза', True)
    page.click('#player [data-act=toggle]')
    page.wait_for_function('App.engine.playing')
    check('продолжение', True)
    # перемотка
    page.evaluate("(()=>{const s=document.querySelector('#seek'); s.value=500; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true}));})()")
    time.sleep(0.4)
    ct = page.evaluate('App.engine.curEl().currentTime')
    check('перемотка на середину', 3 < ct < 6, str(ct))
    # следующий
    page.click('#player [data-act=next]')
    time.sleep(0.8)
    cur = page.evaluate('App.engine.current().title')
    check('следующий трек', cur != 'Hi-Res Tone', cur)
    page.click('#player [data-act=prev]')
    time.sleep(0.8)
    check('предыдущий трек', page.evaluate('App.engine.current().title') != cur)
    # избранное
    t = page.evaluate('App.engine.current().id')
    page.click('#player [data-act=fav-cur]')
    time.sleep(0.4)
    check('избранное из плеера', page.evaluate(f'App.lib.tracks.get("{t}").fav') is True)
    # shuffle / repeat
    page.click('#player [data-act=shuffle]'); time.sleep(0.2)
    check('перемешивание включено, текущий первым', page.evaluate('App.engine.shuffle && App.engine.qi===0'))
    page.click('#player [data-act=shuffle]'); time.sleep(0.2)
    check('перемешивание выключено', page.evaluate('!App.engine.shuffle'))
    page.click('#player [data-act=repeat]'); page.click('#player [data-act=repeat]'); time.sleep(0.2)
    check('повтор: один', page.evaluate('App.engine.repeat') == 'one')
    page.click('#player [data-act=repeat]'); time.sleep(0.2)
    check('повтор: выкл', page.evaluate('App.engine.repeat') == 'off')
    # очередь
    page.click('#player [data-act=queue]')
    page.wait_for_selector('.sheet.tall')
    check('очередь: 5 строк', page.locator('.qrow').count() == 5)
    page.screenshot(path='/tmp/s5-queue.png')
    page.mouse.click(195, 30)
    time.sleep(0.4)
    # таймер сна
    page.click('#player [data-act=sleep]')
    page.wait_for_selector('.sheet')
    page.click('.sheet .item >> text=15 мин')
    time.sleep(0.4)
    check('таймер сна установлен', page.evaluate('!!App.engine.sleep && App.engine.sleepLeft() > 14*60000'))
    page.click('#player [data-act=sleep]'); page.wait_for_selector('.sheet')
    page.click('.sheet .item >> text=Выключить таймер'); time.sleep(0.3)
    check('таймер сна выключен', page.evaluate('!App.engine.sleep'))
    # закрыть плеер
    page.click('#player [data-act=p-close]')
    time.sleep(0.5)
    check('плеер свёрнут', page.locator('#player.open').count() == 0)

    # эквалайзер
    page.click('.tab[data-t=eq]')
    page.wait_for_selector('.eq-track')
    time.sleep(0.3)
    page.screenshot(path='/tmp/s6-eq.png')
    page.click('.chip >> text=Рок')
    time.sleep(0.4)
    g = page.evaluate('App.engine.filters.map(f=>Math.round(f.gain.value*10)/10)')
    check('пресет «Рок» применён к фильтрам', g == [5, 4, 3, 1, -1, -1, 1, 3, 4, 5], str(g))
    pre = page.evaluate('Math.round(20*Math.log10(App.engine.nodes.pre.gain.value)*10)/10')
    check('автозапас: −5 дБ при подъёме +5', abs(pre + 5) < 0.2, str(pre))
    tp = page.evaluate('App.engine.filters.map(f=>f.type).join(",")')
    check('типы фильтров: lowshelf…highshelf', tp.startswith('lowshelf,peaking') and tp.endswith('peaking,highshelf'), tp)
    # перетаскивание полосы
    box = page.locator('.eq-track').nth(5).bounding_box()
    cx = box['x'] + box['width'] / 2
    page.mouse.move(cx, box['y'] + box['height'] * 0.5); page.mouse.down(); page.mouse.move(cx, box['y'] + box['height'] * 0.25, steps=5); page.mouse.up()
    time.sleep(0.4)
    b5 = page.evaluate('Prefs=App.prefs.get("eq").bands[5]')
    check('ползунок 1 кГц поднят на ≈ +6 дБ', 5 <= b5 <= 7, str(b5))
    check('метка пресета стала «свой»', page.locator('.chip.on').count() == 0)
    # сохранить свой пресет
    page.click('[data-act=eq-save]'); page.wait_for_selector('#dlg-in')
    page.fill('#dlg-in', 'Мой тест'); page.click('.dlg .btn.pri'); time.sleep(0.5)
    check('свой пресет сохранён и выбран', page.locator('.chip.cust.on').count() == 1)
    page.click('.chip >> text=Плоский'); time.sleep(0.4)
    check('сброс на «Плоский»', page.evaluate('App.engine.filters.every(f=>Math.abs(f.gain.value)<0.05)'))
    page.click('.chip.cust'); time.sleep(0.4)
    check('свой пресет применяется обратно', abs(page.evaluate('App.engine.filters[5].gain.value') - b5) < 0.1)
    # выключение
    page.evaluate("document.querySelector('#eq-on').click()"); time.sleep(0.4)
    check('выкл. эквалайзера обнуляет полосы', page.evaluate('App.engine.filters.every(f=>Math.abs(f.gain.value)<0.05)'))
    page.evaluate("document.querySelector('#eq-on').click()"); time.sleep(0.3)

    # избранное, плейлисты
    page.click('.tab[data-t=fav]'); time.sleep(0.3)
    check('вкладка «Избранное»: 1 трек', page.locator('.row').count() == 1)
    page.click('.tab[data-t=pl]'); time.sleep(0.3)
    page.click('[data-act=pl-new]'); page.wait_for_selector('#dlg-in')
    page.fill('#dlg-in', 'Вечер'); page.click('.dlg .btn.pri'); time.sleep(0.5)
    check('плейлист создан', 'Вечер' in page.inner_text('#view'))
    page.click('.tab[data-t=music]'); time.sleep(0.3)
    page.locator('.row').first.locator('.more').click()
    page.wait_for_selector('.sheet'); page.click('.sheet .item >> text=Добавить в плейлист')
    page.wait_for_selector('.sheet .item >> text=Вечер'); page.click('.sheet .item >> text=Вечер'); time.sleep(0.5)
    page.locator('.row').nth(1).locator('.more').click()
    page.wait_for_selector('.sheet'); page.click('.sheet .item >> text=Добавить в плейлист')
    page.wait_for_selector('.sheet .item >> text=Вечер'); page.click('.sheet .item >> text=Вечер'); time.sleep(0.5)
    check('в плейлисте 2 трека', page.evaluate('Array.from(App.lib.playlists.values())[0].ids.length') == 2)
    page.click('.tab[data-t=pl]'); time.sleep(0.2)
    page.click('.row2 >> text=Вечер'); time.sleep(0.4)
    check('страница плейлиста: 2 трека', page.locator('.row').count() == 2)
    page.screenshot(path='/tmp/s7-playlist.png')
    page.locator('.row').first.locator('.more').click(); page.wait_for_selector('.sheet')
    check('меню в плейлисте: «Убрать из плейлиста»', page.locator('.sheet .item >> text=Убрать из плейлиста').count() == 1)
    page.mouse.click(195, 30); time.sleep(0.3)
    page.click('[data-act=back]'); time.sleep(0.3)

    # состояние сохраняется
    page.evaluate('App.engine.saveState()'); time.sleep(0.5)
    page.reload(); page.wait_for_selector('.tab')
    time.sleep(1.2)
    n = page.evaluate('App.lib.tracks.size')
    check('после перезагрузки библиотека на месте', n == 5, str(n))
    check('очередь и мини-плеер восстановлены (без автозапуска)', page.locator('#mini.on').count() == 1 and not page.evaluate('App.engine.playing'))
    check('настройки эквалайзера сохранились', abs(page.evaluate('App.prefs.get("eq").bands[5]') - b5) < 0.1)

    # настройки
    page.click('.tab[data-t=more]'); time.sleep(0.8)
    page.screenshot(path='/tmp/s8-more.png', full_page=False)
    txt = page.inner_text('#view').lower()
    check('«Ещё»: версия и разделы', '1.2.0' in txt and 'работа без интернета' in txt and 'резервная копия' in txt)
    # резервная копия
    bk = page.evaluate('JSON.stringify(App.lib.exportBackup())')
    bkj = json.loads(bk)
    check('копия: избранное и плейлист по ключам', len(bkj['favorites']) == 1 and len(bkj['playlists']) == 1 and len(bkj['playlists'][0]['keys']) == 2, bk[:200])
    open('/tmp/backup.json', 'w').write(bk)

    print('\nКонсоль (ошибки/предупреждения):')
    for l in logs: print('   ', l)
    realerr = [l for l in logs if l[0] in ('error', 'pageerror') and 'Failed to load resource' not in l[1]]
    check('нет ошибок JS в консоли', not realerr, str(realerr))
    b.close()

print('\nПровалено:', len(errors), errors)
sys.exit(1 if errors else 0)
