// Formal room-scoped relay. No game records or PocketBase admin access.
const SITE='https://mahjongbattle.app';
const UPSTREAM='https://practice.mahjongbattle.app';
const ROOM='i2bsu1nrsyxbmmn';
const ACTIONS=new Set([
 'access','join','ready','match/ready','snapshot','action','sync','bots','leave','heartbeat',
 'abort/propose','abort/vote','abort/reset','settlement/propose','settlement/vote',
 'settlement/apply','draw/propose','draw/vote','draw/apply',
]);
const JSON_TYPE=/^application\/json(?:\s*;|$)/i;
const NO_STORE={'cache-control':'no-store','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'};
const failure=(status,error)=>Response.json({error},{status,headers:NO_STORE});

async function boundedBody(request){
 const reader=request.body?.getReader();
 if(!reader)throw new SyntaxError();
 const chunks=[];
 let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>8192){void reader.cancel().catch(()=>{});throw new RangeError();}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
}

export function createPracticePilot({env=process.env,fetchImpl=fetch}={}){
 return async request=>{
  const url=new URL(request.url);
  const base='/practice-api/rooms/'+ROOM+'/';
  const direct=url.pathname.startsWith(base)?url.pathname.slice(base.length):null;
  const action=url.pathname==='/practice-health'?'health':direct??(url.pathname==='/api/practice-pilot'?url.searchParams.get('action'):null);
  if(action==='health'){
   if(request.method!=='GET')return failure(405,'get_required');
   const previewHost=env.VERCEL_ENV==='preview'&&url.protocol==='https:'&&url.hostname===env.VERCEL_URL&&!url.port;
   if(url.origin!==SITE&&!previewHost)return failure(404,'not_found');
   try{
    const res=await fetchImpl(UPSTREAM+'/practice-health',{redirect:'error',signal:AbortSignal.timeout(6000)});
    if(!res.ok)return failure(502,'practice_unavailable');
    const health=await res.json();
    if(health?.ok!==true||health.service!=='mahjong-practice-room-v1'||health.persistent!==true)
     return failure(502,'practice_unavailable');
    return Response.json(health,{headers:NO_STORE});
   }catch{return failure(502,'practice_unavailable');}
  }
  if(!ACTIONS.has(action))return failure(404,'not_found');
  if(request.method!=='POST')return failure(405,'post_required');
  if(env.VERCEL_ENV!=='production'||url.origin!==SITE||request.headers.get('origin')!==SITE)
   return failure(403,'origin_rejected');
  if(!JSON_TYPE.test(request.headers.get('content-type')??''))return failure(415,'json_required');
  let body;
  try{body=await boundedBody(request);}catch(e){return failure(e instanceof RangeError?413:400,'invalid_request_body');}
  if(!body||Array.isArray(body)||typeof body!=='object'||body.roomId!==ROOM)return failure(403,'wrong_room');
  if(typeof body.memberToken!=='string'||!body.memberToken||body.memberToken.length>4096)
   return failure(403,'member_token_required');
  try{
   const result=await fetchImpl(UPSTREAM+base+action,{
    method:'POST',headers:{'content-type':'application/json',origin:SITE},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(12000),
   });
   if(!JSON_TYPE.test(result.headers.get('content-type')??''))return failure(502,'practice_unavailable');
   return new Response(result.body,{status:result.status,headers:NO_STORE});
  }catch(e){return failure(e?.name==='TimeoutError'?504:502,'practice_upstream_unavailable');}
 };
}

export default {fetch:()=>failure(410,'practice_retired')};
