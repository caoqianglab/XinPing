"""Build a portable distribution from the current source tree after tools/build.cjs."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys, hashlib, json

base=Path(__file__).resolve().parents[1]
target=Path(sys.argv[1]).resolve()
target.mkdir(parents=True,exist_ok=True)
archive='XinPing-1.0.3-Windows.zip'
def files():
    for name in ('XinPing.html','Start XinPing.cmd','README.md','QUICKSTART.txt','LICENSE','CITATION.cff'):
        yield base/name
    for name in ('src','tests','tools','docs','templates'):
        for f in sorted((base/name).rglob('*')):
            if f.is_file() and '.tmp.' not in f.name and '__pycache__' not in f.parts:
                yield f
def sha(b):return hashlib.sha256(b).hexdigest()
data={}
for f in files():
    rel=f.relative_to(base).as_posix()
    raw=f.read_bytes()
    if f.suffix in ('.cmd','.txt'):
        raw=raw.decode('utf-8-sig').replace('\r\n','\n').replace('\n','\r\n').encode('utf-8-sig' if f.suffix=='.txt' else 'ascii')
    assert (b'c:' + b'/users/') not in raw.lower().replace(b'\\',b'/'),rel
    data[rel]=raw
data['SHA256SUMS.txt']=''.join(sha(raw)+'  '+key+'\n' for key,raw in sorted(data.items())).encode()
for key,raw in data.items():
    p=target/key
    p.parent.mkdir(parents=True,exist_ok=True)
    if p.exists() and p.read_bytes()!=raw:raise FileExistsError('Choose a new distribution folder to preserve existing files: '+key)
    p.write_bytes(raw)
with ZipFile(target/archive,'w',ZIP_DEFLATED,compresslevel=9) as z:
    for k,v in data.items():z.writestr('XinPing/'+k,v)
with ZipFile(target/archive) as z:
    assert z.testzip() is None
    for k,v in data.items():assert z.read('XinPing/'+k)==v
print('Packed and verified',len(data),'files.',archive,sha((target/archive).read_bytes()))
