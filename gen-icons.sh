#!/usr/bin/env bash
# Regenerate the PWA icons and the Open Graph share image, then print the
# base64 blocks that are embedded in worker.js (const ASSETS).
#
# Needs: google-chrome (renders Telugu through Google Fonts) and python3 + Pillow
# for palette optimisation. Output PNGs land in icons/.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p icons

cat > icons/icon.html <<'HTML'
<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Telugu:wght@700&display=swap" rel="stylesheet">
<style>
html,body{margin:0;padding:0;width:512px;height:512px;overflow:hidden}
.wrap{width:512px;height:512px;background:#9a3412;display:flex;align-items:center;justify-content:center}
.pad{width:410px;height:410px;background:#b45309;border-radius:96px;display:flex;align-items:center;justify-content:center}
.t{font-family:"Noto Sans Telugu",sans-serif;font-weight:700;color:#fff;font-size:300px;line-height:1;letter-spacing:-8px;transform:translateY(10px)}
</style></head><body>
<div class="wrap"><div class="pad"><div class="t">తె</div></div></div>
</body></html>
HTML

cat > icons/og.html <<'HTML'
<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Telugu:wght@400;700&display=swap" rel="stylesheet">
<style>
html,body{margin:0;padding:0;width:1200px;height:630px;overflow:hidden}
body{background:#fbf9f6;font-family:"Noto Sans Telugu",sans-serif;color:#14110f}
.wrap{width:1200px;height:630px;padding:72px 80px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:26px}
.mark{width:112px;height:112px;background:#9a3412;border-radius:26px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:66px;font-weight:700;line-height:1}
h1{margin:0;font-size:52px;font-weight:700;letter-spacing:-.5px}
h1 span{color:#9a3412}
h2{margin:22px 0 0;font-size:40px;font-weight:700;line-height:1.35;max-width:960px}
p{margin:14px 0 0;font-size:26px;color:#5f5852}
.foot{display:flex;align-items:center;gap:14px;font-size:24px;color:#5f5852}
.dot{width:10px;height:10px;background:#b45309;border-radius:50%}
</style></head><body>
<div class="wrap">
  <div class="brand"><div class="mark">తె</div><h1>తెలుగు <span>అలర్ట్</span></h1></div>
  <div>
    <h2>ఏపీ, తెలంగాణ, కేంద్ర ప్రభుత్వ ఉద్యోగ, పరీక్ష, ఫలిత, స్కాలర్‌షిప్ నోటిఫికేషన్లు</h2>
    <p>అధికారిక మూలంలో ధృవీకరించి, మూడు లైన్ల తెలుగు వివరాలు, గడువు రిమైండర్.</p>
  </div>
  <div class="foot"><span class="dot"></span>telugu-alert.pbalachandra002.workers.dev</div>
</div></body></html>
HTML

shot() { google-chrome --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size="$2,$3" --virtual-time-budget=6000 --screenshot="$1" "$4" 2>/dev/null; }

shot icons/icon-512.png 512 512 "file://$PWD/icons/icon.html"
sed 's/512px/192px/g; s/font-size:300px/font-size:112px/; s/width:410px;height:410px/width:154px;height:154px/; s/border-radius:96px/border-radius:36px/; s/letter-spacing:-8px/letter-spacing:-3px/; s/translateY(10px)/translateY(4px)/' \
  icons/icon.html > icons/icon192.html
shot icons/icon-192.png 192 192 "file://$PWD/icons/icon192.html"
cp icons/icon-512.png icons/icon-maskable-512.png
shot icons/og.png 1200 630 "file://$PWD/icons/og.html"

python3 - <<'PY'
from PIL import Image
import os
for n in ['icon-192', 'icon-512', 'icon-maskable-512', 'og']:
    p = f'icons/{n}.png'
    im = Image.open(p).convert('RGBA')
    out = f'icons/{n}-opt.png'
    im.convert('P', palette=Image.ADAPTIVE, colors=64).save(out, optimize=True)
    print(f'{n}.png {os.path.getsize(p)} -> {out} {os.path.getsize(out)}')
PY

echo
echo "Paste these into worker.js const ASSETS:"
for n in icon-192 icon-512 icon-maskable-512 og; do
  printf "  '/%s.png': '%s',\n" "$n" "$(base64 -w0 "icons/$n-opt.png")"
done
