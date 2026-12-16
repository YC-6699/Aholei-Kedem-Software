# בונה את דף ה-HTML האחד מן המודל האחד:
#   python3 ../beit_hamikdash.py model.glb   (bpy)
#   python3 build.py                         (צריך: npm i three esbuild)
import base64, os, subprocess
here = os.path.dirname(os.path.abspath(__file__)); os.chdir(here)
subprocess.run(['npx', 'esbuild', 'main.js', '--bundle', '--minify', '--format=iife', '--outfile=bundle.js'], check=True)
e = lambda f: base64.b64encode(open(f, 'rb').read()).decode()
h = open('template.html', encoding='utf-8').read()
for k, f in [('__MODEL__', 'model.glb'), ('__MARBLE__', 'marble.jpg')]:
    assert h.count(k) == 1, k
    h = h.replace(k, e(f))
h = h.replace('__JS__', open('bundle.js', encoding='utf-8').read().replace('</script>', '<\\/script>'))
open('beit_hamikdash_3d.html', 'w', encoding='utf-8').write(h)
os.remove('bundle.js')
print(len(h) // 1024, 'KB')
