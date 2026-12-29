// Shared preferences and original Bodojan audio modules. This adapter does not
// change the existing game or its audio files.
(function(){
'use strict';
const defaults={master:55,bgm:80,tiles:30,scene:100,voice:100,timer:100};
const choices=[['ichika','いちか'],['kiho','きほ'],['yudai','雄大'],['momo','もも'],['juri','じゅり？']];
const labels=[['master','全体の音量','discard'],['bgm','BGM音量',null],['tiles','牌・操作音','discard'],['scene','演出・結果音','role'],['voice','ボイス','reach'],['timer','時間警告音','clock']];
let prefs={...defaults,enabled:true,bgmEnabled:true,cv:'ichika',audioDefaultsVersion:1},sample=0,sampleBusy=false,sampleEpoch=0,sampleTimer=null,matchCV='',cpu=[];
function readPrefs(){try{const stored=JSON.parse(localStorage.getItem('bodojan.audio')||'{}')||{};if(stored.audioDefaultsVersion!==1){if(stored.bgm===60)stored.bgm=80;stored.audioDefaultsVersion=1;try{localStorage.setItem('bodojan.audio',JSON.stringify(stored))}catch{}}for(const k of Object.keys(defaults))if(Number.isFinite(stored[k]))prefs[k]=Math.max(0,Math.min(100,Math.round(stored[k])));for(const k of ['enabled','bgmEnabled'])if(typeof stored[k]==='boolean')prefs[k]=stored[k];if(choices.some(x=>x[0]===stored.cv))prefs.cv=stored.cv}catch{}}
readPrefs();
const juriAvailable=id=>(window.BodojanJuriVoiceIds||['pon','kan','chi']).includes(id);
const lines=()=>[['reach','リーチ'],['ron','ロン'],['tsumo','ツモ'],...(['ichika','yudai','kiho','momo','juri'].includes(prefs.cv)?[['pon','ポン'],['kan','カン'],['chi','チー'],['title-plus','ボド雀＋']]:[]),...(['ichika','yudai','kiho'].includes(prefs.cv)?[['title-dx','ボド雀DX']]:[]),['title-classic','ボド雀'],['title-blacklist','ブラックリスト雀'],['first-place','勝利'],...(['momo','juri'].includes(prefs.cv)?[['first-place-high','高得点勝利']]:[]),['start','対局開始']].filter(([id])=>{const bank=window.BodojanSE?.getCVBank?.(prefs.cv);return bank?.urls?bank.urls.has(id):prefs.cv!=='juri'||juriAvailable(id)}).concat(window.BodojanSE?.getCVBank?.(prefs.cv)?.urls?.has('dora-discard')?[['dora-discard','ドラ切り']]:[]);
function save(){try{localStorage.setItem('bodojan.audio',JSON.stringify(prefs))}catch{}window.BodojanSE?.setLevels(prefs);window.BodojanBGM?.setSettings(prefs)}
// Decode the DX call recordings ahead of the first legal call, including
// the alternate Kan take. The shared audio host may belong to another title.
let preparedCallHost=null,preparedCallContext=null;
function prepareCalls(){
 const se=window.BodojanSE;if(!se?.getCVBank)return;
 const context=se.ready?.()?se.player?.context:null;
 if(se===preparedCallHost&&context===preparedCallContext)return;
 preparedCallHost=se;preparedCallContext=context;
 for(const [cv] of choices){const bank=se.getCVBank(cv);for(const id of ['chi','kan','kan2'])if(bank.urls.has(id)){if(context)bank.load(id,context);else bank.prefetch(id)}}
}
function gesture(){window.BodojanSE?.gesture();window.BodojanBGM?.gesture();prepareCalls()}
function update(){document.querySelectorAll('[data-plus-cv]').forEach(e=>e.value=prefs.cv);for(const k of ['enabled','bgmEnabled'])document.querySelectorAll('[data-plus-toggle="'+k+'"]').forEach(b=>{b.textContent=(k==='enabled'?'SE':'BGM')+' '+(prefs[k]?'ON':'OFF');b.setAttribute('aria-pressed',String(prefs[k]))});document.querySelectorAll('[data-plus-sample]').forEach(b=>{b.disabled=sampleBusy||!prefs.enabled||!prefs.master||!prefs.voice;b.title=lines()[sample%lines().length][1]+(sampleBusy?'を再生中':'を試聴');b.setAttribute('aria-label',b.title)});document.querySelectorAll('[data-plus-preview]').forEach(b=>b.disabled=!prefs.enabled||!prefs.master||!prefs[b.dataset.plusCategory]);document.querySelectorAll('[data-plus-cv-status]').forEach(e=>e.textContent=!prefs.enabled||!prefs.master||!prefs.voice?'SE・全体音量・ボイス音量を確認':(sampleBusy?'再生中：':'次の試聴：')+lines()[sample%lines().length][1]);window.BodojanCVPicker?.refresh()}
function assign(){if(matchCV===prefs.cv)return;matchCV=prefs.cv;cpu=choices.map(x=>x[0]).filter(v=>v!==matchCV&&v!=='juri');for(let i=cpu.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cpu[i],cpu[j]]=[cpu[j],cpu[i]]}}
function playerCV(i){assign();return i>0?(window.plusOnlineVoices?.[i]||cpu[i-1]):prefs.cv}
function play(id,step=null,voice=null,i=0){if(!prefs.enabled)return;const who=playerCV(i);if(who==='juri'&&voice&&voice!=='dora-discard'&&!juriAvailable(voice))voice=null;if(voice&&prefs.voice&&prefs.master)window.BodojanBGM?.duck();window.BodojanSE?.play(id,step,false,voice,who,['chi','kan'].includes(voice)?{dxCall:true}:null)}
function preview(id){if(!prefs.enabled)return;gesture();if(id==='reach')sampleVoice(prefs.cv==='juri'&&!juriAvailable('reach')?lines()[0][0]:'reach');else window.BodojanSE?.play(id,null,true)}
function sampleVoice(id,onComplete=null){if(!prefs.enabled||!prefs.voice||!prefs.master)return false;gesture();const ok=window.BodojanSE?.playVoice(id,true,prefs.cv,onComplete);if(ok)window.BodojanBGM?.duck(1800);return !!ok}
// Play a DX recording when that CV has supplied one; otherwise keep
// the existing generic Bodojan title until a dedicated take arrives.
function titleVoice(onComplete=null){if(!prefs.enabled||!prefs.voice||!prefs.master||!(['ichika','yudai','kiho','momo'].includes(prefs.cv)||prefs.cv==='juri'&&juriAvailable('title-classic')))return false;gesture();const bank=window.BodojanSE?.getCVBank?.(prefs.cv),voice=(bank?.urls?.has('title-dx')??['ichika','kiho','yudai'].includes(prefs.cv))?'title-dx':'title-classic';const ok=window.BodojanSE?.playVoice(voice,false,prefs.cv,onComplete);if(ok)window.BodojanBGM?.duck(voice==='title-dx'?2400:1700);return !!ok}
function clearSample(){sampleEpoch++;sampleBusy=false;clearTimeout(sampleTimer);sampleTimer=null}
function nextSample(){
 if(sampleBusy)return;
 const row=lines()[sample%lines().length],epoch=++sampleEpoch;
 // Retry a failed network/decode on the next explicit tap rather than skip.
 const bank=window.BodojanSE?.getCVBank?.(prefs.cv);
 for(const id of row[0]==='kan'?['kan','kan2']:[row[0]])if(bank?.failed?.has(id)){if(bank.resetFailure)bank.resetFailure(id);else{bank.failed.delete(id);bank.bytes?.delete(id);bank.decoded?.delete(id)}}
 sampleBusy=true;update();
 const done=ok=>{if(epoch!==sampleEpoch)return;clearSample();if(ok)sample=(sample+1)%lines().length;update()};
 // Wait for playback to finish, not simply for an accepted fetch/decode.
 // A fast second tap cannot cancel an unheard voice and advance the sequence.
 sampleTimer=setTimeout(()=>done(false),12000);
 if(!sampleVoice(row[0],done))done(false);
}
function setCV(v){if(!choices.some(x=>x[0]===v))return;prefs.cv=v;clearSample();sample=0;assign();window.BodojanSE?.setCV(v);save();sampleVoice(prefs.cv==='juri'&&!juriAvailable('start')?lines()[0][0]:'start');update();window.plusOnlineCVChanged?.(v)}
function toggle(k){if(!['enabled','bgmEnabled'].includes(k))return;prefs[k]=!prefs[k];if(k==='enabled'&&!prefs.enabled){clearSample();window.BodojanSE?.stop()}save();if(prefs[k])gesture();update()}
function setLevel(k,v){if(!(k in defaults))return;prefs[k]=Math.max(0,Math.min(100,Math.round(Number(v)||0)));save();document.querySelectorAll('[data-plus-level="'+k+'"]').forEach(x=>x.textContent=prefs[k]+'%');update()}
function reloadPrefs(){readPrefs();assign();clearSample();sample=0;window.BodojanSE?.setCV(prefs.cv);save();update()}
function reset(){Object.assign(prefs,defaults);save();for(const k of Object.keys(defaults)){document.querySelectorAll('input[data-plus-range="'+k+'"]').forEach(x=>x.value=prefs[k]);document.querySelectorAll('[data-plus-level="'+k+'"]').forEach(x=>x.textContent=prefs[k]+'%')}update()}
function resetAll(){const changed=prefs.cv!=='ichika';prefs.enabled=true;prefs.bgmEnabled=true;prefs.cv='ichika';clearSample();sample=0;window.BodojanSE?.stopVoice?.();assign();window.BodojanSE?.setCV(prefs.cv);reset();gesture();if(changed)window.plusOnlineCVChanged?.(prefs.cv)}
function cvMarkup(id){return '<div class="plus-audio-cv"><label for="'+id+'">CV</label><select id="'+id+'" data-plus-cv onchange="PlusAudio.setCV(this.value)">'+choices.map(([v,n])=>'<option value="'+v+'" '+(prefs.cv===v?'selected':'')+'>'+n+'</option>').join('')+'</select><button data-cv-preview data-plus-sample '+(sampleBusy?'disabled ':'')+'onclick="PlusAudio.nextSample()" title="リーチを試聴" aria-label="リーチを試聴">♪</button></div>'}
function markup(inMatch=false){return '<div class="plus-audio-head"><h2>音量設定</h2><button onclick="closePlusAudio()">戻る</button></div><div class="plus-audio-scroll" role="region" aria-label="音量の調整" tabindex="0"><div class="plus-audio-switches"><div><span>SE・声</span><button data-se-toggle data-plus-toggle="enabled" aria-pressed="'+prefs.enabled+'" onclick="PlusAudio.toggle(\'enabled\')">SE '+(prefs.enabled?'ON':'OFF')+'</button></div><div><span>BGM</span><button data-bgm-toggle data-plus-toggle="bgmEnabled" aria-pressed="'+prefs.bgmEnabled+'" onclick="PlusAudio.toggle(\'bgmEnabled\')">BGM '+(prefs.bgmEnabled?'ON':'OFF')+'</button></div></div>'+'<div class="plus-cv-setting">'+cvMarkup('plus-cv').replace('>CV</label>','>ボイス（CV）</label>')+'<small data-plus-cv-status aria-live="polite"></small></div>'+labels.map(([k,n,id])=>'<div class="plus-audio-row"><label for="plus-vol-'+k+'">'+n+'</label><output data-plus-level="'+k+'">'+prefs[k]+'%</output><input data-plus-range="'+k+'" id="plus-vol-'+k+'" type="range" min="0" max="100" value="'+prefs[k]+'" oninput="PlusAudio.setLevel(\''+k+'\',this.value)">'+(id?'<button data-se-preview data-plus-preview data-plus-category="'+k+'" aria-label="'+n+'を試聴" onclick="PlusAudio.preview(\''+id+'\')">試聴</button>':'')+'</div>').join('')+'<button type="button" onclick="PlusAudio.resetAll()" title="音量・SE・BGM・CVを初期値に戻す">音声設定をデフォルトに戻す</button><details class="plus-audio-credits"><summary>BGMクレジット・利用条件</summary><small>Party table：Phalene<br>Night trip：Make a field Music<br>風雅：Fukagawa<br>提供：<a href="https://opentracks.com/" target="_blank" rel="noopener">OpenTracks（旧DOVA-SYNDROME）</a><br>音源の抽出・ゲーム外での利用・再配布を禁止します。利用条件を守ってプレイしてください。</small></details></div><div class="plus-audio-footer"><small>'+(inMatch?(typeof plusOnlinePage!=='undefined'&&!plusOnlinePage?'対局・持ち時間は一時停止しています。':'対局中も持ち時間は進みます。'):'自動保存（音量・CV・ON/OFF）')+'</small><button onclick="PlusAudio.reset()">音量を初期値に戻す</button></div>'}
window.bodojanSEEnabled=()=>prefs.enabled;window.bodojanSEUnlockEnabled=()=>prefs.enabled;
window.bodojanAudioSettings=()=>({...prefs});window.bodojanBGMState=()=>({classic:true,plus:true,phase:'setup',reach:false,connected:true});
window.PlusAudio={play,titleVoice,gesture,playerCV,toggle,setLevel,setCV,nextSample,preview,reset,resetAll,markup,cvMarkup,update,stopPreview:()=>{clearSample();window.BodojanSE?.stopVoice();update()},enabled:()=>prefs.enabled||prefs.bgmEnabled,sync:()=>{window.syncBodojanBGM?.();window.BodojanSE?.warmCVs?.();prepareCalls()},stop:()=>window.BodojanSE?.stop(),ready:()=>window.BodojanSE?.ready?.()===true,available:()=>!!(window.BodojanSE&&window.BodojanBGM),reloadPrefs,victory(score){play('victory',null,score===null?null:prefs.cv==='momo'&&score>=32000?'first-place-high':'first-place')}};
})();
