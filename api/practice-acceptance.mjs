const ID=/^[A-Za-z0-9_]{1,64}$/;
const HOST=/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.vercel\.app$/;
const ACTIONS=new Set([
 'access','join','ready','match/ready','snapshot','action','sync','leave','heartbeat',
 'abort/propose','abort/vote','abort/reset','settlement/propose','settlement/vote',
 'settlement/apply','draw/propose','draw/vote','draw/apply',
]);
const DEST='https://practice.mahjongbattle.app';
const LIMIT=8192;
const expectedType=/^application\/json(?:\s*;|$)/i;
const noStore={'cache-control':'no-store','content-type':'application/json; charset=utf-8'};
const deny=(status,error)=>Response.json({error},{status,headers:noStore});

async function readJson(request) {
 const reader=request.body?.getReader();
 if(!reader)throw new SyntaxError();
 const chunks=[];
 let length=0;
 try {
  for (;;) {
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.byteLength;
   if(length>LIMIT){void reader.cancel().catch(()=>{});throw new RangeError();}
   chunks.push(value);
  }
 } finally {reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks,length).toString('utf8'));
}

export function makePracticeAcceptance({env=process.env,fetchImpl=fetch}={}) {
 return async request=>{
  const hosts=new Set([env.VERCEL_URL,env.PRACTICE_ACCEPTANCE_BRANCH_HOST].filter(host=>typeof host==='string'&&HOST.test(host)));
  const allowedRoom=env.PRACTICE_ACCEPTANCE_ROOM_ID??'';
  if(env.VERCEL_ENV!=='preview'||hosts.size===0||!ID.test(allowedRoom))
   return deny(404,'acceptance_unavailable');
  const url=new URL(request.url);
  if(request.method!=='POST')return deny(405,'post_required');
  if(url.protocol!=='https:'||url.port||!hosts.has(url.hostname)||request.headers.get('origin')!==url.origin)
   return deny(403,'origin_rejected');
  const path=/^\/practice-api\/rooms\/([A-Za-z0-9_]{1,64})\/(.+)$/.exec(url.pathname);
  const room=path?.[1]??url.searchParams.get('room');
  const action=path?.[2]??url.searchParams.get('action');
  if(room!==allowedRoom)return deny(403,'not_acceptance_room');
  if(!ACTIONS.has(action))return deny(404,'not_found');
  if(!expectedType.test(request.headers.get('content-type')??''))return deny(415,'json_required');
  let body;
  try{body=await readJson(request);}catch(e){return deny(e instanceof RangeError?413:400,'invalid_request_body');}
  if(!body||Array.isArray(body)||typeof body!=='object'||body.roomId!==room)
   return deny(403,'wrong_room');
  if(typeof body.memberToken!=='string'||!body.memberToken||body.memberToken.length>4096)
   return deny(403,'member_token_required');
  try {
   // Browser origin checked above. RC2 independently authenticates the PB token
   // and room membership on this server-to-server request. Do not forward cookies.
   const response=await fetchImpl(DEST+'/practice-api/rooms/'+room+'/'+action,{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000),
   });
   if(!expectedType.test(response.headers.get('content-type')??''))
    return deny(502,'practice_unavailable');
   return new Response(response.body,{status:response.status,headers:noStore});
  } catch {return deny(502,'practice_unavailable');}
 };
}
export default {fetch:makePracticeAcceptance()};
