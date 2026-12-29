"""Recompile identifier call sites from a trusted local SwiftAnywhere build.

Supply the matching SwiftShot 0.1.0 install, frontend-template.json, input file
list, and object list from a full TCGer build. The latter may begin with SDK
dependencies. The last N object paths must match the N inputs by name and
order. Use a fresh output directory, or resume the same inputs there.

Only app files containing reviewed calls are copied. Original sources, SDK
interfaces and original objects stay unchanged. Pair the resulting apps.rsp
with the snapshot build from swift_menu.py --identifiers in swift_relink.py.
"""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shlex
import subprocess

from swift_ax import identifiers, call_sites


def prepare(files, objects, work, compiler):
    names = [Path(s) for s in files.read_text().splitlines()]
    compiled = list(map(Path, shlex.split(objects.read_text())))[-len(names):]
    if (not names or len(names) != len(compiled) or len(set(p.stem for p in names)) != len(names)
            or any(n.stem != o.stem or n.suffix != '.swift' or o.suffix != '.o'
                   for n, o in zip(names, compiled))):
        raise ValueError("Check source and object order")
    for path in names + compiled:
        if not path.is_absolute() or not path.is_file() or path.resolve().is_relative_to(work):
            raise ValueError("Select an independent directory for the instrumented app")
    changes = {}
    digest = sha256()
    sources = {p.name: p.read_text() for p in names}
    sites = call_sites({k: s for k, s in sources.items() if "accessibilityIdentifier" in s}, compiler)
    for i, path in enumerate(names):
        source = sources[path.name]
        digest.update(os.fsencode(path))
        digest.update(source.encode())
        revised = identifiers(source, sites.get(path.name, []))
        if revised == source:
            continue
        key = path.stem
        if not re.fullmatch('[A-Za-z][A-Za-z0-9_]*', key):
            raise ValueError("Unknown app source name")
        # Avoid collisions between private View extensions from different files.
        for token in ("AppPathLayoutID", "appPathLayoutIdentifier"):
            revised = revised.replace(token, token + "_" + key)
        changes[key] = revised
        digest.update(revised.encode())
        names[i], compiled[i] = work / path.name, work / compiled[i].name
    if not changes:
        raise ValueError("No matching sources were found")
    return digest.hexdigest(), names, compiled, changes


def check_outputs(work, signature, names, objects, changes):
    """Reject an obsolete or incomplete staged build without changing it."""
    expected = {
        '.apppath-ax': signature,
        'files': '\n'.join(map(str, names)) + '\n',
        'apps.rsp': '\n'.join(shlex.quote(str(p)) for p in objects) + '\n',
        **{key + '.swift': source for key, source in changes.items()}
    }
    for key, value in expected.items():
        path = work / key
        if not path.is_file() or path.read_bytes() != value.encode():
            raise ValueError(f"Missing or out of date: {key}")
    for key in changes:
        primary, output = work / (key + '.swift'), work / (key + '.o')
        if (not output.is_file() or not output.stat().st_size
                or output.stat().st_mtime_ns <= primary.stat().st_mtime_ns):
            raise ValueError(f"Missing or stale instrumented object: {key}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("shot", "template", "files", "objects", "work"):
        parser.add_argument("--" + key, type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--list", action="store_true", help="Check the inputs without writing files")
    mode.add_argument("--check", action="store_true", help="Verify an existing build against the original inputs")
    args = parser.parse_args()
    work, shot, template = args.work.resolve(), args.shot.resolve(), args.template.resolve()
    for source in (shot, template.parent, args.files.resolve().parent, args.objects.resolve().parent):
        if source.is_relative_to(work) or work.is_relative_to(source):
            parser.error("Use a separate staging folder")
    digest, names, objects, changes = prepare(args.files, args.objects, work, shot / "toolchain/usr/bin/swiftc")
    recipe = json.loads(template.read_text())['args']
    if (Path(recipe[0]).resolve() != (shot / 'toolchain/usr/bin/swift-frontend').resolve()
            or not all(recipe.count(x) == 1 for x in ('@FILELIST', '@PRIMARY', '@DEPS', '@OBJ'))
            or '-Onone' not in recipe or 'TCGer' not in recipe):
        parser.error("Expected the TCGer per-file frontend template from this installation")
    print("Instrumenting", len(changes), "of", len(names), "files", flush=True)
    if args.list:
        print(*changes)
        return
    os.umask(0o077)
    signature = sha256((digest + template.read_text() + args.objects.read_text()).encode()).hexdigest()
    stamp = work / '.apppath-ax'
    if args.check:
        check_outputs(work, signature, names, objects, changes)
        print("Verified", work / 'apps.rsp')
        return
    if work.exists() and any(work.iterdir()) and (not stamp.is_file() or stamp.read_text() != signature):
        parser.error("Select a new staging folder for these inputs")
    work.mkdir(exist_ok=True, parents=True)
    stamp.write_text(signature)
    for key, source in changes.items():
        file = work / (key + '.swift')
        if not file.exists() or file.read_text() != source:
            file.write_text(source)
    (work / 'files').write_text('\n'.join(map(str, names)) + '\n')
    environment = dict(os.environ, SDKROOT=str(shot / 'sysroot'), TMPDIR=str(work), HOME=str(work))
    for i, key in enumerate(changes, 1):
        output = work / (key + '.o')
        primary = work / (key + '.swift')
        if output.is_file() and output.stat().st_size > 0 and output.stat().st_mtime_ns > primary.stat().st_mtime_ns:
            continue
        print(f'[{i}/{len(changes)}]', key, flush=True)
        tmp = work / (key + '.next.o')
        tokens = {'@FILELIST': work / 'files', '@PRIMARY': primary,
                  '@DEPS': work / (key + '.swiftdeps'), '@OBJ': tmp}
        command = [str(tokens.get(x, x)) for x in recipe]
        command[command.index('-module-cache-path') + 1] = str(work / 'modulecache')
        subprocess.run(command, cwd=work, env=environment, check=True)
        tmp.replace(output)
    (work / 'apps.rsp').write_text('\n'.join(shlex.quote(str(p)) for p in objects) + '\n')
    check_outputs(work, signature, names, objects, changes)
    print('Ready', work / 'apps.rsp')


if __name__ == '__main__':
    main()
