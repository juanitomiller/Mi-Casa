'use strict';
const RESOURCE='389a1943-9c3d-4957-982a-58e3fb0c1bdb';
const ENDPOINT=`https://datos.gob.cl/api/3/action/datastore_search?resource_id=${RESOURCE}&limit=2000&sort=_id%20desc`;
const TTL=6*60*60*1000;
let cached=null,pending=null;
function parseElectricity(payload){
 const records=payload?.result?.records;if(!payload?.success||!Array.isArray(records)||records.length<2)throw Error('Respuesta inválida');
 const parsed=records.map(r=>({year:Number(r.anio),month:Number(r.mes),value:Number(String(r.generacion_mwh).replace(',','.'))}));
 if(parsed.some(r=>!Number.isInteger(r.year)||r.year<2000||!Number.isInteger(r.month)||r.month<1||r.month>12||!Number.isFinite(r.value)))throw Error('Datos inválidos');
 const latest=parsed.reduce((a,r)=>Math.max(a,r.year*100+r.month),0), rows=parsed.filter(r=>r.year*100+r.month===latest);
 if(rows.length===parsed.length)throw Error('Período incompleto');
 const total=rows.reduce((sum,r)=>sum+r.value,0);
 return {periodo:`${Math.floor(latest/100)}-${String(latest%100).padStart(2,'0')}`,mwh:Math.round(total),fuente:'Comisión Nacional de Energía',enlace:'https://datos.gob.cl/dataset/generacion-bruta',nota:'Generación bruta nacional del Sistema Eléctrico Nacional; no es consumo residencial ni tarifa.',actualizacion_fuente:records[0].fecha_act||null};
}
async function getOfficialData(){
 const now=Date.now();if(cached&&now-cached.time<TTL)return {...cached.data,estado:'actualizado'};
 if(pending)return pending;
 pending=(async()=>{try{const response=await fetch(ENDPOINT,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});if(!response.ok)throw Error('Fuente no disponible');const electricity=parseElectricity(await response.json());const data={electricidad:electricity,agua:{valor:16.6,unidad:'m³ por cliente al mes',periodo:'2025',fuente:'Superintendencia de Servicios Sanitarios',enlace:'https://www.siss.gob.cl/589/w3-article-23734.html',nota:'Promedio residencial publicado por la SISS para 2025; referencia editorial, no actualización automática ni tarifa.'},consultado_en:new Date().toISOString()};cached={time:Date.now(),data};return {...data,estado:'actualizado'};}catch(e){if(cached)return {...cached.data,estado:'ultima_consulta',error:'No se pudo actualizar la fuente eléctrica.'};return {electricidad:null,agua:{valor:16.6,unidad:'m³ por cliente al mes',periodo:'2025',fuente:'Superintendencia de Servicios Sanitarios',enlace:'https://www.siss.gob.cl/589/w3-article-23734.html',nota:'Promedio residencial publicado por la SISS para 2025; referencia editorial, no actualización automática ni tarifa.'},consultado_en:null,estado:'parcial',error:'No se pudo consultar la fuente eléctrica.'}}finally{pending=null}})();return pending;
}
module.exports={getOfficialData,parseElectricity};
