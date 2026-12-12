const { readFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require('playwright');
if(process.env.CI)assert(existsSync(webkit.executablePath()),'CI must run the iPhone WebKit cases');
const fixtures = {
  players: [
    {id:'east',display_name:'阿東',user:'owner'},
    {id:'south',display_name:'阿南'},
    {id:'west',display_name:'阿西'},
    {id:'north',display_name:'阿北'},
    {id:'sub',display_name:'新上桌的長名字'},
  ],
  session:{id:'testgame',room:'testroom',status:'active',updated:new Date().toISOString(),recorder:'owner',players:['west','north','east','south'],dealer:'east',round:'東1',hand_number:1,dealer_repeats:0,stake:'100/20',
    seat_map:{東:{player_id:'east'},南:{player_id:'south'},西:{player_id:'west'},北:{player_id:'north'},_recorder_wind:'南'},
    final_balances:{east:1200,south:-900,west:-250,north:-50}},
  hands:[]
};
async function view(page,url,html){
  await page.route('**/*',async r=>{
    if(r.request().url()===url && r.request().isNavigationRequest()){
      if(html) return r.fulfill({contentType:'text/html',body:html});
      return r.continue();
    }
    if(!html && (new URL(r.request().url()).origin===new URL(url).origin) && r.request().method()==='GET') return r.continue();
    return r.abort();
  });
  await page.goto(url);
  await page.waitForFunction(()=>typeof v32LoadLiveSession==='function');
}
async function recorder(page){
  await page.evaluate(()=>{
    P=['阿西','阿北','阿東','阿南'];seats=['阿東','阿南','阿西','阿北'];
    dealer='阿東';recorderPlayer='阿南';dealerSeatIndex=0;repeats=0;selectedStake='100/20';
    currentRule=stakeRules[selectedStake];
    balances={阿東:1200,阿南:-900,阿西:-250,阿北:-50};
    liveViewerMode=false;show('game');renderGame();
  });
}
async function state(page,selector='#playerStats'){
  return page.evaluate(selector=>{
    const root=document.querySelector(selector);
    const box=e=>{const r=e?.getBoundingClientRect();return r?{x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}:null}
    const rs=getComputedStyle(root);
    return { display:rs.display, areas:rs.gridTemplateAreas, box:box(root), gap:parseFloat(rs.columnGap), rowGap:parseFloat(rs.rowGap), children:[...root.children].map(c=>{
      const name=c.querySelector('.player-name,.viewer-player-name');
      const money=c.querySelector('.current-money,.viewer-player-money');
      return { pos:c.className.match(/pos-(top|left|right|bottom)/)?.[1], text:name?.textContent.trim(), money:money?.textContent, dealer:c.matches('.dealer-seat,.dealer'), water:c.querySelector('.water')?.style.height, box:box(c), position:getComputedStyle(c).position, nameBox:box(name), moneyBox:box(money) };
    }) }
  },selector);
}
function seatsOk(st,list,layout=true,phone=false){
  assert.equal(st.children.length,4);
  const map=Object.fromEntries(st.children.map(c=>[c.pos,c]));
  for(const [i,pos] of ['top','left','right','bottom'].entries())assert.ok(map[pos]?.text.includes(list[i]),JSON.stringify(st));
  if(!layout) return map;
  assert.equal(st.display,'grid',JSON.stringify(st));
  assert.equal(st.areas,phone?'". top top ." "left left right right" ". bottom bottom ."':'"top top" "left right" "bottom bottom"');
  const [top,left,right,bottom]=['top','left','right','bottom'].map(pos=>map[pos].box);
  const near=(a,b)=>Math.abs(a-b)<1;
  assert.ok(phone?near(top.w,left.w)&&near(bottom.w,right.w):near(top.w,st.box.w)&&near(bottom.w,st.box.w),JSON.stringify(st));
  assert.ok(near(top.b+st.rowGap,left.y)&&near(left.y,right.y)&&near(left.b+st.rowGap,bottom.y),JSON.stringify(st));
  assert.ok(near(left.r+st.gap,right.x)&&st.gap<=8,JSON.stringify(st));
  assert.ok(st.children.every(c=>c.position==='relative' && c.box.h>=35 && c.moneyBox.b<=c.box.b+1 && c.moneyBox.y>=c.box.y-1 && c.moneyBox.x>=c.box.x-1 && c.moneyBox.r<=c.box.r+1),JSON.stringify(st));
  return map;
}
async function viewerPresentation(page,viewport){
  const st=await state(page)
  const [first,...others]=st.children
  for(const card of others){
    assert.ok(Math.abs(first.box.w-card.box.w)<1&&Math.abs(first.box.h-card.box.h)<1,JSON.stringify(st))
  }
  const dims=await page.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect()
    const textSize=s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize)
    const status=box('.game-status-card'),cash=box('.game-cashflow-card')
    const wide=innerWidth>innerHeight
    const latestSelector=wide?'#projectionPhoneLatest':'#projectionLatestHand'
    const latest=box(latestSelector),matrix=box('#cashflowMatrix')
    const ticker=document.querySelector('#liveTickerTrack'),track=box('#liveTickerTrack'),wrap=box('#liveTickerWrap')
    return {cash:cash.width,status:status.width,latestTop:latest.top,matrixTop:matrix.top,
      latestText:textSize(latestSelector),cellText:textSize('.cashflow-table td'),latestHeight:latest.height,
      statusTop:status.top,cashTop:cash.top,latestLeft:latest.left,matrixLeft:matrix.left,
      tickerAlign:getComputedStyle(ticker).textAlign,tickerDelta:Math.abs((track.left+track.width/2)-(wrap.left+wrap.width/2)),
      tickerInset:track.left-wrap.left}
  })
  if(viewport.width>viewport.height){
    assert.ok(dims.cash>dims.status&&dims.cashTop===dims.statusTop,JSON.stringify(dims))
    assert.ok(dims.latestHeight>0&&dims.latestLeft<dims.matrixLeft,JSON.stringify(dims))
  }else assert.ok(dims.latestTop<dims.matrixTop&&dims.latestText>dims.cellText,JSON.stringify(dims))
  assert.equal(dims.tickerAlign,'center')
  assert.ok(dims.tickerDelta<1&&dims.tickerInset>=10,JSON.stringify(dims))
}
async function project(page,enter,landscapeViewport){
  const auto=landscapeViewport.width>landscapeViewport.height&&await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)
  if(auto){
    await page.setViewportSize(enter?landscapeViewport:{width:landscapeViewport.height,height:landscapeViewport.width})
    await page.waitForFunction(wide=>document.querySelector('#game').classList.contains('phone-projection')===wide,enter)
  }else await page.evaluate(wide=>{
    document.documentElement.requestFullscreen=undefined
    if(document.querySelector('#game').classList.contains('projection-mode')!==wide)toggleProjectionMode()
  },enter)
}

async function compactPortraitSeats(page){
  const original=page.viewportSize();
  const style=await page.addStyleTag({content:readFileSync('avatar/account.css','utf8')});
  try{
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      const state=await page.evaluate(()=>{
        const root=document.getElementById('playerStats'),game=document.getElementById('game');
        const original=root.innerHTML, rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom}};
        const cards=[...root.querySelectorAll(':scope > .player-card')];
        const before=cards.map(c=>[c.querySelector('.current-money').textContent,c.querySelector('.water').className,c.querySelector('.water').style.height,getComputedStyle(c.querySelector('.water')).backgroundImage]);
        try{
          // Same portrait/nickname DOM emitted by account.js; no real account or network needed.
          for(const card of cards){
            const row=card.querySelector('.player-name'),tag=row.querySelector('.dealer-seat-tag');
            const name=card.matches('.dealer-seat')||card.matches('.pos-bottom')?'姓名很長的測試牌手姓名':row.textContent.trim();
            const wrap=document.createElement('span');wrap.className='avatar-player-name';
            const circle=document.createElement('span');circle.className='avatar-player-circle';
            const initial=document.createElement('span');initial.className='avatar-player-initial';initial.textContent='測';
            const img=document.createElement('img');img.className='account-avatar-image avatar-player-image';
            img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><circle cx="18" cy="18" r="18" fill="#f0cfdf"/></svg>');
            const label=document.createElement('span');label.className='avatar-player-text';label.textContent=name;
            circle.append(initial,img);wrap.append(circle,label);row.replaceChildren(wrap);
            if(tag){tag.textContent='莊・連2';row.append(tag)}
          }
          const states=cards.map(c=>{
            const row=c.querySelector('.player-name'),label=row.querySelector('.avatar-player-text'),circle=row.querySelector('.avatar-player-circle'),image=circle.querySelector('img'),tag=row.querySelector('.dealer-seat-tag'),wind=c.querySelector('.player-wind'),money=c.querySelector('.current-money');
            return {pos:c.className.match(/pos-(top|left|right|bottom)/)[1],box:rect(c),row:rect(row),label:rect(label),circle:rect(circle),image:rect(image),tag:tag?rect(tag):null,wind:rect(wind),money:rect(money),
              meta:getComputedStyle(c.querySelector('.viewer-player-meta')).display,
              recorder:!!wind.querySelector('.recorder-tag'),labelOverflow:getComputedStyle(label).textOverflow,
              moneyFits:money.scrollWidth<=money.clientWidth+1};
          });
          const after=cards.map(c=>[c.querySelector('.current-money').textContent,c.querySelector('.water').className,c.querySelector('.water').style.height,getComputedStyle(c.querySelector('.water')).backgroundImage]);
          const scope=getComputedStyle(root).gridTemplateAreas;
          const style=document.getElementById('mobile-live-seat-projection-parity-20261212');
          const outside=(projection)=>{
            const cls=game.className;
            try{
              game.classList.toggle('projection-mode',projection);
              game.classList.toggle('live-viewer-mode',projection);
              const sample=()=>[getComputedStyle(root).gridTemplateAreas,getComputedStyle(cards[0]).height,getComputedStyle(cards[0].querySelector('.player-name')).fontSize,getComputedStyle(cards[0].querySelector('.viewer-player-meta')).display];
              const enabled=sample();style.sheet.disabled=true;const disabled=sample();style.sheet.disabled=false;
              return JSON.stringify(enabled)===JSON.stringify(disabled);
            }finally{style.sheet.disabled=false;game.className=cls}
          };
          return {scope,states,before,after,projectionUnchanged:outside(true),scoringUnchanged:outside(false)};
        }finally{root.innerHTML=original}
      });
      assert.equal(state.scope,'". top top ." "left left right right" ". bottom bottom ."');
      assert.equal(state.states.length,4);
      assert.deepEqual(state.after,state.before);
      assert.ok(state.projectionUnchanged&&state.scoringUnchanged,JSON.stringify(state));
      const map=Object.fromEntries(state.states.map(c=>[c.pos,c]));
      const {top,left,right,bottom}=map,near=(a,b)=>Math.abs(a-b)<1.1;
      assert.ok(bottom.recorder && state.states.filter(c=>c.recorder).length===1);
      assert.ok(near(top.box.x+top.box.w/2,(left.box.x+right.box.r)/2)&&near(bottom.box.x,top.box.x));
      assert.ok(near(left.box.y,right.box.y)&&top.box.b<left.box.y&&left.box.b<bottom.box.y&&left.box.r<right.box.x);
      assert.ok(state.states.every(c=>near(c.box.w,top.box.w)&&near(c.box.h,top.box.h)&&c.box.h<=112),JSON.stringify(state));
      for(const c of state.states){
        assert.equal(c.meta,'none');
        assert.equal(c.labelOverflow,'ellipsis');
        assert.ok(c.circle.w>=18&&near(c.image.w,c.circle.w)&&c.circle.r<=c.label.x+1&&c.label.w>=9,JSON.stringify(c));
        assert.ok(c.tag===null||(c.label.r<=c.tag.x+1&&c.tag.r<=c.box.r),JSON.stringify(c));
        assert.ok(c.wind.b<=c.row.y+1&&c.row.b<=c.money.y+1&&c.money.b<=c.box.b&&c.moneyFits,JSON.stringify(c));
        assert.ok(c.box.x>=0&&c.box.r<=width+1,JSON.stringify(c));
      }
      console.log('PASS portrait live cards, avatar/name and badges, water/balances, projection/scoring scope',width);
    }
  }finally{await style.evaluate(e=>e.remove());await page.setViewportSize(original)}
}

async function check(page,url,html){
  const viewport=page.viewportSize();
  const wide=viewport.width>viewport.height;
  await view(page,url,html);
  await recorder(page);
  seatsOk(await state(page,'#seatPicker'),['阿北','阿東','阿西','阿南'],false);
  await project(page,true,viewport);
  const m=seatsOk(await state(page),['阿北','阿東','阿西','阿南'],true,wide);
  assert.equal(m.left.money,'+$1,200');
  assert.ok(m.left.dealer && m.left.water==='92%');
  assert.match(await page.locator('#playerStats .pos-left .water').evaluate(el=>getComputedStyle(el).backgroundImage),/244, 207, 216/);
  await page.locator('#playerStats .pos-right').click();
  assert.equal(await page.evaluate(()=>winner),'阿西');
  const score=await page.locator('.projection-save-hand').boundingBox();
  const panel=await page.locator('#projectionScorePanel').boundingBox();
  assert.ok(score && score.y>=panel.y && score.y+score.height<=panel.y+panel.height,JSON.stringify({score,panel}));
  await page.evaluate(()=>{
    P=['阿北','阿西','新上桌的長名字','阿東'];seats=['阿西','新上桌的長名字','阿東','阿北'];recorderPlayer='阿北';
    dealer='阿西';repeats=2;balances={阿北:300,阿西:1600,新上桌的長名字:-1000,阿東:-900};renderGame();
  });
  const next=seatsOk(await state(page),['新上桌的長名字','阿東','阿西','阿北'],true,wide);
  assert.ok(next.right.dealer && next.right.text.includes('莊・連2') && next.bottom.money==='+$300');
  await project(page,false,viewport);
  seatsOk(await state(page,'#seatPicker'),['新上桌的長名字','阿東','阿西','阿北'],false);
  assert.equal(await page.evaluate(()=>buildSeatMap()._recorder_wind),'北');

  await page.evaluate(async mock=>{
    window.projectionFixture=mock;
    loadRoomPlayersList=async()=>window.projectionFixture.players;
    v57ResolveCheerForRoomPlayers=async()=>{};
    window.liveAuditRequests=[];
    pbRequest=async path=>{
      window.liveAuditRequests.push(path);
      if(path.includes('/game_sessions/records/testgame'))return window.projectionFixture.session;
      return {page:1,totalPages:1,items:window.projectionFixture.hands};
    };
    await v32LoadLiveSession('testgame',true);
    window.liveAuditRequests.length=0;
    await v32LoadLiveSession('testgame',false);
  },fixtures);
  assert.equal((await page.evaluate(()=>window.liveAuditRequests)).length,1,'unchanged live match only fetches metadata');
  seatsOk(await state(page),['阿北','阿東','阿西','阿南'],false);
  const water=async selector=>page.locator(selector).evaluate(el=>getComputedStyle(el).backgroundImage);
  assert.match(await water('#playerStats .pos-left .water'),/244, 207, 216/);
  assert.match(await water('#playerStats .pos-bottom .water'),/191, 231, 210/);
  if(!wide){
    if(page.viewportSize().width<=600)await compactPortraitSeats(page);
    assert.equal(await page.locator('#playerStats .player-card').count(),4);
    assert.equal(await page.locator('#playerStats .player-card[onclick]').count(),0);
    const before=await page.evaluate(()=>{
      window.projectionFixture.session.final_balances={east:1400,south:-900,west:-500,north:0};
      window.scrollTo(0,180);
      return {y:window.scrollY,session:v32ViewingSessionId,projection:document.querySelector('#game').classList.contains('projection-mode')};
    });
    await page.evaluate(async()=>{await document.querySelector('.utility-refresh').click();await v205LiveRead?.promise});
    assert.equal(await page.locator('#playerStats .pos-left .current-money').textContent(),'+$1,400');
    const after=await page.evaluate(()=>({y:window.scrollY,session:v32ViewingSessionId,projection:document.querySelector('#game').classList.contains('projection-mode')}));
    assert.deepEqual(after,before);
    assert.equal(await page.locator('#playerStats .pos-top .water.neutral').count(),1);
    assert.equal(await page.locator('#liveViewerBackBtn').isVisible(),true);
    assert.equal(await page.locator('#v74LiveChatCard').count(),1);
    assert.equal(await page.locator('#v186LiveHands').count(),1);
    await page.evaluate(async()=>{
      const old=pbRequest;
      pbRequest=async()=>{throw Error('fixture network failure')};
      try{await refreshCurrentPage()}finally{pbRequest=old}
    });
    assert.equal(await page.locator('#v187LiveBetween').isVisible(),true);
    assert.equal(await page.locator('#playerStats .pos-left .current-money').textContent(),'+$1,400');
    await page.evaluate(async mock=>{window.projectionFixture.session=mock;await refreshCurrentPage()},fixtures.session);
  }
  await project(page,true,viewport);
  const vm=seatsOk(await state(page),['阿北','阿東','阿西','阿南'],false);
  await viewerPresentation(page,page.viewportSize());
  assert.ok(vm.left.dealer && vm.left.money===' +$1,200'.trim() && vm.left.water==='92%');
  assert.equal(await page.locator('#playerStats [onclick]').count(),0);
  assert.equal(await page.locator('#projectionScorePanel').isVisible(),false);
  assert.equal(await page.locator('#cashflowMatrix + #projectionLatestHand').isVisible(),!wide);
  if(wide)assert.equal(await page.locator('#projectionPhoneLatest').isVisible(),true);
  await page.evaluate(async()=>{
    const {session}=window.projectionFixture;
    session.players=['east','west','north','sub'];
    session.seat_map={東:{player_id:'west'},南:{player_id:'sub'},西:{player_id:'east'},北:{player_id:'north'},_recorder_wind:'北'};
    session.dealer='west';session.dealer_repeats=2;session.hand_number=2;
    window.projectionFixture.hands=[{result:'selfdraw',winner:'west',payments:{阿北:-100,阿西:500,新上桌的長名字:-200,阿東:-200},balances_after:{阿北:300,阿西:1600,新上桌的長名字:-1000,阿東:-900}}];
    await v32LoadLiveSession('testgame',false);
  });
  const updated=seatsOk(await state(page),['新上桌的長名字','阿東','阿西','阿北'],false);
  await viewerPresentation(page,page.viewportSize());
  assert.ok(updated.right.dealer && updated.right.text.includes('莊・連2') && updated.bottom.money===' +$300'.trim());
  if(wide)assert.match(await page.locator('#projectionPhoneLatest').textContent(),/阿西.*自摸/);
  await project(page,false,viewport);
  assert.match(await page.locator('#playerStats .pos-right .viewer-player-meta').textContent(),/自摸 1/);
  seatsOk(await state(page),['新上桌的長名字','阿東','阿西','阿北'],false);
  await page.evaluate(async()=>{
    delete window.projectionFixture.session.seat_map._recorder_wind;
    await v32LoadLiveSession('testgame',false);
  });
  await project(page,true,viewport);
  const legacy=seatsOk(await state(page),['阿西','新上桌的長名字','阿北','阿東'],false);
  assert.ok(legacy.bottom.money===' $-900'.trim());
}
async function main(){
  const remote=process.argv[2]?.startsWith('https://')?process.argv[2]:null;
  const html=remote?null:readFileSync(process.argv[2]||'index.html','utf8');
  const url=remote||'http://mahjong.test/';
  const c=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  let wk;
  if(existsSync(webkit.executablePath())) wk=await webkit.launch();
  const configs=[[c,'Chromium',1920,1080],[c,'Chromium',1280,720],[c,'Chromium',844,390],[c,'Chromium',667,375],[c,'Chromium',390,844]];
  if(wk)configs.push([wk,'WebKit',844,390],[wk,'WebKit',390,844]);
  try {
    for(const [browser,label,width,height] of configs){
      const context=await browser.newContext({...label==='WebKit'?devices['iPhone 13']:{},viewport:{width,height},serviceWorkers:'block'});
      const page=await context.newPage();
      const errs=[];page.on('pageerror',e=>errs.push(e.message));
      await check(page,url,html);
      assert.deepEqual(errs,[]);
      console.log('PASS',label,width,height);
      await context.close();
    }
  } finally {await c.close();if(wk) await wk.close();}
}
main().catch(e=>{console.error(e);process.exit(1)});
