/* Room-scoped practice entry. This script never modifies recorded games. */
(function(){
  'use strict';
  const card=document.getElementById('roomPracticeCard');
  const button=document.getElementById('roomPracticeOpen');
  const status=document.getElementById('roomPracticeStatus');
  if(!card||!button||!status)return;
  const key='mahjong-practice-room-context-v1';
  let busy=false;
  const tell=(message)=>{status.textContent=message;};
  async function checkPracticeAccess(roomId,memberToken){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),14000);
    try{
      const res=await fetch('/practice-api/rooms/'+roomId+'/access',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,memberToken}),
        cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal
      });
      const data=res.headers.get('content-type')?.includes('application/json')?await res.json():null;
      if(res.ok&&data?.allowed===true&&data?.roomId===roomId)return;
      if(res.status===504)throw Error('practice_timeout');
      if(res.status===403&&['not_room_member','member_token_required'].includes(data?.error))throw Error('practice_membership');
      if(res.status===429)throw Error('practice_busy');
      throw Error('practice_unavailable');
    }catch(e){if(controller.signal.aborted)throw Error('practice_timeout');throw e;}
    finally{clearTimeout(timer);}
  }
  async function practiceNavigationReady(){
    const worker=navigator.serviceWorker?.controller;
    if(!worker)return true;
    if(typeof MessageChannel!=='function')return false;
    return new Promise(resolve=>{
      const channel=new MessageChannel();
      let done=false;
      const finish=value=>{if(done)return;done=true;clearTimeout(timeout);channel.port1.close();resolve(value);};
      const timeout=setTimeout(()=>finish(false),650);
      channel.port1.onmessage=event=>finish(event.data==='PRACTICE_NETWORK_READY'&&navigator.serviceWorker.controller===worker);
      try{worker.postMessage({type:'CHECK_PRACTICE_NETWORK'},[channel.port2]);}catch{finish(false);}
    });
  }
  button.addEventListener('click', async()=>{
    if(busy)return;
    const roomId=currentRoomId, account=pbAuth, room=appData?.rooms?.find(r=>r.id===roomId&&r.pocketbase);
    if(roomId!==card.dataset.practiceRoom){tell('練習桌目前僅在試玩房間開放。');return;}
    if(!room||!account?.record?.id||typeof account.token!=='string'||!account.token||!(/^[A-Za-z0-9_]{1,64}$/).test(roomId)){
      tell('請先登入並進入你已加入的房間。');return;
    }
    const stillHere=()=>pbAuth?.record?.id===account.record.id&&pbAuth?.token===account.token
      && currentRoomId===roomId&&currentVisibleSectionId()==='roomDashboard';
    if(getActiveGame()){
      tell('這台裝置有一場正式牌局尚未結束。請先回去完成計分，練習桌不會清除進度。');return;
    }
    busy=true;button.disabled=true;tell('正在開啟練習桌…');
    let stored=false;
    try{
      if(!await practiceNavigationReady()){
        if(stillHere()){
          tell('請先按「立即更新」，再進入練習桌。也可以直接用 Safari 開啟官網試玩。');
          navigator.serviceWorker?.getRegistration?.().then(reg=>reg?.update()).catch(()=>{});
        }
        return;
      }
      if(!stillHere())return;
      tell('正在確認房間會員身分…');
      await checkPracticeAccess(roomId,account.token);
      if(!stillHere())return;
      if(getActiveGame()){tell('正式牌局仍在計分，請先回去完成本局。');return;}
      sessionStorage.setItem(key,JSON.stringify({roomId,memberToken:account.token,roomName:String(room.name||'').slice(0,64)}));
      stored=true;
      try{localStorage.setItem('mahjong-practice-pilot-handoff-v1',JSON.stringify({roomId,userId:account.record.id,at:Date.now()}));}catch{}
      location.assign('/practice');
    }catch(e){
      if(stored)sessionStorage.removeItem(key);
      if(!stillHere())return;
      if(e.message==='practice_membership'){tell('練習桌沒能確認房間會員身分，請重新登入官網再試。');return;}
      if(e.message==='practice_timeout'){tell('練習桌連線逾時，可以再試一次。正式計分不受影響。');return;}
      if(e.message==='practice_busy'){tell('練習桌正在忙，稍等一下再試。');return;}
      tell('練習桌暫時無法開啟，正式計分和戰績可照常使用。');
    }finally{
      busy=false;button.disabled=false;
      if(['正在開啟練習桌…','正在確認房間會員身分…'].includes(status.textContent))tell('');
    }
  });
})();
