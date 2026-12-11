"""Переходы между треками (без пауз, плавный переход), таймер «в конце трека», повтор, удаление,
восстановление копии, офлайн-перезапуск, обновление версии, вёрстка (тёмная тема, поля ввода)."""
import json, sys, time, shutil, os, subprocess
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8766/'
FX = '/tmp/fx'
errors = []
shutil.rmtree('/tmp/site', ignore_errors=True)
shutil.copytree('/home/claude/music-player/docs', '/tmp/site')
srv = subprocess.Popen(['python3', '-m', 'http.server', '8766', '--directory', '/tmp/site'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
def check(name, cond, extra=''):
    print(('OK  ' if cond else 'FAIL'), name, extra)
    if not cond: errors.append(name)


def play_sorted(page, index):
    """Запускает отсортированный список с позиции index и ждёт, пока именно этот трек заиграет."""
    exp = page.evaluate("(()=>{const ids=App.lib.sortedIds('title'); window.__ids=ids; return ids[%d]})()" % index)
    page.evaluate("App.engine.playList(window.__ids, %d)" % index)
    page.wait_for_function("App.engine.curEl()._id==='%s' && App.engine.playing && App.engine.curEl().currentTime>0.25" % exp, timeout=8000)
    return exp

with sync_playwright() as p:
    try:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    except Exception:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, service_workers='allow')
    page = ctx.new_page()
    logs = []
    page.on('console', lambda m: logs.append((m.type, m.text)) if m.type == 'error' else None)
    page.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    page.goto(BASE); page.wait_for_selector('.empty')
    page.set_input_files('#in-folder', FX + '/Test Album')
    page.set_input_files('#in-files', [FX + '/single/lossless16.flac', FX + '/single/04 - Wav Tone.wav', FX + '/single/aac.m4a'])
    page.wait_for_function('App.lib.tracks.size >= 5', timeout=25000)

    # ---------- офлайн-готовность ----------
    page.wait_for_function("App.offline && App.offline.state==='ready'", timeout=15000)
    check('SW: оболочка полностью в кэше', True, str(page.evaluate('App.offline')))
    check('метка «Офлайн: готово»', 'Офлайн: готово' in page.inner_text('#view'))

    # ---------- без пауз между треками ----------
    page.locator('.row', has_text='Hi-Res Tone').click()
    page.wait_for_function('App.engine.playing && App.engine.curEl().currentTime>0.3')
    page.wait_for_function('App.engine.els[1-App.engine.cur]._id!==null', timeout=5000)
    check('следующий трек подготовлен заранее', True)
    first = page.evaluate('App.engine.current().title')
    page.evaluate('App.engine.seek(7.0)')
    t0 = time.time()
    page.wait_for_function(f"App.engine.current().title!=={json.dumps(first)}", timeout=5000)
    nxt = page.evaluate('({t:App.engine.current().title, pl:App.engine.playing, ct:App.engine.curEl().currentTime, paused:App.engine.curEl().paused})')
    print('   переход:', nxt, 'через', round(time.time() - t0, 2), 'c')
    check('переход к следующему треку сам', nxt['t'] != first and nxt['pl'] and not nxt['paused'])
    time.sleep(0.6)
    check('следующий трек реально играет', page.evaluate('App.engine.curEl().currentTime') > 0.3)
    check('старый элемент остановлен', page.evaluate('App.engine.els[1-App.engine.cur].paused'))

    # ---------- плавный переход 2 с ----------
    page.evaluate("App.prefs.set('crossfade', 2)")
    page.evaluate('App.engine.seek(5.2)')
    page.wait_for_function('App.engine.transitioning', timeout=5000)
    time.sleep(0.9)
    g = page.evaluate('({cur:App.engine.nodes.per[App.engine.cur].fade.gain.value, old:App.engine.nodes.per[1-App.engine.cur].fade.gain.value, oldPaused:App.engine.els[1-App.engine.cur].paused, newPlaying:!App.engine.els[App.engine.cur].paused})')
    print('   плавный переход (середина):', g)
    check('наложение: оба играют, громкость новой растёт, старой падает', g['newPlaying'] and not g['oldPaused'] and 0.1 < g['cur'] < 0.95 and 0.05 < g['old'] < 0.95)
    page.wait_for_function('!App.engine.transitioning', timeout=5000)
    check('после перехода старый элемент остановлен', page.evaluate('App.engine.els[1-App.engine.cur].paused'))
    page.evaluate("App.prefs.set('crossfade', 0)")

    # ---------- конец очереди ----------
    exp = page.evaluate("(()=>{const ids=App.lib.sortedIds('title'); window.__last=ids.slice(-1); return ids[ids.length-1]})()")
    page.evaluate("App.engine.playList(window.__last,0)")
    page.wait_for_function("App.engine.curEl()._id==='%s' && App.engine.playing && App.engine.curEl().currentTime>0.25" % exp, timeout=8000)
    page.evaluate('App.engine.seek(7.4)')
    page.wait_for_function('!App.engine.playing', timeout=6000)
    check('в конце очереди воспроизведение останавливается', True)
    page.evaluate("App.engine.play()")
    page.wait_for_function('App.engine.playing && App.engine.curEl().currentTime>0.2', timeout=5000)
    check('после остановки можно снова играть', True)

    # ---------- повтор «один» ----------
    page.evaluate("App.engine.repeat='one'")
    page.evaluate('App.engine.seek(7.3)')
    time.sleep(1.6)
    check('повтор одного трека: тот же трек играет снова', page.evaluate('App.engine.playing && App.engine.qi===0 && App.engine.curEl().currentTime<6'))
    page.evaluate("App.engine.repeat='off'")

    # ---------- таймер «в конце трека» ----------
    play_sorted(page, 0)
    page.evaluate("App.engine.setSleep('track')")
    page.evaluate('App.engine.seek(7.0)')
    page.wait_for_function('!App.engine.playing', timeout=6000)
    time.sleep(0.8)
    sl = page.evaluate('({pl:App.engine.playing, sleep:App.engine.sleep, qi:App.engine.qi})')
    check('таймер «в конце трека» остановил музыку', not sl['pl'] and sl['sleep'] is None, str(sl))

    # ---------- удаление играющего трека ----------
    cid = play_sorted(page, 4)
    page.click('.tab[data-t=music]'); time.sleep(0.2)
    page.locator(f'.row[data-id="{cid}"] .more').click()
    page.wait_for_selector('.sheet'); page.click('.sheet .item >> text=Удалить из плеера')
    page.wait_for_selector('.dlg'); page.click('.dlg .btn.pri.danger'); time.sleep(1.0)
    check('трек удалён из библиотеки', page.evaluate(f'!App.lib.tracks.has("{cid}")') and page.evaluate('App.lib.tracks.size') == 4)
    check('очередь перестроена, музыка продолжает играть', page.evaluate('App.engine.playing && App.engine.queue.length===4 && App.engine.current().id!=="%s"' % cid))
    # blob тоже удалён
    gone = page.evaluate("App.lib.getBlob('%s').then(b=>b===undefined)" % cid)
    check('файл удалён из хранилища', gone)

    # ---------- восстановление копии ----------
    bk = json.load(open('/tmp/backup.json'))
    open('/tmp/backup2.json', 'w').write(json.dumps(bk))
    page.click('.tab[data-t=more]'); time.sleep(0.4)
    page.set_input_files('#in-backup', '/tmp/backup2.json')
    page.wait_for_selector('.dlg', timeout=5000)
    txt = page.inner_text('.dlg')
    print('   ', txt.replace('\n', ' | '))
    check('копия восстановлена: избранное и плейлист', 'Избранное: 1' in txt and 'Плейлистов: 1' in txt and 'Не найдено' not in txt)
    page.click('.dlg .btn.pri'); time.sleep(0.3)
    check('плейлист «Вечер» создан из копии', page.evaluate('Array.from(App.lib.playlists.values()).some(p=>p.name==="Вечер")'))

    # ---------- тёмная тема, поля ввода, переполнение ----------
    page.select_option('#s-theme', 'dark'); time.sleep(0.4)
    check('тёмная тема применена', page.evaluate('document.documentElement.dataset.theme') == 'dark')
    page.screenshot(path='/tmp/s9-dark-more.png')
    page.click('.tab[data-t=music]'); time.sleep(0.4)
    page.screenshot(path='/tmp/s10-dark-music.png')
    bad = []
    for tab in ['music', 'fav', 'pl', 'eq', 'more']:
        page.click(f'.tab[data-t={tab}]'); time.sleep(0.3)
        ov = page.evaluate('document.documentElement.scrollWidth > innerWidth + 1 || document.getElementById("view").scrollWidth > document.getElementById("view").clientWidth + 1')
        small = page.evaluate("Array.from(document.querySelectorAll('input:not([type=checkbox]):not([type=file]):not([type=range]),select,textarea')).filter(e=>e.offsetParent!==null && parseFloat(getComputedStyle(e).fontSize)<16).length")
        if ov: bad.append(tab + ':overflow')
        if small: bad.append(tab + ':font<16')
    check('нет горизонтальной прокрутки, поля ≥16 px', not bad, str(bad))
    # viewport без блокировки масштаба
    vp = page.evaluate("document.querySelector('meta[name=viewport]').content")
    check('масштаб не блокируется (нет maximum-scale)', 'maximum-scale' not in vp and 'user-scalable' not in vp, vp)
    page.select_option('#s-theme', 'light') if page.locator('#s-theme').count() else None
    page.click('.tab[data-t=more]'); time.sleep(0.3); page.select_option('#s-theme', 'system')

    # поворот экрана
    page.set_viewport_size({'width': 844, 'height': 390}); time.sleep(0.5)
    ov = page.evaluate('document.documentElement.scrollWidth > innerWidth + 1')
    check('альбомная ориентация без переполнения', not ov)
    page.screenshot(path='/tmp/s11-landscape.png')
    page.locator('#mini .m-main').click(); time.sleep(0.6)
    page.screenshot(path='/tmp/s12-landscape-player.png')
    reach = page.evaluate("(()=>{const b=document.querySelector('#player [data-act=toggle].big'); const r=b.getBoundingClientRect(); const pl=document.getElementById('player'); return pl.scrollHeight>pl.clientHeight})()")
    print('    плеер в альбомной прокручивается:', reach)
    page.click('#player [data-act=p-close]'); time.sleep(0.4)
    page.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.3)

    # ---------- перезапуск полностью без сети ----------
    page.evaluate('App.engine.saveState()'); time.sleep(0.4)
    ctx.set_offline(True)
    page.reload(); page.wait_for_selector('.tab', timeout=15000); time.sleep(1.2)
    check('офлайн: приложение открылось из кэша', page.locator('#view').inner_text() != '')
    n = page.evaluate('App.lib.tracks.size')
    check('офлайн: музыка на месте', n == 4, str(n))
    page.locator('.row').first.click()
    try:
        page.wait_for_function('App.engine.playing && App.engine.curEl().currentTime>0.5', timeout=10000)
        check('офлайн: трек играет без сети', True)
    except Exception as e:
        check('офлайн: трек играет без сети', False, str(e)[:100])
    # проверка обновления офлайн — без падения
    page.click('.tab[data-t=more]'); time.sleep(0.3)
    page.click('[data-act=upd-check]'); time.sleep(1.2)
    check('офлайн: проверка обновления сообщает об ошибке', 'Не удалось' in page.inner_text('#st-upd'), page.inner_text('#st-upd'))
    ctx.set_offline(False)

    # ---------- обновление версии ----------
    def rewrite(path, a, b):
        t = open(path, encoding='utf-8').read(); assert a in t, (path, a); open(path, 'w', encoding='utf-8').write(t.replace(a, b))
    rewrite('/tmp/site/sw.js', "const VERSION = '1.0.0'", "const VERSION = '1.0.1'")
    rewrite('/tmp/site/util.js', "U.APP_VERSION = '1.0.0'", "U.APP_VERSION = '1.0.1'")
    open('/tmp/site/version.json', 'w').write(json.dumps({'version': '1.0.1', 'notes': 'Тестовое обновление'}))
    page.click('.tab[data-t=more]'); time.sleep(0.3)
    page.click('[data-act=upd-check]')
    page.wait_for_selector('.dlg', timeout=8000)
    dt = page.inner_text('.dlg')
    check('найдено обновление 1.0.1 с описанием', 'Доступна версия 1.0.1' in dt and 'Тестовое обновление' in dt, dt.replace('\n', ' | '))
    page.screenshot(path='/tmp/s13-update.png')
    page.click('.dlg .btn.pri')
    # ждём перезапуска страницы
    try:
        page.wait_for_function("document.querySelector('#view') && App && App.lib && true", timeout=1000)
    except Exception: pass
    time.sleep(6)
    page.wait_for_selector('.tab', timeout=15000)
    sw = page.evaluate("navigator.serviceWorker.getRegistration().then(r=>r&&r.active?r.active.scriptURL:'')")
    keys = page.evaluate("caches.keys()")
    ver = page.evaluate('U.APP_VERSION')
    print('    кэши после обновления:', keys)
    check('после обновления остался только новый кэш mp-shell-1.0.1', keys == ['mp-shell-1.0.1'], str(keys))
    n = page.evaluate('App.lib.tracks.size')
    check('в приложении новая версия 1.0.1', ver == '1.0.1', ver)
    check('музыка и плейлисты сохранились при обновлении', n == 4 and page.evaluate('App.lib.playlists.size') >= 1, str(n))

    print('\nКонсоль (ошибки):')
    for l in logs: print('   ', l)
    real = [l for l in logs if 'Failed to load resource' not in l[1] and 'net::ERR' not in l[1]]
    check('нет ошибок JS', not real, str(real))
    b.close()
srv.terminate()
print('\nПровалено:', len(errors), errors)
sys.exit(1 if errors else 0)
