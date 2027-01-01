from pathlib import Path
from collections import defaultdict
import re,json,subprocess,difflib
root=Path(__file__).resolve().parents[3]
src=root/'src'
literal=re.compile(r'(?P<q>["`])(?P<body>(?:\\.|(?!(?P=q)).)*)(?P=q)',re.S)
def font(m):
 x=float(m[1]);v='.875' if x<=11 else '1' if x<=16 else '1.125' if x<=20 else '1.5' if x<=28 else '2.25' if x<=39 else '2.75';return f'text-[{v}rem]'
def promote(s):
 s=re.sub(r'text-\[([\d.]+)px\]',font,s)
 s=re.sub(r'leading-\[[\d.]+px\]','leading-normal',s)
 return re.sub(r'(?<![-\w])h-\[(?:16|19|20|21|22|24|28|30|38|44|48|49|52|56|67)px\]','h-auto min-h-[2.75rem]',s)
bundle=set()
for p in (root/'dist/assets').glob('*.js'):
 for m in re.finditer(r'"(?:\\.|[^"\\])*"',p.read_text(encoding='utf-8')):
  try: bundle.add(json.loads(m[0]))
  except:pass
def supported(body):
 if body in bundle:return True
 parts=[p.strip() for p in re.split(r'\$\{[^}]*\}',body) if re.search(r'text-\[[\d.]+px\]|leading-\[[\d.]+px\]|h-\[[\d.]+px\]',p)]
 return bool(parts) and all(any(part==s.strip() for s in bundle) for part in parts)
report=[];restored=0;evidence=[]
for row in json.loads((root/'output/playwright/responsive/inverse-unresolved.json').read_text()):
 p=root/row['file'];s=p.read_bytes().decode('utf-8')
 head=subprocess.run(['git','show','HEAD:frontend/'+str(p.relative_to(src)).replace('\\','/')],cwd=root,capture_output=True).stdout.decode('utf-8')
 # The repository path includes src, omitted above only when making the source-relative path.
 if not head:
  head=subprocess.run(['git','show','HEAD:frontend/src/'+str(p.relative_to(src)).replace('\\','/')],cwd=root,capture_output=True).stdout.decode('utf-8')
 old_lines=head.splitlines();new_lines=s.splitlines()
 matcher=difflib.SequenceMatcher(None,[promote(x).strip() for x in old_lines],[promote(x).strip() for x in new_lines],autojunk=False)
 aligned={b+j:a+j for a,b,n in matcher.get_matching_blocks() for j in range(n)}
 oldmap=defaultdict(set)
 for m in literal.finditer(head):
  if supported(m['body']):oldmap[promote(m['body'])].add(m['body'])
 unresolved=[]
 def replace(m):
  global restored
  b=m['body']
  if not re.search(r'text-\[[\d.]+rem\]|h-auto min-h-\[2.75rem\]|leading-normal',b):return m[0]
  if not re.search(r'text-\[[\d.]+rem\]|h-auto min-h-\[2.75rem\]',b) and b not in oldmap:return m[0]
  choices=oldmap.get(b,set())
  selected=None;reason=''
  line=s.count('\n',0,m.start())
  if line in aligned:
   line_choices=[x['body'] for x in literal.finditer(old_lines[aligned[line]]) if promote(x['body'])==b and supported(x['body'])]
   if len(set(line_choices))==1:selected=line_choices[0];reason='aligned unchanged JSX line + exact production class'
  if selected is None and len(choices)==1:selected=next(iter(choices));reason='unique same-file transformed class + exact production class'
  if selected is not None:
   restored+=1;evidence.append({'file':row['file'],'line':line+1,'old':selected,'reason':reason})
   return m['q']+selected+m['q']
  unresolved.append({'line':line+1,'body':b,'sameFileCandidates':sorted(choices)})
  return m[0]
 s=literal.sub(replace,s)
 p.write_bytes(s.encode('utf-8'))
 if unresolved:report.append({'file':row['file'],'unresolved':unresolved})
(root/'output/playwright/responsive/inverse-context-evidence.json').write_text(json.dumps(evidence,indent=2),encoding='utf-8')
(root/'output/playwright/responsive/inverse-context-unresolved.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({'restoredStrings':restored,'unresolvedFiles':len(report),'unresolvedStrings':sum(len(x['unresolved']) for x in report)}))
