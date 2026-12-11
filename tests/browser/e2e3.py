"""1.1.0: мусорные теги («?????»), cp1251, правка данных трека, окно «О файле», перечитывание старых записей, резервная копия правок."""
import json, time
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/'
FX = '/tmp/fx'
errors = []
def check(name, cond, extra=''):
    print(('OK  ' if cond else 'FAIL'), name, extra)
    if not cond: errors.append(name)

REAL = FX + '/real/Несмеяна_-_С_Драйвом_По_Жизни_-_muznova.com.mp3'
with sync_playwright() as p:
    try: b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    except Exception: b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    logs = []
    page.on('pageerror', lambda e: logs.append(str(e)))
    page.goto(BASE); page.wait_for_selector('.empty')
    page.set_input_files('#in-files', [REAL, FX + '/real/cp1251.mp3', FX + '/Test Album/01 - Hi-Res Tone.flac'])
    page.wait_for_function('App.lib.tracks.size >= 3', timeout=30000)
    time.sleep(0.5)
    tr = {t['file']: t for t in page.evaluate('Array.from(App.lib.tracks.values())')}
    real = [t for f, t in tr.items() if f.startswith('Несмеяна')][0]
    check('«?????» в тегах → данные из имени файла', real['title'] == 'С Драйвом По Жизни' and real['artist'] == 'Несмеяна', f"{real['title']} / {real['artist']}")
    check('реклама сайта в альбоме/комментарии убрана', real['album'] == '' and real['comment'] == '', f"{real['album']!r} {real['comment']!r}")
    check('жанр и год из тегов', real['genre'] == 'Pop' and real['year'] == 2026)
    cp = tr['cp1251.mp3']
    check('cp1251 в ID3v1 читается', cp['title'] == 'Привет мир' and cp['artist'] == 'Тестовый Артист' and cp['album'] == 'Альбом Один', f"{cp['title']} / {cp['artist']} / {cp['album']}")
    txt = page.inner_text('#view')
    check('в списке нет «???»', '???' not in txt and 'Несмеяна' in txt and 'Привет мир' in txt)
    page.screenshot(path='/tmp/s3-list.png')

    # окно «О файле»
    def open_menu(title):
        row = page.locator('.row', has_text=title).first
        row.locator('[data-act=menu]').click(); page.wait_for_selector('.sheet .item')
    open_menu('С Драйвом')
    page.locator('.sheet .item', has_text='О файле').click()
    page.wait_for_function("document.querySelector('.raw')", timeout=8000)
    it = page.inner_text('.ibody')
    for w in ['Основное', 'Технические данные', 'Файл', 'Другие теги файла', 'Все теги в файле', 'Битрейт', '320', 'Стерео', 'MPEG', 'Исполнитель', 'Несмеяна']:
        check('«О файле» содержит «%s»' % w, w.lower() in it.lower())
    check('предупреждение о повреждённых тегах', 'знаками «?»' in it)
    page.screenshot(path='/tmp/s3-info.png')
    page.locator('.raw summary').click(); time.sleep(0.2)
    page.evaluate("document.querySelector('.ibody').scrollTop = 99999"); time.sleep(0.2)
    check('сырые теги видны (TSSE)', 'TSSE' in page.inner_text('.ibody'))
    page.screenshot(path='/tmp/s3-info2.png')
    page.locator('[data-i=close]').click(); time.sleep(0.3)

    # правка
    open_menu('С Драйвом')
    page.locator('.sheet .item', has_text='Изменить данные').click()
    page.wait_for_selector('.ebody input[data-k=title]')
    page.screenshot(path='/tmp/s3-edit.png')
    page.fill('input[data-k=title]', 'С драйвом по жизни')
    page.fill('input[data-k=album]', 'Лучшее')
    page.fill('input[data-k=year]', '2024')
    page.fill('input[data-k=trackNo]', '7')
    page.fill('input[data-k=composer]', 'Автор')
    page.locator('[data-e=save]').click(); time.sleep(0.6)
    t = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file.startsWith('Несмеяна'))")
    check('правка сохранена в записи', t['title'] == 'С драйвом по жизни' and t['album'] == 'Лучшее' and t['year'] == 2024 and t['trackNo'] == 7 and t['composer'] == 'Автор' and t['edited'] is True, str({k: t[k] for k in ('title', 'album', 'year', 'trackNo', 'edited')}))
    check('список обновился', 'С драйвом по жизни' in page.inner_text('#view'))

    # обложка переносится при смене альбома (FLAC с обложкой)
    hi = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file.includes('Hi-Res')).coverKey")
    check('у FLAC есть обложка', bool(hi))
    open_menu('Hi-Res Tone')
    page.locator('.sheet .item', has_text='Изменить данные').click(); page.wait_for_selector('.ebody input[data-k=album]')
    page.fill('input[data-k=album]', 'Новый альбом'); page.fill('input[data-k=title]', '')
    page.locator('[data-e=save]').click(); time.sleep(0.6)
    h = page.evaluate("(()=>{const t=Array.from(App.lib.tracks.values()).find(t=>t.file.includes('Hi-Res'));return {c:t.coverKey,has:App.lib.covers.has(t.coverKey),title:t.title,album:t.album}})()")
    check('обложка перенесена на новый альбом', h['c'] and h['has'] and h['album'] == 'Новый альбом', str(h))
    check('пустое название → из имени файла', h['title'] == 'Hi-Res Tone', h['title'])

    # воспроизведение и Media Session обновляются после правки
    page.locator('.row', has_text='С драйвом').first.click(); time.sleep(0.8)
    ms = page.evaluate("navigator.mediaSession.metadata && navigator.mediaSession.metadata.title")
    check('Media Session: новое название', ms == 'С драйвом по жизни', str(ms))
    page.evaluate("App.engine.toggle && App.engine.toggle()")

    # сохранение после перезапуска
    page.reload(); page.wait_for_selector('.row')
    check('правка пережила перезапуск', 'С драйвом по жизни' in page.inner_text('#view') and 'Лучшее' in page.evaluate("Array.from(App.lib.tracks.values()).map(t=>t.album).join('|')"))

    # резервная копия содержит правки
    bk = page.evaluate("App.lib.exportBackup()")
    check('резервная копия: правки', any(e.get('title') == 'С драйвом по жизни' for e in bk.get('edits', [])), str(len(bk.get('edits', []))))

    # возврат к тегам из файла
    open_menu('С драйвом')
    page.locator('.sheet .item', has_text='Изменить данные').click(); page.wait_for_selector('.ebody')
    page.locator('[data-e=reset]').click(); page.wait_for_selector('.dlg'); page.locator('.dlg [data-d="1"]').click(); time.sleep(0.8)
    t = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file.startsWith('Несмеяна'))")
    check('«Из файла»: название снова из имени файла, правка снята', t['title'] == 'С Драйвом По Жизни' and t['edited'] is False and t['album'] == '', str(t['title']))

    # восстановление правок из копии
    page.evaluate("App.lib.importBackup(%s)" % json.dumps(bk)); time.sleep(0.6)
    t = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file.startsWith('Несмеяна'))")
    check('копия вернула правки', t['title'] == 'С драйвом по жизни' and t['album'] == 'Лучшее' and t['edited'] is True)

    # миграция записи старой версии (мусор в названии, tv=1)
    page.evaluate("""(async()=>{const t=Array.from(App.lib.tracks.values()).find(t=>t.file==='cp1251.mp3'); t.title='?????? ???'; t.artist='?????'; t.tv=1; await App.lib.put(t);})()""")
    page.reload(); page.wait_for_selector('.row')
    page.wait_for_function("Array.from(App.lib.tracks.values()).find(t=>t.file==='cp1251.mp3').title==='Привет мир'", timeout=10000)
    cp = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file==='cp1251.mp3')")
    check('миграция: старая запись перечитана', cp['title'] == 'Привет мир' and cp['artist'] == 'Тестовый Артист' and cp['tv'] == 2)
    t = page.evaluate("Array.from(App.lib.tracks.values()).find(t=>t.file.startsWith('Несмеяна'))")
    check('миграция не трогает правки пользователя', t['title'] == 'С драйвом по жизни')
    page.screenshot(path='/tmp/s3-final.png')
    # тёмная тема, форма правки
    check('нет ошибок страницы', not logs, str(logs))
    b.close()
print('\nОШИБОК:', len(errors), errors)
