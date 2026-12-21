"""Drop optional debug data and serve large Swift modules as streaming gzip."""
from pathlib import Path
import subprocess
import sys


def read_size(data, pos):
    size = 0
    for shift in range(0, 35, 7):
        byte = data[pos]
        pos += 1
        size |= (byte & 127) << shift
        if byte < 128:
            return size, pos
    raise ValueError("Invalid Wasm section size")


def compact(data):
    if data[:8] != b"\0asm\x01\0\0\0":
        raise ValueError("Expected a Wasm module")
    pos = 8
    output = bytearray(data[:pos])
    while pos < len(data):
        start = pos
        length, payload = read_size(data, pos + 1)
        pos = payload + length
        if pos > len(data):
            raise ValueError("Truncated Wasm module")
        if data[start] == 0:
            n, offset = read_size(data, payload)
            name = data[offset:offset+n]
            if name.startswith(b".debug_") or name in (b"name", b".swift1_autolink_entries"):
                continue
        output.extend(data[start:pos])
    return output


def package(module):
    entry = module.with_name("index.js")
    script = entry.read_text()
    before = f'fetch(new URL("{module.name}", import.meta.url))'
    after = '''fetch(new URL("%s.gz", import.meta.url)).then(response => {
            if (!response.ok) throw Error("Module download failed " + response.status);
            const body = response.headers.get("Content-Encoding") === "gzip"
                ? response.body : response.body.pipeThrough(new DecompressionStream("gzip"));
            return new Response(body, { headers: { "Content-Type": "application/wasm" } });
        })''' % module.name
    if script.count(before) != 1:
        raise ValueError(f"Unexpected JavaScriptKit bootstrap in {entry}")
    compressed = subprocess.run(
        ["gzip", "-9nc"], input=compact(module.read_bytes()), stdout=subprocess.PIPE, check=True
    ).stdout
    module.with_suffix(".wasm.gz").write_bytes(compressed)
    entry.write_text(script.replace(before, after))
    # CrossSwift loads MODULE_PATH directly, bypassing initBrowser.
    loader = module.with_name("instantiate.js")
    loader.write_text(loader.read_text().replace(f'"{module.name}"', f'"{module.name}.gz"'))
    module.unlink()


if __name__ == "__main__":
    package(Path(sys.argv[1]))
