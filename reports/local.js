'use strict';
const reports = {
  offers: ['SM 오퍼 비교', '계약 조건', '#d62647'],
  gap: ['China · NEA 갭 분석', '가격 기준', '#2674dc'],
  supply: ['2027 SM 수급 시뮬레이션', '수급 계획', '#16795d']
};
const $ = id => document.getElementById(id);
const encoder = new TextEncoder();
let active, source, pending, busy = false, opening = 0;
function status(message) { $('message').textContent = message; }
function marker(id) { return id === 'supply' ? 'savedState' : 'embState'; }
$('loginForm').onsubmit = async event => {
  event.preventDefault();
  const password = $('password').value;
  try {
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode('contract-report-pages-v1'),iterations:210000,hash:'SHA-256'},material,512);
    const bytes = new Uint8Array(bits);
    const check = Array.from(bytes.slice(0,32), b=>b.toString(16).padStart(2,'0')).join('');
    if (check !== '6eeaeb4eb6053dba143b1ea5a990597ff2e314272243afda97da2ae5660c8bb4') throw Error('비밀번호가 일치하지 않습니다.');
    $('password').value = ''; $('login').hidden = true; $('app').hidden = false;
    const id = new URL(location.href).searchParams.get('report');
    if (Object.hasOwn(reports,id)) await openReport(id);
  } catch(error) { $($('login').hidden ? 'error' : 'loginError').textContent = error.message; }
};
for (const [id, [title, tag, color]] of Object.entries(reports)) {
  const card = document.createElement('article');
  card.className='card'; card.style.setProperty('--color',color);
  card.innerHTML='<div class="accent"></div><div class="cardmain"><div class="tag"></div><h2></h2></div><footer><button class="primary">열기</button></footer>';
  card.querySelector('h2').textContent=title; card.querySelector('.tag').textContent=tag;
  card.querySelector('button').onclick=()=>openReport(id).catch(error=>{$('error').textContent=error.message;});
  $('cards').append(card);
}
async function openReport(id) {
  const request=++opening;
  $('error').textContent='최신 보고서를 불러오는 중…';
  let response;
  try {
    response = await fetch('reports/' + id + '/report.html', {cache: 'no-store'});
  } catch {
    throw Error('보고서를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.');
  }
  if (!response.ok) throw Error('보고서를 열지 못했습니다 (' + response.status + ').');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const html = new TextDecoder().decode(bytes);
  const doc=new DOMParser().parseFromString(html,'text/html');
  if(!doc.getElementById(marker(id)))throw Error('보고서 저장 형식을 확인하세요.');
  if(request!==opening)return;
  active=id; source=html;
  $('title').textContent=reports[id][0]; $('error').textContent=''; status('');
  $('home').hidden=true; $('workarea').hidden=false;
  const script=doc.createElement('script');
  script.textContent='('+installEditor.toString()+')('+JSON.stringify(location.origin)+')';
  doc.head.prepend(script);
  $('viewer').srcdoc='<!doctype html>'+doc.documentElement.outerHTML;
}
function installEditor(owner) {
  const values=new Map();
  Object.defineProperty(window,'localStorage',{value:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),clear:()=>values.clear()}});
  addEventListener('message',event=>{
    if(event.source!==parent || event.origin!==owner || event.data?.type!=='snapshot')return;
    try {
      if(typeof flushEditing==='function')flushEditing();
      document.activeElement?.blur();
      const state=typeof stateObj==='function'?stateObj():snapshot();
      parent.postMessage({type:'state',state,nonce:event.data.nonce},owner);
    } catch {parent.postMessage({type:'error',nonce:event.data.nonce},owner);}
  });
}
function setBusy(value) {
  busy=value;
  for(const id of ['backup','back','lock'])$(id).disabled=value;
}
function snapshot(action) {
  if(busy||!active)return;
  const nonce=crypto.randomUUID();
  pending={nonce,action}; setBusy(true);
  $('viewer').contentWindow.postMessage({type:'snapshot',nonce},'*');
  setTimeout(()=>{if(pending?.nonce===nonce){pending=null;setBusy(false);status('보고서를 여는 중입니다. 잠시 뒤 다시 눌러 주세요.');}},6000);
}
$('backup').onclick=()=>snapshot('backup');
addEventListener('message',async event=>{
  if(!pending || event.source!==$('viewer').contentWindow || event.origin!=='null' || event.data?.nonce!==pending.nonce)return;
  const {action}=pending;pending=null;
  try {
    if(event.data.type!=='state'||!event.data.state)throw Error('보고서의 수정 내용을 읽지 못했습니다.');
    const doc=new DOMParser().parseFromString(source,'text/html');
    doc.getElementById(marker(active)).textContent=JSON.stringify(event.data.state).replaceAll('<','\\u003c');
    const html='<!doctype html>'+doc.documentElement.outerHTML;
    // 수정 내용이 담긴 report.html 을 내려받는다(GitHub 업로드는 사용자가 직접 한다)
    const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));
    link.download='report.html';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    status('report.html을 내려받았습니다. GitHub의 reports/'+active+' 폴더에 업로드하세요.');
  }catch(error){status(error.message);}finally{setBusy(false);}
});
$('back').onclick=()=>{active=null;source=null;pending=null;$('viewer').removeAttribute('srcdoc');$('home').hidden=false;$('workarea').hidden=true;};
$('lock').onclick=()=>location.reload();
addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
