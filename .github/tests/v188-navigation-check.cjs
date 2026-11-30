const {readFileSync,existsSync}=require('node:fs');
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const html=readFileSync('index.html','utf8');
const url='http://localhost:4188/',outside=url+'outside';
const names=['甲牌手','乙牌手','丙牌手','丁牌手','替補戊','姓名較長也不該把手機頁面撐出去的己牌手'];
if(process.env.CI)assert(existsSync(webkit.executablePath()),'CI must run the iPhone WebKit case');

async function open(browser,options){
  const p=await browser.newPage({...options,serviceWorkers:'block',timezoneId:'Asia/Taipei'});
  const errors=[], writes=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    if(r.request().method()!=='GET')writes.push(r.request().method());
    if(r.request().url()===url&&r.request().isNavigationRequest())return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(r.request().url()===outside)return r.fulfill({contentType:'text/html',body:'<title>outside</title>'});
    return r.abort();
  });
  await p.goto(outside);await p.goto(url);
  await p.evaluate(names=>{
    const at=new Date();at.setDate(15);at.setHours(12,0,0,0);
    const a={id:'r1',name:'測試牌局房間',createdAt:at.toISOString(),members:names.map(name=>({name}))};
    const hand=(winner,loser,amount)=>({result:'胡牌',round:'東1',winner,discarder:loser,dealer:names[0],patterns:['MIGI'],tai:2,changes:{[winner]:amount,[loser]:-amount}});
    const make=i=>{
      const t=new Date(+at-i*1100000).toISOString(),players=[...names.slice(0,3),i===9?names[5]:names[3]];
      const aWon=i%2===0,paid=aWon?100:300;
      return {id:'s'+i,roomId:'r1',roomName:a.name,place:aWon?'東館':'西館',seriesId:i<2?'series1':'',seriesIndex:i<2?2-i:0,players,
        createdAt:t,startedAt:t,endedAt:new Date(Date.parse(t)+600000).toISOString(),stake:'100/20',
        nets:{[names[0]]:aWon?paid:-paid,[names[1]]:aWon?-paid:paid,[names[2]]:0,[players[3]]:0},
        hands:[aWon?hand(names[0],names[1],paid):hand(names[1],names[0],paid)],seatMap:{}};
    };
    appData={profile:{name:names[0],goals:[]},rooms:[a],sessions:Array.from({length:32},(_,i)=>make(i))};
    currentRoomId='';
    v131GetMembership=async()=>({role:'member'});
    loadRoomPlayersList=async()=>names.map((display_name,i)=>({id:'p'+i,display_name}));
    document.documentElement.requestFullscreen=undefined;
    show('home');
  },names);
  await p.locator('#roomList .room-row').first().click();
  return {p,errors,writes};
}

async function readOnly(browser,options){
  const {p,errors,writes}=await open(browser,options);
  try{
    const roomActions=await p.evaluate(()=>{
      const refresh=document.getElementById('roomRefreshBtn'),home=document.getElementById('roomHomeBtn');
      const remove=document.getElementById('deleteRoomBtn');
      const read=el=>{
        const r=el.getBoundingClientRect(),style=getComputedStyle(el);
        return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,color:style.backgroundColor,font:style.fontSize};
      };
      const normal=[read(refresh),read(home)];
      refresh.textContent='更新中…'; refresh.disabled=true;
      const loading=[read(refresh),read(home)];
      refresh.textContent='↻ 更新房間'; refresh.disabled=false;
      remove.classList.remove('hidden');
      const owner=[read(refresh),read(home),read(remove)];
      remove.classList.add('hidden');
      return {normal,loading,owner,width:innerWidth};
    });
    for(const [refresh,home] of [roomActions.normal,roomActions.loading,roomActions.owner]){
      assert.ok(Math.abs(refresh.width-home.width)<1 && refresh.width>=100,JSON.stringify(roomActions));
      assert.equal(refresh.height,home.height);
      assert.ok(refresh.height>=48);
      assert.equal(refresh.font,home.font);
      assert.notEqual(refresh.color,home.color);
      assert.ok(refresh.left>=0 && home.right<=roomActions.width+1);
    }
    assert.equal(roomActions.normal[0].width,roomActions.loading[0].width);
    assert.equal(roomActions.normal[0].width,roomActions.owner[0].width);
    assert.ok(roomActions.owner[2].top>roomActions.owner[1].top);
    assert.equal(await p.locator('#pageUtilityBar .utility-refresh').count(),0);
    assert.equal(await p.getByRole('button',{name:'↻ 重新整理',exact:true}).count(),1);
    assert.equal(await p.locator('#v48PlayerA,#v48PlayerB').count(),0);
    assert.equal(await p.locator('#roomHistory .session-row').count(),3);
    const historyBackgrounds=await p.locator('#roomHistory button.session-row').evaluateAll(rows=>rows.map(row=>({
      series:row.hasAttribute('data-history-series'),
      background:getComputedStyle(row).backgroundColor,
      border:getComputedStyle(row).borderBottomStyle
    })));
    assert.ok(historyBackgrounds.some(row=>row.series)&&historyBackgrounds.some(row=>!row.series));
    assert.ok(historyBackgrounds.every(row=>row.background==='rgba(0, 0, 0, 0)'),JSON.stringify(historyBackgrounds));
    assert.equal(historyBackgrounds[0].border,'dashed');
    await p.locator('#roomHistory .v115-history-toggle').first().click();
    assert.equal(await p.locator('#roomHistory .session-row').count(),23);
    const bounds=await p.evaluate(()=>({actual:document.documentElement.scrollWidth,vp:innerWidth,
      overflow:[...document.querySelectorAll('#roomDashboard *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+2)
        .filter(e=>!e.closest('.room-filter-strip,.v1852-compare-table-wrap,.trend-chart')).slice(0,10).map(e=>[e.id,e.className,String(e.textContent).slice(0,40),Math.round(e.getBoundingClientRect().right)])}));
    assert.ok(bounds.actual<=bounds.vp+1,JSON.stringify(bounds));
    const chart=()=>p.locator('.room-cashflow-stats h3').first().textContent();
    await p.selectOption('#v1852PlaceFilter','東館');const one=await chart();
    await p.selectOption('#roomCashflowPlayer',names[1]);assert.equal(await chart(),one);
    const east=await p.evaluate(async n=>{await openRoomMemberStats('',n);return document.querySelector('.v155-radar .shape').getAttribute('points')},names[0]);
    await p.locator('#roomMemberStatsModal .modal-close-round').click();
    await p.selectOption('#v1852PlaceFilter','西館');
    const west=await p.evaluate(async n=>{await openRoomMemberStats('',n);return document.querySelector('.v155-radar .shape').getAttribute('points')},names[0]);
    assert.notEqual(east,west);
    await p.locator('#roomMemberStatsModal .modal-close-round').click();

    await p.locator('[data-room-filter="custom"]').click();
    const year=await p.evaluate(()=>new Date().getFullYear()),from=year+'-01-01',to=year+'-12-31';
    await p.locator('#v149DateFrom').fill(from);await p.locator('#v149DateTo').fill(to);
    await p.selectOption('#v1852PlaceFilter','__all__');
    assert.equal(await p.locator('#v149DateFrom').inputValue(),from);
    assert.equal(await p.locator('#v149DateTo').inputValue(),to);
    await p.locator('#v149CustomRange button').click();
    await p.selectOption('#v1852MainPlayer',names[0]);
    await p.locator('[data-room-filter="month"]').click();
    assert.equal(await p.locator('#v1852MainPlayer').inputValue(),names[0]);
    await p.locator('.v188-pair-link').first().click();
    await p.locator('#v188PairModal [data-v188-pair-leg]').first().click();
    assert.match(await p.locator('#sessionDetailModal .session-back-btn').textContent(),/同桌明細/);
    await p.locator('#sessionDetailModal .modal-close-round').click();
    await p.locator('#v188PairModal .session-back-btn').click();

    const historyRow=p.locator('#roomHistory .session-row').nth(7);
    const id=await historyRow.getAttribute('data-history-id');
    await p.evaluate(id=>appData.sessions.find(s=>s.id===id).hands.unshift(null),id);
    await historyRow.scrollIntoViewIfNeeded();
    const previousY=await p.evaluate(()=>scrollY);
    await historyRow.click();
    assert.ok(await p.locator('#sessionDetailModal').evaluate(el=>el.matches(':modal')&&el.getBoundingClientRect().top===0));
    assert.match(await p.locator('#sessionDetailModal').textContent(),/每一把的結果（1 把）/);
    await p.locator('#sessionDetailModal .v132-edit-session-btn').click();
    await p.locator('#v132EditSessionModal .modal-close-round').click();
    await p.locator('#sessionDetailModal .session-delete-btn').click();
    await p.locator('#appDialogBackdrop [data-action="cancel"]').click();
    await p.locator('#sessionDetailModal .session-back-btn').scrollIntoViewIfNeeded();
    await p.locator('#sessionDetailModal .session-back-btn').click();
    assert.equal(await p.locator('#roomFilterLabel').textContent(),'本月');
    assert.ok(Math.abs(await p.evaluate(()=>scrollY)-previousY)<3);
    await p.evaluate(id=>appData.sessions.find(s=>s.id===id).hands.shift(),id);
    await p.locator('#roomHistory .v125-series-row').click();
    const title=await p.locator('#v132SeriesModal .v188-series-head').evaluate(e=>{
      const [h,b]=e.children;
      const button=b.getBoundingClientRect();
      return {title:h.getBoundingClientRect().width,button:button.width,height:button.height,
        children:e.children.length,focus:document.activeElement===h,inside:button.right<=innerWidth};
    });
    assert.ok(title.title>title.button&&title.height>=44&&title.children===2&&title.focus&&title.inside,JSON.stringify(title));
    await p.locator('#v132SeriesModal summary').click();
    await p.locator('#v132SeriesModal [data-v188-leg]').first().click();
    assert.match(await p.locator('#sessionDetailModal .session-back-btn').textContent(),/連打合計/);
    await p.locator('#sessionDetailModal .session-back-btn').click();
    assert.ok(await p.locator('#v132SeriesModal details').evaluate(e=>e.open));
    await p.getByRole('button',{name:'返回房間',exact:true}).last().click();
    assert.equal(await p.locator('#v132SeriesModal').count(),0);
    await p.locator('#roomHistory .v125-series-row').click();
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#v132SeriesModal').count(),0);

    await p.evaluate(n=>openRoomMemberStats('',n),names[0]);
    await p.locator('.v119-history-toggle').click();await p.locator('.v119-history-more').click();
    const leg=p.locator('.member-history-row').nth(7);await leg.click();
    await p.locator('#sessionDetailModal .modal-close-round').click();
    assert.ok(await leg.isVisible());
    assert.match(await p.locator('.v119-history-section').getAttribute('class'),/open show-all/);
    await p.locator('#roomMemberStatsModal .modal-close-round').click();
    await p.locator('#roomHistory .session-row').nth(5).click();
    // The app owns read-only back navigation without leaving the PWA.
    await p.evaluate(()=>history.back());
    await p.waitForFunction(()=>!document.getElementById('sessionDetailModal')&&currentVisibleSectionId()==='roomDashboard');
    await p.evaluate(()=>history.back());
    await p.waitForFunction(()=>currentVisibleSectionId()==='home');
    assert.equal(p.url(),url);
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log('PASS V188 room filters, rankings/table, mobile sizing, history hierarchy and browser back');
  }finally{await p.close()}
}

async function continuation(browser,options){
  const {p,errors,writes}=await open(browser,options);
  try{
    await p.evaluate(names=>{
      show('done');P=names.slice(0,4);seats=[...P];balances={[names[0]]:100,[names[1]]:-100,[names[2]]:0,[names[3]]:0};
      seriesId='keep-it';seriesGameCount=1;currentTableNumber=4;sessionSaved=true;recorderPlayer=names[1];setMode('detailed');
      document.getElementById('place').value='東館';continueNextMatch();
    },names);
    await p.selectOption('#nextMatchLeaving',names[3]);await p.selectOption('#nextMatchJoining',names[4]);
    await p.locator('#nextMatchSetup button[onclick="v183ConfirmNextMatch(false)"]').click();
    const snapshot=()=>p.evaluate(n=>{const g=getActiveGame();return {sum:g.balances[n],series:g.seriesId,count:g.seriesGameCount,
      table:g.tableNumber,place:g.place,players:g.P,stage:g.resumeStage,visible:currentVisibleSectionId()};},names[0]);
    const pending=await snapshot();assert.equal(pending.sum,100);assert.equal(pending.stage,'seat');
    // Simulate the saved checkpoint being resumed from another screen.
    await p.evaluate(()=>{show('home');resumeActiveGame()});await p.locator('#seatBackBtn').click();
    assert.equal((await snapshot()).visible,'nextMatchSetup');
    assert.equal(await p.locator('#nextMatchLeaving').inputValue(),names[3]);
    assert.equal(await p.locator('#nextMatchJoining').inputValue(),names[4]);
    assert.equal((await snapshot()).sum,100);
    await p.locator('#nextMatchSetup button[onclick="v183ConfirmNextMatch(true)"]').click();
    // A stray setup call cannot overwrite the pending session.
    await p.evaluate(()=>startGame());
    assert.deepEqual((await snapshot()).players,names.slice(0,4));
    await p.locator('#seat button[onclick="randomSeats()"]').click();
    await p.locator('#confirmSeatBtn').click();
    await p.locator('#dealerChoices button').first().click();
    const recorderChoice=p.locator('#recorderChoices button').first();
    if(await recorderChoice.isVisible())await recorderChoice.click();
    else assert.equal(await p.evaluate(()=>recorderPlayer),names[1]);
    await p.locator('#dealerSetup button[onclick="confirmDealer()"]').click();
    const after=await snapshot();assert.equal(after.series,'keep-it');assert.equal(after.sum,100);assert.equal(after.count,1);
    assert.equal(after.table,4);assert.equal(after.place,'東館');assert.equal(after.stage,'game');
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log('PASS V188 next match back/reopen preserves lineup, venue, table, balances and series');
  }finally{await p.close()}
}

async function playback(browser,options){
  const {p,errors,writes}=await open(browser,options);
  try{
    const data=await p.evaluate(names=>{
      P=names.slice(0,4);seats=[...P];dealer=P[0];recorderPlayer=P[1];selectedStake='100/20';currentRule=stakeRules[selectedStake];
      balances=Object.fromEntries(P.map(n=>[n,0]));
      const h={round:'東1',result:'流局',changes:{},patterns:[]};
      hands=Array.from({length:16},()=>h);liveViewerMode=true;
      show('game');v32RenderViewerDashboard();
      const list=()=>document.querySelector('.v186-hand-scroll');
      const jump=()=>document.querySelector('.v188-live-jump');
      const anchor=()=>[...list().children].find(el=>el.getBoundingClientRect().bottom>list().getBoundingClientRect().top)?.dataset.v188Hand;
      list().scrollTop=500;const before=anchor();const beforeY=list().scrollTop;
      hands.push(h);v186RenderLiveHands();
      const after=anchor(),afterY=list().scrollTop,showJump=!jump().classList.contains('hidden');jump().click();
      return {before,beforeY,after,afterY,showJump,latest:list().scrollTop,jumpDismissed:jump().classList.contains('hidden')};
    },names);
    assert.ok(data.beforeY>0&&data.afterY>data.beforeY&&data.showJump,JSON.stringify(data));
    assert.equal(data.before,data.after);assert.equal(data.latest,0);assert.equal(data.jumpDismissed,true);
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log('PASS V188 live update keeps the first visible hand while reading older hands');
  }finally{await p.close()}
}

(async()=>{
  const c=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  try{
    for(const width of [320,390,430,844,1440])await readOnly(c,{viewport:{width,height:width===844?390:844}});
    await continuation(c,{viewport:{width:390,height:844}});
    await playback(c,{viewport:{width:390,height:844}});
  }finally{await c.close()}
  if(existsSync(webkit.executablePath())){
    const b=await webkit.launch();
    try{await readOnly(b,devices['iPhone 13']);await continuation(b,devices['iPhone 13']);await playback(b,devices['iPhone 13'])}finally{await b.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
