"""Serve the private test fonts and public snapshots in memory on loopback."""
import argparse
from base64 import b64encode
from functools import partial
from hashlib import sha256
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from io import BytesIO
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

here = Path(__file__).resolve().parent


def hooks(reference):
    known = json.loads((here / 'references.json').read_text())

    def font(name):
        source = (reference / name).read_bytes()
        if known.get(sha256(source).hexdigest()) != name:
            raise ValueError('Check reference ' + name)
        return b64encode(source).decode('ascii')

    return ("""
;(()=>{
 const bytes=value=>Uint8Array.fromBase64?Uint8Array.fromBase64(value):
    Uint8Array.from(atob(value),ch=>ch.charCodeAt(0));
 const initial=window.AppPathDevice;
 window.AppPathDevice={...initial,initialize:(m,o)=>initial.initialize(m,
   {...o,time:'7:27',fonts:{primary:bytes('%s'),fallback:bytes('%s')}})};
})();
""" % (font('graded.woff2'), font('boot.woff2'))).encode()


class Private(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def resource(self, content, mime):
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.end_headers()
        return BytesIO(content)

    def send_head(self):
        if (self.headers.get('Host') != '127.0.0.1:' + str(self.server.server_port)
                or self.headers.get('Sec-Fetch-Site') == 'cross-site'):
            self.send_error(403)
            return
        url = urlsplit(self.path).path
        if url == '/bc-air-archive.json' and self.server.air.is_file():
            return self.resource(self.server.air.read_bytes(), 'application/json')
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(self.directory) or (path.is_dir() and not (path / 'index.html').is_file()):
            self.send_error(404)
            return
        if url == '/lab/mobile/device.js':
            return self.resource(path.read_bytes() + self.server.hook, 'text/javascript')
        return super().send_head()

    def list_directory(self, path):
        self.send_error(403)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4683)
    parser.add_argument('--pages', type=Path, default=Path('dist/pages'))
    parser.add_argument('--inputs', type=Path, default=Path('dist/new'))
    args = parser.parse_args()
    if os.environ.get('APPPATH_PRIVATE_REFERENCE') != '1':
        parser.error('Enable local visual checks with APPPATH_PRIVATE_REFERENCE=1')
    if not (args.pages / 'lab/mobile/device.js').is_file():
        parser.error('Build the mobile lab first')
    handler = partial(Private, directory=str(args.pages.resolve()))
    server = ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    server.hook = hooks(args.inputs / 'reference')
    server.air = args.inputs / 'air/stations.json'
    if server.air.is_file():
        server.hook += (here / 'air-history.js').read_bytes() + b"""
if(location.pathname.includes('/pgmaps-')){
 window.installAirArchive(async()=>await (await fetch('/bc-air-archive.json')).json());
}
"""
    print('Private test server on http://127.0.0.1:' + str(server.server_port), flush=True)
    server.serve_forever()
