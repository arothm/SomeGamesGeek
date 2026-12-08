"""Exports Unity sprites from an Android APK as PNG files.

    python -I scripts/lib/unity-sprites.py <base.apk> <work dir> <name regex>

Unpacks assets/bin/Data from the APK into <work dir>/data (once), then saves every Sprite whose
name matches the regex as <work dir>/sprites/<texture name>/<sprite name>.png and writes
<work dir>/sprites/index.json: [{"texture": ..., "sprite": ..., "file": ...}].
Needs UnityPy (pip install UnityPy).
"""
import json
import os
import re
import sys
import zipfile

import UnityPy

apk, work, pattern = sys.argv[1], sys.argv[2], re.compile(sys.argv[3])
data_dir = os.path.join(work, 'data')
out_dir = os.path.join(work, 'sprites')
stamp = os.path.join(data_dir, '.apk-size')

size = str(os.path.getsize(apk))
if not (os.path.exists(stamp) and open(stamp).read() == size):
    print('Unpacking game data…', flush=True)
    with zipfile.ZipFile(apk) as z:
        for info in z.infolist():
            if not info.filename.startswith('assets/bin/Data/') or info.is_dir():
                continue
            name = info.filename[len('assets/bin/Data/'):]
            if '..' in name.split('/'):
                continue
            target = os.path.join(data_dir, *name.split('/'))
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with z.open(info) as src, open(target, 'wb') as dst:
                dst.write(src.read())
    open(stamp, 'w').write(size)

print('Reading sprites…', flush=True)
env = UnityPy.load(data_dir)
index = []
for obj in env.objects:
    if obj.type.name != 'Sprite':
        continue
    sprite = obj.read()
    if not pattern.search(sprite.m_Name):
        continue
    try:
        texture = sprite.m_RD.texture.read().m_Name
    except Exception:
        texture = '_'
    folder = os.path.join(out_dir, re.sub(r'[^\w.-]', '_', texture))
    os.makedirs(folder, exist_ok=True)
    file = os.path.join(folder, re.sub(r'[^\w.-]', '_', sprite.m_Name) + '.png')
    try:
        sprite.image.save(file)
    except Exception as e:
        print(f'  could not decode {sprite.m_Name}: {e}')
        continue
    index.append({'texture': texture, 'sprite': sprite.m_Name, 'file': file})

with open(os.path.join(out_dir, 'index.json'), 'w') as f:
    json.dump(index, f)
print(f'{len(index)} sprites exported')
