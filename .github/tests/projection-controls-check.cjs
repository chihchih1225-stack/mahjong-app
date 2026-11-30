// Requires Playwright and Chromium. Adds WebKit/iPhone coverage when WebKit is installed.
// Fully offline fixture. Neither a test room nor a hand is sent to PocketBase.
const { chromium, webkit, devices } = require('playwright');
const { readFileSync, existsSync } = require('node:fs');
const assert = require('node:assert/strict');
if(process.env.CI)assert(existsSync(webkit.executablePath()),'CI must run the iPhone WebKit cases');
const html = readFileSync(process.argv[2] || 'index.html','utf8');
const url = 'http://mahjong.test/';

async function setProjection(page,viewport,enter){
  const auto=viewport.width>viewport.height&&await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)
  if(auto){
    await page.setViewportSize(enter?viewport:{width:viewport.height,height:viewport.width})
    await page.waitForFunction(wide=>document.querySelector('#game').classList.contains('phone-projection')===wide,enter)
  }else await page.evaluate(wide=>{
    if(document.querySelector('#game').classList.contains('projection-mode')!==wide)toggleProjectionMode()
  },enter)
}

async function check(browser,viewport,iphone) {
  const context = await browser.newContext({...(iphone ? devices['iPhone 13'] : {}),viewport,serviceWorkers:'block'});
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().isNavigationRequest() && r.request().url()===url
      ?r.fulfill({contentType:'text/html',body:html}):r.abort());
    await page.goto(url);
    await page.evaluate(()=>{
      P=['阿浩','學姐','飛帆','麻俠'];seats=['麻俠','學姐','飛帆','阿浩'];recorderPlayer='學姐';dealer='飛帆';
      dealerSeatIndex=2;repeats=1;selectedStake='100/20';currentRule=stakeRules[selectedStake];
      balances={阿浩:80,學姐:-360,飛帆:620,麻俠:-340};
      hands=[{result:'自摸',winner:'飛帆',dealer:'飛帆',repeats:0,tai:7,round:'東2',patterns:[],changes:{阿浩:-240,學姐:-240,飛帆:720,麻俠:-240}}];
      liveViewerMode=false;show('game');renderGame();document.documentElement.requestFullscreen=undefined;
    });
    await setProjection(page,viewport,true);
    const click=(selector)=>page.locator(selector)[iphone?'tap':'click']();
    const preview=page.locator('#projectionCalcPreview');
    const tai=page.locator('#projectionTaiValue');
    const readTai=async(n)=>{
      assert.equal(await tai.textContent(),n+' 台');
      assert.equal(await page.locator('#taiNum').textContent(),n+' 台');
      assert.equal(await preview.locator('.v32-preview-head').textContent(),'本場 '+n+' 台');
      assert.equal(await preview.evaluate(e=>e.innerHTML),await page.locator('#calculationPreview').evaluate(e=>e.innerHTML));
    };
    const readAmounts=async()=>{
      const info=await preview.evaluate(el=>{
        const box=el.getBoundingClientRect();
        const rows=[...el.querySelectorAll('.payment-preview-row')].map(r=>{
          const player=r.querySelector('.payment-preview-player'), amount=r.querySelector('.payment-preview-amount');
          const a=amount.getBoundingClientRect(), name=player.getBoundingClientRect();
          return {player:player.querySelector('b').textContent, amount:amount.textContent, inside:a.bottom<=box.bottom+1 && a.right<=box.right+1 && a.x>=name.right-1};
        });
        return {rows,scroll:el.scrollHeight-el.clientHeight};
      });
      assert.equal(info.rows.length,4,JSON.stringify(info));
      assert.ok(info.rows.every(row=>row.inside),JSON.stringify(info));
      assert.ok(info.scroll<=1,JSON.stringify(info));
      return Object.fromEntries(info.rows.map(row=>[row.player,row.amount]));
    };
    await click('#projectionScorePanel [data-proj-result="自摸"]');
    await click('#playerStats .pos-bottom'); // 非莊家自摸，飛帆連1。
    await readTai(0);
    assert.match((await readAmounts())['飛帆'],/^-160/);
    for(const [delta,n] of [[1,1],[3,4],[-1,3],[2,5]]){
      await click('#projectionTaiRow button[onclick="addTai('+delta+')"]');
      await readTai(n);
      assert.match((await readAmounts())['飛帆'],new RegExp('^-'+(160+20*n)));
    }
    await click('#projectionTaiValue');
    await readTai(0);
    assert.equal(await page.evaluate(()=>handTaiExplicitlySelected),true);

    await click('#playerStats .pos-right'); // 莊家自摸，仍由記錄者手動輸入台數。
    await click('#projectionTaiRow button[onclick="addTai(3)"]');
    await readTai(3);
    const dealerWinner=await readAmounts();
    assert.match(dealerWinner['飛帆'],/^\+480（24）$/);
    assert.match(dealerWinner['阿浩'],/^-160（8）$/);
    assert.equal(await page.evaluate(()=>calculateHandPayments()['阿浩']),-160);

    const phone=await page.evaluate(()=>isProjectionPhoneRecorder());
    const placement=await page.evaluate(()=>{
      const last=document.querySelector('#projectionLatestHand');
      const save=document.querySelector('.projection-save-hand'), panel=document.querySelector('#projectionScorePanel');
      return {
        latest:last.textContent, saveInside:save.getBoundingClientRect().bottom<=panel.getBoundingClientRect().bottom+1};
    });
    assert.ok(placement.saveInside,JSON.stringify(placement));
    assert.equal(await page.locator('#v181LiveLatestPoint').isVisible(),false);
    assert.equal(await page.locator('#gameTimeBar').isVisible(),true);
    assert.equal(await page.locator('#liveTickerWrap').isVisible(),true);
    const [clock,ticker]=await Promise.all([page.locator('#gameTimeBar').boundingBox(),page.locator('#liveTickerWrap').boundingBox()]);
    assert.ok(clock.x+clock.width<=ticker.x||clock.y+clock.height<=ticker.y,JSON.stringify({clock,ticker}));
    if(phone)assert.match(await page.locator('#projectionPhoneLatest').textContent(),/上一把.*飛帆・自摸・7 台/);
    assert.match(placement.latest,/最新一筆：飛帆 自摸 7台.*（12）/);

    await click('#projectionScorePanel [data-proj-result="流局"]');
    assert.equal(await page.locator('#projectionTaiRow').isVisible(),false);
    await setProjection(page,viewport,false);
    assert.equal(await page.locator('.game-cashflow-card #projectionLatestHand').count(),1);
    assert.equal(await page.locator('#projectionLatestHand').isVisible(),false);
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

async function checkUndo(browser,viewport,iphone) {
  const context=await browser.newContext({...(iphone ? devices['iPhone 13'] : {}),viewport,serviceWorkers:'block'});
  try {
    const page=await context.newPage(), errors=[], dialogs=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>{dialogs.push(d.message());return d.dismiss();});
    await page.route('**/*',r=>r.request().isNavigationRequest() && r.request().url()===url
      ?r.fulfill({contentType:'text/html',body:html}):r.abort());
    await page.goto(url);
    const click=(selector)=>page.locator(selector)[iphone?'tap':'click']();
    const undo=page.locator('#projectionUndoHand');
    const normalUndo=page.locator('.game-history-card .undo-btn');
    const inspect=()=>page.evaluate(()=>({count:hands.length,balances,ledger:seriesCashflowLedger,roundIndex,dealer,repeats}));
    await page.evaluate(()=>{
      P=['阿浩','學姐','飛帆','麻俠'];seats=['麻俠','學姐','飛帆','阿浩'];recorderPlayer='學姐';dealer='飛帆';
      dealerSeatIndex=2;roundIndex=1;repeats=0;selectedStake='100/20';currentRule=stakeRules[selectedStake];
      balances={阿浩:0,學姐:0,飛帆:0,麻俠:0};hands=[];seriesCashflowLedger=emptyCashflow(P);seriesCashflowBase=emptyCashflow(P);
      liveViewerMode=false;show('game');renderGame();document.documentElement.requestFullscreen=undefined;
    });
    if(viewport.height>viewport.width) assert.ok(await normalUndo.isVisible());
    await setProjection(page,viewport,false);
    assert.equal(await undo.isVisible(),false);
    await setProjection(page,viewport,true);
    assert.ok(await undo.isVisible());
    assert.ok(await undo.isDisabled());
    assert.equal(await normalUndo.isVisible(),false);

    const before=await inspect();
    await click('#projectionScorePanel [data-proj-result="自摸"]');
    await click('#playerStats .pos-bottom');
    await click('#projectionTaiRow button[onclick="addTai(2)"]');
    if(await page.evaluate(()=>isProjectionPhoneRecorder())){
      const placement=await page.evaluate(()=>{
        const seats=document.querySelector('.game-status-card'), panel=document.querySelector('#projectionScorePanel');
        const a=seats.getBoundingClientRect(),b=panel.getBoundingClientRect();
        const cash=document.querySelector('#projectionPhoneCashflowButton').getBoundingClientRect();
        const controls=[...document.querySelectorAll('#projectionScorePanel button:not(#projectionPhoneFraud button),#playerStats .player-card')]
          .map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {text:e.textContent.trim().slice(0,16),height:e.offsetHeight,width:e.offsetWidth,reachable:e.contains(hit),inside:r.bottom<=innerHeight+1&&r.right<=innerWidth+1};});
        const trigger=document.getElementById('projectionPhoneCashflowButton');
        const hitArea=[-21,0,21].every(d=>document.elementFromPoint(cash.x+cash.width/2,cash.y+cash.height/2+d)===trigger);
        return {fits:a.right<=b.left&&b.width>a.width,headerCash:cash.bottom<=a.top&&cash.right<=innerWidth&&cash.height<=32&&hitArea,scroll:panel.scrollHeight-panel.clientHeight,controls};
      });
      assert.ok(placement.fits&&placement.headerCash&&placement.scroll<=1,JSON.stringify(placement));
      assert.ok(placement.controls.every(c=>c.height>=44&&c.width>=44&&c.reachable&&c.inside),JSON.stringify(placement));
      await click('.projection-pattern-row button');
      await click('#projectionPhoneDetails [data-pattern="碰碰胡"]');
      assert.match(await page.locator('#projectionPatternSummary').textContent(),/碰碰胡/);
      await click('#projectionPhoneDetails [data-pattern="碰碰胡"]');
      await click('.projection-phone-dialog-bar button');
      assert.equal(await page.locator('#projectionPhoneDetails').isVisible(),false);
    }
    await click('.projection-save-hand');
    const first=await inspect();
    assert.equal(first.count,1);
    assert.notDeepEqual(first.balances,before.balances);
    assert.notDeepEqual(first.ledger,before.ledger);
    const firstLatest=await page.locator('#projectionLatestHand').textContent();
    assert.match(firstLatest,/學姐 自摸 2台/);
    assert.ok(await undo.isEnabled());
    if(await page.evaluate(()=>isProjectionPhoneRecorder())){
      assert.match(await page.locator('#projectionPhoneLatest').textContent(),/學姐・自摸・2 台/);
      const matrixText=await page.locator('#cashflowMatrix').textContent();
      await click('#projectionPhoneCashflowButton');
      const details=page.locator('#projectionPhoneDetails');
      assert.ok(await details.isVisible());
      assert.equal(await details.locator('#projectionPhoneDetailsContent').textContent(),matrixText);
      const legibility=await details.evaluate(dialog=>{
        const scroll=dialog.querySelector('.cashflow-scroll'), table=scroll.querySelector('table');
        const close=dialog.querySelector('.projection-phone-dialog-bar button').getBoundingClientRect();
        const font=selector=>Math.min(...Array.from(table.querySelectorAll(selector),cell=>parseFloat(getComputedStyle(cell).fontSize)));
        return {names:font('th'),amounts:font('td:not(.cashflow-total)'),totals:font('td.cashflow-total'),overflow:scroll.scrollWidth-scroll.clientWidth,
          topGap:table.getBoundingClientRect().top-close.bottom,tableTop:table.getBoundingClientRect().top,closeBottom:close.bottom};
      });
      assert.ok(legibility.names>=17&&legibility.amounts>=18&&legibility.totals>=19,JSON.stringify(legibility));
      assert.ok(legibility.overflow<=1&&legibility.topGap>=-1&&legibility.topGap<=24,JSON.stringify(legibility));
      await page.goBack();
      assert.equal(await details.isVisible(),false);
      assert.ok(await page.locator('#game').evaluate(e=>e.classList.contains('projection-mode')));
      assert.deepEqual(await inspect(),first);
      if(viewport.width<=568){
        await page.evaluate(()=>{
          const order=['超級長的玩家暱稱甲','很長的玩家暱稱乙','丙丙丙丙丙','測試玩家丁'];
          const rows=order.map((from,i)=>({from,against:[0,1234567,-7654321,2345678],others:10000+i,total:-9876543,unexplained:5432109}));
          document.getElementById('cashflowMatrix').innerHTML=cashflowTableHtml(order,rows);
        });
        await click('#projectionPhoneCashflowButton');
        const overflow=await details.locator('.cashflow-scroll').evaluate(scroll=>{
          const amount=scroll.querySelector('td.cashflow-total');
          scroll.scrollLeft=scroll.scrollWidth;
          const cell=amount.getBoundingClientRect(), range=document.createRange();
          range.selectNodeContents(amount);
          const text=range.getBoundingClientRect();
          return {canScroll:scroll.scrollLeft>0,atEnd:cell.right<=scroll.getBoundingClientRect().right+1,
            fits:text.left>=cell.left&&text.right<=cell.right,wrap:getComputedStyle(amount).whiteSpace,amount:amount.textContent};
        });
        assert.ok(overflow.canScroll&&overflow.atEnd&&overflow.fits&&overflow.wrap==='nowrap'&&overflow.amount==='-$9,876,543',JSON.stringify(overflow));
        await click('.projection-phone-dialog-bar button');
      }
    }

    await click('#projectionScorePanel [data-proj-result="流局"]');
    await click('.projection-save-hand');
    assert.equal((await inspect()).count,2);
    await click('#projectionUndoHand');
    assert.deepEqual(await inspect(),first);
    assert.equal(await page.locator('#projectionLatestHand').textContent(),firstLatest);
    await click('#projectionUndoHand');
    assert.deepEqual(await inspect(),before);
    assert.match(await page.locator('#history').textContent(),/還沒有紀錄/);
    assert.ok(await undo.isDisabled());
    assert.ok(await page.locator('#game').evaluate(e=>e.classList.contains('projection-mode')));

    // Undo restores the original hand to the scoring form. Re-record it, then
    // verify the normal recorder control still works after leaving projection.
    await click('.projection-save-hand');
    assert.deepEqual(await inspect(),first);
    if(await page.evaluate(()=>isProjectionPhoneRecorder())){
      await click('#projectionScorePanel [data-proj-result="詐胡"]');
      assert.ok(await page.locator('#projectionPhoneFraud button').isDisabled());
      await click('#playerStats .pos-bottom');
      await click('#projectionPhoneFraud button');
      await click('#projectionPhoneDetails button[onclick="addFraudTai(\'飛帆\',2)"]');
      assert.equal(await page.evaluate(()=>fraudTai['飛帆']),2);
      assert.match(await page.locator('#projectionPhoneDetails').textContent(),/2 台/);
      await click('.projection-phone-dialog-bar button');
    }
    await setProjection(page,viewport,false);
    if(viewport.height>viewport.width){
      await click('.game-history-card .undo-btn');
      assert.deepEqual(await inspect(),before);
      await page.evaluate(()=>saveHand());
    }

    await page.evaluate(()=>{
      liveViewerMode=true;v32RenderViewerDashboard();
    });
    await setProjection(page,viewport,true);
    assert.equal((await inspect()).count,1);
    assert.equal(await undo.isVisible(),false);
    assert.equal(await page.locator('#projectionPhoneCashflowButton').isVisible(),false);
    assert.ok(await undo.isDisabled());
    await page.evaluate(()=>undoHand());
    assert.deepEqual(await inspect(),first);
    assert.deepEqual(dialogs,[]);
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

(async()=>{
  const chromiumBrowser=await chromium.launch({...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  let webkitBrowser;
  try{
    for(const [width,height] of [[1920,1080],[1280,720],[874,402],[844,390],[667,375]]){
      await check(chromiumBrowser,{width,height},false);
      console.log('PASS Chromium',width,height);
    }
    for(const [width,height] of [[874,402],[667,375],[390,844],[320,568]]){
      await checkUndo(chromiumBrowser,{width,height},false);
      console.log('PASS Chromium recorder undo',width,height);
    }
    for(const [width,height] of [[874,402],[568,320]]){
      await checkUndo(chromiumBrowser,{width,height},true);
      console.log('PASS Chromium phone touch cashflow',width,height);
    }
    if(existsSync(webkit.executablePath())){
      webkitBrowser=await webkit.launch();
      for(const [width,height] of [[874,402],[844,390],[667,375]]){
        await check(webkitBrowser,{width,height},true);
        console.log('PASS WebKit touch',width,height);
      }
      for(const [width,height] of [[844,390],[667,375],[568,320],[390,844],[320,568]]){
        await checkUndo(webkitBrowser,{width,height},true);
        console.log('PASS WebKit touch recorder undo',width,height);
      }
    }
  } finally {await chromiumBrowser.close();if(webkitBrowser) await webkitBrowser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
