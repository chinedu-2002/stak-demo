from pathlib import Path
root=Path(__file__).resolve().parents[3]/'src'
changes={
'app/simulate/ui.tsx':[
 ('export const box = (_width: number | undefined): { className?: string; style?: CSSProperties } => ({ className: "min-w-0 text-left" });','export const box = (width: number | undefined): { className?: string; style?: CSSProperties } =>\n\twidth === undefined ? { className: WHOLE } : { className: "shrink-0 text-left", style: { width } };'),
 ('"native-surface flex flex-col','"flex flex-col'),
 ('text-[1.25rem] font-semibold leading-normal text-[#f2f6fc] max-lg:whitespace-normal','text-[1rem] font-semibold leading-normal text-[#f2f6fc] max-lg:whitespace-normal'),
 ('<h1 className="font-sora text-[var(--stak-font-title)] font-semibold leading-normal text-[#f2f6fc]">{title}</h1>','<p className="font-sora text-[1.5rem] font-semibold leading-normal text-[#f2f6fc]">{title}</p>')],
'app/simulate/SimulateHome.tsx': [('<h1 className="whitespace-nowrap font-sora text-[var(--stak-font-title)] font-semibold leading-normal text-[#f2f6fc]">{d.title}</h1>','<p className="whitespace-nowrap font-sora text-[1.5rem] font-semibold leading-normal text-[#f2f6fc]">{d.title}</p>')],
'app/news/NewsCard.tsx': [('const CARD = "native-news-card native-surface flex h-auto min-h-[8rem] w-full items-center gap-[14px] overflow-clip rounded-[14px] bg-[#181f30] px-[16px] py-[14px]";','const CARD = "flex h-[100px] w-full items-center gap-[14px] overflow-clip rounded-[14px] bg-[#181f30] px-[16px] py-[14px] max-lg:h-auto max-lg:min-h-[100px]";')],
'app/mystak/PerformanceCard.tsx':[('"native-performance flex w-full flex-col items-center justify-center gap-[12px] rounded-[12.467px] bg-[#181f30]"','"flex h-[303.11px] w-full flex-col items-center justify-center gap-[12px] rounded-[12.467px] bg-[#181f30]"')],
'app/mystak/ChartLine.tsx':[('native-performance-chart relative','relative')],
'app/stocks/StatGrid.tsx':[('native-stats-grid flex','flex')],
'app/stocks/StockDetail.tsx':[
 ('native-stock-columns native-columns flex','flex'),('"native-surface overflow-clip rounded-[16px]"','"overflow-clip rounded-[16px]"'),
 ('\treturn (\n\t\t<div className="native-content native-stock flex flex-col items-start gap-[24px]">\n\t\t\t<BackCrumb crumb={crumb} onBack={p.onBack} className={MORPH.back} />\n\t\t\t{columns}\n\t\t</div>\n\t);', '\tif (p.from === "my-stak" && p.saved) {\n\t\treturn (\n\t\t\t<div className="flex min-h-[1112px] flex-col items-start gap-[24px] max-lg:min-h-0">\n\t\t\t\t<BackCrumb crumb={crumb} onBack={p.onBack} className={MORPH.back} />\n\t\t\t\t{columns}\n\t\t\t</div>\n\t\t);\n\t}\n\treturn (\n\t\t<div className="relative min-h-[1112px] max-lg:min-h-0 max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-[24px]">\n\t\t\t<BackCrumb crumb={crumb} onBack={p.onBack} className={cn("absolute left-[1px] top-[-44px] max-sm:static", MORPH.back)} />\n\t\t\t<div className="absolute left-0 top-[72px] max-lg:static max-lg:pt-[72px] max-sm:pt-0">{columns}</div>\n\t\t</div>\n\t);')],
'routes/_app.news.tsx':[
 ('className="native-surface relative flex min-h-[7rem] w-full items-center gap-[16px] overflow-clip rounded-[12px] bg-[#181f30] px-[16px] py-[10px]"','className="relative flex h-[95px] w-full items-center overflow-clip rounded-[12px] bg-[#181f30] px-[16px] py-[10px]"'),
 ('className="flex min-w-0 flex-1 flex-col items-start gap-[2px] overflow-clip whitespace-nowrap"','className="flex flex-col items-start gap-[2px] overflow-clip whitespace-nowrap"'),
 ('className="h-auto w-[4rem] shrink-0"','className="absolute right-[17.667px] top-[30.692px] h-[33.667px] w-[67.333px] max-w-none"'),
 ('className="native-surface flex min-h-[10rem] w-full flex-col items-start overflow-clip rounded-[12px] bg-[#181f30] px-[18px] pb-[14px] pt-[16px]"','className="flex h-[129px] w-full flex-col items-start overflow-clip rounded-[12px] bg-[#181f30] px-[18px] pb-[14px] pt-[16px] max-lg:h-auto max-lg:min-h-[129px]"')]
}
for rel,changeset in changes.items():
 p=root/rel
 s=p.read_bytes().decode('utf-8').replace('\r\n','\n')
 for new,old in changeset:
  if new not in s: print('NOT PRESENT',rel,new[:70])
  s=s.replace(new,old)
 p.write_bytes(s.encode('utf-8'))
for folder in ['simulate','stocks','news','mystak','profile']:
 for p in (root/'app'/folder).glob('*.tsx'):
  s=p.read_bytes().decode('utf-8')
  s=s.replace('import "../content-native.css";\r\n','').replace('import "../content-native.css";\n','')
  p.write_bytes(s.encode('utf-8'))
print('Reversed explicitly recorded additive native content changes.')
