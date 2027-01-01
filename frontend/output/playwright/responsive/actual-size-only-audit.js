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

  const results=[];
  const checkLayout=()=>page.evaluate(()=>{
    const root=document.querySelector('[data-scroll-root]');
    const vw=innerWidth;
    const visible=el=>{for(let e=el;e&&e!==document.body;e=e.parentElement){const c=getComputedStyle(e);if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0||e.getAttribute('aria-hidden')==='true'||e.classList.contains('sr-only'))return false;}return !!el.getClientRects().length};
    const clipped=[],overflow=[];
    const texts=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const n=walker.currentNode,e=n.parentElement;if(!n.textContent.trim()||!visible(e)||e.closest('script,style,svg'))continue;
      let intentional=false;for(let a=e;a&&a!==root;a=a.parentElement){const c=getComputedStyle(a);if(a.classList.contains('truncate')||[...a.classList].some(v=>v.startsWith('line-clamp-'))||(['auto','scroll'].includes(c.overflowX)&&a.scrollWidth>a.clientWidth+1)){intentional=true;break;}}
      if(intentional)continue;
      const range=document.createRange();range.selectNodeContents(n);
      for(const box of range.getClientRects()){
        if(!box.width||!box.height)continue;
        const item={text:n.textContent.trim().slice(0,65),left:Math.round(box.left),right:Math.round(box.right)};
        if(box.left< -1||box.right>vw+1)overflow.push(item);
        for(let a=e;a&&a!==root;a=a.parentElement){const c=getComputedStyle(a),b=a.getBoundingClientRect();if(['hidden','clip'].includes(c.overflowX)&&(box.left<b.left-1||box.right>b.right+1)){clipped.push(item);break;}}
        texts.push({text:item.text,font:parseFloat(getComputedStyle(e).fontSize)});
      }
    }
    const zoom=parseFloat(getComputedStyle(document.documentElement).zoom)||1;
    const body13=texts.find(t=>Math.abs(t.font-13)<.01);
    const nav=document.querySelector('nav[aria-label="Main navigation"]')?.getBoundingClientRect();
    return {zoom,htmlClass:document.documentElement.className,viewport:[innerWidth,innerHeight],documentWidth:document.documentElement.scrollWidth,rootWidth:root.getBoundingClientRect().width,rootContent:root.scrollWidth,rootClient:root.clientWidth,nav:nav?{x:nav.x,right:nav.right,bottom:nav.bottom,height:nav.height}:null,body13:body13?{...body13,apparentFont:body13.font*zoom}:null,overflow:overflow.slice(0,6),clipped:clipped.slice(0,6)};
  });
  for(const [width,height] of [[320,700],[1024,768],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    for(const route of ['/','/feed','/my-stak']){
      await page.goto('http://localhost:3200'+route,{waitUntil:'domcontentloaded'});
      await page.locator('[data-scroll-root] h1').first().waitFor({timeout:15000});
      if(route==='/')await page.getByRole('button',{name:'Learn More',exact:true}).waitFor();
      if(route==='/feed')await page.getByText(articles[0].headline,{exact:true}).first().waitFor();
      if(route==='/my-stak')await page.getByText('Apple',{exact:true}).first().waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const layout=await checkLayout();
      const unreachable=[];
      const controls=route==='/'?page.locator('.discovery-stack button'):page.locator('[data-scroll-root] button:visible').filter({hasNot:page.locator('svg.animate-spin')});
      const candidates=(await controls.all()).slice(0,8);
      for(const button of candidates){await button.scrollIntoViewIfNeeded();const b=await button.boundingBox();if(b&&(b.y< -1||b.y+b.height>height+1))unreachable.push(await button.getAttribute('aria-label')||await button.textContent());}
      results.push({route,width,height,passed:layout.documentWidth<=width+1&&!layout.overflow.length&&!layout.clipped.length&&!unreachable.length&&layout.nav?.bottom<=height+1,...layout,unreachable});
    }
  }
  await page.setViewportSize({width:1280,height:600});
  await page.goto('http://localhost:3200/',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Learn More',exact:true}).click();
  await page.getByRole('heading',{name:/About /}).waitFor();
  const portal=await page.evaluate(()=>{const h=[...document.querySelectorAll('h1')].find(e=>e.textContent.trim().startsWith('About '));const panel=h.parentElement.parentElement,overlay=panel.parentElement;const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,clientHeight:e.clientHeight,scrollHeight:e.scrollHeight}};return {zoom:getComputedStyle(document.documentElement).zoom,panel:box(panel),overlay:box(overlay),maxHeight:getComputedStyle(panel).maxHeight}});
  results.push({route:'About portal',width:1280,height:600,passed:portal.panel.y>=-1&&portal.panel.bottom<=601&&portal.overlay.width<=1281,...portal});
  await page.unroute('**/src/context/AuthContext.tsx*');
  await page.unroute('**/src/context/AccountContext.tsx*');
  const signedOutModule=`const value=new Proxy({user:null,loading:false,onboardingCompleted:false},{get:(t,k)=>k in t?t[k]:${noop}});export function AuthProvider({children}){return children}export function useAuth(){return value}`;
  const signedOutAccount=`const value=new Proxy({account:null,accountLoading:false},{get:(t,k)=>k in t?t[k]:${noop}});export function AccountProvider({children}){return children}export function useAccount(){return value}`;
  await page.route('**/src/context/AuthContext.tsx*',route=>route.fulfill({contentType:'application/javascript',body:signedOutModule}));
  await page.route('**/src/context/AccountContext.tsx*',route=>route.fulfill({contentType:'application/javascript',body:signedOutAccount}));
  for(const [width,height] of [[1920,1080],[1280,600]]){
    await page.setViewportSize({width,height});
    for(const route of ['/login','/forgot-password']){
      await page.goto('http://localhost:3200'+route,{waitUntil:'domcontentloaded'});
      await page.locator('.original-auth-screen h1').waitFor();
      const unreachable=[];
      for(const button of await page.locator('.original-auth-screen button,.original-auth-screen a').all()){
        await button.scrollIntoViewIfNeeded();const b=await button.boundingBox();if(b&&(b.y< -1||b.y+b.height>height+1))unreachable.push(await button.textContent());
      }
      const metric=await page.evaluate(()=>{const root=document.querySelector('[data-scroll-root]'),screen=document.querySelector('.original-auth-screen');return {zoom:getComputedStyle(document.documentElement).zoom,documentWidth:document.documentElement.scrollWidth,screenHeight:screen.getBoundingClientRect().height,viewportHeight:innerHeight,rootContent:root.scrollHeight,rootClient:root.clientHeight}});
      results.push({route,width,height,passed:metric.documentWidth<=width+1&&!unreachable.length,...metric,unreachable});
    }
  }
  await page.goto('http://localhost:3200/welcome',{waitUntil:'domcontentloaded'});
  await page.locator('.landing-scroll').waitFor();
  const welcome=await page.evaluate(()=>({zoom:getComputedStyle(document.documentElement).zoom,htmlClass:document.documentElement.className}));
  results.push({route:'/welcome',passed:parseFloat(welcome.zoom)===1,...welcome});
  await page.unrouteAll({behavior:'wait'});
  page.off('pageerror',onError);
  const report={checked:results.length,failures:results.filter(r=>!r.passed),results,errors:[...new Set(errors)],interceptedWrites:[...new Set(interceptedWrites)],accountWrites:false};
  return {checked:report.checked,failures:report.failures,zooms:results.filter(r=>r.route==='/').map(r=>({width:r.width,zoom:r.zoom,font:r.body13,nav:r.nav})),portal:results.find(r=>r.route==='About portal'),auth:results.filter(r=>['/login','/forgot-password','/welcome'].includes(r.route)),errors:report.errors,interceptedWrites:report.interceptedWrites};
}
