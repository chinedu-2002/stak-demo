from pathlib import Path
import json, base64, re
here=Path(__file__).resolve().parent
text=(here/'recovery-auth-sources.txt').read_text(encoding='utf-8-sig')
data=json.loads(next(line for line in text.splitlines() if line.startswith('{"captured"')))
out=here/'recovered-source-versions'
out.mkdir(exist_ok=True)
records=[]
for item in data['recovered']:
    mapurl=item.get('sourceMapURL') or ''
    if not mapurl:
        match=re.search(r'//# sourceMappingURL=(data:[^\s]+)',item.get('source',''))
        if match: mapurl=match[1]
    if not mapurl.startswith('data:') or ',' not in mapurl: continue
    try:
        sm=json.loads(base64.b64decode(mapurl.split(',',1)[1]))
        for source,body in zip(sm.get('sources',[]),sm.get('sourcesContent',[])):
            if not body: continue
            name=re.sub(r'[^a-zA-Z0-9._-]','_',source)
            file=out/f"{item['scriptId']}-{name}"
            file.write_bytes(body.encode('utf-8'))
            records.append({'url':item['url'],'source':source,'file':str(file),'native':body.count('native-content')+body.count('text-[1rem]')+body.count('text-[.875rem]')})
    except Exception as e: records.append({'url':item['url'],'error':str(e)})
(here/'recovered-source-index.json').write_text(json.dumps(records,indent=2),encoding='utf-8')
print(json.dumps({'scripts':data['captured'],'sourceVersions':len(records),'home':[r for r in records if '_app.home' in r.get('source','') or '_app.home' in r['url']], 'unmodifiedCandidateCount':sum(r.get('native')==0 for r in records)},indent=2))
