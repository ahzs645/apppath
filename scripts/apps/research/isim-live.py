"""Serve an optional, private connection to two headless isim test devices.

Only serves the lab files, only on loopback. Each tab gets its own keyed
sessions. Accept only touch coordinates and short plain sample names.
"""
import argparse
import base64
import hmac
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
from threading import Lock
import time
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[3]
ALLOWED={'cards':'CardTest','tabs':'PGControls','test':'Sample'}
COMPANIONS = {'TCGer-local.html', 'TCGer-SF.html'}
FILES = {'AppPath-lab.html', 'AppPath-Glass.html', 'AppPath-results.html', 'PGMaps-guide.html'} | COMPANIONS
LINE=re.compile(r'^(\s*)(\S+) \(([-\d.]+) ([-\d.]+); ([-\d.]+) x ([-\d.]+)\)(.*)')
WIDTH=402
HEIGHT=874


def targets(text):
    """Recover focus targets from the actual view hierarchy for keyboard users."""
    stack=[]
    rows=[]
    reading=[]
    keyboard=False
    for line in text.splitlines():
        found=LINE.match(line)
        if not found:continue
        indent,kind,x,y,w,h,extra=found.groups()
        depth=len(indent)//2
        del stack[depth:]
        x,y,w,h=map(float,(x,y,w,h))
        parent=stack[-1] if stack else None
        # A pushed page can leave the previous host mounted for one frame.
        # A presented sheet, too, blocks input for the entire screen below.
        if kind=='__IsimTransitionView' and 'id=isim-presentation' in extra and ' hidden' not in extra:
            rows.clear()
            reading.clear()
        if kind=='__IsimKeyboardWindow' and ' hidden' not in extra:
            keyboard=True
        if parent:
            x+=parent['x']
            y+=parent['y']
        visible=' hidden' not in extra and (not parent or parent['visible'])
        x0,y0,x1,y1=parent['clip'] if parent else (0,0,WIDTH,HEIGHT)
        left,top,right,bottom=max(x,x0),max(y,y0),min(x+w,x1),min(y+h,y1)
        clip=(x0,y0,x1,y1)
        if kind.endswith(('ScrollView','SUIListScroll')):
            clip=(left,top,right,bottom)
            offset=re.search('offset ([-0-9.]+),',extra)
            if offset:y-=float(offset[1])
        node={'x':x,'y':y,'visible':visible,'clip':clip,'kind':kind}
        if visible and parent and parent['kind'].endswith('SUINavStackView') and w>=WIDTH and h>HEIGHT*0.6:
            del rows[parent.setdefault('base',len(rows)):]
            del reading[parent.setdefault('start',len(reading)):]
        stack.append(node)
        if not visible or right<=left or bottom<=top:continue
        if kind.endswith(('SUIControl','SUISwitch','TabButton','UIButton')):
            item=dict(x=round(left),y=round(top),w=round(right-left),h=round(bottom-top),label='')
            node['button']=item
            rows.append(item)
            if kind.endswith('TabButton'):
                tab=re.search(r'id=tab-([0-3])',extra)
                if tab:item['label']=['Explore','Maps','Saved','Field'][int(tab[1])]
            if kind.endswith('SUISwitch'):
                item['label']='Show pricing, '+('on' if 'text=on' in extra else 'off')
        label=extra.partition(' text=')[2].strip()
        if label and kind.endswith(('Label','UIButton')):
            if label not in reading:reading.append(label)
            for entry in reversed(stack):
                if 'button' in entry:
                    button=entry['button']
                    if not button['label']:button['label']=label
                    break
    return {'labels':reading[:70],'keyboard':keyboard,'targets':[r for r in rows if r['label'] and r['w']>3 and r['h']>3]}


def gesture(points, *, project=False):
    if not isinstance(points,list) or len(points) not in (2,4):raise ValueError()
    if not all(type(n) is int and 0<=n<(HEIGHT if i%2 else WIDTH) for i,n in enumerate(points)):
        raise ValueError()
    numbers=' '.join(str(n) for n in points)
    if len(points)==2:
        return 'tap '+numbers+('; wait 1.25' if project else '; wait 0.46')
    return 'swipe '+numbers+' 0.36; wait 0.78'


class Device:
    def __init__(self,tool,project,reference=False):
        self.tmp=tempfile.TemporaryDirectory(prefix='apppath-device-')
        self.work=Path(self.tmp.name)
        self.seq=0
        self.last=time.monotonic()
        self.id=secrets.token_hex(12)
        fifo=self.work/'control'
        os.mkfifo(fifo,0o600)
        self.fd=os.open(fifo,os.O_RDWR|os.O_NONBLOCK)
        self.process=None
        self.app=project.stem
        self.keyboard=False
        try:
            env={k:v for k,v in os.environ.items() if k in ('PATH','LD_LIBRARY_PATH','LANG','LC_ALL','FONTCONFIG_PATH')}
            env.update(HOME=str(self.work),ISIM_DATA=str(self.work/'device'),
                       XDG_RUNTIME_DIR=str(self.work),XDG_CACHE_HOME=str(self.work/'cache'),
                       XDG_CONFIG_HOME=str(self.work/'config'),XDG_DATA_HOME=str(self.work/'data'),
                       TMPDIR=str(self.work))
            if reference:
                from isim_fonts import config
                env['FONTCONFIG_FILE'] = config(self.work)
            with (self.work/'log').open('w') as log:
                self.process=subprocess.Popen([tool,'run',project,'--headless','--device','iphone16pro',
                       '--os','26','--control',fifo],cwd=self.work,env=env,stdout=log,stderr=subprocess.STDOUT)
        except Exception:
            self.close()
            raise

    def close(self):
        try:
            if self.process and self.process.poll() is None:
                try:os.write(self.fd,b'quit\n')
                except OSError:pass
                try:self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.terminate()
                    try:self.process.wait(timeout=2)
                    except subprocess.TimeoutExpired:
                        self.process.kill()
                        self.process.wait()
        finally:
            os.close(self.fd)
            self.tmp.cleanup()

    def draw(self,command):
        self.seq+=1
        stamp=str(self.seq)
        png=self.work/(stamp+'.png')
        dump=self.work/(stamp+'.txt')
        op=f'{command}; shot {png}; dump views {dump}\n'
        os.write(self.fd,op.encode('ascii'))
        deadline=time.monotonic()+(50 if self.app=='TCGer' else 23)
        while time.monotonic()<deadline:
            if self.process.poll() is not None:break
            if dump.exists() and dump.stat().st_size and png.exists():
                data=png.read_bytes()
                if data[-8:-4]==b'IEND':
                    time.sleep(0.02)
                    text=dump.read_text(errors='replace')
                    self.last=time.monotonic()
                    png.unlink()
                    dump.unlink()
                    visible=targets(text)
                    self.keyboard=visible['keyboard']
                    return {'session':self.id,'frame':base64.b64encode(data).decode('ascii'),
                            'number':self.seq,**visible}
            time.sleep(0.04)
        raise RuntimeError('No frame from isim')


class Session:
    def __init__(self):
        self.lock=Lock()
        self.device=None

    def stop(self):
        if self.device:
            self.device.close()
            self.device=None

    def act(self,req,server):
        with self.lock:
            if req.get('open') in server.projects:
                self.stop()
                self.device=Device(server.tool,server.projects[req['open']],server.reference)
                # Library seeding runs asynchronously behind the launch screen.
                try:return self.device.draw('wait 9' if req['open']=='ios' else 'wait 1.7')
                except Exception:
                    self.stop()
                    raise
            if req.get('close') is True:
                # Switching previews can let open arrive before the previous
                # keepalive close. Closing an expired device is a no-op and
                # must never close the new one occupying the same slot.
                key = req.get('session')
                if not isinstance(key, str) or not re.fullmatch('[0-9a-f]{24}', key):
                    raise ValueError()
                if self.device and self.device.id == key:
                    self.stop()
                return {'closed':True}
            if not self.device or req.get('session')!=self.device.id:raise ValueError()
            if 'text' in req:
                value=req['text']
                if (self.device.app!='TCGer' or not self.device.keyboard or not isinstance(value,str)
                     or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9 .,\\-]{0,47}',value)):
                    raise ValueError()
                return self.device.draw('type '+value+'; wait 1.25')
            return self.device.draw(gesture(req.get('points'),project=self.device.app=='TCGer'))


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass

    def local(self):
        return self.headers.get('Host')==self.server.address

    def reply(self,mime,body=b'',status=200,source=None):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)+(os.fstat(source.fileno()).st_size-source.tell() if source else 0)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        embedded = urlsplit(self.path).path[1:] in COMPANIONS
        self.send_header('Content-Security-Policy',"frame-ancestors 'self'" if embedded else "frame-ancestors 'none'")
        self.end_headers()
        try:
            self.wfile.write(body)
            if source:shutil.copyfileobj(source,self.wfile,length=256*1024)
        except (BrokenPipeError,ConnectionResetError):pass

    def do_GET(self):
        if not self.local():return self.send_error(403)
        path=urlsplit(self.path).path
        if path=='/favicon.ico':return self.reply('image/x-icon',status=204)
        name='AppPath-lab.html' if path=='/' else path[1:]
        if name not in FILES:return self.send_error(404)
        file=self.server.folder/name
        if file.is_symlink() or not file.is_file():return self.send_error(404)
        with file.open('rb') as src:
            head=b''
            if name=='AppPath-lab.html':
                prefix=src.read(256)
                marker=b'<html lang="en">'
                if marker not in prefix:return self.send_error(500)
                flag='1' if 'ios' in self.server.projects else '0'
                tag='<meta name="local-isim" data-ios="'+flag+'" content="'+self.server.key+'">'
                head=prefix.replace(marker,marker+tag.encode())
            self.reply('text/html; charset=utf-8',head,source=src)

    def do_POST(self):
        if (self.path!='/device' or not self.local() or self.headers.get('Origin')!='http://'+self.server.address
            or not hmac.compare_digest(self.headers.get('X-AppPath','').encode(),self.server.key.encode())):
            return self.send_error(403)
        try:
            length=int(self.headers.get('Content-Length','0'))
            if length<=0 or length>512 or self.headers.get_content_type()!='application/json':raise ValueError()
            obj=json.loads(self.rfile.read(length))
            if not isinstance(obj,dict) or type(obj.get('slot')) is not int or obj['slot'] not in (0,1):
                raise ValueError()
            result=self.server.slots[obj['slot']].act(obj,self.server)
        except (ValueError,TypeError):return self.send_error(400)
        except (RuntimeError,OSError,subprocess.SubprocessError):return self.send_error(503)
        self.reply('application/json',json.dumps(result).encode())


class LocalServer(ThreadingHTTPServer):
    daemon_threads=True
    def service_actions(self):
        for slot in self.slots:
            if slot.lock.acquire(blocking=False):
                try:
                    if slot.device and time.monotonic()-slot.device.last>900:slot.stop()
                finally:slot.lock.release()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=ROOT/'dist')
    parser.add_argument('--work',type=Path,default=ROOT/'dist/new/isim/projects')
    parser.add_argument('--port',type=int,default=0)
    parser.add_argument('--isim',default='isim')
    parser.add_argument('--reference',action='store_true',help='Use the private SF Pro build for local devices')
    args=parser.parse_args()
    tool=shutil.which(args.isim)
    if not tool:parser.error('Install isim 0.36.0 or use --isim /path/to/bin/isim')
    if not (args.folder/'AppPath-lab.html').is_file():parser.error('Supply --folder with AppPath-lab.html')
    with LocalServer(('127.0.0.1',args.port),Handler) as server:
        server.reference=args.reference
        if args.reference:
            from isim_fonts import FACE
            if not FACE.is_file():parser.error('Prepare the private typeface with isim_fonts.py first')
        server.tool=str(Path(tool).absolute())
        server.projects={key:args.work.resolve()/name/'build'/(name+'.app') for key,name in ALLOWED.items()}
        for app in server.projects.values():
            if not (app/'Info.plist').is_file():parser.error('First build the three demos with test-isim.py --work '+str(args.work))
        project=args.work.resolve()/'TCGer/build/TCGer.app'
        if (project/'Info.plist').is_file() and (project/'TCGer').is_file():
            server.projects['ios']=project
        server.folder=args.folder.resolve()
        server.slots=[Session(),Session()]
        server.key=secrets.token_hex(24)
        server.address='127.0.0.1:'+str(server.server_port)
        first='devices' if 'ios' in server.projects else 'hybrid'
        print('http://'+server.address+'/AppPath-lab.html?compare='+first,flush=True)
        try:server.serve_forever()
        except KeyboardInterrupt:pass
        finally:
            for slot in server.slots:
                with slot.lock:slot.stop()


if __name__=='__main__':main()
