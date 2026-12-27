const params=new URL(location.href).searchParams;
const sessionId=params.get('sessionId')||null;
const sessionSource=params.get('sessionSource')||undefined;
let workspaceId=params.get('workspaceId')||null;
globalThis.philharmonieTransport=async(path,body)=>{
  const response=await fetch(new URL('request',import.meta.url),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:body?'POST':'GET',path,body,sessionId,workspaceId,sessionSource})});
  const data=await response.json();if(!response.ok)throw Error(data.error||`HTTP ${response.status}`);
  if(path==='config'&&data.workspaces)workspaceId=data.workspaceId||null;
  return data;
};
await import('./app.mjs');
