async (page) => {
  await page.unrouteAll({ behavior: 'wait' });
  const errors = [];
  const interceptedWrites = [];
  const requests = new Set();
  const onError = error => errors.push(error.message);
  page.on('pageerror', onError);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const noop = 'async () => ({accepted:true,count:0,limit:20})';
  const user = {uid:'responsive-local-fixture',displayName:'Alexandria Responsive Tester',email:'alexandria.responsive@example.test',emailVerified:true,photoURL:null,metadata:{creationTime:'2026-07-01T12:00:00Z'},providerData:[{providerId:'password'}]};
  const account = {uid:user.uid,email:user.email,displayName:user.displayName,onboardingCompleted:true,playgroundOnboarded:true,lastBriefDate:day,preferences:{theme:'dark',familiarity:'some',interests:['tech']},stakBrandIds:['apple'],stakSavedAt:{apple:{savedAt:Date.now()-86400000,priceAtSave:190}},passedBrands:[],deckOrder:['nvidia','microsoft','apple'],tagScores:{technology:30,ai:20,consumer:10},streakCount:3,lastStreakDate:day,dailySwipeState:{date:day,count:0},totalSwipeCount:15,totalXp:350,totalIntelViews:4,badges:[],searchHistory:[],lessonProgress:{},earningsProgress:{},battlesProgress:{},riskProgress:{},moodProgress:{},allTimeCompletedActivityIds:[],sandboxPortfolio:{},sandboxCash:10000};
  const authModule = `const value = new Proxy({user:${JSON.stringify(user)},loading:false,onboardingCompleted:true},{get:(t,k)=> k in t?t[k]:${noop}});export function AuthProvider({children}){return children}export function useAuth(){return value}`;
  const accountModule = `const value = new Proxy({account:${JSON.stringify(account)},accountLoading:false},{get:(t,k)=> k in t?t[k]:${noop}});export function AccountProvider({children}){return children}export function useAccount(){return value}`;
  const financials = Object.fromEntries([['peRatio','P/E Ratio','28.0'],['marketCap','Market Cap','3.1T'],['revenueGrowth','Revenue Growth','25%'],['profitMargin','Profit Margin','24%'],['beta','Beta','1.2'],['dividendYield','Dividend Yield','0.5%']].map(([key,label,value])=>[key,{label,value,explanation:'Local responsive layout fixture.',culturalTranslation:'Local fixture.'}]));
  const image = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#23445a"/><circle cx="750" cy="350" r="180" fill="#418ba3"/></svg>');
  const brands = [['apple','AAPL','Apple'],['nvidia','NVDA','NVIDIA'],['microsoft','MSFT','Microsoft']].map(([id,ticker,name])=>({id,ticker,name,bio:'Technology people know, with familiar products and a global business.',heroImage:image,logo:image,interestCategories:['tech'],peerTickers:['AAPL','NVDA','MSFT'].filter(t=>t!==ticker),vibes:[{name:'Growth',emoji:'↗',value:80,color:'#69b3ca'}],financials,personalityDescription:'Local responsive layout fixture.',culturalContext:{title:'Familiar companies',sections:[{heading:'What it does',content:'A local fixture for checking readable content widths.'}]}}));
  const quote = {price:212.34,change:2.34,changePercent:1.12,high:215,low:209,open:210,prevClose:210,marketState:'CLOSED'};
  const metrics = {peRatio:28,marketCap:'3.1T',revenueGrowth:'25%',profitMargin:'24%',beta:1.2,dividendYield:'0.5%',week52High:240,week52Low:160};
  const articles = Array.from({length:6},(_,i)=>({headline:['Technology shares advance as investors review company earnings','Apple expands its familiar products into new markets','Market watchers review the week ahead'][i%3],source:i%2?'Bloomberg':'Financial Times',url:'https://example.test/local-layout-fixture',image,datetime:Math.floor(Date.now()/1000)-i*3600,summary:'Local layout fixture.',explanation:'Investors are watching growth, margins, and the wider market. This fixture checks card wrapping across different screen sizes.',whyItMatters:'Understanding the business helps explain changes in a stock price.',sentiment:i%2?'bullish':'neutral',type:'company'}));
  const brief = {mood:'Calm',session:'close',dayLabel:day,marketClosed:true,nextTradingDayLabel:'Monday',moodExplanation:'Markets are steady while investors review the latest company reports.',plainEnglish:'This is a local responsive layout fixture.',personalizedImpact:'Your saved companies appear below.',decks:[{id:'tech',title:'Technology',subtitle:'Familiar products',icon:'sparkles',color:'blue'}],marketSnapshot:{spyChange:1.12,qqqChange:1.2,diaChange:0.5},generatedAt:new Date().toISOString()};
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === 'http://localhost:3200') return route.fallback();
    if (url.pathname.startsWith('/api/')) return route.fallback();
    return route.abort('blockedbyclient');
  });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    requests.add(request.method()+' '+pathname);
    if (!['GET','OPTIONS'].includes(request.method())) interceptedWrites.push(request.method()+' '+pathname);
    let data = {};
    if (pathname === '/api/brands') data = {brands};
    else if (pathname === '/api/brands/popular') data = {brandIds:brands.map(b=>b.id)};
    else if (pathname.startsWith('/api/brands/')) data = brands.find(b=>b.id===pathname.split('/').pop()) || brands[0];
    else if (pathname === '/api/recommendations/freshness') data = {majorNewsLast48h:[],unusualMovers:[],analystUpdatesLast7d:[]};
    else if (pathname === '/api/daily-brief') data = brief;
    else if (pathname.endsWith('/market-status')) data = {isOpen:false,holiday:null};
    else if (pathname.endsWith('/featured-lesson') || pathname.endsWith('/generated-lesson')) data = {lesson:null,isMarketDay:false,isTradingDay:false};
    else if (pathname.includes('/earnings')) data = {entries:[],from:day,to:day};
    else if (pathname.includes('/news/')) data = {articles,earningsSignal:{status:'none',date:null}};
    else if (pathname.endsWith('/analyst')) data = {priceTarget:{low:190,avg:235,high:270},recommendation:{strongBuy:10,buy:10,hold:8,sell:2,strongSell:0,period:day}};
    else if (pathname.endsWith('/analyst-actions')) data = [];
    else if (pathname.includes('/peer-metrics')) data = {peRatio:28,revenueGrowth:25,profitMargin:24,marketCap:3100000000000};
    else if (pathname.endsWith('/daily-move')) data = {text:'Local fixture',reasons:[]};
    else if (pathname.includes('/chart')) data = {prices:[]};
    else if (pathname.startsWith('/api/stock/')) data = {quote,metrics};
    else if (pathname === '/api/playground/generate') data = {questions:[]};
    else if (pathname === '/api/me') data = account;
    else if (pathname === '/api/me/deck-order') data = {order:account.deckOrder};
    else if (pathname === '/api/me/daily-swipes') data = {date:day,count:0};
    else data = {success:true,accepted:true,count:0,limit:20};
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'*'},body:JSON.stringify(data)});
  });
  await page.route('**/src/context/AuthContext.tsx*', route => route.fulfill({contentType:'application/javascript',body:authModule}));
  await page.route('**/src/context/AccountContext.tsx*', route => route.fulfill({contentType:'application/javascript',body:accountModule}));
  await page.route('**/src/lib/firebase.ts*', route => route.fulfill({contentType:'application/javascript',body:'export const auth={currentUser:null};export const db=null;export const googleProvider=null;export async function logEvent(){}'}));
  await page.addInitScript(() => { localStorage.removeItem('playground-view'); });
  const results = [];
  const screenshots = [];
  const routes = ['/'];
  for (const [width,height] of [[321,568],[5120,1440]]) {
    await page.setViewportSize({width,height});
    for (const route of routes) {
      try {
        await page.goto('http://localhost:3200'+route);
        await page.locator('[data-scroll-root] h1').first().waitFor({timeout:20000});
        await page.waitForFunction(() => !document.querySelector('[data-scroll-root] .animate-spin'));
        if (route==='/') await page.locator('[data-scroll-root]').getByText(/NVIDIA|Microsoft/).first().waitFor({timeout:15000});
        if (route==='/feed') await page.getByText(articles[0].headline,{exact:true}).first().waitFor();
        if (route==='/my-stak') await page.getByText('Apple',{exact:true}).first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const layout = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const root = document.querySelector('[data-scroll-root]');
          const visible = el => {
            for (let e=el;e&&e!==document.body;e=e.parentElement) {
              const c=getComputedStyle(e);
              if (c.display==='none'||c.visibility==='hidden'||+c.opacity===0||e.getAttribute('aria-hidden')==='true'||e.classList.contains('sr-only')||(e.tagName==='DIALOG'&&!e.open)) return false;
            }
            return true;
          };
          const texts=[];const overflow=[];const clipped=[];
          const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()) {
            const n=walker.currentNode,e=n.parentElement;
            if(!n.textContent.trim()||!visible(e)||e.closest('script,style,svg')) continue;
            let scrolls=false,intentional=false;
            for(let p=e;p&&p!==root;p=p.parentElement) {
              const c=getComputedStyle(p);
              if(['auto','scroll'].includes(c.overflowX)&&p.scrollWidth>p.clientWidth+1)scrolls=true;
              if(p.classList.contains('truncate')||[...p.classList].some(c=>c.startsWith('line-clamp-')))intentional=true;
            }
            if(scrolls||intentional)continue;
            const range=document.createRange();range.selectNodeContents(n);
            for(const b of range.getClientRects()){
              if(!b.width||!b.height)continue;
              const item={text:n.textContent.trim().slice(0,70),left:Math.round(b.left),right:Math.round(b.right),top:Math.round(b.top)};
              if(b.left<-1||b.right>vw+1)overflow.push(item);
              for(let p=e;p&&p!==root;p=p.parentElement){const c=getComputedStyle(p),r=p.getBoundingClientRect();if(['clip','hidden'].includes(c.overflowX)&&(b.left<r.left-1||b.right>r.right+1)){clipped.push({...item,clip:p.className});break;}}
              texts.push({el:e,text:item.text,left:b.left,right:b.right,top:b.top,bottom:b.bottom});
            }
          }
          const overlaps=[];
          for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){const a=texts[i],b=texts[j];if(a.el===b.el||a.el.contains(b.el)||b.el.contains(a.el))continue;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>6&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>5)overlaps.push([a.text,b.text]);}
          const controls=[...document.querySelectorAll('button,a,input')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&(r.left<-1||r.right>vw+1)}).map(e=>({text:e.getAttribute('aria-label')||e.textContent.trim().slice(0,40),x:Math.round(e.getBoundingClientRect().x),width:Math.round(e.getBoundingClientRect().width)}));
          const content=document.querySelector('.app-page');
          const bio=[...root.querySelectorAll('p')].find(e=>e.textContent.startsWith('Technology people know'));
          let frontCard=bio;
          while(frontCard&&!frontCard.classList.contains('absolute'))frontCard=frontCard.parentElement;
          const cardBox=frontCard?.getBoundingClientRect(),bioBox=bio?.getBoundingClientRect();
          const bioClipped=!!(bioBox&&cardBox&&bioBox.bottom>cardBox.bottom+1);
          const rootBefore=root.scrollTop;
          const pass=[...root.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.toLowerCase().includes('pass'));
          if(pass)pass.scrollIntoView({block:'center'});
          const actionBox=pass?.getBoundingClientRect();
          const passReachable=actionBox?document.elementFromPoint(actionBox.left+actionBox.width/2,actionBox.top+actionBox.height/2)?.closest('button')===pass:null;
          root.scrollTop=rootBefore;
          return {bioBottom:bioBox?Math.round(bioBox.bottom):null,cardBottom:cardBox?Math.round(cardBox.bottom):null,bioClipped,passReachable,url:location.pathname,heading:root.querySelector('h1')?.textContent,viewport:vw,documentWidth:document.documentElement.scrollWidth,scrollRootWidth:root.clientWidth,scrollRootContent:root.scrollWidth,contentWidth:content?Math.round(content.getBoundingClientRect().width):null,overflow:overflow.slice(0,15),clipped:clipped.slice(0,15),overlaps:overlaps.slice(0,15),controls:controls.slice(0,15)};
        });
        const label = route==='/'?'discover':route.slice(1);
        if(width===321||width===5120&&['discover','feed','league'].includes(label)||width===820&&['feed','my-stak'].includes(label)){
          const path=`output/playwright/responsive/original-private-final-${label}-${width}.png`;
          await page.screenshot({path,fullPage:false});screenshots.push(path);
        }
        results.push({width,height,route,...layout});
      } catch(error) {results.push({width,height,route,error:String(error),snapshot:await page.locator('body').ariaSnapshot()});}
    }
  }
  await page.unrouteAll({behavior:'wait'});
  page.off('pageerror',onError);
  const report = {fixtureOnly:true,checked:results.length,results,errors:[...new Set(errors)],interceptedWrites:[...new Set(interceptedWrites)],requests:[...requests],screenshots};
  const fs = await import('node:fs/promises');
  await fs.writeFile('C:/Users/Emmanuel Enenta/Documents/GitHub/stak-demo/frontend/output/playwright/responsive/original-discover-final-results.json', JSON.stringify(report,null,2));
  return report;
}
