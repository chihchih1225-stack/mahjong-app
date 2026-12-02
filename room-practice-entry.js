/* Preview-only helper. It never opens a game or changes any room. */
(function(){
  'use strict';
  if(!/\.vercel\.app$/i.test(location.hostname))return;
  const button=document.getElementById('roomPracticeOpen');
  const status=document.getElementById('roomPracticeStatus');
  if(!button||!status)return;
  const copy=document.createElement('button');
  copy.type='button';copy.textContent='複製驗收房資料';copy.hidden=true;
  status.after(copy);
  let selected=null;
  const stillHere=(s)=>currentRoomId===s.roomId&&pbAuth?.record?.id===s.uid&&pbAuth?.token===s.token
    &&currentVisibleSectionId()==='roomDashboard';
  button.textContent='顯示驗收房代碼';
  button.addEventListener('click',async()=>{
    if(button.disabled)return;
    selected=null;copy.hidden=true;
    const roomId=currentRoomId,account=pbAuth;
    const room=appData?.rooms?.find(r=>r.id===roomId&&r.pocketbase);
    if(!room||!account?.token||!account?.record?.id||!/^[A-Za-z0-9_]{1,64}$/.test(roomId)){
      status.textContent='請先登入並進入你已加入的房間。';return;
    }
    const s={roomId,uid:account.record.id,token:account.token};
    button.disabled=true;
    status.textContent='正在確認房間會員…';
    try{
      const record=await getCurrentRoomPlayerAccess(roomId);
      if(!stillHere(s)){status.textContent='房間已切換，請再按一次。';return;}
      if(record?.room!==roomId||record?.user!==s.uid){status.textContent='只有這個房間的會員可以查看驗收房資料。';return;}
      const roomName=String(room.name||'').replace(/[\r\n]/g,' ').slice(0,64);
      selected={...s,text:roomName+'｜驗收房代碼 '+roomId};
      status.textContent=selected.text;
      copy.hidden=false;
    }catch{status.textContent='無法確認房間會員，請重新進入房間後再試。';}
    finally{button.disabled=false;}
  });
  copy.addEventListener('click',async()=>{
    if(!selected||!stillHere(selected)){copy.hidden=true;status.textContent='房間已切換，請再按一次。';return;}
    const shown=selected.text;
    try{await navigator.clipboard.writeText(shown);status.textContent='已複製 '+shown;}
    catch{status.textContent=shown;}
  });
})();
