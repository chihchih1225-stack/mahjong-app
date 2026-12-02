/* Room-scoped practice entry. This script never modifies recorded games. */
(function(){
  'use strict';
  const card=document.getElementById('roomPracticeCard');
  const button=document.getElementById('roomPracticeOpen');
  const status=document.getElementById('roomPracticeStatus');
  if(!card||!button||!status)return;
  if (/\.vercel\.app$/i.test(location.hostname)) {
    button.textContent='進入驗收練習桌';
    status.textContent='驗收只開放「場主的主場！」，不計入正式戰績。';
  }
  const key='mahjong-practice-room-context-v1';
  let busy=false;
  const tell=(message)=>{status.textContent=message;};
  async function checkedJSON(path, options={}){
    const res=await fetch(path,{...options,cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(7000)});
    if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error('practice_unavailable');
    return res.json();
  }
  button.addEventListener('click', async()=>{
    if(busy)return;
    const roomId=currentRoomId, account=pbAuth, room=appData?.rooms?.find(r=>r.id===roomId&&r.pocketbase);
    if(!room||!account?.record?.id||typeof account.token!=='string'||!account.token||!(/^[A-Za-z0-9_]{1,64}$/).test(roomId)){
      tell('請先登入並進入你已加入的房間。');return;
    }
    const stillHere=()=>pbAuth?.record?.id===account.record.id&&pbAuth?.token===account.token
      && currentRoomId===roomId&&currentVisibleSectionId()==='roomDashboard';
    if(getActiveGame()){
      tell('這台裝置有一場正式牌局尚未結束。請先回去完成計分，練習桌不會清除進度。');return;
    }
    busy=true;button.disabled=true;tell('正在確認練習桌連線…');
    let stored=false;
    try{
      const health=await checkedJSON('/practice-health');
      if(health?.ok!==true||health?.service!=='mahjong-practice-room-v1'||health?.persistent!==true)throw Error('practice_unavailable');
      if(!stillHere())return;
      const membership=await getCurrentRoomPlayerAccess(roomId);
      if(!stillHere())return;
      if(membership?.room!==roomId||membership?.user!==account.record.id){
        tell('只有這個房間的會員可以加入練習桌。');return;
      }
      const access=await checkedJSON('/practice-api/rooms/'+roomId+'/access',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({roomId,memberToken:account.token})
      });
      if(access?.allowed!==true||access?.roomId!==roomId)throw Error('practice_unavailable');
      if(!stillHere())return;
      if(getActiveGame()){tell('正式牌局仍在計分，請先回去完成本局。');return;}
      sessionStorage.setItem(key,JSON.stringify({roomId,memberToken:account.token,roomName:String(room.name||'').slice(0,64)}));
      stored=true;
      location.assign('/practice');
    }catch{
      if(stored)sessionStorage.removeItem(key);
      if(stillHere())tell('練習服務暫時無法開啟，正式計分和戰績可照常使用。');
    }finally{
      busy=false;button.disabled=false;
      if(status.textContent==='正在確認練習桌連線…')tell('');
    }
  });
})();
