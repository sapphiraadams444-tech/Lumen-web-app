"""Fetch the handwritten-maths model used by the Studio board and shrink it to int8.

Model: Pix2Text MFR 1.5 (breezedeus/pix2text-mfr-1.5, MIT licence), pinned to one revision.
Output: public/models/mfr/ (committed; deploys with the site). To serve it from R2 or any other
static host and point VITE_MFR_MODEL_URL at it.

Usage:  python -I scripts/fetch-mfr-model.py        (needs: pip install onnx onnxruntime)
"""

import hashlib
import json
import pathlib
import shutil
import sys
import urllib.request

REPO = 'breezedeus/pix2text-mfr-1.5'
REVISION = '1cef9f0bdcd6a4c63df7de1311fb0894593340cc'
FILES = ['encoder_model.onnx', 'decoder_model.onnx', 'config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json']

root = pathlib.Path(__file__).resolve().parent.parent
raw = root / '.data' / 'mfr-raw'
out = root / 'public' / 'models' / 'mfr'
raw.mkdir(parents=True, exist_ok=True)
out.mkdir(parents=True, exist_ok=True)

for name in FILES:
    dest = raw / name
    if dest.exists():
        continue
    url = f'https://huggingface.co/{REPO}/resolve/{REVISION}/{name}'
    print('download', url, file=sys.stderr)
    tmp = dest.with_suffix('.part')
    with urllib.request.urlopen(url) as r, open(tmp, 'wb') as f:
        shutil.copyfileobj(r, f)
    tmp.rename(dest)

from onnxruntime.quantization import QuantType, quantize_dynamic  # noqa: E402

for name in ['encoder_model.onnx', 'decoder_model.onnx']:
    target = out / name.replace('.onnx', '.int8.onnx')
    if not target.exists():
        print('quantise', name, file=sys.stderr)
        quantize_dynamic(str(raw / name), str(target), weight_type=QuantType.QUInt8)

for name in FILES:
    if name.endswith('.json'):
        shutil.copy(raw / name, out / name)

manifest = {'repo': REPO, 'revision': REVISION, 'files': {}}
for p in sorted(out.iterdir()):
    if p.name != 'manifest.json':
        manifest['files'][p.name] = {'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}
(out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
print(json.dumps({k: v['bytes'] for k, v in manifest['files'].items()}, indent=2))
