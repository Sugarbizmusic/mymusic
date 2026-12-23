// Hi-Fi45 Alpha 1.9.53 — a full "How it works" guide: set up, link, organize and share folders. 1.9.52 added hearts. From 1.9.51, for the Tesla: a new song's Now Playing card goes out only once it is really playing, with its own cover art
// already in it (art for the next song is prepared during the prefetch); a silent playing-state nudge (no sound) after track changes;
// every Now Playing publish and every pause, with its cause, is now in the event log.
const CONFIG={CLIENT_ID:"249160747385-th1vq4sp43pjk40vle5jrnojd965morb.apps.googleusercontent.com",ROOT_FOLDER_ID:"1cdOpz-ziw1JcrtHaQupqnDMRZzviUiCJ"};
const SUPPORTED=new Set(["mp3","wav","m4a","aac","flac","mp4"]);

// ---- Event log (1.9.27): last 400 events kept in localStorage. Open it from the ⋯ menu, or HiFi45App.getLog() ----
const LOG_KEY="hifi45_log_v1",LOG_MAX=400,APP_VERSION="1.9.53";let logBuf=[];
try{logBuf=JSON.parse(localStorage.getItem(LOG_KEY)||"[]");if(!Array.isArray(logBuf))logBuf=[]}catch{logBuf=[]}
// entry: [time, tag, message, V/H (page visible/hidden), repeat count, last time, collapse key]
function hlog(tag,msg="",key){try{const now=Date.now(),vis=document.visibilityState==="hidden"?"H":"V";msg=String(msg).slice(0,220);
  if(key){for(let i=logBuf.length-1;i>=Math.max(0,logBuf.length-4);i--){const e=logBuf[i];if(e[1]===tag&&e[6]===key){e[2]=msg;e[4]=(e[4]||1)+1;e[5]=now;e[3]=vis;localStorage.setItem(LOG_KEY,JSON.stringify(logBuf));return}}}
  logBuf.push([now,tag,msg,vis,1,now,key||""]);if(logBuf.length>LOG_MAX)logBuf.splice(0,logBuf.length-LOG_MAX);localStorage.setItem(LOG_KEY,JSON.stringify(logBuf))}catch{}}
const logClock=t=>{const d=new Date(t),p=(n,w=2)=>String(n).padStart(w,"0");return `${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`};
function logText(){const head=`Hi-Fi45 ${APP_VERSION} log · ${logClock(Date.now())} · ${navigator.userAgent}\nV = page visible, H = page hidden (screen locked or app in background)\n`;
  return head+logBuf.map(e=>`${logClock(e[0])} ${e[3]} ${e[1]} ${e[2]}${e[4]>1?` (x${e[4]} until ${logClock(e[5])})`:""}`).join("\n")}
function clearLog(){logBuf=[];try{localStorage.removeItem(LOG_KEY)}catch{}hlog("log-cleared")}
function showLog(){
  let ov=document.getElementById("hifi45LogPanel");if(ov)ov.remove();
  ov=document.createElement("div");ov.id="hifi45LogPanel";
  ov.innerHTML=`<div class="logbar"><strong>Event log</strong><span class="logbtns"><button type="button" data-a="share">Share</button><button type="button" data-a="copy">Copy</button><button type="button" data-a="clear">Clear</button><button type="button" data-a="close">Close</button></span></div><textarea readonly spellcheck="false"></textarea>`;
  const ta=ov.querySelector("textarea");ta.value=logText();
  ov.onclick=async e=>{const a=e.target?.dataset?.a;if(!a)return;
    if(a==="close")ov.remove();
    else if(a==="clear"){clearLog();ta.value=logText()}
    else if(a==="copy"){try{await navigator.clipboard.writeText(ta.value)}catch{ta.focus();ta.select();try{document.execCommand("copy")}catch{}}e.target.textContent="Copied"}
    else if(a==="share"){try{if(navigator.share)await navigator.share({title:"Hi-Fi45 log",text:ta.value});else{await navigator.clipboard.writeText(ta.value);e.target.textContent="Copied"}}catch{}}};
  document.body.appendChild(ov);ta.scrollTop=ta.scrollHeight;
}
// ⋯ menu (1.9.28): Libraries, Rescan and the event log live here; Connect/Reconnect stays in the header.
{const btn=document.getElementById("menuBtn"),menu=document.getElementById("appMenu");
  if(btn&&menu){
    const close=()=>{menu.hidden=true;btn.setAttribute("aria-expanded","false")};
    const open=()=>{const lib=!document.getElementById("library").hidden;["librariesBtn","refreshBtn","menuSep"].forEach(id=>{document.getElementById(id).hidden=!lib});
      const r=btn.getBoundingClientRect();menu.style.top=Math.round(r.bottom+6)+"px";menu.style.right=Math.max(8,Math.round(innerWidth-r.right))+"px";menu.hidden=false;btn.setAttribute("aria-expanded","true")};
    btn.addEventListener("click",e=>{e.stopPropagation();menu.hidden?open():close()});
    menu.addEventListener("click",e=>{if(e.target.closest("button"))close()});
    document.addEventListener("click",e=>{if(!menu.hidden&&!e.target.closest("#appMenu"))close()});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!menu.hidden)close()});
    document.getElementById("menuLogBtn").addEventListener("click",showLog);
  }}
{const nav=(performance.getEntriesByType?.("navigation")||[])[0];hlog("boot",`v${APP_VERSION} load=${nav?.type||"?"} standalone=${navigator.standalone===true} online=${navigator.onLine}`);
  document.addEventListener("visibilitychange",()=>hlog("visibility",document.visibilityState));
  addEventListener("pagehide",e=>hlog("pagehide",`persisted=${e.persisted}`));addEventListener("pageshow",e=>hlog("pageshow",`persisted=${e.persisted}`));
  addEventListener("online",()=>hlog("network","online"));addEventListener("offline",()=>hlog("network","offline"))}
let pipWin=null,pipPlayer=null,pipModalHome=null,pipDesignH=768;
const $=id=>document.getElementById(id)||(pipWin&&!pipWin.closed?pipWin.document.getElementById(id):null);
let audioA=$("audio"),audioB=$("audio2"),audio=audioA;
const otherAudio=()=>audio===audioA?audioB:audioA;
// Standby player (1.9.32): the next song is decoded into the spare element while the current one plays,
// so a track change with the screen locked is a swap, not a load. iPhone won't start loading a new
// source while the page is hidden, which is why songs used to stall at 0:00 until the phone was unlocked.
let standbyTrackId=null,standbyRaw=null,standbyReady=false,playGen=0,playAbort=null,prefetchAbort=null,audioPrimed=false,priming=false;
// 1.9.45 state (declared up here because the cached-sign-in boot path can run before the rest of the script):
const HEART_ICON_SVG='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.8l8.8-8.8a5.2 5.2 0 0 0 0-7.4z"/></svg>';let heartsKey=null,heartsList=[],heartsClearTimer=null;let swapPlaying=false,kickTimers=[],resumeSavedAt=0,relaunchResume=null,relaunchPick=null,carNudging=false,carNudgeTimer=null,everPlayed=false,pausedSince=0,publishedTrackId=null;const RESUME_KEY="hifi45_resume_v1";
try{const o=JSON.parse(localStorage.getItem(RESUME_KEY)||"null");if(o&&o.id&&Date.now()-o.at<12*3600*1000)relaunchResume=o}catch{}
const SILENT_WAV="data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
function primeAudio(){ // one silent play per element, from a real tap, so iPhone lets us start them later without a tap
  if(audioPrimed)return;audioPrimed=true;priming=true;
  const done=[];
  for(const el of [audioA,audioB]){
    if(el.src&&!el.paused)continue;
    try{el.src=SILENT_WAV;const p=el.play();
      done.push(Promise.resolve(p).then(()=>{try{el.pause();el.currentTime=0}catch{}}).catch(e=>hlog("prime-failed",`${el.id} ${e&&e.name}`)));
    }catch(e){hlog("prime-failed",`${el.id} ${e&&e.message}`)}
  }
  const unlock=()=>{priming=false;hlog("audio-primed","spare player unlocked for background track changes");setMediaSessionState()};
  Promise.all(done).then(unlock);setTimeout(()=>{if(priming)unlock()},1500);
}
document.addEventListener("pointerdown",primeAudio,{once:true,capture:true});
document.addEventListener("click",primeAudio,{once:true,capture:true});
function clearStandby(why){
  if(standbyTrackId||standbyObjectUrl)hlog("standby-clear",`${why||""} ${standbyTrackId?String(standbyTrackId).slice(0,8):""}`.trim());
  standbyTrackId=null;standbyRaw=null;standbyReady=false;
  const el=otherAudio();
  try{el.pause();el.removeAttribute("src");el.load()}catch{}
  if(standbyObjectUrl){const u=standbyObjectUrl;standbyObjectUrl=null;setTimeout(()=>URL.revokeObjectURL(u),1500)}
}
// Load a song into the spare element now, so it is decoded and ready before the current song ends.
function armStandby(id,playBlob,rawBlob){
  const el=otherAudio();
  if(standbyObjectUrl){const u=standbyObjectUrl;setTimeout(()=>URL.revokeObjectURL(u),1500)}
  standbyTrackId=id;standbyRaw=rawBlob||playBlob;standbyReady=false;
  standbyObjectUrl=URL.createObjectURL(playBlob);
  const t0=Date.now();
  el.onloadeddata=null;
  try{
    el.preload="auto";el.src=standbyObjectUrl;el.load();
    const mark=()=>{if(standbyTrackId!==id)return;standbyReady=el.readyState>=3;hlog("standby-ready",`${String(id).slice(0,8)} readyState ${el.readyState} in ${Date.now()-t0} ms`)};
    el.oncanplaythrough=mark;el.onloadeddata=()=>{if(el.readyState>=3)mark()};
    setTimeout(()=>{if(standbyTrackId===id&&!standbyReady)hlog("standby-slow",`${String(id).slice(0,8)} still readyState ${el.readyState} after 8 s`)},8000);
  }catch(e){hlog("standby-failed",`${String(id).slice(0,8)} ${e&&e.message}`);clearStandby("arm failed")}
}
const canSwapTo=id=>!!id&&standbyTrackId===id&&!!standbyObjectUrl&&otherAudio().src===standbyObjectUrl&&otherAudio().readyState>=3;
let tokenClient=null,accessToken=null,tracks=[],queue=[],currentIndex=-1,currentObjectUrl=null,standbyObjectUrl=null,currentArtUrl=null,currentFolderId=CONFIG.ROOT_FOLDER_ID,currentFolderPath=[],folderStack=[{id:CONFIG.ROOT_FOLDER_ID,name:"MyMusic"}],scanBusy=false,authPending=false,allSongsMode=false,recentMode=false,pickerMode="folders",tokenExpiresAt=0,pendingActions=[],pendingResumeTrackId=null,pendingShareTrackId=null;
let gainCache=new Map(),levelEnabled=false,prefetchedNextId=null,prefetchedBlob=null,currentArtDataUrl=null;
const LEVEL_KEY="mymusic_level_v1",TARGET_RMS=0.14;
const extOf=n=>String(n).split(".").pop().toLowerCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const formatTime=n=>Number.isFinite(n)?`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,"0")}`:"0:00";
function setStatus(s){$("status").textContent=s}
const ICONS={
  play:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8.5 5.3v13.4a1 1 0 0 0 1.5.86l10.4-6.7a1 1 0 0 0 0-1.72L10 4.44a1 1 0 0 0-1.5.86z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>',
  loading:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/></svg>',
  expand:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
  collapse:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/></svg>'
};
function fitTitle(){
  const el=$("trackTitle");if(!el)return;el.style.fontSize="";
  if(!el.ownerDocument.body.classList.contains("player-expanded"))return;
  const max=parseFloat(getComputedStyle(el).fontSize)||34,min=15;let size=max;
  el.style.fontSize=size+"px";
  while(size>min&&el.scrollWidth>el.clientWidth+1){size-=1;el.style.fontSize=size+"px"}
}
addEventListener("resize",()=>requestAnimationFrame(fitTitle));
function setPlayIcon(state){const b=$("playBtn");if(!b)return;b.innerHTML=ICONS[state]||ICONS.play;b.dataset.state=state;b.classList.toggle("lit",state!=="play");b.setAttribute("aria-label",state==="pause"?"Pause":state==="loading"?"Loading":"Play")}
// ---- Listening history (Recent songs + Last played) ----
const HISTORY_KEY="mymusic_history_v1",HISTORY_MAX=30;
let playHistory=[];
try{const h=JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]");if(Array.isArray(h))playHistory=h.filter(x=>typeof x==="string").slice(0,HISTORY_MAX)}catch{}
function saveHistory(){try{localStorage.setItem(HISTORY_KEY,JSON.stringify(playHistory))}catch{}}
function pushHistory(id){playHistory=[id,...playHistory.filter(x=>x!==id)].slice(0,HISTORY_MAX);saveHistory()}
function findTrack(id){return queue.find(t=>t.id===id)||tracks.find(t=>t.id===id)||null}
function lastPlayedTrack(){const cur=queue[currentIndex]?.id;for(const id of playHistory){if(id!==cur){const t=findTrack(id);if(t)return t}}return null}
function upNextTrack(){if(currentIndex<0||queue.length<2)return null;return queue[(currentIndex+1)%queue.length]}
function updatePeek(){
  try{refreshHearts()}catch{}
  const box=$("queuePeek");if(!box)return;
  const prev=lastPlayedTrack(),next=upNextTrack();
  box.hidden=!prev&&!next;
  $("peekPrev").hidden=!prev;$("peekNext").hidden=!next;
  if(prev)$("peekPrevTitle").textContent=trackInfo(prev).title;
  if(next)$("peekNextTitle").textContent=trackInfo(next).title;
}
function goBackToLastPlayed(){
  const t=lastPlayedTrack();if(!t)return;
  const cur=queue[currentIndex]?.id;
  if(cur){playHistory=playHistory.filter(x=>x!==cur);saveHistory()}
  if(!queue.some(q=>q.id===t.id))queue.splice(Math.max(0,currentIndex),0,t);
  playTrackById(t.id,false,{noHistory:true});
}
function setListModeButtons(){const r=$("recentBtn");if(r){r.classList.toggle("active",recentMode);r.setAttribute("aria-pressed",String(recentMode))}const a=$("allSongsBtn");if(a)a.classList.toggle("active",allSongsMode&&!recentMode)}
function showRecentSongs(){openPicker("recent")}
function showResumePrompt(trackId){pendingResumeTrackId=trackId;if($("resumePrompt"))$("resumePrompt").hidden=false}
function hideResumePrompt(){pendingResumeTrackId=null;if($("resumePrompt"))$("resumePrompt").hidden=true}
function showConnectScreen(message="Connect Google Drive to load your music"){const hasLib=tracks.length>0;$("welcome").hidden=hasLib;$("library").hidden=!hasLib;let a=false;try{a=localStorage.getItem("mymusic_drive_authorized")==="yes"}catch{}$("connectBtn").textContent=a?"Reconnect Drive":"Connect Drive";setStatus(message)}
// ---- Auth: token persisted until expiry, library cached, one-tap reconnect ----
// ---- Libraries: several Drive folders, each with its own cached song list ----
const LIBS_KEY="hifi45_libraries_v1",CUR_LIB_KEY="hifi45_current_library";
let libraries=[],currentLibId=null,sharedLibArrived=false;
function saveLibraries(){try{localStorage.setItem(LIBS_KEY,JSON.stringify(libraries));localStorage.setItem(CUR_LIB_KEY,currentLibId||"")}catch{}}
function curLib(){return libraries.find(l=>l.id===currentLibId)||libraries[0]}
function ROOT(){return curLib().id}
function isDefaultLib(){return ROOT()===CONFIG.ROOT_FOLDER_ID}
function libCacheKey(id){return id===CONFIG.ROOT_FOLDER_ID?"mymusic_library_v1":"hifi45_library_"+id}
function parseFolderId(text){const t=String(text||"").trim();let m=t.match(/\/folders\/([-\w]{10,})/)||t.match(/[?&](?:id|lib)=([-\w]{10,})/);if(m)return m[1];if(/^[-\w]{10,}$/.test(t))return t;return null}
function shareUrl(id){return location.origin+location.pathname+"?lib="+encodeURIComponent(id)}
// 1.9.38: share one song. The link always carries ?lib= too (harmless if the recipient already has that
// library) so it works whether they've added this folder before or not.
function songShareUrl(t){return location.origin+location.pathname+"?lib="+encodeURIComponent(ROOT())+"&play="+encodeURIComponent(t.id)}
async function copyToClipboard(text){
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true}}catch{}
  try{ // fallback for the rare browser without the Clipboard API; still only ever runs from a direct tap
    const ta=document.createElement("textarea");ta.value=text;ta.style.cssText="position:fixed;opacity:0;left:-9999px";
    (document.body||document.documentElement).appendChild(ta);ta.focus();ta.select();
    const ok=document.execCommand("copy");ta.remove();return ok;
  }catch{return false}
}
function flashCopyFeedback(el,ok){
  if(!el)return;
  el.classList.toggle("copied",!!ok);el.classList.toggle("copy-failed",!ok);
  const label=ok?"Link copied":"Couldn't copy link";
  const prevLabel=el.getAttribute("aria-label");el.setAttribute("aria-label",label);el.title=label;
  setTimeout(()=>{el.classList.remove("copied","copy-failed");if(prevLabel){el.setAttribute("aria-label",prevLabel);el.title=prevLabel}},1400);
}
const SHARE_ICON_SVG='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12a3 3 0 0 0 4.24 0l3-3a3 3 0 0 0-4.24-4.24l-1 .99"/><path d="M15 12a3 3 0 0 0-4.24 0l-3 3a3 3 0 0 0 4.24 4.24l1-.99"/></svg>';
// ---- Hearts (1.9.52): songs you've saved. Kept on this device, one list per library, in the order you hearted them. ----
function heartsStoreKey(){let r="";try{r=ROOT()}catch{}return"hifi45_hearts_"+r}
function getHearts(){const k=heartsStoreKey();if(heartsKey!==k){try{const a=JSON.parse(localStorage.getItem(k)||"[]");heartsList=Array.isArray(a)?a.filter(x=>typeof x==="string"):[]}catch{heartsList=[]}heartsKey=k}return heartsList}
function saveHearts(){try{localStorage.setItem(heartsStoreKey(),JSON.stringify(heartsList))}catch{}}
function isHearted(id){return getHearts().includes(id)}
function heartedTracks(){return getHearts().map(id=>tracks.find(t=>t.id===id)).filter(Boolean)}
function toggleHeart(id){const h=getHearts(),i=h.indexOf(id),t=tracks.find(x=>x.id===id);if(i>=0)h.splice(i,1);else h.push(id);saveHearts();hlog(i>=0?"heart-off":"heart-on",`${t?trackInfo(t).title:id} · ${h.length} hearted`);refreshHearts();return i<0}
function clearHearts(){const n=getHearts().length;heartsList.length=0;saveHearts();hlog("hearts-cleared",`${n} hearted songs removed`);refreshHearts()}
function heartIconSpan(id){const on=isHearted(id);return`<span class="track-heart-btn${on?" hearted":""}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${on?"Remove from hearted songs":"Heart this song"}" title="${on?"Remove from hearted songs":"Heart this song"}" data-heart="${esc(id)}">${HEART_ICON_SVG}</span>`}
function wireHeartButtons(root){
  (root||document).querySelectorAll(".track-heart-btn").forEach(b=>{
    const go=e=>{e.stopPropagation();e.preventDefault();toggleHeart(b.dataset.heart)};
    b.onclick=go;b.onkeydown=e=>{if(e.key==="Enter"||e.key===" ")go(e)};
  });
}
function refreshHearts(){
  const cur=queue[currentIndex],on=!!cur&&isHearted(cur.id),b=$("heartBtn");
  if(b){b.classList.toggle("hearted",on);b.setAttribute("aria-pressed",String(on));const l=on?"Remove from hearted songs":"Heart this song";b.title=l;b.setAttribute("aria-label",l)}
  [document,(typeof pipWin!=="undefined"&&pipWin&&!pipWin.closed)?pipWin.document:null].filter(Boolean).forEach(d=>d.querySelectorAll(".track-heart-btn").forEach(el=>{const h=isHearted(el.dataset.heart);el.classList.toggle("hearted",h);el.setAttribute("aria-pressed",String(h));const l=h?"Remove from hearted songs":"Heart this song";el.title=l;el.setAttribute("aria-label",l)}));
  const n=heartedTracks().length,hb=$("heartsBtn");if(hb){hb.textContent=n?`♥ ${n}`:"♥";const l=n?`Hearted songs (${n})`:"Hearted songs";hb.title=l;hb.setAttribute("aria-label",l)}
  if($("folderModal")&&!$("folderModal").hidden&&pickerMode==="hearts")renderPickerList();
  updateHeartsBar();
}
function updateHeartsBar(){
  const bar=$("heartsBar");if(!bar)return;const n=heartedTracks().length;
  if($("heartsCount"))$("heartsCount").textContent=n?`${n} hearted song${n===1?"":"s"}`:"No hearted songs yet";
  if($("heartsPlayBtn"))$("heartsPlayBtn").disabled=!n;
  const c=$("heartsClearBtn");if(c){c.disabled=!n;if(!n)disarmHeartsClear()}
}
function disarmHeartsClear(){clearTimeout(heartsClearTimer);heartsClearTimer=null;const c=$("heartsClearBtn");if(c){c.classList.remove("armed");c.textContent="Clear all hearts"}}
function onHeartsClearTap(){
  const c=$("heartsClearBtn");if(!c||c.disabled)return;
  if(!heartsClearTimer){c.classList.add("armed");c.textContent="Tap again to clear";heartsClearTimer=setTimeout(disarmHeartsClear,4000);return}
  disarmHeartsClear();clearHearts();
}
function playHearted(){
  const list=heartedTracks();if(!list.length)return;
  allSongsMode=false;recentMode=false;setQueueForList(list,list[0].id);playTrackById(list[0].id);closeFolderModal();
}
function showHeartedSongs(){openPicker("hearts")}
function shareIconSpan(id){return`<span class="track-share-btn" role="button" tabindex="0" aria-label="Copy link to this song" title="Copy link to this song" data-share="${esc(id)}">${SHARE_ICON_SVG}</span>`}
function wireShareButtons(root){
  (root||document).querySelectorAll(".track-share-btn").forEach(b=>{
    const go=e=>{e.stopPropagation();e.preventDefault();const t=tracks.find(x=>x.id===b.dataset.share);if(t)shareTrackLink(t,b)};
    b.onclick=go;b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){go(e)}};
  });
}
function shareTrackLink(t,el){
  const url=songShareUrl(t),i=trackInfo(t);
  copyToClipboard(url).then(ok=>{flashCopyFeedback(el,ok);hlog(ok?"share-copied":"share-copy-failed",i.title)});
}
// Opening someone's shared-song link: find the track in the (by-then-loaded) library, cue its whole
// folder in order just like tapping it in Browse folders would, and let playTrackById's existing
// autoplay-blocked handling take it from there if the browser won't allow autostart yet.
function playSharedTrack(trackId){
  const t=tracks.find(x=>x.id===trackId);
  if(!t)return false;
  const local=tracks.filter(x=>x.parentId===t.parentId);
  folderStack=[{id:ROOT(),name:curLib().name},...(t.path||[]).map((name,i)=>({id:(t.pathIds&&t.pathIds[i])||name,name}))];
  currentFolderId=t.parentId;currentFolderPath=t.path||[];allSongsMode=false;recentMode=false;
  setQueueForFolder(local,t.id);
  hlog("share-link-play",`${trackInfo(t).title} | opened from a shared link`);
  playTrackById(t.id);
  return true;
}
function tryPendingShare(){
  if(!pendingShareTrackId){offerRelaunchResume();return}
  relaunchResume=null;
  const id=pendingShareTrackId;pendingShareTrackId=null;
  if(!playSharedTrack(id))hlog("share-link-miss",`shared track ${String(id).slice(0,8)} wasn't found in this library`);
}
(function loadLibraries(){
  try{libraries=(JSON.parse(localStorage.getItem(LIBS_KEY)||"[]")||[]).filter(l=>l&&l.id)}catch{libraries=[]}
  try{currentLibId=localStorage.getItem(CUR_LIB_KEY)||null}catch{}
  const params=new URLSearchParams(location.search);
  const shared=parseFolderId(params.get("lib"));
  if(shared){if(!libraries.some(l=>l.id===shared))libraries.push({id:shared,name:"Shared library",addedAt:Date.now(),pending:true});currentLibId=shared;sharedLibArrived=true}
  const sharedTrack=params.get("play");
  if(sharedTrack)pendingShareTrackId=sharedTrack; // 1.9.38: deep link to one song — consumed once its library's tracks are loaded, see tryPendingShare()
  if(shared||sharedTrack){try{const u=new URL(location.href);u.searchParams.delete("lib");u.searchParams.delete("play");history.replaceState(null,"",u.pathname+u.search+u.hash)}catch{}}
  if(!libraries.length)libraries.push({id:CONFIG.ROOT_FOLDER_ID,name:"MyMusic",addedAt:Date.now()});
  if(!libraries.some(l=>l.id===currentLibId))currentLibId=libraries[0].id;
  saveLibraries();
})();
currentFolderId=ROOT();folderStack=[{id:ROOT(),name:curLib().name}];
async function driveGet(id){
  const r=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,shortcutDetails&supportsAllDrives=true`,{headers:{Authorization:`Bearer ${accessToken}`}});
  if(r.status===401){authExpired();const e=new Error("Drive sign-in expired");e.status=401;throw e}
  if(!r.ok){const e=new Error(r.status===404||r.status===403?"no-access":"Drive error "+r.status);e.status=r.status;throw e}
  return r.json();
}
const NO_ACCESS_MSG=name=>`You don't have access to “${name}”. Ask the owner to share it with your Google account in Drive.`;
function updateLibraryUI(){formatCounts();if(!$("libModal").hidden)renderLibraries()}
function switchLibrary(id){
  if(!libraries.some(l=>l.id===id))return;
  currentLibId=id;saveLibraries();if(shuffleScope)setShuffleScope(null,"switched library");
  tracks=[];folderStack=[{id:ROOT(),name:curLib().name}];currentFolderId=ROOT();currentFolderPath=[];allSongsMode=false;recentMode=false;
  const had=loadLibrary(false);loadOrderCache();if(had)tracks=allSongsSort(tracks);if(tokenValid()){if(had&&needsRescan())scanLibrary();else refreshOrder()}
  updateLibraryUI();renderTracks();
  if(!had){if(tokenValid())scanLibrary();else setStatus(`${curLib().name} · tap Reconnect Drive to load it`)}
  else setStatus(`${curLib().name} · ${tracks.length} songs`);
}
function copyText(text,doc){
  const w=(doc||document).defaultView||window;
  try{if(w.navigator.clipboard&&w.isSecureContext){return w.navigator.clipboard.writeText(text).then(()=>true,()=>false)}}catch{}
  try{const d=doc||document,ta=d.createElement("textarea");ta.value=text;ta.style.position="fixed";ta.style.opacity="0";d.body.appendChild(ta);ta.select();const ok=d.execCommand("copy");ta.remove();return Promise.resolve(ok)}catch{return Promise.resolve(false)}
}
function renderLibraries(){
  const list=$("libList");
  list.innerHTML=libraries.map(l=>{const cur=l.id===currentLibId;const n=typeof l.count==="number"?`${l.count} songs`:(l.pending?"Not loaded yet":"");
    return `<div class="lib-row${cur?" current":""}" data-id="${esc(l.id)}"><button type="button" class="lib-pick" data-act="pick"><span class="lib-name">${esc(l.name)}</span><span class="lib-meta">${cur?"Playing from here":""}${cur&&n?" · ":""}${esc(n)}</span></button><button type="button" class="icon-btn lib-act" data-act="share" title="Copy share link" aria-label="Copy share link for ${esc(l.name)}">${'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>'}</button>${libraries.length>1?`<button type="button" class="icon-btn lib-act" data-act="remove" title="Remove from list" aria-label="Remove ${esc(l.name)}">${'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'}</button>`:""}</div>`}).join("");
}
function libMsg(t){const m=$("libMsg");if(m)m.textContent=t||""}
function openLibraries(){$("libModal").hidden=false;document.body.classList.add("folder-modal-open");libMsg("");renderLibraries()}
function closeLibraries(){$("libModal").hidden=true;document.body.classList.remove("folder-modal-open")}
const HOWTO_TOPICS=[
  {id:"overview",title:"Start here",html:`
    <p>Hi-Fi45 plays your music straight from a Google Drive folder. Your songs stay in Drive.</p>
    <h3>First time</h3>
    <ol><li>Tap <strong>Connect Google Drive</strong> and sign in. The app's owner has to add your Google email first.</li>
    <li>On iPhone, open the site in Safari, tap the Share button, then <strong>Add to Home Screen</strong>. Use it from that icon.</li>
    <li>If someone sent you a folder link, add it under ⋯ → <strong>Libraries</strong>.</li></ol>
    <p>Sign-in lasts about an hour. If it asks, tap a song or <strong>Reconnect</strong>.</p>`},
  {id:"setup",title:"1. Set up your music folder",html:`
    <ol><li>In Google Drive, make a new folder for your music.</li>
    <li>Upload your songs into it. MP3, WAV, M4A, AAC, FLAC and MP4 work.</li>
    <li>Add a cover image (JPG, PNG or WEBP) to each folder that has songs. A square one looks best.</li></ol>
    <p>The cover applies to the songs in that same folder, not its subfolders. Keep one image per folder. The file name doesn't matter.</p>`},
  {id:"connect",title:"2. Link a folder to Hi-Fi45",html:`
    <ol><li>In Google Drive, right-click the folder (on a phone, tap its ⋯), then copy its link.</li>
    <li>In Hi-Fi45, open ⋯ → <strong>Libraries</strong>.</li>
    <li>Paste the link and tap <strong>Add</strong>.</li></ol>
    <p>Each folder you add is a <strong>library</strong>. Switch between them on that same screen. Removing one only takes it off your list; nothing in Drive is touched.</p>
    <p>"You don't have access" means the owner hasn't shared the folder with the Google account you signed in with.</p>`},
  {id:"organize",title:"3. Organize your music",html:`
    <p>Your Drive folders are the organization. A simple layout:</p>
    <p class="howto-tree">My Music<br>└ Band name<br>&nbsp;&nbsp;&nbsp;└ Album name<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├ 01 First song.mp3<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├ 02 Second song.mp3<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;└ cover.jpg</p>
    <ul><li>The top folder inside your library shows as the artist, and the song's own folder as the release.</li>
    <li>The file name is the song title. A leading number and the file type are hidden.</li>
    <li>After adding or renaming files in Drive, open ⋯ → <strong>Rescan this library</strong>.</li></ul>
    <h3>Changing the order</h3>
    <ol><li>Open <strong>Browse folders</strong> and go to the folder.</li>
    <li>Tap <strong>Edit order</strong>, drag with ≡, then tap <strong>Done</strong>.</li></ol>
    <p><strong>Reset to A–Z</strong> (while editing) puts that folder back.</p>
    <p>If you can edit the folder in Drive, Google asks for edit permission once and the order is saved for everyone, in a small file called hifi45-order.json. If you can only view it, your order stays on your device.</p>`},
  {id:"share",title:"4. Share with other people",html:`
    <ol><li>In Google Drive, right-click your folder → <strong>Share</strong> and add their Google email. <strong>Viewer</strong> is enough.</li>
    <li>Ask the app's owner to add that same email, so they can sign in to Hi-Fi45.</li>
    <li>Send them a link: ⋯ → <strong>Libraries</strong> → the link icon.</li></ol>
    <p>You can also link to one folder (<strong>Share</strong> in Browse folders) or one song (the link icon on the song).</p>
    <p><strong>On iPhone:</strong> a tapped link opens in Safari, not your home screen app. To keep a library in the app, copy the link and paste it into ⋯ → <strong>Libraries</strong>.</p>`},
  {id:"playing",title:"Finding and playing songs",html:`
    <ul><li><strong>Browse folders</strong> follows your Drive folders. <strong>All songs</strong> is one searchable list. <strong>Recent songs</strong> is what you've played.</li>
    <li>The app opens with your whole library shuffled.</li>
    <li>The <strong>shuffle</strong> button picks the whole library or one folder, or turns shuffle off. <strong>Shuffle folder</strong> in Browse starts that folder right away.</li>
    <li>Tap a <strong>heart</strong> to save a song. The <strong>♥</strong> button lists them, with Play all. Hearts stay on this device.</li>
    <li><strong>LEVEL</strong> evens out loud and quiet songs. Very long tracks (over 15 minutes) are left as they are.</li></ul>`},
  {id:"help",title:"If something's not right",html:`
    <ul><li><strong>Missing songs:</strong> check the file type, then ⋯ → <strong>Rescan this library</strong>.</li>
    <li><strong>No cover art:</strong> put a JPG, PNG or WEBP in the same folder as the song.</li>
    <li><strong>Won't load:</strong> tap <strong>Reconnect</strong>, and check you're on the right Google account.</li>
    <li><strong>Reporting a bug:</strong> tap the version number at the bottom 5 times, then <strong>Share</strong> or <strong>Copy</strong> the event log.</li></ul>`}
];
let howtoTopic=null;
function renderHowTo(){
  const body=$("howtoBody"),back=$("howtoBack"),title=$("howtoTitle");
  if(!howtoTopic){
    back.hidden=true;title.textContent="How it works";
    body.innerHTML=`<div class="howto-list">${HOWTO_TOPICS.map(t=>`<button type="button" class="howto-topic-btn" data-topic="${esc(t.id)}">${esc(t.title)}</button>`).join("")}</div>`;
  }else{
    const t=HOWTO_TOPICS.find(x=>x.id===howtoTopic);
    back.hidden=false;title.textContent=t.title;
    body.innerHTML=t.html;
  }
}
function openHowTo(){howtoTopic=null;renderHowTo();$("howtoModal").hidden=false;document.body.classList.add("folder-modal-open")}
function closeHowTo(){$("howtoModal").hidden=true;document.body.classList.remove("folder-modal-open")}
async function addLibrary(text){
  const id=parseFolderId(text);
  if(!id){libMsg("That doesn't look like a Google Drive folder link.");return}
  if(libraries.some(l=>l.id===id)){switchLibrary(id);closeLibraries();return}
  libMsg("Checking that folder…");
  try{
    const meta=await withToken(()=>driveGet(id));
    const isFolder=meta.mimeType==="application/vnd.google-apps.folder"||(meta.shortcutDetails&&meta.shortcutDetails.targetMimeType==="application/vnd.google-apps.folder");
    if(!isFolder){libMsg("That link points to a file, not a folder.");return}
    const fid=meta.shortcutDetails?.targetId||id;
    if(!libraries.some(l=>l.id===fid))libraries.push({id:fid,name:meta.name||"Library",addedAt:Date.now()});
    saveLibraries();$("libAddInput").value="";switchLibrary(fid);closeLibraries();
  }catch(e){libMsg(e.status===404||e.status===403?"You don't have access to that folder. Ask the owner to share it with your Google account.":"Couldn't add that folder: "+e.message)}
}
function removeLibrary(id){
  if(libraries.length<2)return;
  const l=libraries.find(x=>x.id===id);if(!l)return;
  libraries=libraries.filter(x=>x.id!==id);try{localStorage.removeItem(libCacheKey(id))}catch{}
  if(currentLibId===id)switchLibrary(libraries[0].id);else{saveLibraries();renderLibraries()}
  libMsg(`Removed “${l.name}” from your list. Nothing in Drive was changed.`);
}
// ---- Custom order: hifi45-order.json in the library's top folder ----
const ORDER_FILE="hifi45-order.json",READ_SCOPE="https://www.googleapis.com/auth/drive.readonly",WRITE_SCOPE="https://www.googleapis.com/auth/drive";
let grantedScopes="",scopeWaiter=null,orderData={folders:{}},orderFileId=null,localOrder={folders:{}},orderEditing=false,orderCanWrite=null,browseItems=null,shuffleScope=null;
const dirTargetId=f=>f.mimeType==="application/vnd.google-apps.shortcut"?f.shortcutDetails.targetId:f.id;
// Song lists saved before 1.9.26 lack folder ids, which All songs needs for custom folder order: rescan once.
function needsRescan(){return tracks.length>0&&!tracks.some(t=>Array.isArray(t.pathIds))}
function hasWriteScope(){return (" "+grantedScopes+" ").includes(" "+WRITE_SCOPE+" ")}
function loadOrderCache(){
  try{const o=JSON.parse(localStorage.getItem("hifi45_order_"+ROOT())||"null");orderData={folders:(o&&o.folders)||{}};orderFileId=(o&&o.fileId)||null}catch{orderData={folders:{}};orderFileId=null}
  try{const l=JSON.parse(localStorage.getItem("hifi45_order_local_"+ROOT())||"null");localOrder={folders:(l&&l.folders)||{}}}catch{localOrder={folders:{}}}
}
function saveOrderCache(){try{localStorage.setItem("hifi45_order_"+ROOT(),JSON.stringify({folders:orderData.folders,fileId:orderFileId}))}catch{}}
function saveLocalOrder(){try{localStorage.setItem("hifi45_order_local_"+ROOT(),JSON.stringify(localOrder))}catch{}}
function folderOrder(folderId){return localOrder.folders[folderId]||orderData.folders[folderId]||null}
const byNameNat=(a,b)=>String(a.name||"").localeCompare(String(b.name||""),undefined,{numeric:true,sensitivity:"base"});
function orderSort(folderId,items,idOf=x=>x.id){
  const list=folderId?folderOrder(folderId):null;if(!list||!list.length)return [...items].sort(byNameNat);
  const idx=new Map(list.map((id,i)=>[id,i]));
  return [...items].sort((a,b)=>{const ia=idx.has(idOf(a))?idx.get(idOf(a)):1e9,ib=idx.has(idOf(b))?idx.get(idOf(b)):1e9;return ia!==ib?ia-ib:byNameNat(a,b)});
}
function rankIn(parentId,id){const l=parentId&&folderOrder(parentId);if(!l)return 1e9;const i=l.indexOf(id);return i<0?1e9:i}
// All songs: folders in their custom order (a folder's own songs come before its subfolders), songs in their custom order.
function allSongsSort(list){
  const nm=(x,y)=>String(x||"").localeCompare(String(y||""),undefined,{numeric:true,sensitivity:"base"});
  return [...list].sort((a,b)=>{
    const pa=a.pathIds,pb=b.pathIds;
    if(!pa||!pb)return nm((a.path||[]).join("/"),(b.path||[]).join("/"))||nm(a.name,b.name);
    const n=Math.max(pa.length,pb.length);
    for(let k=0;k<n;k++){
      const fa=pa[k],fb=pb[k];
      if(fa===fb)continue;
      if(fa===undefined)return -1;if(fb===undefined)return 1;
      const parent=k===0?ROOT():pa[k-1];
      return (rankIn(parent,fa)-rankIn(parent,fb))||nm(a.path[k],b.path[k]);
    }
    return (rankIn(a.parentId,a.id)-rankIn(b.parentId,b.id))||nm(a.name,b.name);
  });
}
function applyOrderEverywhere(){
  tracks=allSongsSort(tracks);
  const cur=queue[currentIndex];
  if(recentMode||shuffleScope){}
  else if(allSongsMode){queue=allSongsSort(queue)}
  else if(queue.length&&queue.every(t=>t.parentId===queue[0].parentId)){queue=orderSort(queue[0].parentId,queue)}
  currentIndex=cur?queue.findIndex(t=>t.id===cur.id):-1;
  updatePeek();
  if(!$("folderModal").hidden&&!orderEditing){if(pickerMode==="folders")renderFolderContents();else renderPickerList()}
}
async function refreshOrder(){
  if(!tokenValid())return;const root=ROOT();
  try{
    const q=new URLSearchParams({q:`'${root}' in parents and name='${ORDER_FILE}' and trashed=false`,fields:"files(id,modifiedTime)",pageSize:"5",supportsAllDrives:"true",includeItemsFromAllDrives:"true"});
    const r=await fetch(`https://www.googleapis.com/drive/v3/files?${q}`,{headers:{Authorization:`Bearer ${accessToken}`}});
    if(!r.ok)return;const f=(await r.json()).files?.[0];if(root!==ROOT())return;
    if(!f){orderFileId=null;orderData={folders:{}};saveOrderCache();applyOrderEverywhere();return}
    const txt=await (await downloadFile(f.id,"order")).text();if(root!==ROOT())return;
    const j=JSON.parse(txt);orderFileId=f.id;orderData={folders:(j&&j.folders)||{}};saveOrderCache();applyOrderEverywhere();
  }catch(e){console.warn("Order file not loaded",e)}
}
async function checkCanWrite(){
  try{const r=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(ROOT())}?fields=capabilities(canAddChildren,canEdit)&supportsAllDrives=true`,{headers:{Authorization:`Bearer ${accessToken}`}});
    if(!r.ok)return false;const c=(await r.json()).capabilities||{};return !!(c.canAddChildren||c.canEdit)}catch{return false}
}
// Must be started straight from a tap so Google's permission window isn't blocked.
function ensureWriteScope(){
  if(hasWriteScope())return Promise.resolve();
  return new Promise((res,rej)=>{scopeWaiter={res,rej};authPending=true;tokenClient.requestAccessToken({scope:READ_SCOPE+" "+WRITE_SCOPE,include_granted_scopes:true,prompt:""})});
}
async function writeOrderFile(){
  const body=JSON.stringify({app:"Hi-Fi45",version:1,updated:new Date().toISOString(),note:"Song and folder order for Hi-Fi45. Safe to delete: everything goes back to A-Z.",folders:orderData.folders},null,1);
  const H={Authorization:`Bearer ${accessToken}`};
  if(orderFileId){
    const r=await fetch(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(orderFileId)}?uploadType=media&supportsAllDrives=true`,{method:"PATCH",headers:{...H,"Content-Type":"application/json"},body});
    if(r.ok){saveOrderCache();return}
    if(r.status!==404)throw new Error("Drive said "+r.status);
    orderFileId=null;
  }
  const b="hifi45"+Math.random().toString(36).slice(2);
  const meta={name:ORDER_FILE,parents:[ROOT()],mimeType:"application/json",description:"Hi-Fi45 song order"};
  const multipart=`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const r=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true",{method:"POST",headers:{...H,"Content-Type":`multipart/related; boundary=${b}`},body:multipart});
  if(!r.ok)throw new Error("Drive said "+r.status);
  orderFileId=(await r.json()).id;saveOrderCache();
}
function browseMsg(t){const m=$("browseMsg");if(m){m.textContent=t||"";m.hidden=!t}}
function setupOrderEditing(){const list=$("folderList");if(!list)return;list.classList.toggle("editing",orderEditing);if(orderEditing)enableRowDrag(list)}
function enableRowDrag(container){
  container.querySelectorAll(".drag-handle").forEach(h=>{
    if(h._drag)return;h._drag=true;
    h.addEventListener("pointerdown",e=>{
      if(!orderEditing)return;e.preventDefault();e.stopPropagation();
      const row=h.closest("[data-group]"),group=row.dataset.group;
      row.classList.add("dragging");let raf=0,lastY=e.clientY;
      const win=container.ownerDocument.defaultView||window;
      const scroll=()=>{const r=container.getBoundingClientRect();if(lastY<r.top+40)container.scrollTop-=10;else if(lastY>r.bottom-40)container.scrollTop+=10;raf=win.requestAnimationFrame(scroll)};raf=win.requestAnimationFrame(scroll);
      const move=ev=>{lastY=ev.clientY;const sibs=[...container.querySelectorAll(`[data-group="${group}"]`)].filter(x=>x!==row);let before=null;for(const s of sibs){const r=s.getBoundingClientRect();if(ev.clientY<r.top+r.height/2){before=s;break}}if(before){if(row.nextElementSibling!==before)container.insertBefore(row,before)}else if(sibs.length){const last=sibs[sibs.length-1];if(last.nextElementSibling!==row)last.after(row)}};
      // Listen on the whole document: moving the row in the DOM would end pointer capture on the handle.
      const doc=container.ownerDocument,pid=e.pointerId;
      const mv=ev=>{if(ev.pointerId===pid){ev.preventDefault();move(ev)}};
      const up=ev=>{if(ev&&ev.pointerId!==undefined&&ev.pointerId!==pid)return;win.cancelAnimationFrame(raf);row.classList.remove("dragging");doc.removeEventListener("pointermove",mv);doc.removeEventListener("pointerup",up);doc.removeEventListener("pointercancel",up)};
      doc.addEventListener("pointermove",mv,{passive:false});doc.addEventListener("pointerup",up);doc.addEventListener("pointercancel",up);
    });
  });
}
async function startOrderEdit(){
  orderEditing=true;$("orderBtn").textContent="Done";$("orderBtn").classList.add("active");$("orderResetBtn").hidden=false;
  browseMsg("Drag ≡ to reorder folders and songs, then tap Done.");setupOrderEditing();
  orderCanWrite=await withToken(checkCanWrite).catch(()=>false);
  if(orderEditing&&!orderCanWrite)browseMsg("Drag ≡ to reorder. You can view this folder but not edit it in Drive, so your order is saved on this device only.");
}
function stopOrderEditUI(){orderEditing=false;const b=$("orderBtn");if(b){b.textContent="Edit order";b.classList.remove("active")}if($("orderResetBtn"))$("orderResetBtn").hidden=true;$("folderList")?.classList.remove("editing")}
function finishOrderEdit(reset=false){
  const folderId=browseItems?.folderId||currentFolderId,list=$("folderList");
  const ids=reset?[]:[...list.querySelectorAll('[data-group="dir"]'),...list.querySelectorAll('[data-group="track"]')].map(r=>r.dataset.id);
  // Ask for Drive edit permission right away, inside the tap, when this person can write to the folder.
  const perm=(orderCanWrite&&!hasWriteScope())?ensureWriteScope():Promise.resolve();
  stopOrderEditUI();
  (async()=>{
    const apply=()=>{applyOrderEverywhere();renderFolderContents()};
    const keepLocal=()=>{if(ids.length)localOrder.folders[folderId]=ids;else delete localOrder.folders[folderId];saveLocalOrder()};
    if(orderCanWrite){
      try{
        await perm;browseMsg("Saving order to Drive…");
        await refreshOrder();
        if(ids.length)orderData.folders[folderId]=ids;else delete orderData.folders[folderId];
        await writeOrderFile();
        delete localOrder.folders[folderId];saveLocalOrder();
        apply();browseMsg(reset?"Back to A–Z for everyone.":"Order saved to Drive for everyone who uses this library.");
      }catch(e){console.warn(e);keepLocal();apply();browseMsg(`Couldn't save to Drive (${e.message}). Saved on this device for now.`)}
      return;
    }
    keepLocal();apply();
    browseMsg(reset?"Back to the shared order on this device.":"Order saved on this device. Only people who can edit this folder in Drive can change it for everyone.");
  })();
}
const TOKEN_KEY="mymusic_token_v1",AUTH_KEY="mymusic_drive_authorized";
function tokenValid(){return !!accessToken&&Date.now()<tokenExpiresAt-60000}
function saveToken(){try{localStorage.setItem(TOKEN_KEY,JSON.stringify({t:accessToken,e:tokenExpiresAt,s:grantedScopes}))}catch{}}
function loadToken(){try{const o=JSON.parse(localStorage.getItem(TOKEN_KEY)||"null");if(o&&o.t&&Date.now()<o.e-60000){accessToken=o.t;tokenExpiresAt=o.e;grantedScopes=o.s||"";hlog("token-loaded",`${Math.round((o.e-Date.now())/60000)} min left`);return true}hlog("token-loaded",o?"saved token has expired":"no saved token")}catch{}return false}
function authExpired(msg){hlog("token-expired",msg||"sign-in expired");accessToken=null;tokenExpiresAt=0;try{localStorage.removeItem(TOKEN_KEY)}catch{}showConnectScreen(msg||"Drive sign-in expired · tap a track or Reconnect")}
function saveLibrary(){try{localStorage.setItem(libCacheKey(ROOT()),JSON.stringify({savedAt:Date.now(),tracks}))}catch(e){console.warn("Library cache not saved",e)}const l=curLib();if(l){l.count=tracks.length;saveLibraries()}}
function loadLibrary(setQueue=true){try{const o=JSON.parse(localStorage.getItem(libCacheKey(ROOT()))||"null");if(o&&Array.isArray(o.tracks)&&o.tracks.length){tracks=o.tracks;if(setQueue)queue=[...tracks];const l=curLib();if(l&&l.count!==tracks.length){l.count=tracks.length;saveLibraries()}return true}}catch{}return false}
function showConnected(){$("welcome").hidden=true;$("library").hidden=false;$("connectBtn").textContent="Connected";hideResumePrompt()}
function requestToken(forceConsent){if(!tokenClient){alert("Google sign-in is still loading. Try again shortly.");return}if(authPending)return;hlog("token-request",`valid=${tokenValid()} left=${tokenExpiresAt?Math.round((tokenExpiresAt-Date.now())/60000)+" min":"no token"}`);authPending=true;tokenClient.requestAccessToken({prompt:forceConsent?"consent":""})}
function withToken(fn){
  if(tokenValid()){
    if(tokenExpiresAt-Date.now()<10*60000&&navigator.userActivation?.isActive)requestToken(false);
    return Promise.resolve().then(fn);
  }
  return new Promise((resolve,reject)=>{pendingActions.push({fn,resolve,reject});requestToken(false)});
}
function flushPending(err){const list=pendingActions;pendingActions=[];for(const a of list){if(err)a.reject(err);else Promise.resolve().then(a.fn).then(a.resolve,a.reject)}}
function initAuth(){if(!window.google?.accounts?.oauth2){setTimeout(initAuth,250);return}
tokenClient=google.accounts.oauth2.initTokenClient({client_id:CONFIG.CLIENT_ID,scope:"https://www.googleapis.com/auth/drive.readonly",
callback:async r=>{authPending=false;hlog(r.error?"token-error":"token-ok",r.error?`${r.error} ${r.error_description||""}`:`new token, ${Math.round((Number(r.expires_in)||3600)/60)} min`);if(r.error){if(scopeWaiter){scopeWaiter.rej(new Error("Drive edit permission wasn't granted"));scopeWaiter=null}if(tokenValid()){flushPending(new Error("Authorization cancelled"));return}authExpired("Drive connection needs attention. Please reconnect.");flushPending(new Error("Drive authorization failed"));return}
accessToken=r.access_token;tokenExpiresAt=Date.now()+(Number(r.expires_in)||3600)*1000;if(r.scope)grantedScopes=r.scope;saveToken();if(scopeWaiter){const w=scopeWaiter;scopeWaiter=null;hasWriteScope()?w.res():w.rej(new Error("Drive edit permission wasn't granted"))}try{localStorage.setItem(AUTH_KEY,"yes")}catch{}
showConnected();setStatus(tracks.length?`Connected · ${tracks.length} tracks`:"Connected");flushPending();if(!tracks.length||needsRescan())await scanLibrary();else{refreshOrder();tryPendingShare()}},
error_callback:e=>{authPending=false;hlog("token-popup-failed",e&&(e.type||e.message)||"");if(scopeWaiter){scopeWaiter.rej(new Error("The permission window was closed"));scopeWaiter=null}console.warn("Google sign-in",e);flushPending(new Error("Sign-in window was closed or blocked"));if(!tokenValid())showConnectScreen(tracks.length?"Tap a track or Reconnect to resume":undefined)}});
loadOrderCache();const hadLib=loadLibrary();if(hadLib){tracks=allSongsSort(tracks);queue=[...tracks];formatCounts();renderTracks()}
if(loadToken()){showConnected();setStatus(hadLib?`Connected · ${tracks.length} tracks`:"Connected");if(!hadLib||needsRescan())scanLibrary();else{refreshOrder();tryPendingShare()}return}
let authorized=false;try{authorized=localStorage.getItem(AUTH_KEY)==="yes"}catch{}
if(authorized&&hadLib)showConnectScreen("Tap a track or Reconnect to resume");else if(authorized)showConnectScreen("Tap Reconnect Drive to continue");else showConnectScreen()}
function connectDrive(){if(tokenValid()){showConnected();return}let authorized=false;try{authorized=localStorage.getItem(AUTH_KEY)==="yes"}catch{}requestToken(!authorized)}
$("connectBtn").onclick=connectDrive;$("welcomeConnectBtn").onclick=connectDrive;$("refreshBtn").onclick=()=>withToken(scanLibrary).catch(e=>setStatus(e.message));
if($("resumePrompt"))$("resumePrompt").onclick=()=>{const id=pendingResumeTrackId||(queue[currentIndex]?.id)||(queue[0]?.id);if(id)playTrackById(id);else connectDrive()};

// ---- Loudness leveling (rendered offline, played through the plain <audio> element) ----
const leveledCache=new Map(),envCache=new Map();
function encodeWav(buf){
  const ch=buf.numberOfChannels,len=buf.length,rate=buf.sampleRate,bytes=len*ch*2,ab=new ArrayBuffer(44+bytes),v=new DataView(ab);
  const w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
  w(0,"RIFF");v.setUint32(4,36+bytes,true);w(8,"WAVE");w(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);w(36,"data");v.setUint32(40,bytes,true);
  const data=[];for(let c=0;c<ch;c++)data.push(buf.getChannelData(c));
  let o=44;for(let i=0;i<len;i++)for(let c=0;c<ch;c++){const x=Math.max(-1,Math.min(1,data[c][i]));v.setInt16(o,x<0?x*32768:x*32767,true);o+=2}
  return new Blob([ab],{type:"audio/wav"});
}
// Level: measure loudness, then render a gain-adjusted + limited copy offline so it plays
// through the plain <audio> element (keeps playing with the screen off on iPhone).
async function levelBlob(id,blob){
  if(!levelEnabled)return blob;
  if(leveledCache.has(id))return leveledCache.get(id);
  const L0=Date.now();hlog("level-start",`${id.slice(0,8)} ${(blob.size/1048576).toFixed(1)} MB in`);
  const OCtx=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!OCtx)return blob;
  try{
    const decoded=await new OCtx(1,1,44100).decodeAudioData(await blob.arrayBuffer());
    const Ld=Date.now()-L0;
    if(decoded.duration>900){hlog("level-skip",`${id.slice(0,8)} is over 15 min (${formatTime(decoded.duration)}), played as-is`);return blob}
    const chd=decoded.getChannelData(0);let sumSq=0,count=0;const step=Math.max(1,Math.floor(chd.length/120000));
    for(let i=0;i<chd.length;i+=step){const x=chd[i];if(Math.abs(x)>0.005){sumSq+=x*x;count++}}
    const rms=count?Math.sqrt(sumSq/count):TARGET_RMS;
    const gain=rms>0.001?Math.min(3.0,Math.max(0.35,TARGET_RMS/rms)):1;
    gainCache.set(id,gain);
    try{const hop=0.05,win=Math.floor(decoded.sampleRate*hop),n=Math.ceil(chd.length/win),env=new Float32Array(n);
      for(let k=0;k<n;k++){let ss=0,c=0;for(let q=k*win,e=Math.min(chd.length,q+win);q<e;q+=4){ss+=chd[q]*chd[q];c++}env[k]=Math.sqrt(ss/Math.max(1,c))*Math.min(gain,2)}
      envCache.set(id,{hop,data:env});while(envCache.size>3)envCache.delete(envCache.keys().next().value)}catch{}
    let out=blob;
    if(Math.abs(gain-1)>=0.08){
      const off=new OCtx(decoded.numberOfChannels,decoded.length,decoded.sampleRate);
      const src=off.createBufferSource();src.buffer=decoded;
      const g=off.createGain();g.gain.value=gain;
      const comp=off.createDynamicsCompressor();comp.threshold.value=-1.5;comp.knee.value=6;comp.ratio.value=12;comp.attack.value=0.003;comp.release.value=0.15;
      src.connect(g);g.connect(comp);comp.connect(off.destination);src.start();
      out=encodeWav(await off.startRendering());
    }
    leveledCache.set(id,out);hlog("level-done",`${id.slice(0,8)} decode ${Ld} ms, total ${Date.now()-L0} ms, out ${(out.size/1048576).toFixed(1)} MB, gain ${gain.toFixed(2)}`);
    while(leveledCache.size>2)leveledCache.delete(leveledCache.keys().next().value);
    return out;
  }catch(e){console.warn("Level skipped",e);hlog("level-failed",`${id.slice(0,8)} ${e&&e.message} after ${Date.now()-L0} ms`);return blob}
}
// A media element that has been routed through Web Audio can't be un-routed; swap in a fresh one.
function initAudioToggles(){
  try{levelEnabled=localStorage.getItem(LEVEL_KEY)==="yes"}catch{}
  try{localStorage.removeItem("mymusic_xfade_v1")}catch{}
  updateToggleButtons();
}
// Level readout under the button (1.9.30): the dB change applied to the song that's playing, or OFF.
let levelBusyId=null;
function fmtDb(g){const a=Math.abs(g-1)>=0.08?g:1,d=20*Math.log10(a);return Math.abs(d)<0.05?"0.0 dB":`${d>0?"+":"−"}${Math.abs(d).toFixed(1)} dB`}
function updateLevelReadout(){const el=$("levelDb");if(!el)return;const cur=queue[currentIndex];let txt,off=false;
  if(!levelEnabled){txt="OFF";off=true}
  else if(!cur)txt="ON";
  else if(levelBusyId===cur.id)txt="…";
  else{const g=gainCache.get(cur.id);txt=g===undefined?"—":fmtDb(g)}
  el.textContent=txt;el.classList.toggle("off",off)}
function updateToggleButtons(){
  const lb=$("levelToggleBtn");if(lb){lb.setAttribute("aria-pressed",String(levelEnabled));lb.classList.toggle("lit",levelEnabled);lb.classList.toggle("latched",levelEnabled);lb.title=levelEnabled?"Level: on (matches loudness)":"Level: off"}
  updateLevelReadout();
}
function toggleLeveling(){
  levelEnabled=!levelEnabled;
  try{localStorage.setItem(LEVEL_KEY,levelEnabled?"yes":"no")}catch{}
  updateToggleButtons();
  leveledCache.clear();
  reapplyLevel();
}
// Re-process the song that's playing so Level is heard right away (same audio element: screen-off safe).
let currentRaw=null,levelJob=0;
async function reapplyLevel(){
  const job=++levelJob,raw=currentRaw,cur=queue[currentIndex];
  if(!raw||!cur||raw.id!==cur.id||!audio.src){setStatus(levelEnabled?"Level on":"Level off");updateLevelReadout();return}
  setStatus(levelEnabled?"Level on · adjusting this song…":"Level off · restoring this song…");
  if(levelEnabled){levelBusyId=raw.id;updateLevelReadout()}
  const blob=levelEnabled?await levelBlob(raw.id,raw.blob):raw.blob;
  if(job!==levelJob||queue[currentIndex]?.id!==raw.id)return;
  if(levelBusyId===raw.id)levelBusyId=null;updateLevelReadout();
  const t=audio.currentTime,wasPlaying=!audio.paused,old=currentObjectUrl;
  currentObjectUrl=URL.createObjectURL(blob);audio.src=currentObjectUrl;
  audio.addEventListener("loadedmetadata",()=>{try{audio.currentTime=t}catch{}if(wasPlaying)audio.play().catch(()=>{})},{once:true});
  audio.load();if(old)setTimeout(()=>URL.revokeObjectURL(old),2000);
  const g=gainCache.get(raw.id);
  setStatus(levelEnabled?(g&&Math.abs(g-1)>=.08?`Level on · ${g>1?"+":""}${(20*Math.log10(g)).toFixed(1)} dB on this song`:"Level on · this song is already at the target level"):"Level off");
}
async function prefetchNextTrack(){
  if(queue.length<2||currentIndex<0)return;
  const nextTrack=queue[(currentIndex+1)%queue.length];
  if(!nextTrack||standbyTrackId===nextTrack.id||prefetchedNextId===nextTrack.id)return;
  if(!tokenValid()){hlog("prefetch-skip","sign-in expired","skip");return}
  const P0=Date.now(),id=nextTrack.id;
  try{prefetchAbort=new AbortController()}catch{prefetchAbort=null}
  const sig=prefetchAbort?prefetchAbort.signal:undefined;
  try{
    prefetchedNextId=id;
    hlog("prefetch-start",`${id.slice(0,8)} at ${formatTime(audio.currentTime)} of current song`,"pf");
    const raw=await downloadFile(id,"song",sig);
    if(prefetchedNextId!==id)return;
    prefetchedBlob=raw;
    hlog("prefetch-done",`${id.slice(0,8)} ${(raw.size/1048576).toFixed(1)} MB in ${Date.now()-P0} ms`);
    const play=await levelBlob(id,raw);
    if(prefetchedNextId!==id)return;
    armStandby(id,play,raw);
    prepareArtFor(nextTrack).then(v=>hlog("art-prepared",`${id.slice(0,8)} next song's art ${v&&v.artId?"ready":"none in its folder"}`)).catch(err=>hlog("art-prepare-failed",err&&err.message||String(err)));
  }catch(e){
    if(e&&e.name==="AbortError"){hlog("prefetch-cancelled",id.slice(0,8));return}
    hlog("prefetch-fail",`${id.slice(0,8)} ${e&&e.message}`,"pff");prefetchedNextId=null;prefetchedBlob=null;
  }
}

async function driveList(parentId){let pageToken=null,all=[];do{const p=new URLSearchParams({q:`'${parentId}' in parents and trashed=false`,pageSize:"1000",orderBy:"name",fields:"nextPageToken,files(id,name,mimeType,size,modifiedTime,parents,shortcutDetails)"});if(pageToken)p.set("pageToken",pageToken);const res=await fetch(`https://www.googleapis.com/drive/v3/files?${p}`,{headers:{Authorization:`Bearer ${accessToken}`}});if(res.status===401){authExpired();throw new Error("Drive authorization expired ("+res.status+"). Please reconnect.")}if(!res.ok)throw new Error(`Drive API ${res.status}: ${await res.text()}`);const data=await res.json();all.push(...(data.files||[]));pageToken=data.nextPageToken}while(pageToken);return all}
function trackInfo(t){const p=t.path||[];let artist=p[0]||"Unknown Artist",release=p.length>1?p[p.length-1]:"Unsorted";if(!isDefaultLib()){const ln=curLib().name;if(p.length<2){artist=ln;release=p[0]||ln}}return{artist,release,title:t.name.replace(/\.[^.]+$/,"" ).replace(/^\d+[\s._-]+/,""),subtitle:`${artist} · ${release}`}}
async function walkFolder(id,path=[],seen=new Set(),pathIds=[]){if(seen.has(id))return[];seen.add(id);const items=await driveList(id),out=[];for(const f of items){if(f.mimeType==="application/vnd.google-apps.folder")out.push(...await walkFolder(f.id,[...path,f.name],seen,[...pathIds,f.id]));else if(f.mimeType==="application/vnd.google-apps.shortcut"&&f.shortcutDetails?.targetMimeType==="application/vnd.google-apps.folder")out.push(...await walkFolder(f.shortcutDetails.targetId,[...path,f.name],seen,[...pathIds,f.shortcutDetails.targetId]));else if(SUPPORTED.has(extOf(f.name)))out.push({...f,path,pathIds,parentId:id,extension:extOf(f.name)})}return out}
function formatCounts(){try{refreshHearts()}catch{}const n=curLib()?.name||"Library";$("counts").textContent=tracks.length?`${n} · ${tracks.length} audio files found`:`${n} · no songs loaded yet. Supported: MP3, WAV, M4A, AAC, FLAC, MP4.`}
function renderBreadcrumbs(){updateFolderShuffleBtn();const atRoot=folderStack.length<2;$("breadcrumbs").innerHTML=`<button type="button" class="crumb-back" aria-label="Back to the previous folder"${atRoot?" disabled":""}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>`+folderStack.map((f,i)=>`${i?'<span class="crumb-sep">›</span>':''}<button type="button" data-depth="${i}">${esc(f.name)}</button>`).join("");$("breadcrumbs").querySelectorAll("button[data-depth]").forEach(b=>b.onclick=()=>navigateTo(Number(b.dataset.depth)));const back=$("breadcrumbs").querySelector(".crumb-back");if(back&&!atRoot)back.onclick=()=>navigateTo(folderStack.length-2)}
const PICKER_TITLES={folders:"Browse folders",all:"All songs",recent:"Recent songs",hearts:"Hearted songs"};
function openPicker(mode="folders"){
  pickerMode=mode;
  $("folderModal").hidden=false;$("folderModal").ownerDocument.body.classList.add("folder-modal-open");
  $("folderModalTitle").textContent=PICKER_TITLES[mode]||"Browse folders";
  $("breadcrumbs").hidden=mode!=="folders";if($("folderShareBtn"))$("folderShareBtn").hidden=mode!=="folders";if($("folderShuffleBtn"))$("folderShuffleBtn").hidden=mode!=="folders";if($("orderBar"))$("orderBar").hidden=mode!=="folders";if($("heartsBar"))$("heartsBar").hidden=mode!=="hearts";disarmHeartsClear();updateHeartsBar();if(orderEditing)stopOrderEditUI();browseMsg("");
  $("pickerSearch").hidden=mode==="folders";$("pickerSearch").value="";
  ["folderToggle","allSongsBtn","recentBtn","heartsBtn"].forEach((id,k)=>{const b=$(id);if(b)b.setAttribute("aria-expanded",String(["folders","all","recent","hearts"][k]===mode))});
  if(mode==="folders")renderFolderContents();else renderPickerList();
}
function openFolderModal(){openPicker("folders")}
function pickerSongs(){
  if(pickerMode==="recent")return playHistory.map(findTrack).filter(Boolean);
  if(pickerMode==="hearts")return heartedTracks();
  return allSongsSort(tracks);
}
function renderPickerList(){
  const term=$("pickerSearch").value.trim().toLowerCase();
  const list=pickerSongs().filter(t=>{const i=trackInfo(t);return`${i.title} ${i.artist} ${i.release}`.toLowerCase().includes(term)});
  const cur=queue[currentIndex]?.id;
  $("folderList").innerHTML=list.length?list.map(t=>{const i=trackInfo(t);return`<button type="button" class="folder-track${t.id===cur?" current":""}" data-id="${esc(t.id)}"><span>♫</span><span class="ft-text"><span class="ft-title">${esc(i.title)}</span><span class="ft-meta">${esc(i.subtitle)}</span></span>${heartIconSpan(t.id)}${shareIconSpan(t.id)}<span>▶</span></button>`}).join(""):`<div class="folder-empty">${pickerMode==="recent"&&!term?"No recent songs yet. Play something and it will show up here.":pickerMode==="hearts"&&!term?"No hearted songs yet. Tap the heart on a song to save it here.":"No matching songs."}</div>`;
  $("folderList").querySelectorAll(".folder-track").forEach(b=>b.onclick=()=>{allSongsMode=pickerMode==="all";recentMode=pickerMode==="recent";setQueueForList(list,b.dataset.id);playTrackById(b.dataset.id);closeFolderModal()});
  wireShareButtons($("folderList"));wireHeartButtons($("folderList"));
}
function markPickerCurrent(){const cur=queue[currentIndex]?.id;($("folderList")?$("folderList").querySelectorAll(".folder-track"):[]).forEach(b=>b.classList.toggle("current",b.dataset.id===cur))}
function closeFolderModal(){if(orderEditing)stopOrderEditUI();browseMsg("");$("folderModal").hidden=true;disarmHeartsClear();["folderToggle","allSongsBtn","recentBtn","heartsBtn"].forEach(id=>{const b=$(id);if(b)b.setAttribute("aria-expanded","false")});$("folderModal").ownerDocument.body.classList.remove("folder-modal-open")}
function togglePlayerExpand(force){const next=typeof force==="boolean"?force:!document.body.classList.contains("player-expanded");document.body.classList.toggle("player-expanded",next);requestAnimationFrame(fitTitle);if($("expandBtn")){$("expandBtn").setAttribute("aria-expanded",String(next));$("expandBtn").innerHTML=next?ICONS.collapse:ICONS.expand;$("expandBtn").title=next?"Collapse player":"Expand player";$("expandBtn").setAttribute("aria-label",next?"Collapse player":"Expand player")}}
async function navigateTo(depth){if(orderEditing)stopOrderEditUI();browseMsg("");allSongsMode=false;recentMode=false;folderStack=folderStack.slice(0,depth+1);currentFolderId=folderStack.at(-1).id;currentFolderPath=folderStack.slice(1).map(x=>x.name);await renderFolderContents();renderTracks()}
async function enterFolder(f){if(orderEditing)stopOrderEditUI();browseMsg("");allSongsMode=false;recentMode=false;folderStack.push({id:f.id,name:f.name});currentFolderId=f.id;currentFolderPath=folderStack.slice(1).map(x=>x.name);await renderFolderContents();renderTracks()}
function renderFolderContents(){renderBreadcrumbs();$("folderList").innerHTML='<div class="folder-empty">Loading folder…</div>';return withToken(_renderFolderContents).catch(e=>{$("folderList").innerHTML=`<div class="folder-empty">${esc(e.message)} · tap Reconnect Drive</div>`})}
async function _renderFolderContents(){$("folderList").innerHTML='<div class="folder-empty">Loading folder…</div>';try{const items=await driveList(currentFolderId);const dirs=orderSort(currentFolderId,items.filter(f=>f.mimeType==="application/vnd.google-apps.folder"||(f.mimeType==="application/vnd.google-apps.shortcut"&&f.shortcutDetails?.targetMimeType==="application/vnd.google-apps.folder")),dirTargetId);const local=items.filter(f=>SUPPORTED.has(extOf(f.name))).map(f=>({...f,path:currentFolderPath,parentId:currentFolderId,extension:extOf(f.name)}));const localSorted=orderSort(currentFolderId,local);local.length=0;local.push(...localSorted);browseItems={folderId:currentFolderId,dirs,local};const rows=dirs.map(f=>`<button type="button" class="folder-row" data-group="dir" data-id="${esc(dirTargetId(f))}" data-name="${esc(f.name)}"><span class="drag-handle" aria-hidden="true"></span><span class="folder-icon">📁</span><span class="folder-label">${esc(f.name)}</span><span class="folder-count">Open ›</span></button>`).join("");$("folderList").innerHTML=(rows||'')+(local.length?`<div class="folder-section-label">TRACKS IN THIS FOLDER</div>`+local.map(t=>`<button type="button" class="folder-track${queue[currentIndex]?.id===t.id?" current":""}" data-group="track" data-id="${esc(t.id)}"><span class="drag-handle" aria-hidden="true"></span><span class="ft-note">♫</span><span class="track-title">${esc(trackInfo(t).title)}</span>${heartIconSpan(t.id)}${shareIconSpan(t.id)}<span>▶</span></button>`).join(""):'')||'<div class="folder-empty">This folder is empty.</div>';$("folderList").querySelectorAll(".folder-row").forEach(b=>b.onclick=()=>{if(orderEditing)return;enterFolder({id:b.dataset.id,name:b.dataset.name})});$("folderList").querySelectorAll(".folder-track").forEach(b=>b.onclick=()=>{if(orderEditing)return;setQueueForFolder(local,b.dataset.id);playTrackById(b.dataset.id);closeFolderModal()});wireShareButtons($("folderList"));wireHeartButtons($("folderList"));if($("folderSummary"))$("folderSummary").textContent=`${dirs.length} folders · ${local.length} tracks`;setupOrderEditing();updateShuffleBtn()}catch(e){console.error(e);$("folderList").innerHTML=`<div class="folder-empty">${esc(e.message)}</div>`}}
$("folderClose").onclick=closeFolderModal;$("folderModal").addEventListener("click",e=>{if(e.target.closest("[data-close-folder]"))closeFolderModal()});function onKey(e){if(e.key==="Escape"){if($("shuffleMenu")&&!$("shuffleMenu").hidden){closeShuffleMenu();return}if($("howtoModal")&&!$("howtoModal").hidden){if(howtoTopic){howtoTopic=null;renderHowTo()}else closeHowTo();return}if($("libModal")&&!$("libModal").hidden){closeLibraries();return}if(!$("folderModal").hidden)closeFolderModal();else if(!pipWin&&document.body.classList.contains("player-expanded"))togglePlayerExpand(false)}}document.addEventListener("keydown",onKey);
function shuffleArray(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// 1.9.46: shuffle has a scope — the whole library, or one folder together with every folder inside it.
// shuffleScope = null | {type:"all"|"folder", id, name, auto}. auto = the whole-library shuffle the app
// starts with on open; it ends the moment you pick a song yourself. A scope you choose yourself stays on
// while you pick songs inside it (the picked song plays first, then the rest of the scope, shuffled).
// Shuffle only reorders the playback queue; the folder lists on screen keep their normal order.
function canonicalTrack(t){return t&&(tracks.find(x=>x.id===t.id)||t)}
function inScope(t,scope){t=canonicalTrack(t);return!!(scope&&t&&(scope.type==="all"||t.parentId===scope.id||(t.pathIds||[]).includes(scope.id)))}
function scopeTracks(scope){return scope?tracks.filter(t=>inScope(t,scope)):[]}
function shuffledScopeQueue(scope,firstId){
  const all=scopeTracks(scope),first=firstId?all.find(t=>t.id===firstId)||canonicalTrack(queue.find(t=>t.id===firstId)):null;
  const rest=shuffleArray(all.filter(t=>!first||t.id!==first.id));
  return first?[first,...rest]:rest;
}
function setShuffleScope(scope,why){
  const was=shuffleScope;shuffleScope=scope;updateShuffleBtn();
  if(scope)hlog("shuffle-on",`${scope.type==="all"?"whole library":scope.name+" + subfolders"} · ${scopeTracks(scope).length} songs${scope.auto?" (on open)":""}`);
  else if(was)hlog("shuffle-off",why||"turned off");
}
function setQueueForFolder(list,pickedId){
  const folderId=list[0]?.parentId,ordered=orderSort(folderId,list);
  const picked=pickedId?canonicalTrack(ordered.find(t=>t.id===pickedId)||{id:pickedId}):null;
  if(shuffleScope&&!shuffleScope.auto&&picked&&inScope(picked,shuffleScope))queue=shuffledScopeQueue(shuffleScope,picked.id);
  else{if(shuffleScope)setShuffleScope(null,shuffleScope.auto?"you picked a song":"you picked a song outside it");queue=ordered}
  currentIndex=-1;prefetchedNextId=null;prefetchedBlob=null;clearStandby("new folder");
}
// Used by the All songs / Recent songs lists: same rule as a folder pick.
function setQueueForList(list,pickedId){
  const picked=canonicalTrack(list.find(t=>t.id===pickedId));
  if(shuffleScope&&!shuffleScope.auto&&picked&&inScope(picked,shuffleScope))queue=shuffledScopeQueue(shuffleScope,picked.id);
  else{if(shuffleScope)setShuffleScope(null,shuffleScope.auto?"you picked a song":"you picked a song outside it");queue=[...list]}
  currentIndex=-1;prefetchedNextId=null;prefetchedBlob=null;clearStandby("new list");
}
function folderShuffleScope(){const f=folderStack[folderStack.length-1],atRoot=folderStack.length<2;return atRoot?{type:"all",id:ROOT(),name:"Whole library"}:{type:"folder",id:f.id,name:f.name}}
function updateFolderShuffleBtn(){
  const b=$("folderShuffleBtn");if(!b)return;const sc=folderShuffleScope(),atRoot=sc.type==="all";
  const on=!!shuffleScope&&!shuffleScope.auto&&shuffleScope.type===sc.type&&(atRoot||shuffleScope.id===sc.id);
  b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false");
  const sp=b.querySelector("span");if(sp)sp.textContent=atRoot?"Shuffle all":"Shuffle folder";
  b.title=atRoot?"Shuffle your whole library":"Shuffle this folder and everything inside it";
}
function updateShuffleBtn(){
  updateFolderShuffleBtn();
  const b=$("shuffleBtn");if(!b)return;const on=!!shuffleScope;
  b.classList.toggle("active",on);b.setAttribute("aria-pressed",on?"true":"false");
  const label=on?`Shuffling ${shuffleScope.type==="all"?"whole library":shuffleScope.name+" + subfolders"}`:"Shuffle";
  b.title=label;b.setAttribute("aria-label",label);
}
// Turn a scope on (or switch scopes). Whatever is playing keeps playing and everything after it is drawn
// at random from the scope; if nothing is playing yet, a random song from the scope starts right away.
function chooseShuffleScope(scope,opts){
  const cur=canonicalTrack(queue[currentIndex]);const loaded=!!currentObjectUrl&&cur&&!(opts&&opts.restart);
  if(!scopeTracks(scope).length)return;
  setShuffleScope(scope);
  if(loaded&&inScope(cur,scope)){queue=shuffledScopeQueue(scope,cur.id);currentIndex=0}
  else{queue=shuffledScopeQueue(scope,null);currentIndex=-1}
  prefetchedNextId=null;prefetchedBlob=null;clearStandby("shuffle "+(scope.type==="all"?"all":"folder"));
  relaunchPick=null;updatePeek();markPickerCurrent();
  if(!(loaded&&inScope(cur,scope)))playTrackById(queue[0].id,false);
}
function turnShuffleOff(){
  const cur=canonicalTrack(queue[currentIndex]);setShuffleScope(null,"turned off");
  if(cur){queue=orderSort(cur.parentId,tracks.filter(t=>t.parentId===cur.parentId));currentIndex=queue.findIndex(t=>t.id===cur.id)}
  else{queue=allSongsSort(tracks);currentIndex=-1}
  prefetchedNextId=null;prefetchedBlob=null;clearStandby("shuffle off");updatePeek();markPickerCurrent();
}
// On open: shuffle the whole library and queue up a random song, until the user picks something.
function startShuffleOnOpen(){
  if(currentObjectUrl||currentIndex>=0||!tracks.length)return;
  const scope={type:"all",id:ROOT(),name:"Whole library",auto:true};
  setShuffleScope(scope);queue=shuffledScopeQueue(scope,null);currentIndex=0;
  const t=queue[0],i=trackInfo(t);
  $("trackTitle").textContent=i.title;$("trackSubtitle").textContent=i.subtitle;$("queueLabel").textContent=i.artist.toUpperCase();fitTitle();
  relaunchPick={id:t.id,pos:0};renderTracks();
  setStatus(`Shuffling your whole library · ${tracks.length} songs · tap play`);
}
// The menu behind the Shuffle button: Whole library, each folder the current song sits in (outermost
// first, each including its subfolders), and Off.
function shuffleMenuOptions(){
  const cur=canonicalTrack(queue[currentIndex]);
  const chain=cur?(cur.pathIds||[]).map((id,i)=>({id,name:(cur.path||[])[i]||"Folder"})):folderStack.slice(1).map(f=>({id:f.id,name:f.name}));
  const opts=[{type:"all",id:ROOT(),name:"Whole library"}];
  for(const f of chain)opts.push({type:"folder",id:f.id,name:f.name});
  return opts.map(o=>({...o,count:scopeTracks(o).length,direct:o.type==="folder"?tracks.filter(t=>t.parentId===o.id).length:0})).filter(o=>o.count>0);
}
function closeShuffleMenu(){const m=$("shuffleMenu");if(m)m.hidden=true;const b=$("shuffleBtn");if(b)b.setAttribute("aria-expanded","false")}
function openShuffleMenu(){
  const m=$("shuffleMenu"),b=$("shuffleBtn");if(!m||!b)return;
  if(!tracks.length){setStatus("Load a library first, then shuffle");return}
  const sameScope=o=>shuffleScope&&shuffleScope.type===o.type&&(o.type==="all"||shuffleScope.id===o.id);
  m.innerHTML=`<div class="shuffle-menu-head">Shuffle</div>`+shuffleMenuOptions().map(o=>`<button type="button" class="shuffle-opt${sameScope(o)?" on":""}" data-type="${o.type}" data-id="${esc(o.id)}" data-name="${esc(o.name)}"><span class="so-dot" aria-hidden="true"></span><span class="so-text"><span class="so-name">${esc(o.name)}</span><small>${o.count} songs${o.type==="folder"&&o.count>o.direct?" · includes subfolders":""}</small></span></button>`).join("")+(shuffleScope?`<button type="button" class="shuffle-opt shuffle-off" data-type="off"><span class="so-dot" aria-hidden="true"></span><span class="so-text"><span class="so-name">Shuffle off</span><small>back to normal order</small></span></button>`:"");
  const r=b.getBoundingClientRect(),W=Math.min(300,innerWidth-16);
  m.style.width=W+"px";m.style.top=Math.round(r.bottom+6)+"px";m.style.left=Math.round(Math.min(Math.max(8,r.right-W),innerWidth-W-8))+"px";
  m.hidden=false;b.setAttribute("aria-expanded","true");
}
function renderTracks(){updatePeek();markPickerCurrent()}
async function scanLibrary(){if(!accessToken||scanBusy)return;scanBusy=true;setStatus("Scanning Drive…");$("refreshBtn").disabled=true;const lib=curLib();try{try{const meta=await driveGet(ROOT());if(meta&&meta.name&&(lib.name!==meta.name||lib.pending)){lib.name=meta.name;lib.pending=false;saveLibraries()}}catch(err){if(err.status===404||err.status===403){const e2=new Error(NO_ACCESS_MSG(lib.name));e2.noAccess=true;throw e2}throw err}tracks=await walkFolder(ROOT());loadOrderCache();tracks=allSongsSort(tracks);queue=[...tracks];currentIndex=-1;if(shuffleScope)setShuffleScope(null,"library rescanned");folderStack=[{id:ROOT(),name:lib.name}];currentFolderId=ROOT();currentFolderPath=[];allSongsMode=false;recentMode=false;saveLibrary();updateLibraryUI();refreshOrder();formatCounts();renderTracks();setStatus(`Library scan complete · ${tracks.length} tracks`);tryPendingShare();if(!$("folderModal").hidden){if(pickerMode==="folders")renderFolderContents();else renderPickerList()}}catch(e){console.error(e);if(e.noAccess){tracks=[];formatCounts();setStatus(e.message);pendingShareTrackId=null}else{setStatus("Drive connection needs attention");if(tokenValid())alert("Couldn't scan this library.\n\n"+e.message)}}finally{scanBusy=false;$("refreshBtn").disabled=false}}
function showAllSongs(){openPicker("all")}
$("pickerSearch").addEventListener("input",()=>{if(pickerMode!=="folders")renderPickerList()});

function onDocClick(event){
  const libB=event.target.closest("#librariesBtn");
  if(libB){event.preventDefault();openLibraries();return}
  if(event.target.closest("#libClose,[data-close-lib]")){event.preventDefault();closeLibraries();return}
  if(event.target.closest("#howtoBtn")){event.preventDefault();openHowTo();return}
  if(event.target.closest("#howtoClose,[data-close-howto]")){event.preventDefault();closeHowTo();return}
  if(event.target.closest("#howtoBack")){event.preventDefault();howtoTopic=null;renderHowTo();return}
  {const tb=event.target.closest(".howto-topic-btn");if(tb){event.preventDefault();howtoTopic=tb.dataset.topic;renderHowTo();return}}
  const la=event.target.closest("#libList [data-act]");
  if(la){event.preventDefault();const id=la.closest(".lib-row").dataset.id,act=la.dataset.act;
    if(act==="pick"){if(id!==currentLibId)switchLibrary(id);closeLibraries()}
    else if(act==="remove")removeLibrary(id);
    else if(act==="share"){const l=libraries.find(x=>x.id===id),u=shareUrl(id);copyText(u).then(ok=>libMsg(ok?`Link to “${l.name}” copied.`:`Copy this link: ${u}`))}
    return}
  if(event.target.closest("#folderShuffleBtn")){if(typeof orderEditing!=="undefined"&&orderEditing)return;chooseShuffleScope(folderShuffleScope(),{restart:true});if(shuffleScope)closeFolderModal();return}
  const sfb=event.target.closest("#shuffleBtn");
  if(sfb){event.preventDefault();const m=$("shuffleMenu");if(m&&!m.hidden)closeShuffleMenu();else openShuffleMenu();return}
  const sop=event.target.closest(".shuffle-opt");
  if(sop){event.preventDefault();closeShuffleMenu();if(sop.dataset.type==="off")turnShuffleOff();else chooseShuffleScope({type:sop.dataset.type,id:sop.dataset.id,name:sop.dataset.name});return}
  if($("shuffleMenu")&&!$("shuffleMenu").hidden&&!event.target.closest("#shuffleMenu"))closeShuffleMenu();
  const ob=event.target.closest("#orderBtn");
  if(ob){event.preventDefault();if(orderEditing)finishOrderEdit(false);else startOrderEdit();return}
  const orr=event.target.closest("#orderResetBtn");
  if(orr){event.preventDefault();finishOrderEdit(true);return}
  const fs=event.target.closest("#folderShareBtn");
  if(fs){event.preventDefault();const f=folderStack[folderStack.length-1],u=shareUrl(f.id),lbl=fs.querySelector("span");
    copyText(u,fs.ownerDocument).then(ok=>{if(lbl){lbl.textContent=ok?"Copied":"Copy failed";setTimeout(()=>lbl.textContent="Share",1800)}if(!ok)setStatus("Share link: "+u)});return}
  const pop=event.target.closest("#popoutBtn");
  if(pop){event.preventDefault();openPopout();return}
  const ret=event.target.closest("#pipReturnBtn");
  if(ret){event.preventDefault();closePopout();return}
  const browse=event.target.closest("#folderToggle, #expandedBrowseBtn");
  if(browse){
    event.preventDefault();
    openPicker("folders");
    return;
  }
  if(event.target.closest("#heartsBtn")){event.preventDefault();showHeartedSongs();return}
  if(event.target.closest("#heartBtn")){event.preventDefault();const ht=queue[currentIndex];if(!ht){setStatus("Nothing playing to heart yet");return}toggleHeart(ht.id);return}
  if(event.target.closest("#heartsPlayBtn")){event.preventDefault();playHearted();return}
  if(event.target.closest("#heartsClearBtn")){event.preventDefault();onHeartsClearTap();return}
  const rec=event.target.closest("#recentBtn");
  if(rec){event.preventDefault();showRecentSongs();return}
  const pp=event.target.closest("#peekPrev");
  if(pp){event.preventDefault();goBackToLastPlayed();return}
  const pn=event.target.closest("#peekNext");
  if(pn){event.preventDefault();playNext(false);return}
  const all=event.target.closest("#allSongsBtn");
  if(all){
    event.preventDefault();
    showAllSongs();
    return;
  }
  const exp=event.target.closest("#expandBtn");
  if(exp){
    event.preventDefault();
    togglePlayerExpand();
    return;
  }
  const lvl=event.target.closest("#levelToggleBtn");
  if(lvl){
    event.preventDefault();
    toggleLeveling();
    return;
  }
}
document.addEventListener("click",onDocClick);
$("libAddForm").addEventListener("submit",e=>{e.preventDefault();addLibrary($("libAddInput").value)});
// ---- Pop-out player (Document Picture-in-Picture) ----
const PIP_OK="documentPictureInPicture" in window;
if(PIP_OK&&$("popoutBtn"))$("popoutBtn").hidden=false;
async function openPopout(){
  if(!PIP_OK)return;
  if(pipWin&&!pipWin.closed){pipWin.focus();return}
  const player=$("player");if(!player)return;
  const wasExpanded=document.body.classList.contains("player-expanded");
  let w;
  const PIP_W=390,PIP_H=768;let size=null;
  try{const v=JSON.parse(localStorage.getItem("mymusic_pip_size")||"null");if(v&&v.w>=200&&v.h>=400)size=v}catch{}
  if(!size){const h=Math.max(480,Math.round((screen.availHeight||900)*0.9));size={w:Math.round(h*PIP_W/pipDesignH),h}}
  try{w=await documentPictureInPicture.requestWindow({width:size.w,height:size.h})}catch(e){console.warn("Pop-out refused",e);setStatus("Couldn't open the pop-out window");return}
  pipWin=w;pipPlayer=player;const d=w.document;
  // styles + fonts
  document.querySelectorAll('link[rel="stylesheet"],style').forEach(n=>{const c=n.cloneNode(true);if(c.tagName==="LINK")c.href=n.href;d.head.appendChild(c)});
  const meta=d.createElement("meta");meta.name="viewport";meta.content="width=device-width,initial-scale=1";d.head.appendChild(meta);
  d.title="Hi-Fi45";
  d.body.className="player-expanded in-pip";
  // shared SVG defs (soft ink filter for the button icons)
  const defs=document.querySelector("#ink")?.closest("svg");if(defs)d.body.appendChild(defs.cloneNode(true));
  // absolute image URLs before moving into the new document
  player.querySelectorAll("img").forEach(i=>{if(i.getAttribute("src")&&!/^(blob:|data:)/.test(i.getAttribute("src")))i.src=i.src});
  if(wasExpanded)togglePlayerExpand(false);
  $("pipPlaceholder").hidden=false;
  d.body.appendChild(player);
  const modal=document.getElementById("folderModal");if(modal){closeFolderModal();pipModalHome={el:modal,parent:modal.parentNode,next:modal.nextSibling};d.body.appendChild(modal)}
  d.addEventListener("keydown",onKey);
  fitPipLayout(w);[60,200,500,1000].forEach(t=>setTimeout(()=>fitPipLayout(w),t));
  let saveT=0;w.addEventListener("resize",()=>{fitPipLayout(w);clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem("mymusic_pip_size",JSON.stringify({w:w.innerWidth,h:w.innerHeight}))}catch{}},400)});
  d.addEventListener("click",onDocClick);
  w.addEventListener("resize",()=>w.requestAnimationFrame(fitTitle));
  pipRestored=false;
  w.addEventListener("pagehide",()=>restorePlayer(wasExpanded),{once:true});
  clearInterval(pipWatch);pipWatch=setInterval(()=>{if(!pipWin||pipWin.closed)restorePlayer(wasExpanded)},700);
  restartVu();
  w.requestAnimationFrame(fitTitle);
}
// Scale the fixed 390×768 phone layout to fit the pop-out window; extra space becomes background.
function fitPipLayout(w,tries=0){
  if(!w||w.closed)return;
  if(!(w.innerWidth>50&&w.innerHeight>50)){if(tries<40)setTimeout(()=>fitPipLayout(w,tries+1),50);return}
  const root=w.document.documentElement,p=w.document.getElementById("player");
  root.style.zoom="1";
  let H=768;if(p){p.style.height="auto";H=Math.max(600,Math.ceil(p.scrollHeight)+1);p.style.height=H+"px";pipDesignH=H}
  const z=Math.max(.4,Math.min(w.innerWidth/390,w.innerHeight/H));
  root.style.zoom=String(z);
  w.requestAnimationFrame(fitTitle);
}
let pipRestored=true,pipWatch=0;
function restorePlayer(reExpand){
  if(pipRestored)return;pipRestored=true;clearInterval(pipWatch);
  const player=pipPlayer,ph=document.getElementById("pipPlaceholder");
  pipWin=null;pipPlayer=null;
  try{if(player&&!document.getElementById("player")){if(ph&&ph.parentNode)ph.after(player);else document.body.appendChild(player)}}catch(e){console.error("Restore player",e);try{document.body.appendChild(player)}catch{}}
  try{if(player)player.style.height=""}catch{}
  if(ph)ph.hidden=true;
  try{if(pipModalHome){const m=pipModalHome.el;m.hidden=true;const par=pipModalHome.parent||document.body,nx=pipModalHome.next;if(nx&&nx.parentNode===par)par.insertBefore(m,nx);else par.appendChild(m)}}catch(e){console.error("Restore picker",e);try{document.body.appendChild(pipModalHome.el)}catch{}}
  pipModalHome=null;document.body.classList.remove("folder-modal-open");
  try{restartVu()}catch{}
  if(reExpand&&document.getElementById("player"))togglePlayerExpand(true);
  requestAnimationFrame(fitTitle);
}
function closePopout(){const w=pipWin;if(!w)return;restorePlayer(false);try{w.close()}catch{}}

window.HiFi45App=window.Drive45App=window.MyMusicApp=Object.freeze({
  openFolderModal,
  openPicker,
  closeFolderModal,
  showAllSongs,
  showRecentSongs,
  togglePlayerExpand,
  toggleLeveling,
  getLog:logText,
  getHearts:()=>[...getHearts()],
  getStandby:()=>({standbyTrackId,standbyReady,readyState:otherAudio().readyState,primed:audioPrimed}),
  getQueue:()=>queue.map(t=>({id:t.id,name:t.name})),getShuffle:()=>shuffleScope&&{...shuffleScope},
  showLog,
  clearLog,
  getNavigationState:()=>({
    browseButton:!!$("folderToggle"),
    expandedBrowseButton:!!$("expandedBrowseBtn"),
    allSongsButton:!!$("allSongsBtn"),
    expandButton:!!$("expandBtn"),
    playerExpanded:document.body.classList.contains("player-expanded"),
    modalHidden:$("folderModal")?.hidden,
    levelEnabled,
    trackCount:tracks.length,
    allSongsMode,
    recentMode,
    historyCount:playHistory.length,
    currentFolderId
  })
});
async function downloadFile(id,kind="song",signal){
  const t0=Date.now(),sid=`${kind} ${String(id).slice(0,8)}`,ck=kind+id;hlog("dl-start",sid,"dls"+ck);
  const url=`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`;
  // 1.9.45: the field event log showed the handful of failures all land on the library's two BIGGEST files
  // (20+ MB) — every smaller file succeeds on the first try, every time. A connection that's briefly flaky
  // is far more likely to hit a long multi-second transfer than a quick one. 1.9.45's retry still restarted
  // each failed file from byte zero, so a drop late into a big download kept losing all the progress it had
  // made. This now reads the body manually and, on a drop, resumes with an HTTP Range request for just the
  // remaining bytes instead of starting over — so partial progress survives across retries.
  const MAX_TRIES=5;
  let chunks=[],received=0,mime="";
  for(let attempt=1;attempt<=MAX_TRIES;attempt++){
    try{
      const headers={Authorization:`Bearer ${accessToken}`};
      if(received>0)headers.Range=`bytes=${received}-`;
      const r=await fetch(url,{headers,signal});
      if(r.status===401){hlog("dl-fail",`${sid} status 401 (sign-in expired)`,"dlf"+ck);authExpired();const e=new Error("Drive authorization expired. Please reconnect.");e.noRetry=true;throw e}
      if(!r.ok&&r.status!==206){let why="";try{why=((await r.text()).match(/"reason":\s*"([^"]+)"/)||[])[1]||""}catch{}hlog("dl-fail",`${sid} status ${r.status} ${why} after ${Date.now()-t0} ms`,"dlf"+ck);const e=new Error(`Couldn't download file (${r.status})`);e.noRetry=true;throw e}
      if(r.status!==206&&received>0){chunks=[];received=0} // server didn't honor the Range request: start clean rather than risk duplicated bytes
      if(r.headers.get("content-type"))mime=r.headers.get("content-type");
      const reader=r.body.getReader();
      while(true){const{done,value}=await reader.read();if(done)break;chunks.push(value);received+=value.length}
      if(signal&&signal.aborted){hlog("dl-cancelled",sid,"dlc"+ck);throw new DOMException("aborted","AbortError")}
      const b=new Blob(chunks,mime?{type:mime}:undefined);
      hlog("dl-ok",`${sid} ${(b.size/1048576).toFixed(1)} MB in ${Date.now()-t0} ms${attempt>1?` (resumed after ${attempt-1} drop${attempt>2?"s":""})`:""}`);
      return b;
    }catch(e){
      if((e&&e.name==="AbortError")||(signal&&signal.aborted)){hlog("dl-cancelled",sid,"dlc"+ck);throw(e&&e.name==="AbortError")?e:new DOMException("aborted","AbortError")}
      if(e&&e.noRetry)throw e;
      if(attempt<MAX_TRIES){
        hlog("dl-retry",`${sid} attempt ${attempt} dropped at ${(received/1048576).toFixed(1)} MB: ${e&&e.message} — resuming`,"dlr"+ck);
        await new Promise(res=>setTimeout(res,600*attempt));
        continue;
      }
      hlog("dl-fail",`${sid} gave up after ${attempt} attempts (had ${(received/1048576).toFixed(1)} MB): ${e&&e.message} after ${Date.now()-t0} ms`,"dlf"+ck);
      throw e;
    }
  }
}
// Cover art: keep the current picture until the next one is ready (no flash of the default art between songs).
let currentArtId=null,artJob=0;
function showNoArt(){if(currentArtUrl){URL.revokeObjectURL(currentArtUrl);currentArtUrl=null}currentArtId=null;$("artwork").hidden=true;$("artPlaceholder").hidden=false}
function blobToDataUrl(blob){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)})}
// 1.9.39: the on-screen <img> can use the original art blob at full size/aspect, but what we hand to
// MediaSession for the car is a different story — Tesla (and most cars) get this over Bluetooth AVRCP's
// cover-art transfer, which is far stricter than the iPhone's own lock screen about image size/aspect.
// A big or non-square JPEG can display fine on the lock screen yet simply never arrive at the car.
// So: always shrink+crop to a small square JPEG before it goes anywhere near MediaMetadata.
const ART_MEDIASESSION_SIZE=512;
let currentArtSet=[];
function artList(){return currentArtSet.length?currentArtSet.map(a=>({src:a.src,sizes:a.sizes,type:a.type})):[]}
async function makeArtSet(blob){ // 1.9.52: builds the car/lock-screen art set for one image; the caller decides when it goes live
  let stamp=null;
  try{
    const bmp=await createImageBitmap(blob);
    const srcW=bmp.width,srcH=bmp.height,set=[],note=[];stamp=Date.now().toString(36)+(++artServeSeq);artStampsLive.add(stamp);
    // 1.9.50: publish several sizes (the car picks the one it wants) as real https URLs on this site;
    // data: is only the fallback when the service worker isn't ready.
    for(const S of [512,256,128]){
      const canvas=document.createElement("canvas");canvas.width=S;canvas.height=S;
      const ctx=canvas.getContext("2d"),scale=Math.max(S/srcW,S/srcH),w=srcW*scale,h=srcH*scale;
      ctx.drawImage(bmp,(S-w)/2,(S-h)/2,w,h);
      const outBlob=await new Promise(res=>canvas.toBlob(res,"image/jpeg",0.85));if(!outBlob)continue;
      const served=await serveArtFromSite(outBlob,stamp,S);
      set.push({src:served||await blobToDataUrl(outBlob),sizes:`${S}x${S}`,type:"image/jpeg"});note.push(`${S}:${Math.round(outBlob.size/1024)}KB${served?"":"(data)"}`);
    }
    if(bmp.close)bmp.close();
    hlog("art-resized",`${srcW}x${srcH} -> ${note.join(", ")} jpeg, ready as ${set[0]&&set[0].src.startsWith("data:")?"data: URL (service worker not ready)":"site URLs"}`);
    return{set,stamp};
  }catch(e){hlog("art-resize-failed",e&&e.message||String(e));if(stamp)artStampsLive.delete(stamp);return{set:[],stamp:null}}
}
const ART_CACHE="hifi45-art";let artServeSeq=0;
async function serveArtFromSite(blob,stamp,S){
  try{
    if(!("caches"in window)||!navigator.serviceWorker||!navigator.serviceWorker.controller)return null;
    const url=new URL(`./__art/a${stamp}-${S}.jpg`,location.href).href;
    const c=await caches.open(ART_CACHE);
    await c.put(url,new Response(blob,{headers:{"Content-Type":"image/jpeg"}}));
    const check=await fetch(url,{cache:"no-store"});
    if(!check.ok||!(check.headers.get("content-type")||"").includes("image"))return null;
    return url;
  }catch(e){hlog("art-url-failed",e&&e.message||String(e));return null}
}
// 1.9.52: art is kept for the last few folders (the song playing and the one coming up), so a track swap
// can put the new song's art into its very first Now Playing card instead of sending the old art first.
const artStampsLive=new Set(),artByFolder=new Map(); // parentId -> Promise<{artId,set,blob,stamp}>
async function pruneArtCache(){try{const c=await caches.open(ART_CACHE);for(const k of await c.keys()){const m=k.url.match(/\/a([^/-]+)-\d+\.jpg/);if(!m||!artStampsLive.has(m[1]))c.delete(k).catch(()=>{})}}catch{}}
function prepareArtFor(track){
  const key=track&&track.parentId;if(!key)return Promise.resolve(null);
  let p=artByFolder.get(key);
  if(p){artByFolder.delete(key);artByFolder.set(key,p);return p} // most recently used goes last
  p=(async()=>{
    const files=await driveList(key);
    const art=files.find(f=>/\.(jpe?g|png|webp)$/i.test(f.name));
    if(!art)return{artId:null,set:[],blob:null,stamp:null};
    const blob=await downloadFile(art.id,"art");
    const r=await makeArtSet(blob);
    return{artId:art.id,set:r.set,blob,stamp:r.stamp};
  })();
  artByFolder.set(key,p);
  p.then(v=>{p.value=v;pruneArtCache()},()=>{if(artByFolder.get(key)===p)artByFolder.delete(key)});
  while(artByFolder.size>4){const k=artByFolder.keys().next().value,ev=artByFolder.get(k);artByFolder.delete(k);
    ev.then(v=>{if(v&&v.stamp&&![...artByFolder.values()].includes(ev)){artStampsLive.delete(v.stamp);pruneArtCache()}},()=>{})}
  return p;
}
function artReadyFor(track){const p=track&&track.parentId&&artByFolder.get(track.parentId);return p&&p.value||null}
function showArtEntry(e){ // on-screen art plus the set the next Now Playing card will carry
  if(!e||!e.artId){currentArtSet=[];currentArtDataUrl=null;showNoArt();return}
  if(e.artId!==currentArtId||!currentArtUrl){const old=currentArtUrl;currentArtUrl=URL.createObjectURL(e.blob);currentArtId=e.artId;$("artwork").src=currentArtUrl;$("artwork").hidden=false;$("artPlaceholder").hidden=true;if(old)setTimeout(()=>URL.revokeObjectURL(old),1500)}
  currentArtSet=e.set;currentArtDataUrl=e.set[0]?e.set[0].src:null;
}
async function loadArtwork(track){const job=++artJob;
  let e=null;try{e=await prepareArtFor(track)}catch(err){if(job===artJob)hlog("art-failed",err&&err.message||String(err));return}
  if(job!==artJob)return;
  const changed=e&&e.artId?e.set!==currentArtSet:currentArtSet.length>0;
  showArtEntry(e);
  if(changed)refreshMediaSessionArt(track);
}
function refreshMediaSessionArt(track){ // the car/lock screen read artwork from the MediaMetadata; add it once it's ready
  if(!("mediaSession"in navigator)||!navigator.mediaSession.metadata)return;
  if(track&&publishedTrackId!==track.id)return; // 1.9.52: never put a new song's art on the old song's card; it goes in when the new card is published
  const m=navigator.mediaSession.metadata;
  navigator.mediaSession.metadata=new MediaMetadata({title:m.title,artist:m.artist,album:m.album,artwork:currentArtDataUrl?artList():[]});
  hlog("now-playing",`${m.title} | art added late: ${artDesc()} | ${audioStateLine()}`);
  setMediaSessionState(); // a metadata swap shouldn't leave the play/pause state behind
}
function swapToStandby(id,opts={}){
  const idx=queue.findIndex(t=>t.id===id);if(idx<0)return Promise.resolve();
  const el=otherAudio(),t=queue[idx],i=trackInfo(t),t0=Date.now(),rs=el.readyState,old=audio,oldUrl=currentObjectUrl;
  // 1.9.50: a swap is a newer choice too — cancel any song still loading, or it finishes a moment later and
  // overwrites this one on the same player (seen in the car log: skip to Red Chairs, Combat Zone snaps back).
  playGen++;try{if(playAbort)playAbort.abort()}catch{}playAbort=null;cancelCarNudge();artJob++;
  currentIndex=idx;audio=el;                      // reassign first: the old element's pause/error events are then ignored
  currentObjectUrl=standbyObjectUrl;currentRaw={id,blob:standbyRaw};
  standbyTrackId=null;standbyRaw=null;standbyReady=false;standbyObjectUrl=null;
  prefetchedNextId=null;prefetchedBlob=null;
  swapPlaying=true;                               // 1.9.50: the car must never be told "paused" in the gap before play() resolves
  const p=el.play();                              // nothing awaited before this
  try{old.pause()}catch{}
  $("trackTitle").textContent=i.title;$("trackSubtitle").textContent=i.subtitle;$("queueLabel").textContent=i.artist.toUpperCase();fitTitle();
  hideResumePrompt();if(!opts.noHistory)pushHistory(t.id);setStatus("Playing");renderTracks();
  // 1.9.52: the Now Playing card used to go out here, before the new song had started and still carrying the
  // old song's art. Now the art prepared during the prefetch is put in place first, and the card is published
  // once play() resolves, so the car's first look at the new song is the whole thing: title, art, playing.
  const readyArt=artReadyFor(t);if(readyArt)showArtEntry(readyArt);else{currentArtSet=[];currentArtDataUrl=null} // no art yet beats the last album's art
  if(levelBusyId){levelBusyId=null}updateLevelReadout();
  if(!readyArt)loadArtwork(t).catch(()=>{});
  setTimeout(()=>{try{if(oldUrl&&old.src===oldUrl){old.removeAttribute("src");old.load()}}catch{}if(oldUrl)URL.revokeObjectURL(oldUrl)},1500);
  return Promise.resolve(p).then(()=>{
    swapPlaying=false;
    hlog("track-swap",`${i.title} | played from the spare player in ${Date.now()-t0} ms (readyState ${rs}), art ${readyArt?"ready in advance":"still loading"}`);
    if(audio===el){updateMediaSession(t,i);scheduleNowPlayingKicks();scheduleSilentStateNudge("track change")}
    setMediaSessionState();
                            // audio.paused/duration are only settled once play() resolves
    if(!prefetchedNextId&&!standbyTrackId)prefetchNextTrack();
  }).catch(e=>{
    swapPlaying=false;
    hlog("swap-failed",`${i.title} | ${e&&e.name} after ${Date.now()-t0} ms`);
    if(e&&e.name==="NotAllowedError"){setPlayIcon("play");setStatus("Ready · tap play to start");if(audio===el)updateMediaSession(t,i);return}
    return _playTrackById(id,opts);               // fall back to the normal load
  });
}
function playTrackById(id,fromAutoplay=false,opts={}){
  if(!fromAutoplay)cancelCarNudge();
  if(canSwapTo(id))return swapToStandby(id,opts);   // already decoded: no token and no network needed
  if(fromAutoplay&&!tokenValid()){
    hlog("autoplay-blocked","next song needs a new sign-in (token expired) — playback stops here");
    const idx=queue.findIndex(t=>t.id===id);
    if(idx>=0){currentIndex=idx;const t=queue[idx],i=trackInfo(t);$("trackTitle").textContent=i.title;$("trackSubtitle").textContent=i.subtitle;$("queueLabel").textContent=i.artist.toUpperCase();renderTracks()}
    setPlayIcon("play");
    setStatus("Drive sign-in expired · tap to continue");
    showResumePrompt(id);
    return Promise.resolve();
  }
  hideResumePrompt();
  return withToken(()=>_playTrackById(id,opts)).catch(e=>{console.warn(e);hlog("play-signin-failed",e&&e.message);setPlayIcon("play");setStatus("Drive sign-in needed · tap to continue");showResumePrompt(id)});
}
async function _playTrackById(id,opts={}){const idx=queue.findIndex(t=>t.id===id);if(idx<0)return;currentIndex=idx;relaunchPick=null;
  const gen=++playGen;try{if(playAbort)playAbort.abort()}catch{}playAbort=new AbortController();const sig=playAbort.signal;
  try{if(prefetchAbort)prefetchAbort.abort()}catch{}prefetchAbort=null;
  let already=null;                                   // already downloaded by the prefetch? then don't fetch it again
  if(standbyTrackId===id&&standbyRaw)already=standbyRaw;
  else if(prefetchedNextId===id&&prefetchedBlob)already=prefetchedBlob;
  clearStandby("another song was chosen");
  prefetchedNextId=null;prefetchedBlob=null;const t=queue[idx],i=trackInfo(t);$("trackTitle").textContent=i.title;$("trackSubtitle").textContent=i.subtitle;$("queueLabel").textContent=i.artist.toUpperCase();fitTitle();setPlayIcon("loading");setStatus("Loading track…");const T0=Date.now();if(levelEnabled)levelBusyId=t.id;updateLevelReadout();try{const pf=prefetchedNextId===t.id?(prefetchedBlob?"ready":"still downloading"):"none";hlog("track-load",`${i.title} | next-song prefetch: ${pf}`);if(already)hlog("reuse-download",`${i.title} | already downloaded, no second download`);
    const blobPromise=already?Promise.resolve(already):downloadFile(t.id,"song",sig);let [blob]=await Promise.all([blobPromise,loadArtwork(t).catch(err=>{console.warn("Artwork unavailable",err)})]);const T1=Date.now();if(gen!==playGen){hlog("track-superseded",`${i.title} | you moved on before it finished`,"sup");return}currentRaw={id:t.id,blob};blob=await levelBlob(t.id,blob);const T2=Date.now();if(gen!==playGen){hlog("track-superseded",`${i.title} | you moved on before it finished`,"sup");return}if(levelBusyId===t.id)levelBusyId=null;updateLevelReadout();if(currentObjectUrl)URL.revokeObjectURL(currentObjectUrl);currentObjectUrl=URL.createObjectURL(blob);audio.src=currentObjectUrl;audio.load();if(opts.startAt>0){await new Promise(res=>{if(audio.readyState>=1)return res();audio.addEventListener("loadedmetadata",res,{once:true});setTimeout(res,3000)});if(gen!==playGen)return;try{audio.currentTime=opts.startAt}catch{}}await audio.play();hlog("track-play",`${i.title} | download ${T1-T0} ms, level ${T2-T1} ms, total ${Date.now()-T0} ms`);if(!prefetchedNextId&&!standbyTrackId)prefetchNextTrack();hideResumePrompt();if(!opts.noHistory)pushHistory(t.id);setStatus("Playing");renderTracks();updateMediaSession(t,i);scheduleSilentStateNudge("song start")}catch(e){console.error(e);if(levelBusyId===t.id)levelBusyId=null;updateLevelReadout();
  if((e&&e.name==="AbortError")||gen!==playGen){hlog("track-cancelled",`${i.title} | replaced by a newer choice`,"canc");return}
  if(e&&e.name==="NotAllowedError"){hlog("play-needs-tap",`${i.title} | iPhone refused to autostart after ${Date.now()-T0} ms; song is loaded`);setPlayIcon("play");setStatus("Ready · tap play to start");hideResumePrompt();if(!opts.noHistory)pushHistory(t.id);renderTracks();updateMediaSession(t,i);return}
  hlog("track-fail",`${i.title} | ${e&&e.message} after ${Date.now()-T0} ms`);setPlayIcon("play");if(!tokenValid()){setStatus("Drive sign-in expired · tap to continue");showResumePrompt(id)}else{setStatus("Playback unavailable");const netIssue=e&&/Failed to fetch|network error/i.test(e.message||"");alert(netIssue?"This track couldn't load — looks like a weak or dropped connection.\n\nCheck your signal and try again.":`This track couldn't be loaded.\n\n${e.message}`)}}}
function updateMediaSession(t,i){updateShuffleBtn();refreshHearts();if(!("mediaSession"in navigator))return;navigator.mediaSession.metadata=new MediaMetadata({title:i.title,artist:i.artist,album:i.release||(t&&t.path&&t.path.length?t.path[t.path.length-1]:"")||i.artist||"Hi-Fi45",artwork:currentArtDataUrl?artList():[]});publishedTrackId=t&&t.id;hlog("now-playing",`${i.title} | art ${artDesc()} | ${audioStateLine()}`);setMediaSessionState();const act=(name,fn)=>()=>{cancelCarNudge();hlog("media-button",`${name} | was ${audio.paused?"paused":"playing"} at ${formatTime(audio.currentTime)} on ${audio.id}${otherAudio().paused?"":" (spare was PLAYING)"}`);stopGhost(otherAudio(),"car/lock-screen "+name);return fn()};
  const h={play:act("play",()=>audio.play().catch(e=>hlog("media-button-fail",`play ${e&&e.name}`))),pause:act("pause",()=>{notePause("car/lock-screen pause button");audio.pause()}),previoustrack:act("previous",playPrevious),nexttrack:act("next",()=>playNext(false))};
  for(const[a,fn]of Object.entries(h)){try{navigator.mediaSession.setActionHandler(a,fn)}catch{}}
  for(const a of ["seekbackward","seekforward"]){try{navigator.mediaSession.setActionHandler(a,null)}catch{}}
  hlog("media-session","buttons: play, pause, previous, next (±15 s seek removed)","ms")}
function setMediaSessionState(){ // asserted explicitly on every play/pause/swap, so the car/lock screen icon can't drift out of sync with the real audio state
  if(!("mediaSession"in navigator))return;
  navigator.mediaSession.playbackState=(audio.paused&&!swapPlaying)?"paused":"playing";
  try{if(audio.duration)navigator.mediaSession.setPositionState({duration:audio.duration,playbackRate:audio.playbackRate||1,position:Math.min(audio.currentTime,audio.duration)})}catch{}
}
function playNext(fromAutoplay=false){if(queue.length)playTrackById(queue[(currentIndex+1)%queue.length].id,fromAutoplay)}// 1.9.34: REW / previous no longer loads the actual previous track (that always needed a fresh download,
// which on a slow car connection looked broken). It now only restarts the current song, with a brief
// cooldown so a second press right after a restart does nothing rather than restarting again pointlessly.
let rewCooldownUntil=0;
function setRewEnabled(on){const b=$("backBtn");if(!b)return;b.disabled=!on;b.classList.toggle("dim",!on)}
function playPrevious(){
  if(!queue.length||Date.now()<rewCooldownUntil)return;
  audio.currentTime=0;
  hlog("rewind","restarted current track (previous-track skip removed)","rew");
  rewCooldownUntil=Date.now()+4000;setRewEnabled(false);
  setTimeout(()=>{setRewEnabled(true)},4000);
}
$("playBtn").onclick=()=>{const wasNudging=carNudging;cancelCarNudge();if(wasNudging)return;if(pendingResumeTrackId){playTrackById(pendingResumeTrackId,false);return}if(relaunchPick&&!currentObjectUrl){const r=relaunchPick;relaunchPick=null;playTrackById(r.id,false,{startAt:r.pos});return}if(!audio.src){if(queue.length)playTrackById(queue[0].id,false)}else if(audio.paused){audio.play()}else{notePause("on-screen pause button");audio.pause()}};$("nextBtn").onclick=()=>playNext(false);$("backBtn").onclick=playPrevious;$("rewindBtn").onclick=()=>audio.currentTime=Math.max(0,audio.currentTime-15);$("forwardBtn").onclick=()=>audio.currentTime=Math.min(audio.duration||0,audio.currentTime+15);
if($("shareTrackBtn"))$("shareTrackBtn").onclick=()=>{const t=queue[currentIndex];if(!t){setStatus("Nothing playing to share yet");return}shareTrackLink(t,$("shareTrackBtn"))};
// 1.9.45: only the active element may ever make sound. Every handler below used to ignore the spare
// element entirely (el!==audio), so if iOS started it on its own — resuming it after an interruption, or
// after the screen came back on — the app couldn't see it, and two songs played at once with nothing
// in the log. Now any sound from the spare is stopped the moment it shows up, and logged as ghost-play.
function stopGhost(el,why){
  if(priming||el===audio||el.paused)return;
  const isStandby=!!standbyObjectUrl&&el.src===standbyObjectUrl;
  hlog("ghost-play",`${el.id} started on its own (${why}) at ${formatTime(el.currentTime)}, ${isStandby?"holding the next song":"holding an old song"}; stopped it, ${audio.id} keeps playing · page ${document.visibilityState}`);
  try{el.pause()}catch{}
  if(isStandby){try{el.currentTime=0}catch{}}
}
function bindAudioEvents(el){
  el.onplay=()=>{if(priming)return;if(el!==audio){stopGhost(el,"play");return}if(carNudging){setMediaSessionState();return}hlog("audio-play",`${formatTime(audio.currentTime)} ${el.id}`,"aplay");setPlayIcon("pause");setMediaSessionState();scheduleNowPlayingKicks();maybeScheduleCarNudge()};
  el.addEventListener("playing",()=>{if(!priming&&el!==audio)stopGhost(el,"playing")});
  el.onpause=()=>{if(priming||el!==audio)return;const why=pauseWhy(el);if(carNudging){hlog("audio-pause",`${formatTime(audio.currentTime)} ${el.id} | car-nudge`);setMediaSessionState();return}pausedSince=Date.now();hlog("audio-pause",`${formatTime(audio.currentTime)} ${el.id} | ${why} · ${audioStateLine()}`);setPlayIcon("play");setMediaSessionState();saveResumePoint(true)};
  el.onended=()=>{if(priming||el!==audio)return;hlog("track-end",`${formatTime(audio.currentTime)} | next song ready: ${prefetchedBlob&&prefetchedNextId===queue[(currentIndex+1)%Math.max(1,queue.length)]?.id?"yes":"no"}`);playNext(true)};
  el.onerror=()=>{if(priming||el!==audio)return;hlog("audio-error",`code ${el.error?.code} ${el.error?.message||""}`)};
  el.onstalled=()=>{if(priming||el!==audio)return;hlog("audio-stalled",formatTime(audio.currentTime),"stall")};
  el.onwaiting=()=>{if(priming||el!==audio)return;hlog("audio-waiting",formatTime(audio.currentTime),"wait")};
  el.ontimeupdate=()=>{
    if(!priming&&el!==audio){stopGhost(el,"timeupdate");return}
    if(priming||el!==audio||!audio.duration)return;
    saveResumePoint(false);
    $("seek").value=String(Math.round(audio.currentTime/audio.duration*1000));
    $("elapsed").textContent=formatTime(audio.currentTime);
    $("duration").textContent=formatTime(audio.duration);
    const rem=audio.duration-audio.currentTime;
    if(!prefetchedNextId&&!standbyTrackId)prefetchNextTrack();
  };
}
bindAudioEvents(audioA);bindAudioEvents(audioB);
// 1.9.45: the car showed a play triangle while music was playing, and only corrected itself after a
// button press round-trip. Re-sending the same Now Playing info shortly after playback starts gives the
// car a fresh copy once the Bluetooth audio link has actually come up.
function republishNowPlaying(){
  if(!("mediaSession"in navigator))return;const m=navigator.mediaSession.metadata;if(!m)return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:m.title,artist:m.artist,album:m.album,artwork:[...(m.artwork||[])].map(a=>({src:a.src,sizes:a.sizes,type:a.type}))})}catch{}
  setMediaSessionState();
}
// 1.9.50: the car still showed a play triangle (and no timeline) after a fresh start until a button was
// pressed, even with Now Playing re-sent. Re-sending identical info doesn't wake it; a real paused->playing
// change does — that's what the button press causes. So on a fresh start (first play since opening, or after
// being paused 20 s+) with the phone screen on, do one quick pause/play 2.5 s in.
function maybeScheduleCarNudge(){
  if(!currentObjectUrl)return;   // 1.9.50: the play iOS fires when the app opens is not a real start
  const fresh=!everPlayed||(pausedSince&&Date.now()-pausedSince>20000);
  everPlayed=true;pausedSince=0;
  if(!fresh||document.visibilityState!=="visible")return;
  cancelCarNudge();carNudgeTimer=setTimeout(runCarNudge,2500);
}
function runCarNudge(){
  carNudgeTimer=null;if(audio.paused||document.visibilityState!=="visible")return;
  const el=audio;carNudging=true;hlog("car-nudge",`quick pause/play on ${el.id} at ${formatTime(el.currentTime)} so the car's play icon and timeline catch up`);
  try{el.pause()}catch{}setMediaSessionState();
  carNudgeTimer=setTimeout(()=>{carNudgeTimer=null;if(!carNudging||el!==audio){carNudging=false;return}
    Promise.resolve(el.play()).catch(e=>hlog("car-nudge-fail",e&&e.name)).finally(()=>{carNudging=false;setMediaSessionState()})},400);
}
// 1.9.52: after a track change the car still showed the play triangle, and the audible nudge that fixed it
// made a blip. This one touches no audio: it only tells iOS "paused" and then "playing" again through
// MediaSession, 2.5 s and 8 s into the song. Whether iOS passes that on to the car is exactly what the next
// drive tests; if it doesn't, nothing is heard or changed.
let stateNudgeTimers=[];
function scheduleSilentStateNudge(why){stateNudgeTimers.forEach(clearTimeout);stateNudgeTimers=[2500,8000].map(ms=>setTimeout(()=>runSilentStateNudge(why,ms),ms))}
function runSilentStateNudge(why,ms){
  if(!("mediaSession"in navigator)||audio.paused||swapPlaying||carNudging||carNudgeTimer)return;
  hlog("car-nudge",`silent (no sound) at ${formatTime(audio.currentTime)}, ${ms/1000} s after ${why}: told iOS paused, then playing`);
  try{navigator.mediaSession.playbackState="paused"}catch{}
  stateNudgeTimers.push(setTimeout(()=>setMediaSessionState(),350));
}
// 1.9.52: every pause of the playing song is logged with where it came from. A pause the app didn't ask for
// is from iOS, Bluetooth, headphones or the system.
let pauseCause=null;
function notePause(why){pauseCause={why,at:Date.now()}}
function pauseWhy(el){
  const c=pauseCause&&Date.now()-pauseCause.at<2000?pauseCause.why:null;pauseCause=null;
  if(c)return c;if(el.ended||(el.duration&&el.currentTime>=el.duration-0.5))return"song ended";
  return"not from the app (iOS, Bluetooth, headphones or the system)";
}
function artDesc(){return currentArtSet.length?`${currentArtSet.map(a=>a.sizes.split("x")[0]).join("/")} ${currentArtSet[0].src.startsWith("data:")?"data":"site"}`:"none"}
function cancelCarNudge(){
  stateNudgeTimers.forEach(clearTimeout);stateNudgeTimers=[];
  if(carNudgeTimer){clearTimeout(carNudgeTimer);carNudgeTimer=null}
  if(carNudging){carNudging=false;if(audio.paused){pausedSince=Date.now();setPlayIcon("play")}setMediaSessionState()}
}
function scheduleNowPlayingKicks(){kickTimers.forEach(clearTimeout);kickTimers=[1500,4000,9000].map(ms=>setTimeout(()=>{if(!audio.paused){republishNowPlaying();setMediaSessionState()}},ms))}
// 1.9.45: iOS sometimes unloads the page while it's playing in the background (seen in the log: a pagehide
// mid-song, then a fresh launch minutes later). Nothing can answer the car or lock screen after that, so:
// remember where we were, clear the dead Now Playing card on the way out, and offer a one-tap pick-up.
function saveResumePoint(force){
  const t=queue[currentIndex];if(!t||!audio.src||!audio.duration)return;
  const now=Date.now();if(!force&&now-resumeSavedAt<5000)return;resumeSavedAt=now;
  try{localStorage.setItem(RESUME_KEY,JSON.stringify({lib:ROOT(),id:t.id,pos:Math.floor(audio.currentTime),at:now,playing:!audio.paused}))}catch{}
}
function audioStateLine(){
  const s=el=>`${el.id} ${el.paused?"paused":"PLAYING"} ${formatTime(el.currentTime)}${el.src?"":" (empty)"}`;
  return`active ${s(audio)} | spare ${s(otherAudio())}`;
}
document.addEventListener("visibilitychange",()=>{
  if(priming)return;
  hlog("player-state",`${document.visibilityState}: ${audioStateLine()}`,"pstate");
  stopGhost(otherAudio(),"screen "+document.visibilityState);
});
addEventListener("pagehide",e=>{
  hlog("unload-state",`persisted=${e.persisted}: ${audioStateLine()}`);
  if(e.persisted)return;
  saveResumePoint(true);
  try{if("mediaSession"in navigator){navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState="none"}}catch{}
});
// 1.9.46: every launch starts on shuffle-all, except when iOS cut the app off mid-song in the last 2 hours
// (the get-out-of-the-car case) — then it offers to pick that song back up instead.
function offerRelaunchResume(){
  const r=relaunchResume;relaunchResume=null;
  if(currentObjectUrl||currentIndex>=0)return;
  const t=r&&r.playing&&Date.now()-r.at<2*3600*1000&&r.lib===ROOT()?tracks.find(x=>x.id===r.id):null;
  if(!t){startShuffleOnOpen();return}
  folderStack=[{id:ROOT(),name:curLib().name},...(t.path||[]).map((name,i)=>({id:(t.pathIds&&t.pathIds[i])||name,name}))];
  currentFolderId=t.parentId;currentFolderPath=t.path||[];allSongsMode=false;recentMode=false;
  setQueueForFolder(tracks.filter(x=>x.parentId===t.parentId),t.id);
  currentIndex=queue.findIndex(x=>x.id===t.id);
  const i=trackInfo(t);$("trackTitle").textContent=i.title;$("trackSubtitle").textContent=i.subtitle;$("queueLabel").textContent=i.artist.toUpperCase();fitTitle();
  relaunchPick={id:t.id,pos:r.pos};renderTracks();
  setStatus(`Tap play to pick up where you left off · ${formatTime(r.pos)}`);
  hlog("resume-offered",`${i.title} at ${formatTime(r.pos)}`);
}

$("seek").oninput=()=>{if(audio.duration)audio.currentTime=Number($("seek").value)/1000*audio.duration};$("volume").oninput=()=>{audio.volume=Number($("volume").value);};audio.volume=.85;
// ---- Vintage deck: push buttons, volume knob, VU meter ----
document.querySelectorAll(".hw-btn").forEach(b=>{
  const mode=b.dataset.hw;
  const flash=()=>{clearTimeout(b._t);b.classList.add("lit");b._t=setTimeout(()=>b.classList.remove("lit"),380)};
  b.addEventListener("pointerdown",e=>{if(e.button>0)return;b.classList.add("pressed");if(mode==="momentary"){clearTimeout(b._t);b.classList.add("lit")}});
  const release=()=>{if(!b.classList.contains("pressed"))return;b.classList.remove("pressed");if(mode==="momentary"){clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove("lit"),380)}};
  ["pointerup","pointercancel","pointerleave"].forEach(ev=>b.addEventListener(ev,release));
  b.addEventListener("click",e=>{if(e.detail===0&&mode==="momentary")flash()});
});
const KNOB_MIN=-132,KNOB_MAX=132,KNOB_CX=177/347,KNOB_CY=176/347,VOL_KEY="mymusic_volume_v1";
const volumeWritable=(()=>{try{if(localStorage.getItem("mymusic_debug_fixedvol")==="yes")return false;const t=document.createElement("audio");t.volume=.5;return Math.abs(t.volume-.5)<.01}catch{return true}})();
let knobVal=.85;try{const v=parseFloat(localStorage.getItem(VOL_KEY));if(v>=0&&v<=1)knobVal=v}catch{}
if(!volumeWritable)knobVal=1; // iPhone: the page always plays at full; the side buttons set the level
function setVolume(v,save=true){
  knobVal=Math.max(0,Math.min(1,v));$("volume").value=knobVal;try{audio.volume=knobVal}catch{}
  const ln=$("knobLine");if(ln)ln.setAttribute("transform",`rotate(${(KNOB_MIN+(KNOB_MAX-KNOB_MIN)*knobVal).toFixed(1)} 177 176)`);
  const k=$("volKnob");if(k)k.setAttribute("aria-valuenow",String(Math.round(knobVal*100)));
  if(save)try{localStorage.setItem(VOL_KEY,String(knobVal))}catch{}
}
setVolume(knobVal,false);
function showKnobNote(){
  let n=$("knobNote");
  if(!n){n=document.createElement("div");n.id="knobNote";n.className="knob-note";n.setAttribute("role","status");
    n.innerHTML='<strong>Use the side buttons for volume</strong><span>iPhone doesn\'t let web apps change or read the volume.</span>';
    $("volKnob").parentElement.appendChild(n)}
  n.classList.add("show");clearTimeout(n._t);n._t=setTimeout(()=>n.classList.remove("show"),2600);
}
(()=>{const k=$("volKnob");if(!k)return;let last=null,lastY=0,sx=0,sy=0,dragging=false;const r0=()=>k.getBoundingClientRect().width*.16;
  if(!volumeWritable)k.setAttribute("aria-readonly","true");
  const polar=e=>{const r=k.getBoundingClientRect(),dx=e.clientX-(r.left+r.width*KNOB_CX),dy=e.clientY-(r.top+r.height*KNOB_CY);return{a:Math.atan2(dx,-dy)*180/Math.PI,d:Math.hypot(dx,dy)}};
  k.addEventListener("pointerdown",e=>{e.preventDefault();try{k.setPointerCapture(e.pointerId)}catch{}last=polar(e).a;lastY=sy=e.clientY;sx=e.clientX;dragging=false});
  k.addEventListener("pointermove",e=>{if(last===null)return;
    if(!dragging){if(Math.hypot(e.clientX-sx,e.clientY-sy)<6)return;dragging=true;if(!volumeWritable){showKnobNote();last=null;return}}
    const p=polar(e);let d;
    if(p.d>r0()){d=p.a-last;if(d>180)d-=360;if(d<-180)d+=360;d/=270}else d=(lastY-e.clientY)/160;
    last=p.a;lastY=e.clientY;setVolume(knobVal+d)});
  const end=()=>{last=null;dragging=false};k.addEventListener("pointerup",end);k.addEventListener("pointercancel",end);
  k.addEventListener("wheel",e=>{e.preventDefault();if(!volumeWritable){showKnobNote();return}setVolume(knobVal-e.deltaY/1200)},{passive:false});
  k.addEventListener("keydown",e=>{const m={ArrowUp:.05,ArrowRight:.05,ArrowDown:-.05,ArrowLeft:-.05}[e.key];if(m){e.preventDefault();if(!volumeWritable){showKnobNote();return}setVolume(knobVal+m)}});
})();
// VU needle: follows the song's real loudness when Level has analysed it, otherwise a convincing simulation.
const VU_TABLE=[[-40,-57],[-20,-48.3],[-10,-34.1],[-7,-24.6],[-5,-15.6],[-3,-3.6],[-2,3.1],[-1,11.2],[0,21.8],[1,31.1],[2,42],[3,51],[6,55]];
function vuAngle(db){if(db<=VU_TABLE[0][0])return VU_TABLE[0][1];for(let i=1;i<VU_TABLE.length;i++){const[a,x]=VU_TABLE[i-1],[b,y]=VU_TABLE[i];if(db<=b)return x+(y-x)*(db-a)/(b-a)}return VU_TABLE.at(-1)[1]}
let vuAng=-57,vuVel=0,vuPrev=0,vuWalk=-7,vuWalkTarget=-7,vuWalkAt=0,vuKick=0,vuKickAt=0;
function vuTargetDb(now){
  if(!audio.src||audio.paused)return -40;
  const env=envCache.get(queue[currentIndex]?.id);
  if(env&&env.data.length){const i=Math.min(env.data.length-1,Math.floor(audio.currentTime/env.hop));const r=env.data[i];return 20*Math.log10(Math.max(r,1e-5)/0.15)+1}
  if(now>vuWalkAt){vuWalkTarget=-9+Math.random()*7;vuWalkAt=now+250+Math.random()*700}
  vuWalk+=(vuWalkTarget-vuWalk)*0.06;
  if(now>vuKickAt){vuKick=2+Math.random()*3.5;vuKickAt=now+380+Math.random()*260}
  vuKick*=0.9;
  return vuWalk+vuKick+Math.sin(now/97)*0.8+(Math.random()-.5)*1.2;
}
let vuRaf=0,vuRafWin=null;
function scheduleVu(){const w=pipWin&&!pipWin.closed?pipWin:window;vuRafWin=w;vuRaf=w.requestAnimationFrame(vuFrame)}
function restartVu(){try{if(vuRafWin&&vuRaf)vuRafWin.cancelAnimationFrame(vuRaf)}catch{}vuPrev=0;vuWalkAt=0;vuKickAt=0;scheduleVu()}
function vuFrame(now){
  let dt=(now-(vuPrev||now))/1000;vuPrev=now;if(!(dt>=0))dt=0;if(dt>0.05)dt=0.05;
  const target=vuAngle(vuTargetDb(now)),k=90,c=15;
  vuVel+=((target-vuAng)*k-vuVel*c)*dt;vuAng+=vuVel*dt;
  const a=vuAng.toFixed(2);
  const n=$("vuNeedleLine"),sh=$("vuNeedleShadow");
  if(n)n.setAttribute("transform",`rotate(${a} 408 445)`);if(sh)sh.setAttribute("transform",`rotate(${a} 412 445)`);
  if(!isFinite(vuAng)||!isFinite(vuVel)){vuAng=-57;vuVel=0}
  scheduleVu();
}
scheduleVu();
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))addEventListener("load",()=>navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(reg=>reg.update()).catch(console.warn));try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch{}
setPlayIcon("play");initAudioToggles();initAuth();
