import sys
s=open(sys.argv[1],encoding="utf-8").read()
a=s.index('<script>\n"use strict";'); a2=s.index('\n',a)+1; b=s.index('</script>',a2)
js=open(sys.argv[2],encoding="utf-8").read()
w=open("" + __import__("os").path.join(__import__("os").path.dirname(__file__), "otzdb-worker.min.js") + "",encoding="utf-8").read()
assert '</script' not in js and '</script' not in w
open(sys.argv[3],"w",encoding="utf-8").write(s[:a]+'<script type="text/plain" id="otzdb-worker">'+w+'</script>\n'+s[a:a2]+js+s[b:])
