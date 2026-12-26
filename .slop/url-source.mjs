// Canonical single-video links only. No arbitrary host, playlist or URL forwarding.
export function youtubeLink(raw) {
 if(typeof raw!=='string'||raw.length>1800)throw new Error('Enter a YouTube video URL.');
 let u;try{u=new URL(raw.trim())}catch{throw new Error('Enter a full YouTube video URL.')}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port)throw new Error('Invalid YouTube video URL.');
 const host=u.hostname.toLowerCase(),path=u.pathname.split('/').filter(Boolean);
 let id='';
 if(host==='youtu.be'&&path.length===1)id=path[0];
 else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)){
   if(path.length===1&&path[0]==='watch'){const values=u.searchParams.getAll('v');if(values.length===1)id=values[0]}
   if(path.length===2&&['shorts','live','embed','v'].includes(path[0]))id=path[1];
 }
 if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))throw new Error('Use an individual YouTube video link, not a playlist or channel.');
 return {id,url:'https://www.youtube.com/watch?v='+id};
}
