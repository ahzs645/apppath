"""Exercise the local TCGer iOS project in isolated, disposable isim devices."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
from tempfile import TemporaryDirectory

targets = runpy.run_path(str(Path(__file__).with_name('isim-live.py')))['targets']
out_default = Path('dist/new/isim/app')
project_default = Path('dist/new/isim/projects/TCGer/build/TCGer.app')
# Commands are local test actions in 402 x 874 points. Text checks only see
# the active tab, the last navigation destination and the topmost sheet.
plans = {
    'browse': [
        ('home','Dashboard',[],['Dashboard','Favorites Binder','Trade Binder','TOTAL COPIES','12']),
        ('favorites','Favorites Binder',[(127,474)],['Favorites Binder','Pages','Showcase cards and personal favorites','7']),
        ('list','List layout',[(95,576)],['Black Lotus','Page 1 · Pocket 5','Edit']),
        ('editor','Edit binder',[(323,84)],['NAME','COLOR','BINDER DETAILS','Save']),
    ],
    'edit': [
        ('changed','New name and color',[(127,474),(323,84),(215,175),(204,759),'type 2',(145,409)],['Save','COLOR']),
        ('renamed','Saved name',[(354,84),'wait 1.3'],['Favorites Binder 2','Pages']),
        ('back','Updated dashboard',[(40,83),'wait 1.1'],['Dashboard','Favorites Binder 2']),
    ],
    'tabs': [
        ('binders','Collections',[(129,820)],['Unsorted Library','Favorites Binder','Trade Binder']),
        ('wishes','Wishlists',[(201,820)],['Want List','Grails','3/3 owned']),
        ('want','Want List',[(114,242)],['3 of 3 owned','Black Lotus','Charizard ex']),
        ('scan','Scanner without hardware',[(270,818)],['Card scanning requires a device with a camera','Tap Shutter']),
        ('settings','Settings',[(345,820)],['On this phone','Accent Color','Customize Tab Bar']),
        ('reset','Clean session',[(58,820)],['Dashboard','Favorites Binder','Trade Binder']),
    ],
    'create': [
        ('add','Collection actions',[(129,820),(43,83)],['Unsorted Library']),
        ('new','New binder',[(124,122)],['New Binder','NAME','Create']),
        ('ready','Enter Lab picks',[(126,185),'type Lab picks'],['Create','COLOR']),
        ('created','Created Lab picks',[(349,97),'wait 1.5'],['Lab picks','0 cards']),
        ('summary','Three binders',[(59,820),'wait 1.2'],['Dashboard','BINDERS','3','Lab picks']),
    ],
    'search': [
        ('search','Search Cards',[(365,85)],['Search All Cards','Search Cards']),
        ('mine','My Collection',[(284,185)],['Search My Collection']),
        ('query','Search for Lotus',[(172,142),'type Lotus',(352,762)],['Black Lotus','Limited Edition Alpha · LEA']),
        ('card','Search result in binder',[(109,252)],['Favorites Binder','Pages','Showcase cards and personal favorites']),
    ],
}

# Keep the 22 primary frames stable for the comparison gallery. The extra
# session opens the new binder and verifies its name, description and color.
custom_plan = [
    ('custom-ready','Name, description and color',
     [(129,820),(43,83),(124,122),(126,185),'type Card Show',(127,278),'type Deck box',(200,417)],
     ['New Binder','Create','COLOR']),
    ('custom-created','Created Card Show',[(349,97),'wait 1.5'],['Card Show','0 cards']),
    ('custom-detail','Inside Card Show',[(100,432)],['Card Show','Deck box','No cards in this binder yet','Add Your First Card']),
    ('custom-summary','Card Show on Dashboard',[(40,84),(59,820),'wait 1.2'],['Dashboard','BINDERS','3','Card Show']),
]


def wishlist_plan(prefix, bulk):
    steps = [
        ('new','New wishlist',[(201,820),(364,84)],['New Wishlist','NAME','Create']),
        ('named','Enter Card Expo',[(84,185),'type Card Expo',(350,763)],['New Wishlist','Create']),
        ('created','Created Card Expo',[(347,93),'wait 1.5'],['Card Expo','0 cards']),
        ('empty','Open Card Expo',[(101,237)],['Card Expo','Add Cards','No cards in this wishlist']),
        ('picker','Add Cards',[(200,290)],['Search Cards','Search All Cards']),
        ('result','Find local cards',[(126,143),'type Lotus',(352,762),'wait 1.5'],['Black Lotus','#233']),
    ]
    if bulk:
        # Disable the optional update rule for this one-time addition.
        steps.append(('added','Add all matches',[(350,243),(333,190),'wait 1.3'],
                      ['Added 1 card for "Lotus".']))
    else:
        steps.extend([
            ('added','Add one card',[(104,376),'wait 1.2'],['Success','Added Black Lotus to wishlist','OK']),
            ('confirmed','Dismiss success',[(198,482)],['Search Cards','Black Lotus']),
        ])
    steps.extend([
        ('updated','Return to Card Expo',[(47,93),'wait 1.4'],['Card Expo','Black Lotus','1 of 1 owned']),
        ('list','Updated wishlist count',[(38,84),'wait 1.3'],['Wishlists','Card Expo','1/1 owned']),
        ('reopened','Reopen Card Expo',[(101,237)],['Card Expo','Black Lotus','1 of 1 owned']),
        ('summary','Physical inventory unchanged',[(56,820),'wait 1.2'],['Dashboard','TOTAL COPIES','12']),
    ])
    return [(prefix+'-'+key,title,actions,labels) for key,title,actions,labels in steps]


# Opt-in write tests use independent devices and keep the comparison gallery
# and its files unchanged. The display and the saved inventory must agree.
card_plans = {
    'binder-card': [
        *((key.replace('custom-','add-'),title,actions,expected)
          for key,title,actions,expected in custom_plan[:3]),
        ('add-first','Find a card',[(190,497)],['Add Card to Binder','Add a Card']),
        ('add-byname','Enter Lotus',[(128,198),'type Lotus'],['Add Card to Binder']),
        ('add-byreturn','Submit by keyboard',[(352,762),'wait 1.65'],['Black Lotus','#233']),
        ('add-picked','Choose Black Lotus',[(106,383),'wait 1.0'],['Card Show','Quantity: 1','Black Lotus']),
        ('add-confirm','Add a copy',[(354,93),'wait 1.5'],['Add Card to Binder']),
        ('add-returned','Cancel search',[(52,93),'wait 1.4'],['Card Show','Deck box','CARDS','1']),
        ('add-binders','Updated binder',[(39,84),'wait 1.2'],['Binders','Card Show','1 cards']),
        ('add-home','Updated totals',[(58,821),'wait 1.5'],['Dashboard','Card Show','TOTAL COPIES','13']),
    ],
    'wishlist-card': wishlist_plan('wish-one',False),
    'wishlist-all': wishlist_plan('wish-all',True),
}


def inspect(out,suite,checks):
    log=(out/(suite+'.log')).read_text()
    icons=sorted(set(re.findall(r"SF Symbol '([^']+)' has no substitute",log)))
    results=[]
    for key,title,actions,expected in checks:
        tree=(out/(key+'.txt')).read_text()
        visible=targets(tree)
        labels=visible['labels']
        for part in expected:
            assert any(part==value or (len(part)>12 and part in value) for value in labels),(key,part,labels[:20])
        if key=='add-byname':
            assert 'text="Lotus"' in tree
        if key=='add-returned':
            assert 'Black Lotus' in labels
            assert not {'Add Card to Binder','Add Your First Card','No cards in this binder yet'}.intersection(labels)
        if key=='add-binders':
            assert '0 cards' not in labels
        if key in ('wish-one-named','wish-all-named'):
            assert 'text="Card Expo"' in tree
        if key in ('home','reset','back'):
            for tab in ['Home','Collections','Wishlists','Scan','Settings']:
                assert 'id=tab-'+tab in tree,tab
        if key=='reset':
            assert 'Favorites Binder 2' not in labels
        if key=='changed':
            assert 'text="Favorites Binder 2"' in tree
        if key=='ready':
            assert 'text="Lab picks"' in tree
        if key=='custom-ready':
            assert 'text="Card Show"' in tree and 'text="Deck box"' in tree
        if key=='custom-detail':
            # On this device the unused Done item was a blank, 44-point
            # glass button directly beside Back on pushed detail screens.
            assert 'id=isim-nav-back' in tree
            assert 'SUIGlassView (72 62; 44 x 44)' not in tree
        if key in ('created','custom-created'):
            assert 'New Binder' not in labels
        if key=='query':
            assert 'text="Lotus"' in tree
        if key=='card':
            assert 'text="Black Lotus"' in tree
        if key=='scan':
            assert any('real hardware' in value for value in labels)
        png=(out/(key+'.png')).read_bytes()
        assert png[1:4]==b'PNG' and int.from_bytes(png[16:20],'big')==804 and int.from_bytes(png[20:24],'big')==1748
        # Use JSON arrays for tap coordinates so fresh and reviewed records
        # compare identically after a round trip through the manifest.
        steps=[list(action) if isinstance(action,tuple) else action for action in actions]
        results.append(dict(id=key,title=title,session=suite,actions=steps,expected=expected,
                              sha256=hashlib.sha256(png).hexdigest()))
    return results,icons


def check_saved_binders(device, suite):
    """Verify the app wrote the typed data before discarding the test device."""
    path = device / 'Containers/firstform.TCGer/Documents/TCGerLocalStore.json'
    payload = json.loads(path.read_bytes())['payload']
    snapshot = json.loads(base64.b64decode(payload, validate=True))
    binders = snapshot['collections']
    if suite in card_plans:
        adding = suite == 'binder-card'
        copies = sum(card['quantity'] for binder in binders for card in binder['cards'])
        assert copies == (13 if adding else 12), (suite, copies)
        title = 'Card Show' if adding else 'Card Expo'
        items = binders if adding else snapshot['wishlists']
        matches = [item for item in items if item['name']==title]
        assert len(matches)==1, (suite, title)
        cards = matches[0]['cards']
        assert [card['name'] for card in cards]==['Black Lotus'], (suite, title)
        if adding:
            assert cards[0]['quantity']==1 and matches[0]['description']=='Deck box'
        return {'name':title,'card':cards[0]['name'],'totalCopies':copies}
    names = [item['name'] for item in binders]
    creating = suite in ('create', 'custom')
    assert len(names) == (4 if creating else 3), (suite, names)
    assert 'Unsorted Library' in names and 'Trade Binder' in names, (suite, names)
    if suite == 'edit':
        edited = next(item for item in binders if item['id'] == 'sample-binder-1')
        assert edited['name'] == 'Favorites Binder 2' and edited['colorHex'] == '42A5F5'
        assert len(edited['cards']) == 7
    else:
        assert 'Favorites Binder' in names, (suite, names)
    if creating:
        title = 'Card Show' if suite == 'custom' else 'Lab picks'
        assert names.count(title) == 1, names
        created = next(item for item in binders if item['name'] == title)
        assert created['id'].startswith('local-binder-') and created['cards'] == []
        if suite == 'custom':
            assert created['colorHex'] == '1976D2' and created['description'] == 'Deck box'
            return {key:created[key] for key in ('name','description','colorHex','cards')}
        assert created['colorHex'] == '90CAF9' and not created.get('description')


def run(project,out,name,checks,reference=False):
    # A cold guest may need several seconds to seed its on-device library
    # and dismiss the launch screen, especially with a concurrent build.
    sequence=['wait 14','shot '+name+'-start.png','dump views '+name+'-start.txt']
    for key,_,actions,_ in checks:
        for action in actions:
            step=action if isinstance(action,str) else 'tap %d %d'%action
            sequence.extend([step,'wait 1.25'])
        sequence.extend(['shot '+key+'.png','dump views '+key+'.txt'])
    with TemporaryDirectory(prefix='apppath-app-') as tmp, (out/(name+'.log')).open('w') as log:
        env={k:v for k,v in os.environ.items() if k in ('PATH','LD_LIBRARY_PATH','LANG','LC_ALL','FONTCONFIG_PATH')}
        env.update(HOME=tmp,ISIM_DATA=tmp+'/device',XDG_RUNTIME_DIR=tmp,XDG_CACHE_HOME=tmp+'/cache',
                   XDG_CONFIG_HOME=tmp+'/config',XDG_DATA_HOME=tmp+'/data',TMPDIR=tmp)
        if reference:
            from isim_fonts import config
            env['FONTCONFIG_FILE'] = config(tmp)
        subprocess.run(['isim','run',project,'--headless','--os','26','--device','iphone16pro',
                        '--script','; '.join([*sequence,'quit'])],cwd=out,env=env,timeout=220,check=True,
                       stdout=log,stderr=subprocess.STDOUT)
        return check_saved_binders(Path(env['ISIM_DATA']), name)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project',type=Path,default=project_default)
    parser.add_argument('--out',type=Path,default=out_default)
    parser.add_argument('--reference', action='store_true', help='Use prepared SF Pro in these devices only')
    parser.add_argument('--plan',nargs='+',choices=[*plans,'custom',*card_plans],
                        help='Use binder-card wishlist-card wishlist-all for the extra local write tests')
    parser.add_argument('--review',action='store_true',help='Recheck saved view trees')
    parser.add_argument('--keep-going',action='store_true')
    args=parser.parse_args()
    out=args.out.resolve()
    out.mkdir(exist_ok=True,parents=True)
    states=[]
    missing=set()
    failed=[]
    custom=None
    custom_path=out/'custom.json'
    selected=args.plan or list(plans)
    if not args.plan and (not args.review or custom_path.exists()):
        selected.append('custom')
    available={**plans,'custom':custom_plan,**card_plans}
    for name in selected:
        checks=available[name]
        try:
            saved=None if args.review else run(args.project.resolve(),out,name,checks,args.reference)
            rows,icons=inspect(out,name,checks)
            if name=='custom' or name in card_plans:
                assert not icons,'Missing symbols '+str(icons)
                path=out/(name+'.json')
                if args.review:
                    record=json.loads(path.read_text())
                    assert record['states']==rows, name+' images or plan changed'
                else:
                    record={'saved':saved,'states':rows,'missingSymbols':icons}
                    path.write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n')
                if name=='custom':
                    custom=record
            else:
                states.extend(rows)
        except Exception as e:
            failed.append(name)
            print('FAILED',name,str(e)[:380],flush=True)
            if args.keep_going:continue
            raise
        missing.update(icons)
        print('OK',name,len(rows),'states, missing images',icons,flush=True)
    if failed:raise SystemExit('Failed '+', '.join(failed))
    if len(states)==sum(len(s) for s in plans.values()):
        assert len(set(s['id'] for s in states))==len(states)
        assert not missing,'Missing symbols '+str(missing)
        data={'runtime':'isim 0.36.0','device':'iphone16pro','os':26,'missingSymbols':sorted(missing),'states':states}
        if args.reference:data['font']='SF Pro Graded'
        if custom:data['customBinder']=custom
        (out/'tests.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
        print('PASS',len(states),'states in',len(plans),'isolated sessions')
        if custom:print('PASS',len(custom['states']),'more states in the custom binder session')


if __name__=='__main__':
    main()
