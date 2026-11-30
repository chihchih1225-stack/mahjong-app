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
      const b3={...b,nets:{甲:-30,戊:80,丙:-30,丁:-20},hands:[
        {result:'自摸',winner:'戊',changes:{甲:-30,戊:80,丙:-30,丁:-20},round:'東1'}
      ]};
      const c3={...b3,id:'leg3',seriesIndex:3,startedAt:'2026-11-28T13:00:00Z',endedAt:'2026-11-28T14:00:00Z',
        players:[],nets:{甲:-30,戊:0,丙:60,丁:-30},hands:[
          {result:'自摸',winner:'丙',changes:{甲:-30,丙:60,丁:-30},round:'東1'}
        ]};
      appData.sessions=[a,b,empty,single];
      const before=JSON.stringify(appData.sessions);
      P=['外部1','外部2','外部3','外部4'];balances={外部1:9999};liveViewerMode=true;
      const rows=data=>Object.fromEntries(data.rows.map(r=>[r.from,{
        against:Object.fromEntries(data.names.map((n,i)=>[n,r.against[i]])),total:r.total,unexplained:r.unexplained
      }]));
      const handBase=(historyNumber,changes,balancesAfter,more={})=>({historyNumber,round:'東1',result:'胡牌',dealer:'甲',
        winner:'甲',discarder:'乙',tai:0,patterns:[],changes,balancesAfter,...more});
      const opening={甲:200,乙:-200,丙:0,丁:0};
      const firstA=handBase(1,{甲:120,乙:-120,丙:0,丁:0},{甲:320,乙:-320,丙:0,丁:0});
      const firstWrong=handBase(1,{甲:100,乙:-100,丙:0,丁:0},{甲:300,乙:-300,丙:0,丁:0});
      const secondA=handBase(2,{甲:-60,乙:60,丙:0,丁:0},{甲:260,乙:-260,丙:0,丁:0},{winner:'乙',discarder:'甲'});
      const duplicate={id:'duplicate',roomId:'room',tableNumber:1,stake:'100/20',startedAt:a.startedAt,players,historyNextHand:3,
        historyHasFinal:true,nets:{甲:60,乙:-60,丙:0,丁:0},hands:[firstWrong,firstA,secondA],
        seatMap:{_series_cashflow_snapshot:{乙:{甲:240},甲:{乙:60}}}};
      const exact={...duplicate,hands:[firstA,structuredClone(firstA),secondA]};
      const ambiguous={...duplicate,hands:[firstA,{...firstA,tai:1},secondA]};
      const noFinal={...duplicate,historyHasFinal:false};
      const badPayments={...duplicate,hands:[firstA,{...firstA,winner:'丙'},secondA]};
      const kept=a=>v197ProjectRoomHistory([a])[0];
      const beforeVerify=JSON.stringify([duplicate,exact,ambiguous,noFinal,badPayments,opening]);
      const duplicateVerification={
        unique:kept(duplicate),exact:kept(exact),ambiguous:kept(ambiguous),noFinal:kept(noFinal),badPayments:kept(badPayments),
        correctedCashflow:rows(historyCashflowData([kept(duplicate)])),
        beforeUnchanged:beforeVerify===JSON.stringify([duplicate,exact,ambiguous,noFinal,badPayments,opening])
      };
      const legacyPlayers=['場主','飛帆','麻俠','威'];
      const legacyNets={'場主':-1080,'飛帆':-180,'麻俠':2120,'威':-860};
      const source={id:'source-leg',roomId:'room',startedAt:'2026-10-29T13:47:30Z',tableNumber:1,stake:'100/20',
        place:'秧玥',players:legacyPlayers,historyHasFinal:false,historyNextHand:2,hands:[
          {historyNumber:1,result:'自摸',winner:'麻俠',changes:legacyNets,balancesAfter:legacyNets}
        ],nets:{}};
      const right={...source,id:'summary-right',startedAt:'2026-10-29T13:47:00Z',nets:legacyNets,hands:[],historyHasFinal:true};
      const wrong={...right,id:'summary-wrong',place:'飛帆家'};
      const unrelated={...right,id:'different-table',tableNumber:2};
      const legacyInput=[source,right,wrong,unrelated];
      const legacyBefore=JSON.stringify(legacyInput);
      const audited={roomId:'room',groups:[[source.id,right.id,wrong.id]]};
      const legacyVerification={
        combined:v197ProjectRoomHistory(legacyInput,audited),
        renamed:v197ProjectRoomHistory(legacyInput.map(row=>({...row,roomName:'場主的主場',place:'PB 測試地點'})),audited),
        otherRoom:v197ProjectRoomHistory(legacyInput.map(row=>({...row,roomId:'other',roomName:'Friday Night !'})),audited),
        missingProof:v197ProjectRoomHistory([source,wrong,unrelated],audited),
        differentNet:v197ProjectRoomHistory([source,right,{...wrong,nets:{...legacyNets,'威':-959,'場主':-981}}],audited),
        beforeUnchanged:legacyBefore===JSON.stringify(legacyInput)
      };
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
      const unchanged=JSON.stringify(appData.sessions)===before;
      const inspect=ids=>{
        v132OpenSeries(ids);
        const root=document.getElementById('v132SeriesModal');
        return {
          cards:Object.fromEntries([...root.querySelectorAll('.career-grid .career-stat')].map(el=>[el.querySelector('.k').textContent,el.textContent])),
          markers:[...root.querySelectorAll('.trend-chart circle title')].map(el=>el.textContent),
          text:root.textContent,
          displayedLegs:[...root.querySelectorAll('[data-v188-leg]')].map(el=>el.dataset.v188Leg)
        };
      };
      appData.sessions=[c3,b3,a];
      const rotated=inspect(['leg2','leg3','leg1','leg3']);
      const rotatedLedger=rows(historyCashflowData([c3,b3,a]));
      const withoutHands={...c3,hands:[],players:['己','甲','丙','丁'],seatMap:seatMap(['己','甲','丙','丁']),nets:{己:10,甲:-10,丙:0,丁:0}};
      appData.sessions=[a,b3,withoutHands];
      const partial=inspect(['leg2','leg1','leg3']);
      const fallbackByNet={...c3,seatMap:{}};
      appData.sessions=[a,b3,fallbackByNet];
      const netRoster=inspect(['leg1','leg2','leg3']);
      appData.sessions=[a,b,empty,single];
      v132OpenSeries(['leg2','leg1']);
      return {one,old,first,second,series,unchanged,rotated,rotatedLedger,partial,netRoster,duplicateVerification,legacyVerification,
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
    const {duplicateVerification:dv,legacyVerification:lv}=results;
    assert.ok(dv.beforeUnchanged&&lv.beforeUnchanged);
    for(const verified of [dv.unique,dv.exact]){
      assert.equal(verified.historyDuplicates,1);
      assert.equal(verified.hands.length,2);
      assert.equal(verified.hands[0].changes.甲,120);
      assert.equal(verified.nets.甲,60);
    }
    for(const pending of [dv.ambiguous,dv.noFinal,dv.badPayments]){
      assert.equal(pending.historyUnverifiedRepeats,1);
      assert.equal(pending.hands.length,3);
    }
    assert.equal(dv.correctedCashflow.甲.against.乙,60);
    assert.equal(dv.correctedCashflow.甲.unexplained,0);
    assert.equal(lv.combined.length,2);
    const composite=lv.combined.find(s=>s.historyMerged);
    assert.equal(composite.place,'秧玥');
    assert.equal(composite.hands.length,1);
    assert.equal(composite.nets.麻俠,2120);
    assert.equal(composite.remote,false);
    const renamed=lv.renamed.find(s=>s.historyMerged);
    assert.equal(renamed.roomName,'場主的主場');
    assert.equal(renamed.place,'PB 測試地點');
    assert.deepEqual(renamed.nets,composite.nets);
    assert.equal(lv.renamed.length,2);
    assert.ok(lv.combined.some(s=>s.id==='different-table'));
    assert.equal(lv.otherRoom.some(s=>s.historyMerged),false);
    assert.ok(lv.missingProof.some(s=>s.id==='source-leg'));
    assert.equal(lv.missingProof.some(s=>s.historyMerged),false);
    assert.equal(lv.differentNet.some(s=>s.historyMerged),false);
    const {rotated,rotatedLedger,partial,netRoster}=results;
    assert.deepEqual(rotated.displayedLegs,['leg1','leg2','leg3']);
    assert.match(rotated.cards.乙,/出場 1 將[\s\S]*被自摸 1次[\s\S]*被誰自摸：甲 1次/);
    assert.match(rotated.cards.戊,/\+\$80[\s\S]*出場 2 將[\s\S]*自摸 1次[\s\S]*被自摸 1次[\s\S]*被誰自摸：丙 1次/);
    assert.match(rotated.cards.甲,/\+\$90[\s\S]*出場 3 將[\s\S]*被自摸 2次[\s\S]*最高水位 \+\$150/);
    assert.doesNotMatch(rotated.cards.乙,/戊/);
    assert.doesNotMatch(rotated.text,/逐把加總與最終結算不一致/);
    assert.deepEqual(rotated.markers.filter(t=>t.includes('・乙 ')).map(t=>t.split('・')[0]),['開始','第 1 把 東1','第 2 把 東2','第 3 把 東3']);
    assert.deepEqual(rotated.markers.filter(t=>t.includes('・戊 ')).map(t=>t.split('・')[0]),['第 4 把 東1','第 5 把 東1']);
    assert.equal(rotatedLedger.乙.against.戊,null);
    assert.equal(rotatedLedger.戊.against.乙,null);
    assert.equal(rotatedLedger.戊.total,80);
    for(const row of Object.values(rotatedLedger))assert.equal(row.unexplained,0);
    assert.match(partial.cards.己,/\+\$10[\s\S]*出場 1 將[\s\S]*未保存逐把紀錄/);
    assert.match(partial.text,/有 1 將只保留正式結算/);
    assert.match(netRoster.cards.戊,/出場 2 將[\s\S]*被自摸 1次/);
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
    console.log('PASS history: single and series stats, rotation, partial records, trend, ATM and modal layout');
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
