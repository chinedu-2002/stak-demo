from pathlib import Path
from collections import defaultdict
import re,json
root=Path(__file__).resolve().parents[3]
src=root/'src'
folders=['simulate','stocks','mystak','news','profile']
files=[p for n in folders for p in (src/'app'/n).glob('*.tsx')]
files += [p for p in (src/'routes').glob('*.tsx') if p.name.startswith(('_app.my-stak','_app.news','_app.profile'))]
def font(m):
 px=float(m[1]); size='.875' if px<=11 else '1' if px<=16 else '1.125' if px<=20 else '1.5' if px<=28 else '2.25' if px<=39 else '2.75'
 return f'text-[{size}rem]'
def promote(s):
 s=re.sub(r'text-\[([\d.]+)px\]',font,s)
 s=re.sub(r'leading-\[[\d.]+px\]','leading-normal',s)
 return re.sub(r'(?<![-\w])h-\[(?:16|19|20|21|22|24|28|30|38|44|48|49|52|56|67)px\]','h-auto min-h-[2.75rem]',s)
double=re.compile(r'"(?:\\.|[^"\\])*"')
inverse=defaultdict(set)
for path in (root/'dist/assets').glob('*.js'):
 code=path.read_text(encoding='utf-8')
 for m in double.finditer(code):
  try: old=json.loads(m[0])
  except: continue
  if not isinstance(old,str) or not re.search(r'(text-|leading-|h-)\[[\d.]+px\]',old):continue
  new=promote(old)
  if old!=new:inverse[new].add(old)
literal=re.compile(r'(?P<q>["`])(?P<body>(?:\\.|(?!(?P=q)).)*)(?P=q)',re.S)
report=[]
restored=0
for path in files:
 s=path.read_bytes().decode('utf-8')
 missing=[]
 def replace(m):
  global restored
  body=m['body']
  if not re.search(r'text-\[[\d.]+rem\]|leading-normal|h-auto min-h-\[2.75rem\]',body):return m[0]
  choices=inverse.get(body,set())
  if len(choices)==1:
   restored+=1
   return m['q']+next(iter(choices))+m['q']
  missing.append({'body':body,'candidates':sorted(choices)})
  return m[0]
 s=literal.sub(replace,s)
 path.write_bytes(s.encode('utf-8'))
 if missing:report.append({'file':str(path.relative_to(root)),'unresolved':missing})
out=root/'output/playwright/responsive/inverse-unresolved.json'
out.write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({'restoredStrings':restored,'unresolvedFiles':len(report),'unresolvedStrings':sum(len(r['unresolved']) for r in report),'report':str(out)}))
