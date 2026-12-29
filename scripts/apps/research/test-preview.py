"""Run with python3 -B scripts/apps/research/test-preview.py [--folder DIR]."""
from base64 import b64decode, b64encode
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest import TestCase, main
import argparse
import gzip
import hashlib
import json
import sys

import preview


class Loopback(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.file = self.folder / 'AppPath-Glass.html'
        srv = ThreadingHTTPServer(('127.0.0.1', 0), preview.Handler)
        self.addCleanup(srv.server_close)
        self.port = srv.server_port
        srv.authorities = {'127.0.0.1:' + str(self.port)}
        srv.base = self.folder
        srv.daemon_threads = True
        t = Thread(target=srv.serve_forever, args=(0.025,), daemon=True)
        t.start()
        self.addCleanup(t.join)
        self.addCleanup(srv.shutdown)
        self.server = srv
        self.gzip = gzip.compress(b'Test sample')
        self.key = hashlib.sha256(self.gzip).hexdigest()
        self.begin = '<!doctype html>\n<!-- Résumé -->\n<script>const files='.encode()
        self.end = b';</script>'
        self.write()

    def write(self, value=None, bounds=None):
        data = b64encode(self.gzip) if value is None else value
        large = b'{"file":"' + data + b'"}'
        ranges = {self.key: (large.index(data), len(data)) if bounds is None else bounds}
        table = json.dumps([len(self.begin), len(large), ranges]).encode()
        self.file.write_bytes(b'<!-- AppPath kit 1 ' + table + b' -->\n' + self.begin + large + self.end)

    def get(self, url='/', status=200, method='GET', **headers):
        conn = HTTPConnection('127.0.0.1', self.port, timeout=30)
        try:
            conn.request(method, url, headers=headers)
            res = conn.getresponse()
            self.assertEqual(res.status, status, url)
            blob = res.read()
            if status == 200:
                self.assertEqual(res.getheader('Cache-Control'), 'private, no-store')
                self.assertEqual(res.getheader('Cross-Origin-Resource-Policy'), 'same-origin')
                self.assertEqual(res.getheader('X-Content-Type-Options'), 'nosniff')
                if method == 'GET':
                    self.assertEqual(int(res.getheader('Content-Length')), len(blob))
            return blob, res.headers
        finally:
            conn.close()

    def test_view_and_bytes(self):
        for url in ['/', '/AppPath-Glass.html?page=explore', '/?tcger=store&focus=1']:
            html, headers = self.get(url)
            self.assertEqual(html, self.begin + b'null' + self.end)
            self.assertEqual(headers.get_content_type(), 'text/html')
        url = '/AppPath-Glass.html?asset=' + self.key
        blob, headers = self.get(url)
        self.assertEqual(blob, self.gzip)
        self.assertEqual(headers.get_content_type(), 'application/octet-stream')
        empty, meta = self.get(url, method='HEAD')
        self.assertEqual(empty, b'')
        self.assertEqual(meta['Content-Length'], str(len(blob)))

    def test_unknown_and_damaged_files(self):
        for key in ['', '../', 'e'*64, self.key + '&x', self.key.upper()]:
            self.get('/?asset=' + key, 404)
        for bounds in [(-1, 23), (2, -15), (10, 90000), ('3', 2), (True, 1)]:
            self.write(bounds=bounds)
            self.get('/?asset=' + self.key, 404)
        for value in [b'123:', b64encode(b'fake'), b64encode(gzip.compress(b'new'))]:
            self.write(value)
            self.get('/?asset=' + self.key, 404)
        self.file.write_bytes(b'<!-- AppPath kit 1 [] -->\n')
        self.get('/', 404)

    def test_boundary(self):
        self.get('/', 403, Host='example.org')
        self.get('/?asset=' + self.key, 403, **{'Sec-Fetch-Site':'cross-site'})
        self.get('/not-a-page', 404)
        (self.folder / 'TCGer-SF.html').symlink_to(self.file)
        self.get('/TCGer-SF.html', 404)

    def test_earlier_file(self):
        self.file.write_bytes(self.begin + self.end)
        self.assertEqual(self.get('/')[0], self.begin + self.end)
        self.get('/?asset=' + self.key, 404)

    def test_optional_swift_shell(self):
        self.file = self.folder / 'TCGer-Store.html'
        self.gzip = b'\0asm\1\0\0\0'
        self.key = hashlib.sha256(self.gzip).hexdigest()
        self.write()
        self.file.write_bytes(self.file.read_bytes().replace(b'kit 1', b'swift 1'))
        path = '/TCGer-Store.html'
        for suffix in ('', '?shell=0', '?shell=1&unexpected=yes'):
            self.assertEqual(self.get(path + suffix)[0], self.file.read_bytes())
        self.assertEqual(self.get(path + '?shell=1')[0], self.begin + b'null' + self.end)
        self.assertEqual(self.get(path + '?asset=' + self.key)[0], self.gzip)
        self.get(path + '?asset=' + self.key[::-1], 404)
        self.file.write_bytes(self.file.read_bytes().replace(b64encode(self.gzip), b64encode(b'incorrect')))
        self.get(path + '?asset=' + self.key, 404)
        self.file.write_bytes(b'<!-- AppPath swift 1 [null,0,[]] -->\n')
        self.get(path + '?shell=1', 404)

    def test_distribution(self):
        if folder is None:
            self.skipTest('Optional built HTML. Use --folder to check it.')
        self.server.base = folder
        self.check_package('AppPath-Glass.html', False)
        for name in ('TCGer-Store.html', 'TCGer-SF.html'):
            if (folder / name).exists():
                self.check_package(name, True)

    def check_package(self, name, swift):
        raw = (folder / name).read_bytes()
        line, html = raw.split(b'\n', 1)
        marker = b'<!-- AppPath swift 1 ' if swift else b'<!-- AppPath kit 1 '
        self.assertTrue(line.startswith(marker))
        prefix, total, index = json.loads(line[len(marker):-4])
        data = json.loads(html[prefix:prefix+total])
        resources = {hashlib.sha256(b64decode(v, validate=True)).hexdigest() for v in data.values()}
        self.assertEqual(set(index), resources)
        self.assertGreater(len(resources), 2)
        del data
        served = self.get('/' + name + '?shell=1' if swift else '/')[0]
        self.assertLess(len(served), len(raw) // 4)
        self.assertEqual(served, html[:prefix] + b'null' + html[prefix+total:])
        length = len(raw)
        del raw, html

        def check(key):
            blob, headers = self.get('/' + name + '?asset=' + key)
            self.assertEqual(hashlib.sha256(blob).hexdigest(), key)
            self.assertGreater(len(blob) if swift else len(gzip.decompress(blob)), 0)

        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(check, resources))
        print(name, 'checked', len(resources), 'files.', len(served), 'bytes for the page,', length, 'as a standalone.')


folder = None
if __name__ == '__main__':
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument('--folder', type=Path)
    args, rest = parser.parse_known_args()
    folder = args.folder
    main(argv=[sys.argv[0], *rest])
