'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const BASE=process.env.SUPABASE_URL?.replace(/\/$/,'');
const KEY=process.env.SUPABASE_PUBLISHABLE_KEY;
const production=process.env.NODE_ENV==='production';
const port=Number(process.env.PORT)||3000;
const {getOfficialData}=require('./public-data');
const {getNews}=require('./news');
const pub=path.join(__dirname,'public');
const throttle=new Map();
function send(res,status,obj,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(obj))}
function cookie(name,value,maxAge){return `${name}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${production?'; Secure':''}`}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x.length===2).map(([a,b])=>[a,decodeURIComponent(b)]))}
function setSession(res,t){res.setHeader('Set-Cookie',[cookie('mc_access',t.access_token,Math.min(Number(t.expires_in)||3600,3600)),cookie('mc_refresh',t.refresh_token,604800)])}
function clearSession(res){res.setHeader('Set-Cookie',[cookie('mc_access','',0),cookie('mc_refresh','',0)])}
async function request(url,options={}){const res=await fetch(BASE+url,{...options,headers:{apikey:KEY,'Content-Type':'application/json',...options.headers}});let data;try{data=await res.json()}catch{data=null}return {ok:res.ok,status:res.status,data}}
async function body(req){let data='';for await(const chunk of req){data+=chunk;if(data.length>16384)throw Error('Solicitud demasiado grande')}return JSON.parse(data||'{}')}
function sameOrigin(req){if(!req.headers.origin)return false;try{return new URL(req.headers.origin).host===req.headers.host && (!production || new URL(req.headers.origin).protocol==='https:')}catch{return false}}
async function session(req,res){const c=cookies(req);let token=c.mc_access;let u=token?await request('/auth/v1/user',{headers:{Authorization:'Bearer '+token}}):null;if((!u||!u.ok)&&c.mc_refresh){const ref=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:c.mc_refresh})});if(ref.ok&&ref.data?.access_token){setSession(res,ref.data);token=ref.data.access_token;u=await request('/auth/v1/user',{headers:{Authorization:'Bearer '+token}})}}return u?.ok&&u.data?.id?{user:u.data,token}:null}
function limited(req){const now=Date.now(),ip=req.socket.remoteAddress;const v=throttle.get(ip)||[];const recent=v.filter(t=>now-t<600000);recent.push(now);throttle.set(ip,recent);if(throttle.size>5000)for(const [k,a] of throttle)if(a.every(t=>now-t>=600000))throttle.delete(k);return recent.length>20}
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost'), route=url.pathname;
 if(route==='/api/noticias'&&req.method==='GET')return send(res,200,await getNews());
 if(route==='/api/indicadores-publicos'&&req.method==='GET')return send(res,200,await getOfficialData());
 if(route.startsWith('/api/')){
  if(!BASE||!KEY)return send(res,503,{error:'El servicio aún no está configurado.'});
  if(!['GET','HEAD'].includes(req.method)&&!sameOrigin(req))return send(res,403,{error:'Solicitud no autorizada.'});
  if(route.startsWith('/api/auth/')&&req.method==='POST'&&limited(req))return send(res,429,{error:'Demasiados intentos. Vuelve a intentar más tarde.'});
  if(route==='/api/auth/registro'&&req.method==='POST'){
    const {email,password}=await body(req);if(typeof email!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof password!=='string'||password.length<10||password.length>128)return send(res,400,{error:'Ingresa un correo válido y una contraseña de al menos 10 caracteres.'});
    const verifier=crypto.randomBytes(48).toString('base64url');const challenge=crypto.createHash('sha256').update(verifier).digest('base64url');const r=await request('/auth/v1/signup',{method:'POST',body:JSON.stringify({email:email.toLowerCase().trim(),password,code_challenge:challenge,code_challenge_method:'s256'})});if(!r.ok)return send(res,400,{error:'No se pudo registrar la cuenta. Revisa los datos o inténtalo más tarde.'});if(r.data?.access_token)setSession(res,r.data);else res.setHeader('Set-Cookie',cookie('mc_verify',verifier,86400));return send(res,200,{message:'Revisa tu correo y abre el enlace en este mismo navegador. Si usas otro dispositivo, inicia sesión con tu contraseña.',authenticated:!!r.data?.access_token});
  }
  if(route==='/api/auth/ingreso'&&req.method==='POST'){
    const {email,password}=await body(req);if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>128)return send(res,400,{error:'Datos no válidos.'});
    const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:email.toLowerCase().trim(),password})});if(!r.ok||!r.data?.access_token)return send(res,401,{error:'No se pudo iniciar sesión. Revisa tus datos y la confirmación de tu correo.'});setSession(res,r.data);return send(res,200,{message:'Sesión iniciada.'});
  }
  if(route==='/api/auth/salir'&&req.method==='POST'){const c=cookies(req);if(c.mc_access)await request('/auth/v1/logout',{method:'POST',headers:{Authorization:'Bearer '+c.mc_access}});clearSession(res);return send(res,200,{message:'Sesión cerrada.'})}
  const s=await session(req,res);if(!s)return send(res,401,{error:'Inicia sesión para continuar.'});
  if(route==='/api/yo'&&req.method==='GET')return send(res,200,{email:s.user.email});
  const headers={Authorization:'Bearer '+s.token};
  if(route==='/api/consumos'&&req.method==='GET'){const r=await request('/rest/v1/consumos?select=id,periodo,servicio,consumo,monto&order=periodo.desc&limit=100',{headers});return send(res,r.ok?200:502,r.ok?r.data:{error:'No fue posible cargar los consumos.'})}
  if(route==='/api/consumos'&&req.method==='POST'){
   const v=await body(req);const valid=typeof v.periodo==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v.periodo)&&['agua','electricidad'].includes(v.servicio)&&typeof v.consumo==='number'&&Number.isFinite(v.consumo)&&v.consumo>=0&&v.consumo<=9999999&&typeof v.monto==='number'&&Number.isInteger(v.monto)&&v.monto>=0&&v.monto<=999999999;
   if(!valid)return send(res,400,{error:'Revisa el periodo, servicio, consumo y monto.'});
   const r=await request('/rest/v1/consumos?on_conflict=user_id,periodo,servicio',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({user_id:s.user.id,periodo:v.periodo+'-01',servicio:v.servicio,consumo:v.consumo,monto:v.monto})});return send(res,r.ok?200:502,r.ok?r.data:{error:'No fue posible guardar el consumo. Verifica la configuración de la base de datos.'});
  }
  const match=route.match(/^\/api\/consumos\/(\d+)$/);if(match&&req.method==='DELETE'){const r=await request('/rest/v1/consumos?id=eq.'+match[1],{method:'DELETE',headers:{...headers,Prefer:'return=representation'}});return send(res,r.ok?200:502,r.ok?{deleted:r.data?.length||0}:{error:'No se pudo eliminar el registro.'})}
  return send(res,404,{error:'No encontrado.'});
 }
 if(req.method==='GET'&&route==='/'&&(url.searchParams.has('code')||url.searchParams.has('error_code'))){
  const verifier=cookies(req).mc_verify,code=url.searchParams.get('code');let success=false;
  if(BASE&&KEY&&verifier&&code&&code.length<1000){const r=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:JSON.stringify({auth_code:code,code_verifier:verifier})});if(r.ok&&r.data?.access_token&&r.data?.refresh_token){setSession(res,r.data);const current=res.getHeader('Set-Cookie');res.setHeader('Set-Cookie',[...(Array.isArray(current)?current:[current]),cookie('mc_verify','',0)]);success=true;}}
  if(!success)res.setHeader('Set-Cookie',cookie('mc_verify','',0));
  res.writeHead(303,{'Location':success?'/?confirmacion=ok#micuenta':'/?confirmacion=error#micuenta','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end();
 }
 if(req.method!=='GET')return send(res,405,{error:'Método no permitido.'});
 const portfolioFiles={'/portafolio/archivos/resumen-ejecutivo-micasa.pptx':'portafolio-archivos/resumen-ejecutivo-micasa.pptx','/portafolio/archivos/resumen-abstract-pep801.pdf':'portafolio-archivos/resumen-abstract-pep801.pdf','/portafolio/archivos/resumen-abstract-pep801.docx':'portafolio-archivos/resumen-abstract-pep801.docx','/portafolio/archivos/anexos-evidencias-pep801.pdf':'portafolio-archivos/anexos-evidencias-pep801.pdf','/portafolio/archivos/anexos-evidencias-pep801.docx':'portafolio-archivos/anexos-evidencias-pep801.docx','/portafolio/archivos/entregable-ii-actualizado.pdf':'portafolio-archivos/entregable-ii-actualizado.pdf','/portafolio/archivos/entregable-ii-actualizado.docx':'portafolio-archivos/entregable-ii-actualizado.docx','/portafolio/archivos/parte-i-avance-semana-4.pdf':'portafolio-archivos/parte-i-avance-semana-4.pdf','/portafolio/archivos/parte-ii-avance-semana-7.pdf':'portafolio-archivos/parte-ii-avance-semana-7.pdf','/portafolio/archivos/plantilla-resumen-abstract.docx':'portafolio-archivos/plantilla-resumen-abstract.docx','/portafolio/archivos/captura-micasa.png':'portafolio-archivos/captura-micasa.png'};
 const filename=portfolioFiles[route]|| (route==='/'?'index.html':(route==='/portafolio'||route==='/portafolio/')?'portafolio.html':route==='/app.js'?'app.js':route==='/i18n.js'?'i18n.js':route==='/i18n-en.json'?'i18n-en.json':route==='/logo-micasa.png'?'logo-micasa.png':route==='/docente-marcelo.jpg'?'docente-marcelo.jpg':route==='/logo-aiep.svg'?'logo-aiep.svg':route==='/micasa-icon.svg'?'micasa-icon.svg':route==='/micasa-icon-dark.svg'?'micasa-icon-dark.svg':route==='/micasa-icon-white.svg'?'micasa-icon-white.svg':route==='/portafolio-visual.jpg'?'portafolio-visual.jpg':route==='/equipo-ricardo.jpg'?'equipo-ricardo.jpg':route==='/equipo-juan.jpg'?'equipo-juan.jpg':route==='/equipo-juan-pablo.jpg'?'equipo-juan-pablo.jpg':route==='/actualidad-cuenca.jpg'?'actualidad-cuenca.jpg':route==='/noticia-agua.jpg'?'noticia-agua.jpg':route==='/noticia-electricidad.jpg'?'noticia-electricidad.jpg':null);if(!filename)return send(res,404,{error:'No encontrado.'});
 const data=fs.readFileSync(path.join(pub,filename));res.writeHead(200,{'Content-Type':filename.endsWith('.js')?'text/javascript; charset=utf-8':filename.endsWith('.json')?'application/json; charset=utf-8':filename.endsWith('.jpg')?'image/jpeg':filename.endsWith('.png')?'image/png':filename.endsWith('.svg')?'image/svg+xml':filename.endsWith('.pdf')?'application/pdf':filename.endsWith('.pptx')?'application/vnd.openxmlformats-officedocument.presentationml.presentation':filename.endsWith('.docx')?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':filename.endsWith('.pdf')?'SAMEORIGIN':'DENY'});res.end(data);
 }catch(err){console.error('Error de solicitud:',err.message);send(res,500,{error:'Ocurrió un problema. Inténtalo nuevamente.'})}});
if(require.main===module)server.listen(port,'0.0.0.0',()=>console.log(`MiCasa iniciado en el puerto ${port}`));
module.exports=server;
