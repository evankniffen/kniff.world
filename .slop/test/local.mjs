import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import worker from '../worker.mjs';
export function localDB(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 function bound(query,params){
  const converted=params.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x);
  const st=sql.prepare(query);
  return {async first(){return st.get(...converted)||null},async all(){return {results:st.all(...converted)}},async run(){return {meta:{changes:Number(st.run(...converted).changes)}}},query,params:converted};
 }
 const DB={prepare(query){return{bind(...params){return bound(query,params)}}},async batch(statements){sql.exec('BEGIN');try{const out=[];for(const x of statements)out.push(await x.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
 return{DB,sql}
}
export function env(origin='https://kniff.world'){const {DB,sql}=localDB();return{DB,sql,ORIGIN:origin,SLOP_GATE:'local-test-code',SLOP_OWNER_KEY:'a'.repeat(64)}}
export function serve(port=8765){
 const e=env('http://localhost:'+port);
 const server=createServer(async(req,res)=>{
  try{const url=e.ORIGIN+req.url,init={method:req.method,headers:req.headers};
   if(!['GET','HEAD'].includes(req.method)){init.body=await new Promise((resolve,reject)=>{let a=[];req.on('data',x=>a.push(x));req.on('end',()=>resolve(Buffer.concat(a)));req.on('error',reject)})}
   const r=await worker.fetch(new Request(url,init),e);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
  }catch(err){res.writeHead(500);res.end(String(err))}
 });server.listen(port,'127.0.0.1',()=>console.log('Local preview http://localhost:'+port+'/slop'));return{server,e}
}
if(process.argv[1]?.endsWith('/local.mjs'))serve();
