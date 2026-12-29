#!/usr/bin/env python3
"""Run the optional two-device preview locally, without a public server or downloads."""
import argparse
import hashlib
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tarfile
import tempfile

RELEASE = 'isim-0.36.0-linux-x86_64'
SHA256 = 'd8c53a24daa9eddbad0bc8e51efe93d3854c9f2d868f3d7f452102aa34746520'
HERE = Path(__file__).resolve().parent


def find_root():
    for p in (HERE / 'apppath', HERE, *HERE.parents):
        if (p / 'scripts/apps/research/isim-live.py').is_file():
            return p
    return Path.cwd()


def runtime_dir():
    memory = Path('/dev/shm')
    if (memory.is_dir() and os.access(memory, os.W_OK)
            and not os.statvfs(memory).f_flag & getattr(os, 'ST_NOEXEC', 8)
            and shutil.disk_usage(memory).free > 750 * 1024 * 1024):
        return memory
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=find_root(), help='AppPath checkout')
    parser.add_argument('--port', type=int, default=0, help='Use 0 to select a free loopback port')
    parser.add_argument('--folder', type=Path, help='Directory with AppPath-lab.html')
    parser.add_argument('--work', type=Path, help='Folder with the three built demos')
    parser.add_argument('--isim', type=Path, help='Installed isim executable')
    parser.add_argument('--system-fonts', action='store_true', help='Use the default isim fonts even with the private review')
    parser.add_argument('--archive', type=Path, help='Official isim v0.36.0 Linux x86_64 archive')
    args = parser.parse_args()
    root = args.root.resolve()
    script = root / 'scripts/apps/research/isim-live.py'
    if not script.is_file():
        parser.error('Supply --root with the AppPath checkout containing isim-live.py')
    if sys.platform != 'linux' or platform.machine() != 'x86_64':
        parser.error('The device builds require Linux x86_64. Open AppPath-lab.html for the browser previews.')
    if not 0 <= args.port < 65536:
        parser.error('Choose a valid loopback port')
    folder = args.folder or (HERE if (HERE / 'AppPath-lab.html').is_file() else root / 'dist')
    if not (folder / 'AppPath-lab.html').is_file():
        parser.error('Use --folder to point to your copy of AppPath-lab.html')
    work = args.work or root / 'dist/new/isim/projects'
    archive = args.archive or root / '.runtimes/exploration/work/isim-releases/isim.tar.gz'
    tool = args.isim
    if not tool and not args.archive and not archive.is_file():
        installed = shutil.which('isim')
        if installed:
            tool = Path(installed)
    with tempfile.TemporaryDirectory(prefix='apppath-isim-', dir=runtime_dir()) as directory:
        if not tool:
            if not archive.is_file():
                parser.error('Use --isim or supply the official ' + RELEASE + '.tar.gz with --archive')
            if not hasattr(tarfile, 'data_filter') or not hasattr(hashlib, 'file_digest'):
                parser.error('Use Python 3.12+ or pass an installed isim with --isim')
            with archive.open('rb') as src:
                if hashlib.file_digest(src, 'sha256').hexdigest() != SHA256:
                    parser.error('The isim archive does not match the official v0.36.0 Linux x86_64 digest')
                src.seek(0)
                with tarfile.open(fileobj=src, mode='r:gz') as package:
                    package.extractall(directory, filter='data')
            tool = Path(directory) / RELEASE / 'bin/isim'
        if not tool.is_file() or not os.access(tool, os.X_OK):
            parser.error('Cannot execute the local isim runtime')
        print('Local only. Open the address below in a browser on this computer. Press Ctrl+C here to stop.', flush=True)
        cmd = [sys.executable, str(script), '--port', str(args.port), '--folder', str(folder.resolve()),
               '--work', str(work.resolve()), '--isim', str(tool.resolve())]
        face = root / 'dist/new/reference/isim/fonts/Reference.ttf'
        if not args.system_fonts and face.is_file() and (folder / 'TCGer-SF.html').is_file():
            cmd.append('--reference')
            print('Using SF Pro for these local device sessions.', flush=True)
        process = subprocess.Popen(cmd)
        try:
            return process.wait()
        except KeyboardInterrupt:
            try:
                process.wait(timeout=12)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait()
            return 0


if __name__ == '__main__':
    raise SystemExit(main())
