"""Isolated browser test. Requires playwright and reportlab, runs only on demo emulators."""
import datetime, http.server, json, os, pathlib, re, shutil, subprocess, tempfile, threading, urllib.request
from playwright.sync_api import sync_playwright, expect
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
PROJECT = 'demo-puipui-wallet'
NOW=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date()
BILL=NOW.replace(day=1)-datetime.timedelta(days=1)
USE=BILL.replace(day=1)-datetime.timedelta(days=1)
AUTH = 'http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key'
DB = f'http://127.0.0.1:8787/v1/projects/{PROJECT}/databases/(default)/documents'
assert os.environ.get('FIRESTORE_EMULATOR_HOST') == '127.0.0.1:8787'
assert os.environ.get('FIREBASE_AUTH_EMULATOR_HOST') == '127.0.0.1:9199'

def request(url, data, method='POST', headers=None):
    req=urllib.request.Request(url, data=json.dumps(data).encode(), method=method, headers={'Content-Type':'application/json',**(headers or {})})
    with urllib.request.urlopen(req, timeout=15) as response: return json.load(response)

def add_user(name, role=None):
    email=f'{name}@example.invalid'
    uid=request(AUTH, {'email':email,'password':'synthetic-test-password','returnSecureToken':True})['localId']
    if role: request(f'{DB}/members/{uid}', {'fields':{'role':{'stringValue':role}}}, 'PATCH', {'Authorization':'Bearer owner'})
    return email,uid

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def pdf(path, amount):
    pdfmetrics.registerFont(UnicodeCIDFont('HeiseiMin-W3'))
    c=canvas.Canvas(str(path), pagesize=(1000,500))
    c.setFont('HeiseiMin-W3',11)
    lines=['楽天カード株式会社',f'{BILL.year}年{BILL.month}月ご請求金額 ご利用カード',f'{amount+1000:,}円 楽天カード(VISA)', '利用日 利用店名 利用者 支払方法 利用金額 手数料/利息 支払総額 当月支払額 当月請求額 翌月繰越残高',f'{USE.year}/{USE.month:02}/03 テスト食品店 家族* 1回払い {amount} 0 {amount} {amount} {amount} 0',f'{USE.year}/{USE.month:02}/04 非公開テスト店 本人* 1回払い 1000 0 1000 1000 1000 0']
    for i,line in enumerate(lines): c.drawString(20,450-i*22,line)
    c.save()

def run():
    admin,_=add_user('admin','admin'); viewer,viewer_uid=add_user('viewer','viewer'); stranger,_=add_user('stranger')
    with tempfile.TemporaryDirectory(prefix='puipui-e2e-') as td:
        tmp=pathlib.Path(td); site=tmp/'site';shutil.copytree(ROOT/'dist',site)
        # Test-only bundle and CSP, never written into production dist.
        subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),'src/cloud.ts','--bundle','--platform=browser','--format=esm','--target=es2022','--define:__PUI_E2E__=true',f'--outfile={site}/src/cloud.js'],cwd=ROOT,check=True)
        # Inject deterministic read failures only in the temporary test site.
        (site/'src/faults.js').write_text("""import {FirestoreRepository} from './cloud.js';
const original = FirestoreRepository.prototype.watchMember;
const key = 'pui-e2e-fail-remaining';
sessionStorage.setItem('pui-e2e-boots',String(Number(sessionStorage.getItem('pui-e2e-boots')||0)+1));
FirestoreRepository.prototype.watchMember = function(receive,fail){
  window.__puiTestReadFailure = code => fail({code});
  const remaining=Number(sessionStorage.getItem(key)||0);
  if(remaining>0){
    sessionStorage.setItem(key,String(remaining-1));
    const timer=setTimeout(()=>fail({code:sessionStorage.getItem('pui-e2e-error')||'unavailable'}),0);
    return ()=>clearTimeout(timer);
  }
  return original.call(this,receive,fail);
};
""")
        main=site/'src/main.js';main.write_text("import './faults.js';\n"+main.read_text())
        index=site/'index.html';index.write_text(index.read_text().replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:9199 http://127.0.0.1:8787"))
        pdf(tmp/'statement.pdf',1500);pdf(tmp/'replacement.pdf',2000)
        server=http.server.ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:Handler(*a,directory=site,**kw));thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();url=f'http://127.0.0.1:{server.server_port}'
        try:
            with sync_playwright() as p:
                options={'headless':True}
                if os.environ.get('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
                browser=p.chromium.launch(**options);errors=[];unexpected=[]
                def page():
                    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
                    pg=ctx.new_page();pg.set_default_timeout(20000);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('request',lambda r:unexpected.append(r.url) if not r.url.startswith(('http://127.0.0.1:','blob:','data:')) else None);pg.goto(url);return pg
                def check_install_assets(pg):
                    expect(pg.locator('link[rel=manifest]')).to_have_attribute('href','./manifest.webmanifest')
                    expect(pg.locator('link[rel=apple-touch-icon]')).to_have_attribute('href','./apple-touch-icon.png')
                    assert pg.locator('.brand-icon').evaluate('el=>el.complete && el.naturalWidth>0')
                    manifest=pg.request.get(url+'/manifest.webmanifest')
                    assert manifest.ok
                    data=manifest.json()
                    assert data['display']=='standalone' and data['scope']=='./' and data['start_url']=='./#home'
                    for icon in data['icons']+ [{'src':'./apple-touch-icon.png','sizes':'180x180'}]:
                        dims=pg.evaluate("""async src=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight]}""",icon['src'])
                        assert dims==[int(n) for n in icon['sizes'].split('x')],(icon,dims)
                    print('PASS install manifest and platform icon loading',flush=True)
                def sign_in(pg,email,password='synthetic-test-password'):
                    pg.get_by_role('textbox',name='メールアドレス').fill(email);pg.locator('input[name=password]').fill(password);pg.get_by_role('button',name='ログイン',exact=True).click()
                def nav(pg,name):
                    link=pg.get_by_role('navigation').get_by_role('link',name=name,exact=True)
                    link.click()
                    expect(link).to_have_attribute('aria-current','page')
                    if name=='設定':
                        expect(pg.locator('.account-card')).to_be_visible()
                    else:
                        expect(pg.get_by_role('button',name='前の月' if name=='ホーム' else '前の年',exact=True)).to_be_visible()
                    expect(pg.get_by_role('heading',name=name,exact=True)).to_have_count(0)
                    label=link.locator('.nav-label')
                    expect(label).to_have_text(name)
                    if pg.viewport_size['width']<=600:expect(label).to_be_hidden()
                    else:expect(label).to_be_visible()
                    if name!='設定':
                        assert pg.locator('.period').evaluate("el=>getComputedStyle(el).backgroundColor==='rgba(0, 0, 0, 0)' && getComputedStyle(el).borderTopWidth==='0px'")
                def upload(pg,path):
                    # The global hidden file input is not a navigation control.
                    # Wait for the actual home UI and use the same button as a user.
                    expect(pg.get_by_role('navigation').get_by_role('link',name='ホーム',exact=True)).to_have_attribute('aria-current','page')
                    expect(pg.get_by_role('button',name='前の月',exact=True)).to_be_visible()
                    button=pg.get_by_role('button',name=re.compile(r'^明細を(?:アップロード|差し替え)$'))
                    expect(button).to_be_enabled()
                    with pg.expect_file_chooser() as chooser:
                        button.click()
                    chooser.value.set_files(path)
                def food(pg,value):
                    expect(pg.get_by_role('navigation').get_by_role('link',name='ホーム',exact=True)).to_have_attribute('aria-current','page')
                    expect(pg.get_by_role('button',name='前の月',exact=True)).to_be_visible()
                    expect(pg.locator('.period span')).to_have_text(f'{BILL.year}年{BILL.month}月')
                    expect(pg.locator('.amount')).to_have_text(f'{value:,}円')
                def classify_food(pg, merchant):
                    food_button=pg.get_by_role('button',name=f'{merchant}を食費にする',exact=True)
                    other_button=pg.get_by_role('button',name=f'{merchant}を対象外にする',exact=True)
                    expect(food_button).to_have_attribute('aria-pressed','false')
                    expect(other_button).to_have_attribute('aria-pressed','true')
                    food_button.click()
                    expect(food_button).to_have_attribute('aria-pressed','true')
                    expect(other_button).to_have_attribute('aria-pressed','false')
                    other_button.click()
                    expect(other_button).to_have_attribute('aria-pressed','true')
                    food_button.click()
                    expect(food_button).to_have_attribute('aria-pressed','true')
                    for width in (320,390,1024):
                        pg.set_viewport_size({'width':width,'height':844})
                        expect(food_button).to_be_visible();expect(other_button).to_be_visible()
                        assert pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),f'Rule overflow at {width}px'
                    pg.set_viewport_size({'width':390,'height':844})
                def check_rule_draft(pg):
                    expect(pg.locator('#rules .rule')).to_have_count(2)
                    expect(pg.locator('#rules input, #rules select, [data-filter], #search, [data-action=add-rule], [data-remove]')).to_have_count(0)
                    for merchant in ('テスト食品店','非公開テスト店'):
                        expect(pg.get_by_role('button',name=f'{merchant}を対象外にする',exact=True)).to_have_attribute('aria-pressed','true')
                def check_settings_layout(pg,email):
                    card=pg.locator('.account-card');expect(card.locator('.account-email')).to_have_text(email)
                    logout=card.get_by_role('button',name='ログアウト',exact=True)
                    clear=pg.get_by_role('button',name='クリア',exact=True)
                    save=pg.get_by_role('button',name='取引先ルールを保存',exact=True)
                    rate_save=pg.get_by_role('button',name='還元率を保存',exact=True)
                    expect(pg.get_by_role('heading',name='ポイント還元率',exact=True)).to_be_visible()
                    expect(pg.get_by_role('heading',name='楽天カード',exact=True)).to_have_count(0)
                    before=pg.locator('#rate').input_value()
                    pg.locator('#rate').fill('7')
                    clear.click()
                    expect(pg.locator('#rate')).to_have_value('7')
                    pg.locator('#rate').fill(before)
                    for width in (320,390,1024):
                        pg.set_viewport_size({'width':width,'height':844})
                        expect(logout).to_be_visible()
                        for name in ('ホーム','分析','設定'):
                            link=pg.get_by_role('navigation').get_by_role('link',name=name,exact=True)
                            label=link.locator('.nav-label')
                            expect(label).to_have_text(name)
                            if width<=600:expect(label).to_be_hidden()
                            else:
                                expect(label).to_be_visible()
                                ib,lb=link.locator('.nav-icon').bounding_box(),label.bounding_box()
                                assert ib and lb and ib['x']+ib['width']<=lb['x']+1 and abs((ib['y']+ib['height']/2)-(lb['y']+lb['height']/2))<=2,(width,ib,lb)
                        version=pg.locator('.app-version');history=pg.get_by_role('dialog',name='バージョン履歴')
                        expect(history).to_be_hidden()
                        version.click();expect(history).to_be_visible()
                        expect(history.locator('.release-entry').first.locator('strong')).to_have_text(version.inner_text())
                        expect(history.locator('.release-entry').last).to_be_attached()
                        bounds=history.bounding_box();assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=width+1,(width,bounds)
                        if width==1024:pg.keyboard.press('Escape')
                        else:history.get_by_role('button',name='閉じる',exact=True).click()
                        expect(history).to_be_hidden()
                        expect(version).to_be_focused()
                        assert pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),f'Horizontal overflow at {width}px'
                        expect(clear).to_be_visible();expect(save).to_be_visible()
                        cb,sb=clear.bounding_box(),save.bounding_box()
                        assert cb and sb and cb['x']+cb['width']<=sb['x']+1 and abs(cb['y']-sb['y'])<=1,(width,cb,sb)
                        expect(rate_save).to_be_visible()
                        rb,ib=rate_save.bounding_box(),pg.locator('#rate').bounding_box()
                        assert rb and ib and ib['x']+ib['width']<=rb['x']+1 and abs(ib['y']+ib['height']-rb['y']-rb['height'])<=2,(width,ib,rb)
                        for button in (logout,clear,save,rate_save):
                            box=button.bounding_box();assert box and 34<=box['height']<=42,(width,box)
                        info=card.locator('.account-info').bounding_box();button=logout.bounding_box()
                        assert info and button and info['x']+info['width']<=button['x']+1,(width,info,button)
                    pg.set_viewport_size({'width':390,'height':844})
                    pg.emulate_media(color_scheme='dark')
                    def neutral():
                        for selector,prop in [('body','backgroundColor'),('.account-card','backgroundColor'),('.account-card','borderTopColor')]:
                            channels=pg.locator(selector).evaluate('(el, prop) => getComputedStyle(el)[prop]',prop)
                            rgb=[int(v) for v in re.findall(r'\d+',channels)[:3]]
                            assert len(rgb)==3 and max(rgb)==min(rgb),(selector,channels)
                    neutral()
                    pg.get_by_role('button',name='テーマ切り替え').click()
                    expect(pg.locator('html')).to_have_attribute('data-theme','light')
                    pg.get_by_role('button',name='テーマ切り替え').click();neutral()
                    pg.get_by_role('button',name='テーマ切り替え').click()
                    pg.emulate_media(color_scheme='light')
                    print('PASS compact account, responsive buttons and neutral dark surfaces',flush=True)
                def bill_analysis(pg):
                    nav(pg,'分析')
                    if BILL.year!=NOW.year:pg.get_by_role('button',name='前の年').click()
                def ready(pg):expect(pg.get_by_role('navigation')).to_be_visible(timeout=30000)
                def toast(pg,txt):expect(pg.locator('#toast')).to_contain_text(txt,timeout=30000)
                a=page();check_install_assets(a);expect(a.get_by_role('navigation')).to_be_hidden();sign_in(a,admin,'wrong-password');expect(a.locator('#auth-message')).to_contain_text('ログインできませんでした');sign_in(a,admin);ready(a);expect(a.get_by_role('button',name='明細をアップロード')).to_be_visible();print('PASS login, rejected credentials, admin UI',flush=True)
                nav(a,'設定');check_settings_layout(a,admin);expect(a.locator('.app-version')).to_have_text('v' + json.loads((ROOT / 'package.json').read_text())['version']);a.locator('#rate').fill('2');a.get_by_role('button',name='還元率を保存',exact=True).click();toast(a,'還元率を保存しました');nav(a,'ホーム');upload(a,tmp/'statement.pdf');toast(a,f'{BILL.year}年{BILL.month}月分・2件を取り込みました');food(a,0);expect(a.get_by_text('未登録の取引先がある明細')).to_have_count(0);print('PASS PDF import, default excluded amount and billing month',flush=True);nav(a,'設定');check_rule_draft(a);classify_food(a,'テスト食品店');a.get_by_role('button',name='クリア',exact=True).click();expect(a.get_by_role('button',name='テスト食品店を対象外にする',exact=True)).to_have_attribute('aria-pressed','true');classify_food(a,'テスト食品店');print('PASS merchant classification, clear and reclassification',flush=True);a.get_by_role('button',name='取引先ルールを保存',exact=True).click();toast(a,'取引先ルールを保存しました');nav(a,'ホーム');food(a,1500);print('PASS real synthetic PDF import and retroactive classification',flush=True)
                upload(a,tmp/'statement.pdf');toast(a,'同じ明細が登録済みです');a.reload();ready(a);a.get_by_role('button',name='前の月').click();food(a,1500);print('PASS duplicate prevention and persisted authentication/data',flush=True)
                # Transient read recovery, one bounded full reload, and fail-closed behavior.
                def fail_reads(pg,count,code='unavailable'):
                    pg.evaluate("([n,code])=>{sessionStorage.setItem('pui-e2e-fail-remaining',String(n));sessionStorage.setItem('pui-e2e-error',code)}",[count,code])
                def boots(pg):return pg.evaluate("Number(sessionStorage.getItem('pui-e2e-boots'))")
                def remaining(pg):return pg.evaluate("Number(sessionStorage.getItem('pui-e2e-fail-remaining'))")
                def reload_guard(pg):return pg.evaluate("sessionStorage.getItem('puipui:read-reload')")
                initial=boots(a);fail_reads(a,1);a.reload();ready(a);assert boots(a)==initial+1 and remaining(a)==0 and reload_guard(a) is None
                initial=boots(a);fail_reads(a,3);a.reload();ready(a);assert boots(a)==initial+2 and remaining(a)==0 and reload_guard(a) is None
                initial=boots(a);fail_reads(a,20);a.reload();expect(a.get_by_role('heading',name='接続できませんでした')).to_be_visible(timeout=45000);assert boots(a)==initial+2 and remaining(a)==14 and reload_guard(a)=='1'
                fail_reads(a,0);a.get_by_role('button',name='再読み込み').click();ready(a);assert reload_guard(a) is None
                initial=boots(a);fail_reads(a,1,'permission-denied');a.reload();expect(a.get_by_role('heading',name='接続できませんでした')).to_be_visible();assert boots(a)==initial+1 and reload_guard(a) is None;expect(a.get_by_role('navigation')).to_be_hidden()
                fail_reads(a,0);a.get_by_role('button',name='再読み込み').click();ready(a)
                nav(a,'設定');a.locator('#rate').fill('7');initial=boots(a)
                a.evaluate("()=>{Object.defineProperty(navigator,'onLine',{value:false,configurable:true});window.__puiTestReadFailure('unavailable')}")
                expect(a.get_by_role('heading',name='読み込み中…')).to_be_visible();assert boots(a)==initial
                a.evaluate("()=>{delete navigator.onLine;window.dispatchEvent(new Event('online'))}")
                ready(a);expect(a.locator('#rate')).to_have_value('7');assert boots(a)==initial
                a.get_by_role('button',name='クリア',exact=True).click();expect(a.locator('#rate')).to_have_value('7');a.locator('#rate').fill('2');nav(a,'ホーム');a.get_by_role('button',name='前の月').click();food(a,1500)
                print('PASS read retries, bounded reload, permission failure, offline recovery and unsaved settings',flush=True)
                v=page();sign_in(v,viewer);ready(v);v.get_by_role('button',name='前の月').click();food(v,1500);expect(v.get_by_role('button',name='明細を差し替え')).to_be_visible();expect(v.get_by_role('heading',name='明細管理')).to_be_visible();v.get_by_text('利用明細を見る').click();expect(v.locator('.details .row .name')).to_contain_text('テスト食品店');bill_analysis(v);expect(v.get_by_text('50円相当',exact=True)).to_be_visible();nav(v,'設定');expect(v.locator('#rate')).to_have_value('2');expect(v.get_by_role('heading',name='取引先ルール')).to_be_visible();expect(v.get_by_role('button',name='非公開テスト店を食費にする',exact=True)).to_be_visible();print('PASS shared member data and UI',flush=True)
                b=page();sign_in(b,admin);ready(b);nav(b,'設定');b.locator('#rate').fill('4')
                classify_food(v,'非公開テスト店');v.locator('#rate').fill('3')
                v.get_by_role('button',name='還元率を保存',exact=True).click();toast(v,'還元率を保存しました')
                expect(v.get_by_role('button',name='非公開テスト店を食費にする',exact=True)).to_have_attribute('aria-pressed','true')
                expect(b.get_by_text('別の端末で更新されました。最新の設定を確認してください。',exact=True)).to_be_visible(timeout=30000)
                expect(b.get_by_role('button',name='非公開テスト店を対象外にする',exact=True)).to_have_attribute('aria-pressed','true')
                food(a,1500)
                # An invalid unsaved rate must not prevent saving rules or be persisted with them.
                v.locator('#rate').fill('101');v.get_by_role('button',name='取引先ルールを保存',exact=True).click();toast(v,'取引先ルールを保存しました')
                expect(v.locator('#rate')).to_have_value('101');food(a,2500)
                expect(b.get_by_role('button',name='非公開テスト店を食費にする',exact=True)).to_have_attribute('aria-pressed','true')
                b.get_by_role('button',name='還元率を保存',exact=True).click();toast(b,'別の端末でデータが更新されました。最新データを確認してから再操作してください。')
                b.once('dialog',lambda d:d.accept());nav(b,'分析');nav(b,'設定');expect(b.locator('#rate')).to_have_value('3')
                v.get_by_role('button',name='非公開テスト店を対象外にする',exact=True).click();v.get_by_role('button',name='クリア',exact=True).click()
                expect(v.locator('#rate')).to_have_value('101');expect(v.get_by_role('button',name='非公開テスト店を食費にする',exact=True)).to_have_attribute('aria-pressed','true')
                v.get_by_role('button',name='還元率を保存',exact=True).click();toast(v,'還元率は0〜100の範囲で入力してください。')
                v.locator('#rate').fill('3');v.get_by_role('button',name='非公開テスト店を対象外にする',exact=True).click();v.get_by_role('button',name='取引先ルールを保存',exact=True).click();toast(v,'取引先ルールを保存しました');food(a,1500)
                print('PASS independent rate/rule saves, clear, validation and stale draft conflict across member accounts',flush=True)
                nav(v,'ホーム');upload(v,tmp/'replacement.pdf');toast(v,f'{BILL.year}年{BILL.month}月分・2件を取り込みました');food(v,2000);nav(a,'ホーム');food(a,2000);nav(v,'分析');expect(v.get_by_text('60円相当',exact=True)).to_be_visible();print('PASS member replacement, live sync and historical rate',flush=True)
                nav(v,'ホーム');v.once('dialog',lambda d:d.accept());v.get_by_role('button',name='削除',exact=True).click();toast(v,'明細を削除しました');nav(a,'ホーム');expect(a.get_by_role('heading',name='明細がありません')).to_be_visible();print('PASS synchronized member deletion',flush=True)
                x=page();sign_in(x,stranger);expect(x.get_by_role('heading',name='アクセス権がありません')).to_be_visible();expect(x.get_by_text('このアカウントの利用権限が登録されていません。')).to_be_visible();expect(x.get_by_role('navigation')).to_be_hidden();x.get_by_role('button',name='ログアウト').click();expect(x.get_by_role('heading',name='ログイン')).to_be_visible();nav(v,'設定');v.get_by_role('button',name='ログアウト').click();expect(v.get_by_role('heading',name='ログイン')).to_be_visible();v.reload();expect(v.get_by_role('heading',name='ログイン')).to_be_visible();sign_in(v,viewer);ready(v);req=urllib.request.Request(f'{DB}/members/{viewer_uid}',method='DELETE',headers={'Authorization':'Bearer owner'});urllib.request.urlopen(req,timeout=15).close();expect(v.get_by_role('navigation')).to_be_hidden(timeout=30000);expect(v.get_by_role('heading',name='アクセス権がありません')).to_be_visible();print('PASS unknown member, logout, role revocation',flush=True)
                assert not errors,errors;assert not unexpected,unexpected;browser.close();print('E2E PASS: 9 scenarios; no browser exceptions or external requests',flush=True)
        finally:server.shutdown();server.server_close()

if __name__=='__main__':run()
