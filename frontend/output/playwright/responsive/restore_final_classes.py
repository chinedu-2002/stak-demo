from pathlib import Path
import json
root=Path(__file__).resolve().parents[3]
# Exact values from pre-Netflix production component contexts and the earlier source reads.
fixes={
'src/app/simulate/Leaderboard.tsx':[(71,'text-[1rem] font-medium leading-normal','text-[13px] font-medium leading-[17px]')],
'src/app/simulate/PickDetail.tsx':[(471,'h-auto min-h-[2.75rem]','h-[16px]')],
'src/app/simulate/SimulateHome.tsx':[(242,'text-[1.5rem] font-semibold leading-normal','text-[24px] font-semibold leading-[30px]'),(411,'text-[1.5rem] font-semibold leading-normal','text-[26px] font-semibold leading-[33px]')],
'src/app/simulate/ui.tsx':[(244,'text-[1rem] leading-normal','text-[14px] leading-[20.69px]'),(277,'text-[1rem] leading-normal','text-[12px] leading-[15px]'),(313,'text-[1rem] leading-normal','text-[12px] leading-[15px]')],
'src/app/stocks/ExampleDetail.tsx':[(291,'h-auto min-h-[2.75rem]','h-[24px]'),(316,'text-[1rem] font-semibold leading-normal','text-[15px] font-semibold leading-[19px]'),(374,'text-[.875rem] leading-normal','text-[10px] leading-[13px]'),(427,'text-[1rem] font-semibold leading-normal','text-[14px] font-semibold leading-[18px]')],
'src/app/stocks/PerformanceChart.tsx':[(71,'text-[1rem] leading-normal','text-[12px] leading-[16px]')],
'src/app/stocks/StockDetail.tsx':[(304,'text-[.875rem] leading-normal','text-[10px] leading-[13px]')],
'src/app/stocks/StockDetailSkeleton.tsx':[(36,'h-auto min-h-[2.75rem]','h-[21px]')],
'src/app/mystak/PerformanceCard.tsx':[(84,'text-[1rem] font-semibold leading-normal','text-[11.49px] font-semibold leading-[14px]')],
'src/app/news/NewsCard.tsx':[(31,'text-[.875rem] font-medium leading-normal','text-[8px] font-medium leading-[10px]')],
'src/app/profile/ui.tsx':[(126,'text-[1rem] leading-normal','text-[14px] leading-[18px]')],
'src/routes/_app.my-stak.index.tsx':[(263,'"text-[1rem] leading-normal" : "text-[1rem] leading-normal"','"text-[14.584px] leading-[18px]" : "text-[16px] leading-[20px]"')],
'src/routes/_app.news.tsx':[(138,'text-[.875rem] leading-normal','text-[11px] leading-[14px]')],
'src/routes/_app.news_.$id.tsx':[(200,'text-[.875rem] font-medium leading-normal','text-[11px] font-medium leading-[14px]'),(214,'text-[.875rem] leading-normal','text-[10px] leading-[13px]'),(434,'text-[1.125rem] font-medium leading-normal','text-[20px] font-medium leading-[26px]'),(463,'text-[1.125rem] font-medium leading-normal','text-[20px] font-medium leading-[26px]'),(509,'text-[1rem] font-medium leading-normal','text-[13px] font-medium leading-[17px]')]
}
evidence=[]
for name,rows in fixes.items():
 p=root/name;lines=p.read_bytes().decode('utf-8').splitlines(keepends=True)
 for n,old,new in rows:
  assert old in lines[n-1],(name,n,lines[n-1])
  lines[n-1]=lines[n-1].replace(old,new)
  evidence.append({'file':name,'line':n,'restored':new,'basis':'pre-Netflix production JSX/component context, cross-checked with prior source reads'})
 p.write_bytes(''.join(lines).encode('utf-8'))
(root/'output/playwright/responsive/final-class-recovery-evidence.json').write_text(json.dumps(evidence,indent=2),encoding='utf-8')
print(f'Restored final {len(evidence)} source contexts (25 ambiguous strings including one two-branch expression).')
