"""Rebuild the WebXR edition from the matching upstream files."""
import base64
import concurrent.futures
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE, OUT = ROOT / '.wuling-cache', ROOT / 'wuling'
PIN = '0b37c5fa3cb97775948970a3a89b3dd708b39c0b'
SITE = 'https://jimliu.github.io/taohuayuan/'
SOURCE = 'https://raw.githubusercontent.com/picopako/taohuayuan/' + PIN + '/'


def fetch(item):
    name, digest = item
    path = CACHE / name
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == digest:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(path.suffix + '.part')
    base = SOURCE if name.startswith('src/') or name in ('film/3d.html', 'film/chapters.js') else SITE
    subprocess.run(['curl', '-fsSL', '--retry', '3', '--max-time', '120', base + name, '-o', part], check=True)
    if hashlib.sha256(part.read_bytes()).hexdigest() != digest:
        raise ValueError('文件与固定版本不符，请核对上游版本 ' + name)
    part.replace(path)


def strip_alternate_shaders():
    # The pinned sources embed both WGSL and GLSL as escaped strings.
    for name in ('palette.js', 'device.js', 'native.js'):
        path = OUT / name
        text = path.read_text()
        text = re.sub(r"const (?:bool )?QICHUN = '\+\(style==='petal'\)\+';\\n", '', text)
        text = text.replace(' && !QICHUN', '')
        text = text.replace('if(QICHUN)return springHaze(color,pos,d,len);', '')
        for token in ('if(QICHUN){', 'fn springSubject(', 'fn springHaze('):
            while token in text:
                start = text.index(token)
                end = text.index('{', start) + 1
                depth = 1
                while depth:
                    depth += (text[end] == '{') - (text[end] == '}')
                    end += 1
                text = text[:start] + text[end:]
        if 'QICHUN' in text or 'springHaze' in text:
            raise ValueError(name)
        path.write_text(text)


def prepare():
    files = json.loads((ROOT / 'tools/upstream.json').read_text())
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(fetch, files.items()))
        source = (CACHE / 'film/scene/manifest.js').read_text()
        data = json.loads(source.split('=', 1)[1].strip().rstrip(';'))
        chunks = {}
        for key in ('world', 'textures', 'geometry', 'tracks'):
            for filename, _, _, sha in data[key]:
                if not re.fullmatch(r'\w+-\d+-[a-f0-9]{20}\.bin', filename):
                    raise ValueError(filename)
                chunks['film/scene/' + filename] = base64.b64decode(sha).hex()
        list(pool.map(fetch, chunks.items()))
        files.update(chunks)
    OUT.mkdir(exist_ok=True)
    for name in files:
        if not name.startswith('film/'):
            continue
        dest = OUT / name[5:]
        if dest.name == '3d.html':
            dest = OUT / 'index.html'
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(CACHE / name, dest)
    live = CACHE / 'src/live'
    for path in live.glob('*.js'):
        text = path.read_text().replace("from 'three'", "from '../vendor/three.module.js'")
        def raw(match):
            shader = (live / match[2]).read_text()
            return 'const ' + match[1] + '=' + json.dumps(shader, ensure_ascii=False) + ';'
        text = re.sub(r"import (\w+) from './([\w.-]+)\?raw';", raw, text)
        (OUT / path.name).write_text(text)
    subprocess.run(['patch', '-s', '-p1', '-i', str(ROOT / 'tools/webxr.patch')], check=True, cwd=OUT)
    subprocess.run(['patch', '-s', '-p1', '-i', str(ROOT / 'tools/styles.patch')], check=True, cwd=OUT)
    strip_alternate_shaders()
    # Headset renderer hooks and the even paper grain, on the finished tree.
    subprocess.run(['patch', '-s', '-p1', '-i', str(ROOT / 'tools/headset.patch')], check=True, cwd=OUT)
    print('已生成全空间版。运行 node tools/serve.mjs 后打开 http://localhost:8979/wuling/')


if __name__ == '__main__':
    prepare()
