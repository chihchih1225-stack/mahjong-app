const {readFileSync,existsSync}=require('node:fs');
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const html=readFileSync('index.html','utf8');
const url='http://localhost:4173/';
if(process.env.CI)assert(existsSync(webkit.executablePath()),'CI must run the iPhone WebKit case');

async function check(browser,options){
  const page=await browser.newPage({...options,serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.route('**/*',r=>r.request().url()===url&&r.request().isNavigationRequest()
      ?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort());
    await page.goto(url);
    const results=await page.evaluate(()=>{
      ensureAppData();
      const players=['甲','乙','丙','丁'];
      const seatMap=names=>Object.fromEntries(names.map((name,i)=>[winds[i],{name}]));
      const a={id:'leg1',roomId:'room',roomName:'測試房',seriesId:'series',seriesIndex:1,
        startedAt:'2026-11-28T11:00:00Z',endedAt:'2026-11-28T12:00:00Z',players,
        nets:{甲:150,乙:-90,丙:-30,丁:-30},seatMap:seatMap(players),hands:[
          {result:'胡牌',winner:'甲',discarder:'乙',changes:{甲:60,乙:-60},round:'東1',patterns:['MIGI']},
          {result:'自摸',winner:'甲',changes:{甲:90,乙:-30,丙:-30,丁:-30},round:'東2'},
          {result:'流局',changes:{},round:'東3'}
        ]};
      const b={...a,id:'leg2',seriesIndex:2,startedAt:'2026-11-28T12:00:00Z',endedAt:'2026-11-28T13:00:00Z',
        players:['戊','丙','丁','甲'],seatMap:seatMap(['戊','丙','丁','甲']),
        nets:{甲:19,戊:30,丙:-20,丁:-29},hands:[
          {result:'詐胡',winner:'丁',changes:{甲:20,戊:20,丙:20,丁:-60},round:'東1'},
          {result:'胡牌',winner:'丙',discarder:'甲',changes:{甲:-10,丙:10},round:'東2'}
        ]};
      const official={甲:169,乙:-90,戊:30,丙:-50,丁:-59};
      const saved={乙:{甲:90},丙:{甲:30,戊:50},丁:{甲:50,戊:20,丙:20},甲:{丙:10}};
      const empty={...a,id:'old',seriesId:'',seriesIndex:0,hands:[],seatMap:{},mode:'final'};
      const single={...a,id:'single',seriesId:'',seriesIndex:0};
      const proof={...b,seatMap:{...b.seatMap,_series_cashflow_snapshot:saved}};
      const alias={...single,cashflowSeatNames:{東:'甲',南:'乙'},seatMap:{
        ...single.seatMap,東:{name:'舊甲'},南:{name:'舊乙'}},hands:[
        {result:'胡牌',winner:'甲',discarder:'乙',changes:{舊甲:60,舊乙:-60}}
      ]};
      const stale={...single,seatMap:{...single.seatMap,_series_cashflow_snapshot:{乙:{甲:1}}}};
      const gap={...proof,seriesIndex:3};
      appData.sessions=[a,b,empty,single];
      const before=JSON.stringify(appData.sessions);
      P=['外部1','外部2','外部3','外部4'];balances={外部1:9999};liveViewerMode=true;
      const rows=data=>Object.fromEntries(data.rows.map(r=>[r.from,{
        against:Object.fromEntries(data.names.map((n,i)=>[n,r.against[i]])),total:r.total,unexplained:r.unexplained
      }]));
      const read=selector=>{
        const root=document.querySelector(selector);
        const table=root.querySelector('table');
        return {scope:root.querySelector('.muted')?.textContent,empty:!table,
          cols:[...table?.tHead.rows[0].cells||[]].map(x=>x.innerText),
          cells:[...table?.tBodies[0].rows||[]].flatMap(tr=>[...tr.cells].map(td=>td.innerText)),
          beforeStats:!root.previousElementSibling?.matches('.trend-chart')&&root.parentElement.children[3]===root};
      };
      const statsCards=id=>[...document.querySelectorAll('#'+id+' .career-grid .career-stat')].map(el=>el.textContent);
      showSessionDetail('single');
      const one=read('#sessionDetailModal .history-cashflow');
      const singleCards=statsCards('sessionDetailModal');
      const singleHands=document.querySelector('#sessionDetailModal').textContent;
      showSessionDetail('old');
      const old=read('#sessionDetailModal .history-cashflow');
      showSessionDetail('leg1');
      const first=read('#sessionDetailModal .history-cashflow');
      showSessionDetail('leg2');
      const second=read('#sessionDetailModal .history-cashflow');
      document.getElementById('sessionDetailModal').remove();
      v132OpenSeries(['leg2','leg1']);
      const series=read('#v132SeriesModal .history-cashflow');
      const seriesCards=statsCards('v132SeriesModal');
      return {one,old,first,second,series,unchanged:JSON.stringify(appData.sessions)===before,
        singleCards,seriesCards,singleHands,migiTotal:aggregateSessions([single]).find(row=>row.name==='甲')?.migi,
        noLiveStateChange:balances.外部1===9999&&liveViewerMode&&P[0]==='外部1',
        normal:rows(historyCashflowData([a,b])),official,
        saved:rows(historyCashflowData([a,proof])),alias:rows(historyCashflowData([alias])),
        stale:rows(historyCashflowData([stale])),gap:historyCashflowData([a,gap]).incomplete,
        missing:rows(historyCashflowData([{...single,nets:{乙:-90}}])),
        draw:historyCashflowData([{...single,hands:[{result:'流局',changes:{}}]}]).hasDetail};
    });
    const {one,old,first,second,series,normal,official,saved,alias,stale,gap,missing,draw}=results;
    assert.ok(one.beforeStats&&series.beforeStats);
    assert.equal(results.singleCards.length,4);
    assert.equal(results.seriesCards.length,5);
    for(const card of [...results.singleCards,...results.seriesCards]){
      assert.doesNotMatch(card,/MIGI/i);
      assert.match(card,/放槍.+次/);
      assert.match(card,/最高水位.+最低水位/);
    }
    assert.match(results.singleHands,/MIGI/);
    assert.equal(results.migiTotal,1);
    assert.deepEqual(one.cols,['玩家 ↓ / 對手 →','甲','乙','丙','丁','合計']);
    assert.ok(one.cells.includes('+90')&&one.cells.includes('-90'));
    assert.ok(old.empty);
    assert.ok(!first.cols.includes('戊')&&second.cols.includes('戊'));
    assert.match(second.scope,/連打累計到這一將/);
    assert.match(series.scope,/整次連打累計/);
    assert.ok(series.cols.includes('乙')&&series.cols.join('').includes('未分列'));
    assert.equal(normal.甲.against.乙,90);
    assert.equal(normal.甲.against.丁,50);
    assert.equal(normal.丁.against.甲,-50);
    assert.equal(normal.甲.against.丙,20);
    assert.equal(normal.甲.unexplained,9);
    assert.equal(saved.戊.against.丙,50);
    for(const [name,amount] of Object.entries(official))assert.equal(normal[name].total,amount);
    assert.equal(alias.甲.against.乙,60);
    assert.equal(stale.甲.against.乙,90);
    assert.ok(gap&&draw);
    assert.equal(missing.甲.total,null);
    assert.ok(results.unchanged&&results.noLiveStateChange);
    const layout=await page.locator('#v132SeriesModal .cashflow-scroll').evaluate(el=>{
      const nameCell=el.querySelector('tbody th');
      const rowBefore=nameCell.getBoundingClientRect().left;
      el.scrollLeft=el.scrollWidth;
      return {scrolls:el.scrollLeft>0,sticky:Math.abs(rowBefore-nameCell.getBoundingClientRect().left)<5,
        fits:el.getBoundingClientRect().right<=window.innerWidth+1};
    });
    assert.ok(layout.fits);
    if(options.isMobile||options.viewport?.width<500)assert.ok(layout.scrolls&&layout.sticky,JSON.stringify(layout));
    assert.deepEqual(errors,[]);
    console.log('PASS history ATM: single, series, player rotation, settlement-only, signed totals and modal layout');
  }finally{await page.close()}
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try{
    await check(browser,{viewport:{width:390,height:844},hasTouch:true});
    await check(browser,{viewport:{width:1440,height:900}});
  }finally{await browser.close()}
  if(existsSync(webkit.executablePath())){
    const browser=await webkit.launch();
    try{await check(browser,devices['iPhone 13'])}finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
