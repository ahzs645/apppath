#!/usr/bin/env python3
"""Review the browser files on this computer. No package or account required.

The listed local HTML files are the only resources served. The connection
belongs to the browser review and has no access to the Linux device API.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import base64
import hashlib
import io
import json
import os
import re
import shutil


PAGES = {'AppPath-Glass.html', 'TCGer-SF.html', 'TCGer-Store.html', 'AppPath-lab.html', 'AppPath-Views.html',
         'AppPath-results.html', 'PGMaps-guide.html'}


def phone(source, key=None, swift=False):
    """Leave earlier previews untouched. Only expose verified indexed resources."""
    line = source.readline(256 * 1024)
    marker = b'<!-- AppPath swift 1 ' if swift else b'<!-- AppPath kit 1 '
    if not line.startswith(marker):
        if key is not None:
            raise ValueError('No resource index')
        source.seek(0)
        return None
    if not line.endswith(b' -->\n'):
        raise ValueError('Invalid app archive')
    prefix, total, ranges = json.loads(line[len(marker):-5])
    if type(prefix) is not int or type(total) is not int or not isinstance(ranges, dict):
        raise ValueError('Invalid app archive')
    start = len(line) + prefix
    length = os.fstat(source.fileno()).st_size
    if not (0 < prefix < 8 * 1024 * 1024 and total >= 2 and 0 < length - start - total < 1048576):
        raise ValueError('Check the app file')
    if key is None:
        content = source.read(prefix)
        source.seek(start + total)
        return content + b'null' + source.read(), 'text/html; charset=utf-8'
    if not re.fullmatch(r'[a-f0-9]{64}', key) or key not in ranges:
        raise ValueError('Unknown resource')
    offset, size = ranges[key]
    if (type(offset) is not int or type(size) is not int
            or not (0 < offset and 0 < size < 96 * 1024 * 1024 and offset + size < total)):
        raise ValueError('Invalid resource range')
    source.seek(start + offset)
    data = base64.b64decode(source.read(size), validate=True)
    if (not swift and not data.startswith(b'\x1f\x8b')) or hashlib.sha256(data).hexdigest() != key:
        raise ValueError('Incorrect resource')
    return data, 'application/octet-stream'


def gallery(source, key):
    """Read one capture or skip the inline pictures during startup."""
    line = source.readline(256 * 1024)
    marker = b'<!-- AppPath views 1 '
    if not line.startswith(marker) or not line.endswith(b' -->\n'):
        raise ValueError('Invalid screen archive')
    prefix, total, offsets = json.loads(line[len(marker):-5])
    start = len(line) + prefix
    length = os.fstat(source.fileno()).st_size
    if not (0 < prefix < 8 * 1024 * 1024 and total > 0 and 0 < length - start - total < 1048576):
        raise ValueError('Check the gallery file')
    if key:
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', key) or key not in offsets:
            raise ValueError('Unknown screen')
        offset, size = offsets[key]
        if not (0 <= offset and 0 < size < 12582912 and offset + size <= total):
            raise ValueError('Check the gallery entry')
        source.seek(start + offset)
        data = base64.b64decode(source.read(size), validate=True)
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('Expected a screen capture')
        return data, 'image/png'
    content = source.read(prefix)
    source.seek(start + total)
    return content + b'<span id="served" hidden></span>' + source.read(), 'text/html; charset=utf-8'


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_HEAD(self):
        self.send_page(False)

    def do_GET(self):
        self.send_page(True)

    def send_page(self, body):
        if self.headers.get('Host') not in self.server.authorities:
            return self.send_error(403)
        if (self.headers.get('Sec-Fetch-Site') == 'cross-site'
                and self.headers.get('Sec-Fetch-Dest') != 'document'):
            return self.send_error(403)
        target = urlsplit(self.path)
        path = target.path
        if path == '/favicon.ico':
            self.send_response(204)
            self.end_headers()
            return
        name = 'AppPath-Glass.html' if path == '/' else path[1:]
        if name not in PAGES:
            return self.send_error(404)
        page = self.server.base / name
        if page.is_symlink() or not page.is_file():
            return self.send_error(404, 'Keep the browser files in the same folder')
        with page.open('rb') as source:
            mime = 'text/html; charset=utf-8'
            size = os.fstat(source.fileno()).st_size
            swift = name in ('TCGer-Store.html', 'TCGer-SF.html')
            if name == 'AppPath-Glass.html' or (swift and (
                    target.query == 'shell=1' or target.query.startswith('asset='))):
                key = target.query[6:] if target.query.startswith('asset=') else None
                try:
                    result = phone(source, key, swift)
                except (ValueError, KeyError, TypeError, IndexError):
                    return self.send_error(404, 'Unknown app resource')
                if result is not None:
                    data, mime = result
                    source, size = io.BytesIO(data), len(data)
            elif name == 'AppPath-Views.html':
                key = target.query[6:] if target.query.startswith('image=') else ''
                try:
                    data, mime = gallery(source, key)
                except (ValueError, KeyError, TypeError, IndexError):
                    return self.send_error(404, 'Unknown screen')
                source, size = io.BytesIO(data), len(data)
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(size))
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Content-Security-Policy', "frame-ancestors 'self'")
            self.end_headers()
            if body:
                try:
                    shutil.copyfileobj(source, self.wfile, length=256*1024)
                except (BrokenPipeError, ConnectionResetError):
                    pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder', type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--forwarded-port', type=int, action='append',default=[],help='The client loopback port for a private SSH forward')
    args = parser.parse_args()
    if not (args.folder / 'AppPath-Glass.html').is_file():
        parser.error('Keep this script beside AppPath-Glass.html or specify --folder')
    if not 0 <= args.port <= 65535:
        parser.error('Invalid port')
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.base = args.folder.resolve()
        port = server.server_port
        server.authorities = {f'{host}:{p}' for p in (port, *args.forwarded_port)
                              if p for host in ('127.0.0.1', 'localhost', '[::1]')}
        print(f'Open http://127.0.0.1:{port}/ on this computer. Press Ctrl+C here to stop.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
