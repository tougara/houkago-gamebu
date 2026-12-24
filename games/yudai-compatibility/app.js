(function(global){
'use strict';
const METRICS=[['closeness','親密さ'],['trust','信頼'],['honesty','素直さ'],['rivalry','対抗心'],['observation','観察力'],['attachment','執着度']];
const QUADS=[
 ['理屈をつけて好き','q0'],['自覚して好き','q1'],['ツンデレで好き','q2'],['全力で好き','q3']
];
const clamp=(n,lo=0,hi=100)=>Math.max(lo,Math.min(hi,n));
const percent=n=>clamp(Math.round(n));
const keyFor=(x,y)=>y*8+x;
const quadFor=(x,y)=>(y>=4?2:0)+(x>=4?1:0);
const markerWithin=(_pct,cell)=>(cell+.5)*12.5;
const gridIndex=mean=>clamp(Math.floor(mean*8/3),0,7);
const clean=s=>String(s??'');
const esc=s=>clean(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=(n,len=2)=>String(n).padStart(len,'0');
const finite=n=>Number.isFinite(n);
function validateData(data){
 if(!data||!Array.isArray(data.questions)||data.questions.length!==24||!Array.isArray(data.profiles)||data.profiles.length!==64)throw Error('Invalid diagnostic data');
 const keys=new Set();
 for(const q of data.questions){
  if(!q.prompt||!q.stage||!Array.isArray(q.options)||q.options.length!==4)throw Error('Invalid question');
  const choices=new Set();
  for(const o of q.options){if(!o.text||!o.analysis||![0,3].includes(o.x)||![0,3].includes(o.y))throw Error('Invalid option');choices.add(o.x+':'+o.y);
   if(METRICS.some(([k])=>!finite(o.metrics?.[k])||o.metrics[k]<0||o.metrics[k]>100))throw Error('Invalid metric');
  }
  if(choices.size!==4)throw Error('Missing axis combination');
 }
 for(const p of data.profiles){
  if(!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<0||p.x>7||p.y<0||p.y>7||!p.name||!p.group||!p.quote||!p.summary||!p.behavior||!p.weakness||!p.hidden||!p.advice||!p.future||!p.verdict||!Array.isArray(p.tags)||!p.tags.length)throw Error('Invalid profile');
  keys.add(keyFor(p.x,p.y));
 }
 if(keys.size!==64||new Set(data.profiles.map(p=>p.group)).size!==8)throw Error('Missing profile');
 return data;
}
function calculate(data,answers){
 if(!Array.isArray(answers)||answers.length!==data.questions.length||answers.some((v,i)=>!Number.isInteger(v)||v<0||v>=data.questions[i].options.length))throw Error('Incomplete answers');
 const picked=data.questions.map((q,i)=>q.options[answers[i]]);
 const mean=fn=>picked.reduce((s,o)=>s+fn(o),0)/picked.length;
 const rawX=mean(o=>o.x),rawY=mean(o=>o.y),x=gridIndex(rawX),y=gridIndex(rawY);
 const metrics=Object.fromEntries(METRICS.map(([k])=>[k,percent(50+(mean(o=>o.metrics[k])-50)*1.35)]));
 const xPct=percent(rawX*100/3),yPct=percent(rawY*100/3);
 const profile=data.profiles.find(p=>p.x===x&&p.y===y);
 const groupNames=[...new Set(data.profiles.map(p=>p.group))];
 // These are fictional fit scores, computed as proximity to the nearest
 // member of each group on the same 64-cell lattice as the selected type.
 const bars=groupNames.map(group=>{
  const distance=Math.min(...data.profiles.filter(p=>p.group===group).map(p=>Math.hypot(p.x-x,p.y-y)));
  return {group,value:percent(100-distance*100/Math.sqrt(98)),current:group===profile.group};
 }).sort((a,b)=>b.value-a.value||Number(b.current)-Number(a.current)||a.group.localeCompare(b.group,'ja'));
 // All outcomes deliberately indicate affection. Different answer patterns
 // produce different intensity/proximity, but no real psychology is inferred.
 const liking=clamp(Math.round(80+20*(metrics.closeness*.34+metrics.attachment*.28+metrics.observation*.17+metrics.rivalry*.11+metrics.honesty*.10)/100),80,100);
 const compatibility=clamp(Math.round(75+25*(metrics.trust*.40+metrics.closeness*.35+metrics.honesty*.15+(100-Math.abs(metrics.rivalry-metrics.observation))*.10)/100),75,100);
 const stages=[...new Set(data.questions.map(q=>q.stage))];
 const remarks=stages.map(stage=>{
  const choices=data.questions.map((q,i)=>({q,i,o:picked[i]})).filter(r=>r.q.stage===stage);
  choices.sort((a,b)=>{
   const weight=r=>Math.abs(r.o.metrics.attachment-50)+Math.abs(r.o.metrics.rivalry-50)+Math.abs(r.o.metrics.observation-50)+((r.o.x===0)===(x<4)?22:0)+((r.o.y===0)===(y<4)?22:0);
   return weight(b)-weight(a)||a.i-b.i;
  });
  return choices[0];
 }).filter(Boolean);
 const motiveWeight=(k,i)=>((k==='friendship'&&i<9)||(k==='romance'&&i>=3&&i<18)||(k==='intimacy'&&i>=18))?5:1;
 const motives=Object.fromEntries(['friendship','romance','intimacy'].map(k=>[k,picked.every(o=>finite(o.metrics[k])&&o.metrics[k]>=0&&o.metrics[k]<=100)?percent(picked.reduce((sum,o,i)=>sum+o.metrics[k]*motiveWeight(k,i),0)/picked.reduce((sum,_o,i)=>sum+motiveWeight(k,i),0)):null]));
 const motiveRemarks=Object.fromEntries(Object.entries(motives).filter(([,v])=>v!==null).map(([k,v])=>{
  // Cite a real selected choice that best represents the observed direction.
  const reasonStrength=(o,i)=>(v>=50?o.metrics[k]:100-o.metrics[k])*motiveWeight(k,i);
  const i=picked.reduce((best,o,i)=>reasonStrength(o,i)>reasonStrength(picked[best],best)?i:best,0);
  return [k,{q:data.questions[i],o:picked[i],i}];
 }));
 return {...motives,motives,motiveRemarks,x,y,xPct,yPct,axes:{x:xPct,y:yPct,gridX:x,gridY:y},profile,metrics,liking,love:liking,compatibility,bars,remarks,quad:quadFor(x,y),typeNo:keyFor(x,y)+1};
}
function crc8(bytes){
 let crc=0;for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=((crc&128)?(crc<<1)^7:crc<<1)&255}return crc;
}
function encodeAnswers(answers){
 if(!Array.isArray(answers)||answers.length!==24||answers.some(n=>!Number.isInteger(n)||n<0||n>3))throw Error('Invalid answers');
 const bytes=Array.from({length:6},(_,i)=>answers.slice(i*4,i*4+4).reduce((v,n)=>(v<<2)|n,0));
 const hex=bytes.map(n=>n.toString(16).padStart(2,'0').toUpperCase()).join('');
 return 'YQ2-'+hex.match(/.{4}/g).join('-')+'-'+crc8(bytes).toString(16).padStart(2,'0').toUpperCase();
}
function decodeAnswers(code){
 const m=/^YQ2-([A-F0-9]{4})-([A-F0-9]{4})-([A-F0-9]{4})-([A-F0-9]{2})$/i.exec(String(code).trim());
 if(!m)throw Error('Invalid answer code');
 const bytes=(m[1]+m[2]+m[3]).match(/.{2}/g).map(hex=>parseInt(hex,16));
 if(crc8(bytes)!==parseInt(m[4],16))throw Error('Invalid checksum');
 return bytes.flatMap(n=>[6,4,2,0].map(shift=>(n>>shift)&3));
}
const api={validateData,calculate,gridIndex,METRICS,QUADS,encodeAnswers,decodeAnswers};
if(typeof module==='object'&&module.exports)module.exports=api;
if(!global.document)return;
global.YudaiQuiz=Object.freeze({...api,score:answers=>calculate(global.YUDAI_QUIZ_DATA,answers),shareCanvas:result=>renderShareCanvas(result)});
const doc=global.document,$=id=>doc.getElementById(id);
let data,rawData,nickname='雄大',hasNickname=false,answers=[],current=0,res=null,screen='home',analyzing=0,shareBlob=null,sharePromise=null;
const screens=['home','name','quiz','loading','result','error'];
function show(id,focus=true){
 screen=id;
 screens.forEach(s=>$(s).hidden=s!==id);
 window.scrollTo(0,0);
 if(focus&&id!=='quiz')$('app').focus({preventScroll:true});
}
const named=text=>clean(text).replaceAll('雄大',()=>nickname);
const namedEsc=text=>esc(named(text));
const normalizeName=text=>Array.from(clean(text).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,16).join('');
function updateName(value){
 nickname=value;hasNickname=true;
 data=JSON.parse(JSON.stringify(rawData),(_key,v)=>typeof v==='string'?named(v):v);
 $('hero-name').textContent=nickname+'との';
 $('hero-intro').textContent='24問で、あなたと'+nickname+'の関係を徹底的に分析します。';
 doc.querySelector('.brand').setAttribute('aria-label',nickname+'との相性診断 トップ');
 doc.querySelector('.brand b').textContent=nickname+' MATCH';
 doc.querySelector('.footer > span:first-child').firstChild.textContent=nickname+' MATCH ';
 doc.title=nickname+'との相性診断 ～あなたの深層心理、全部バレてます。～';
}
function askName(){
 show('name',false);$('nickname').value=hasNickname?nickname:'';$('nickname').focus({preventScroll:true});$('nickname').select();
}
function start(){
 analyzing++;answers=Array(rawData.questions.length).fill(null);current=0;res=null;shareBlob=null;sharePromise=null;askName();
}
function enterName(e){
 e.preventDefault();
 const value=normalizeName($('nickname').value);
 if(!value){$('nickname').setCustomValidity('呼び方を入力してください。');$('nickname').reportValidity();return}
 $('nickname').setCustomValidity('');updateName(value);
 show('quiz',false);renderQuestion();
}

function renderQuestion(){
 const q=data.questions[current],n=data.questions.length;
 $('q-num').textContent=pad(current+1);
 $('q-stage').textContent=q.stage;
 $('q-kicker').textContent='FILE '+pad(current+1)+' / '+q.stage;
 $('q-prompt').textContent=q.prompt;
 const progress=answers.filter(v=>v!==null).length;
 $('progress').style.width=(progress/n*100)+'%';
 doc.querySelector('.progress-track').setAttribute('aria-valuenow',String(progress));
 const stages=[...new Set(data.questions.map(x=>x.stage))],idx=stages.indexOf(q.stage);
 $('stage-steps').innerHTML=stages.map((s,i)=>'<span class="'+(i===idx?'active':i<idx?'done':'')+'">'+esc(s)+'</span>').join('');
 $('options').innerHTML=q.options.map((o,i)=>'<button type="button" class="option" data-answer="'+i+'" aria-pressed="'+(answers[current]===i)+'"><span class="key" aria-hidden="true">'+String.fromCharCode(65+i)+'</span><span class="option-text">'+esc(o.text)+'</span><span class="check" aria-hidden="true">✓</span></button>').join('');
 $('options').querySelectorAll('button').forEach(b=>b.onclick=()=>select(Number(b.dataset.answer)));
 $('back').innerHTML=current===0?'← 呼び方':'← 戻る';
 $('next').innerHTML=current===n-1?'診断結果を見る <span>→</span>':'次へ <span>→</span>';
 $('next').disabled=answers[current]===null;
 $('q-prompt').focus({preventScroll:true});
}
function select(i){
 if(screen!=='quiz'||!Number.isInteger(i)||i<0||i>3)return;
 answers[current]=i;
 $('options').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
 $('next').disabled=false;
 const count=answers.filter(v=>v!==null).length;
 $('progress').style.width=count/data.questions.length*100+'%';
 doc.querySelector('.progress-track').setAttribute('aria-valuenow',String(count));
}
function back(){
 if(current>0){current--;renderQuestion()}else askName()
}
function advance(){
 if(screen!=='quiz'||answers[current]===null)return;
 if(current<data.questions.length-1){current++;renderQuestion();window.scrollTo(0,0)}else analyze();
}
function analyze(){
 const token=++analyzing;
 show('loading');
 $('scan-message').textContent='回答から好意の痕跡を検出しています。';
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 if(!reduced)setTimeout(()=>{if(token===analyzing)$('scan-message').textContent='64タイプの相性マップを照合しています。'},550);
 setTimeout(()=>{if(token!==analyzing)return;try{res=JSON.parse(JSON.stringify(calculate(rawData,answers)),(_key,v)=>typeof v==='string'?named(v):v);renderResult();show('result');prepareShare()}catch(e){console.error(e);show('error')}},reduced?30:1380);
}
function scoreRing(title,value,caption,color){
 return '<article class="metric-card"><h2>'+esc(title)+'</h2><div class="score-ring" style="--v:'+value+';--circle:'+color+'" aria-label="'+esc(title)+' '+value+'パーセント"><strong>'+value+'<small>%</small></strong></div><p class="caption">'+esc(caption)+'</p></article>';
}
function mapMarkup(r){
 let cells='';
 for(let y=7;y>=0;y--)for(let x=0;x<8;x++){const p=data.profiles.find(t=>t.x===x&&t.y===y),q=quadFor(x,y);cells+='<div class="map-cell q'+q+(x===r.x&&y===r.y?' current':'')+'" title="'+esc(p.name)+'">'+pad(keyFor(x,y)+1)+'</div>'}
 const qOrder=[2,3,0,1];
 return '<article class="chart-card"><span class="section-kicker">TYPE MAP / 64</span><h2>'+namedEsc('雄大との相性マップ')+'</h2><p class="chart-desc">'+namedEsc('縦は心の動き、横は好意の表し方。十字のどの先にも、結局そこには雄大がいます。')+'</p><div class="map-wrap"><div class="axis-y-top">↑ 感情で動く</div><div class="map-plot" role="img" aria-label="8掛ける8の相性マップ。好意の表現 '+r.xPct+'パーセント、感情 '+r.yPct+'パーセント。タイプ '+esc(r.profile.name)+'"><div class="map-cells" aria-hidden="true">'+cells+'</div><span class="cross-x"></span><span class="cross-y"></span><span class="map-marker" style="--mx:'+markerWithin(r.xPct,r.x)+';--my:'+markerWithin(r.yPct,r.y)+'" aria-hidden="true"></span></div><div class="axis-y-bottom">↓ 理性で考える</div><div class="axis-x"><span>← 好意を隠す</span><i></i><span>好意を全開 →</span></div></div><div class="quad-grid">'+qOrder.map(q=>'<div class="'+QUADS[q][1]+(q===r.quad?' active':'')+'">'+esc(QUADS[q][0])+'</div>').join('')+'</div><p class="map-readout">現在地：'+esc(QUADS[r.quad][0])+'<br>好意の表現 '+r.xPct+'% ／ 感情の動き '+r.yPct+'%</p></article>';
}
const polar=(i,n,rad,cx,cy)=>[cx+Math.cos(-Math.PI/2+i*Math.PI*2/n)*rad,cy+Math.sin(-Math.PI/2+i*Math.PI*2/n)*rad];
function radarMarkup(r){
 const cx=170,cy=128,rad=80;
 const pts=vals=>vals.map((v,i)=>polar(i,6,rad*v/100,cx,cy).map(x=>x.toFixed(2)).join(',')).join(' ');
 const levels=[25,50,75,100].map(l=>'<polygon points="'+pts(Array(6).fill(l))+'" fill="none" stroke="#d8cdc0" stroke-width="1"/>').join('');
 const axes=METRICS.map((m,i)=>{const [x,y]=polar(i,6,rad,cx,cy);return '<line x1="'+cx+'" y1="'+cy+'" x2="'+x+'" y2="'+y+'" stroke="#d8cdc0" stroke-width="1"/>'}).join('');
 const labels=METRICS.map(([k,label],i)=>{const [x,y]=polar(i,6,rad+29,cx,cy);return '<text x="'+x+'" y="'+(y-3)+'" font-size="13" font-weight="800" text-anchor="middle" fill="#40584a">'+esc(label)+'</text><text x="'+x+'" y="'+(y+12)+'" font-size="12" font-weight="800" text-anchor="middle" fill="#af594c">'+r.metrics[k]+'%</text>'}).join('');
 const values=METRICS.map(([k])=>r.metrics[k]);
 const dots=values.map((v,i)=>{const [x,y]=polar(i,6,rad*v/100,cx,cy);return '<circle cx="'+x+'" cy="'+y+'" r="3.3" stroke="#fffaf4" stroke-width="1.4" fill="#af594c"/>'}).join('');
 return '<article class="chart-card"><span class="section-kicker">RADAR / 6 AXES</span><h2>好意の性質</h2><p class="chart-desc">回答から、6つの架空の傾向を分析。高低に正解・不正解はありません。</p><svg class="radar-svg" viewBox="0 0 340 260" role="img" aria-label="'+esc(METRICS.map(([k,l])=>l+' '+r.metrics[k]+'パーセント').join('、'))+'"><polygon points="'+pts(Array(6).fill(100))+'" fill="#f5eee7"/>'+levels+axes+'<polygon points="'+pts(values)+'" fill="#b86b5c50" stroke="#a75145" stroke-width="2.4" stroke-linejoin="round"/>'+dots+labels+'</svg><div class="radar-legend" aria-hidden="true">'+METRICS.map(([k,l])=>'<span>'+l+' <b>'+r.metrics[k]+'%</b></span>').join('')+'</div></article>';
}
function motivesMarkup(r){
 const rows=[['friendship','友情としての好意','一緒にいて楽しい・信頼できる',r.profile.friendship],['romance','恋愛としての好意','特別な関係や恋人への憧れ',r.profile.romance],['intimacy','大人の距離感','親密な距離やふたりの空気感',r.profile.adult]].filter(([k])=>r.motives?.[k]!==null&&r.motives?.[k]!==undefined);
 if(!rows.length)return '';
 const ranked=rows.slice().sort((a,b)=>r.motives[b[0]]-r.motives[a[0]]);
 const first=ranked[0],second=ranked[1];
 const mixed=!!second&&r.motives[first[0]]-r.motives[second[0]]<5;
 const judgement=mixed?'混合型':({friendship:'友情優位',romance:'恋愛優位',intimacy:'大人の距離感優位'})[first[0]];
 const intro=mixed?'回答では複数の理由が同じくらい強く表れています。':first[1]+'が、今回の回答ではいちばん強く表れました。';
 return '<section class="result-block panel adult-card"><span class="section-kicker">WHY YOU LIKE / PRIVATE</span><h2>好意の理由</h2><p class="chart-desc">友情・恋愛・大人の距離感を別々に分析。それぞれ関連性の高い質問を重視した架空の指標で、合計100%にはなりません。</p><div class="motive-judgement">'+esc(judgement)+'</div><p class="motives-intro">'+esc(intro)+'</p><div class="motive-list">'+rows.map(([k,label,desc,body])=>{
 const score=r.motives[k],remark=r.motiveRemarks[k];
 return '<article class="motive-item"><div class="motive-header"><h3>'+esc(label)+'</h3><strong>'+score+'%</strong></div><p class="motive-desc">'+esc(desc)+'</p><div class="bar-track" aria-hidden="true"><div class="bar-fill" style="--score:'+score+'"></div></div><p class="motive-reading">'+esc(score>=70?'この傾向が強く出た回答パターンです。':score>=45?'この傾向もほどよく見られる回答パターンです。':'この傾向に慎重な、あるいは優先しない回答パターンです。')+'</p>'+(body?'<p>'+esc(body)+'</p>':'')+(remark?'<div class="motive-source"><small>この傾向に関係した回答 ／ Q'+pad(remark.i+1)+'</small><p>'+esc(remark.o.text)+'</p></div>':'')+'</article>';
 }).join('')+'</div><p class="adult-note">友人としての気持ち、恋愛への関心、親密さの好みは別々のものです。距離を置く・拒否する・関心が薄いことも自然です。実際の好意や同意はこの診断から判断できません。この項目は共有画像・共有テキストに含まれません。</p></section>';
}
function renderResult(){
 if(!res)return;
 const r=res,p=r.profile;
 const descriptors={closeness:['自分時間も大切','一緒に過ごしたい'],trust:['慎重な信頼','背中を預けられる'],honesty:['本音は秘密','気持ちが顔に出る'],rivalry:['調和優先','負けず嫌い'],observation:['直感を大切に','細部まで見ている'],attachment:['自立した距離感','心に占める存在感']};
 const metricTags=METRICS.slice().sort((a,b)=>Math.abs(r.metrics[b[0]]-50)-Math.abs(r.metrics[a[0]]-50)).map(([k])=>descriptors[k][Number(r.metrics[k]>=50)]);
 const tagSet=[...new Set([...p.tags,...metricTags,r.x<4?'口に出さない派':'言葉で伝える派',r.y<4?'理性派':'感情派'])].slice(0,8);
 const details=[['行動予測',p.behavior],['あえて言うなら弱点',p.weakness],['隠れた本音',p.hidden],[named('雄大からの取扱説明書'),p.advice],['5年後の二人（妄想予測）',p.future]];
 $('result-content').innerHTML=
 '<section class="result-hero"><div class="report-line"><span class="type-id">TYPE '+pad(r.typeNo)+' / 64</span><span class="group-pill">'+esc(p.group)+'</span></div><span class="section-kicker">YOUR COMPATIBILITY REPORT</span><h1>'+esc(p.name)+'</h1><blockquote>「'+esc(clean(p.quote).replace(/^「|」$/g,''))+'」</blockquote><p class="summary">'+esc(p.summary)+'</p></section>'+
 '<div class="scores-grid">'+scoreRing(named('雄大好き度'),r.liking,'※高めに出るネタ仕様','#af594c')+scoreRing(named('雄大との相性度'),r.compatibility,'※架空の相性指標','#54796a')+'</div>'+
 '<div class="chart-grid">'+mapMarkup(r)+radarMarkup(r)+'</div>'+
 '<section class="result-block panel"><span class="section-kicker">TYPE PROXIMITY / 8 GROUPS</span><h2>8系統への近さ</h2><p class="chart-desc">十字マップ上の各系統との近さ。合計100%になる割合ではありません。</p><div class="group-bars">'+r.bars.map(b=>'<div class="bar-row'+(b.current?' current':'')+'"><span class="bar-label">'+esc(b.group)+'</span><div class="bar-track" aria-hidden="true"><div class="bar-fill" style="--score:'+b.value+'"></div></div><strong>'+b.value+'%</strong></div>').join('')+'</div></section>'+
 '<section class="result-block panel"><span class="section-kicker">YOUR KEYWORDS</span><h2>あなたを構成する'+tagSet.length+'つの特徴</h2><div class="tags">'+tagSet.map(t=>'<span class="tag">#'+esc(clean(t).replace(/^#/,'') )+'</span>').join('')+'</div></section>'+
 '<section class="result-block panel"><span class="section-kicker">DEEP PROFILE</span><h2>徹底分析レポート</h2><p>'+namedEsc('架空の分析員が、あなたの回答をこれでもかと雄大寄りに解釈しました。')+'</p><div class="detail-grid">'+details.map(([title,body])=>'<article><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p></article>').join('')+'</div><div class="verdict"><h3>研究員からの最終結論（冗談）</h3><p>'+esc(p.verdict)+'</p></div></section>'+
 motivesMarkup(r)+

 '<section class="result-block panel"><span class="section-kicker">ANSWER NOTES / PRIVATE</span><h2>回答から読み取った一言</h2><p>各ステージから選んだ個別コメント。ここは共有カードには含まれません。</p><div class="about-answers">'+r.remarks.map(v=>'<article class="answer-remark"><small>'+esc(v.q.stage)+' ／ Q'+pad(v.i+1)+' '+esc(v.q.prompt)+'</small><p>'+esc(v.o.analysis)+'</p></article>').join('')+'</div></section>';
 $('share-status').textContent='';resetPrivateReport();
}
function chooseFont(size,weight=700){
 return weight+' '+size+'px "Hiragino Sans","Yu Gothic",Meiryo,"Noto Sans CJK JP",sans-serif';
}
function drawTextFit(ctx,text,x,y,maxWidth,base,min=24,weight=800,colour='#273c35',align='left'){
 ctx.textAlign=align;ctx.fillStyle=colour;
 let size=base;ctx.font=chooseFont(size,weight);
 while(ctx.measureText(text).width>maxWidth&&size>min){size-=2;ctx.font=chooseFont(size,weight)}
 ctx.fillText(text,x,y,maxWidth);
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight,maxLines,colour='#273c35'){
 ctx.fillStyle=colour;ctx.textAlign='left';
 let line='',lines=[];for(const c of String(text)){if(c==='\n'){lines.push(line);line='';continue}if(line&&ctx.measureText(line+c).width>maxWidth){lines.push(line);line=c}else line+=c}
 if(line)lines.push(line);
 if(lines.length>maxLines){lines=lines.slice(0,maxLines);let s=lines.at(-1);while(s&&ctx.measureText(s+'…').width>maxWidth)s=s.slice(0,-1);lines[lines.length-1]=s+'…'}
 lines.forEach((s,i)=>ctx.fillText(s,x,y+i*lineHeight));return y+lines.length*lineHeight;
}
function rectRound(ctx,x,y,w,h,rad){
 const r=Math.min(rad,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function cardBox(ctx,x,y,w,h,bg='#fffaf4'){rectRound(ctx,x,y,w,h,22);ctx.fillStyle=bg;ctx.fill();ctx.strokeStyle='#dccfc0';ctx.lineWidth=2;ctx.stroke()}
function cardRing(ctx,cx,cy,r,v,label,color){
 ctx.lineWidth=17;ctx.strokeStyle='#e9dfd3';ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle=color;ctx.lineCap='round';ctx.beginPath();ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*v/100);ctx.stroke();ctx.lineCap='butt';
 drawTextFit(ctx,v+'%',cx,cy+14,r*1.65,55,35,900,color,'center');
 drawTextFit(ctx,label,cx,cy+r+40,430,27,18,800,'#273c35','center');
}
function renderShareCanvas(r){
 const canvas=doc.createElement('canvas');canvas.width=1080;canvas.height=1350;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
 ctx.fillStyle='#f5eee3';ctx.fillRect(0,0,1080,1350);
 const bg=ctx.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,'#f9efe5');bg.addColorStop(1,'#e9ece1');ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 ctx.textBaseline='alphabetic';
 drawTextFit(ctx,'COMPATIBILITY REPORT  ✦',54,76,800,27,22,900,'#273c35');
 drawTextFit(ctx,named('雄大との相性診断'),54,123,970,29,24,800,'#586f60');
 cardBox(ctx,45,151,990,284,'#fff8ef');
 drawTextFit(ctx,'TYPE '+pad(r.typeNo)+' / 64',72,198,260,24,20,800,'#77877b');
 drawTextFit(ctx,r.profile.group,1004,198,570,25,19,800,'#af594c','right');
 ctx.font=chooseFont(59,900);wrapText(ctx,r.profile.name,74,270,930,68,2,'#af594c');
 const nameLines=ctx.measureText(r.profile.name).width>930?2:1;
 ctx.font=chooseFont(29,800);wrapText(ctx,'「'+clean(r.profile.quote).replace(/^「|」$/g,'')+'」',74,nameLines===2?367:330,930,37,2,'#273c35');
 cardBox(ctx,45,452,488,237);cardBox(ctx,547,452,488,237);
 cardRing(ctx,289,555,70,r.liking,named('雄大好き度'),'#af594c');
 cardRing(ctx,791,555,70,r.compatibility,named('雄大との相性度'),'#54796a');
 cardBox(ctx,45,706,488,527);cardBox(ctx,547,706,488,527);
 drawTextFit(ctx,'相性マップ',68,749,440,28,24,900);
 drawTextFit(ctx,'好意の性質',570,749,440,28,24,900);
 const mx=92,my=789,ms=390,cell=ms/8,colors=['#e2ecdf','#e5e7d2','#f2dfd3','#ebc8bf'];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  ctx.fillStyle=x===r.x&&y===r.y?'#b96352':colors[quadFor(x,y)];
  ctx.fillRect(mx+x*cell,my+(7-y)*cell,cell,cell);ctx.strokeStyle='#889d8b55';ctx.lineWidth=1;ctx.strokeRect(mx+x*cell,my+(7-y)*cell,cell,cell);
 }
 ctx.strokeStyle='#6a7f6d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(mx,my+ms/2);ctx.lineTo(mx+ms,my+ms/2);ctx.moveTo(mx+ms/2,my);ctx.lineTo(mx+ms/2,my+ms);ctx.stroke();
 const px=mx+ms*markerWithin(r.xPct,r.x)/100,py=my+ms*(1-markerWithin(r.yPct,r.y)/100);
 ctx.beginPath();ctx.arc(px,py,11,0,Math.PI*2);ctx.fillStyle='#a64d3f';ctx.fill();ctx.strokeStyle='#fffaf0';ctx.lineWidth=5;ctx.stroke();ctx.beginPath();ctx.arc(px,py,16,0,Math.PI*2);ctx.strokeStyle='#324a3e';ctx.lineWidth=3;ctx.stroke();
 drawTextFit(ctx,'隠す',mx,my+ms+27,170,19,16,700,'#63776a');drawTextFit(ctx,'全開',mx+ms,my+ms+27,170,19,16,700,'#63776a','right');
 drawTextFit(ctx,'感情',mx+ms/2,my-7,150,18,16,700,'#63776a','center');
 drawTextFit(ctx,'理性',mx+ms/2,my+ms+23,150,17,15,700,'#63776a','center');
 drawTextFit(ctx,QUADS[r.quad][0],mx+ms/2,1223,380,21,18,800,'#af594c','center');
 const cx=791,cy=971,rad=144;
 const polygon=(vs,fill,stroke,w=1)=>{ctx.beginPath();vs.forEach((v,i)=>{const [x,y]=polar(i,6,rad*v/100,cx,cy);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}};
 polygon(Array(6).fill(100),'#f3ebe2','#d6c7b6');
 for(const level of [25,50,75])polygon(Array(6).fill(level),null,'#d6c7b6');
 for(let i=0;i<6;i++){const [x,y]=polar(i,6,rad,cx,cy);ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.strokeStyle='#d6c7b6';ctx.lineWidth=1;ctx.stroke()}
 polygon(METRICS.map(([k])=>r.metrics[k]),'#b86b5c55','#a75145',3);
 METRICS.forEach(([k,label],i)=>{const [x,y]=polar(i,6,rad+30,cx,cy);drawTextFit(ctx,label,x,y+4,130,20,16,800,'#40584a','center');drawTextFit(ctx,r.metrics[k]+'%',x,y+25,100,18,15,700,'#af594c','center')});
 drawTextFit(ctx,'※娯楽・ジョーク診断',54,1292,970,23,18,800,'#657468');
 drawTextFit(ctx,'COMPATIBILITY / 64 TYPES',1024,1292,450,19,15,700,'#657468','right');
 return canvas;
}
function prepareShare(){
 shareBlob=null;sharePromise=new Promise((resolve,reject)=>{
  try{const cv=renderShareCanvas(res);cv.toBlob(blob=>blob?resolve(blob):reject(Error('画像の生成に失敗しました')),'image/png')}catch(e){reject(e)}
 }).then(b=>{shareBlob=b;return b}).catch(e=>{console.warn(e);return null});
}
const quizURL=()=>new URL('./',window.location.href).href;
function download(blob,filename='yudai-match-type-'+pad(res.typeNo)+'.png'){
 if(!blob)return false;
 const url=URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=filename;a.style.display='none';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return true;
}
async function copyLink(){
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(quizURL());return true}}catch{}
 const el=doc.createElement('textarea');el.value=quizURL();el.readOnly=true;el.style.position='fixed';el.style.opacity='0';doc.body.append(el);el.focus();el.select();let ok=false;try{ok=doc.execCommand('copy')}catch{}el.remove();return ok;
}
function resetPrivateReport(){
 $('private-report').hidden=true;$('show-private-report').setAttribute('aria-expanded','false');
 $('private-confirm').checked=false;$('save-private-report').disabled=true;$('save-private-card').disabled=true;$('private-report-preview').replaceChildren();
}
function privateReportText(){
 if(!res)return '';
 const lines=[named('雄大との相性診断 — 回答付きレポート（非公開情報を含む）'),'このファイルには本人が入力した呼び方・全回答を含みます。共有する際は本人が内容を確認してください。','娯楽・ジョーク診断。実際の好意や同意を判定するものではありません。','', '呼び方：'+nickname,'診断タイプ：TYPE '+pad(res.typeNo)+' / 64 '+res.profile.name,'系統：'+res.profile.group,'好き度：'+res.liking+'%','相性度：'+res.compatibility+'%', ...METRICS.map(([k,l])=>l+'：'+res.metrics[k]+'%')];
 for(const [k,l] of [['friendship','友情としての好意'],['romance','恋愛としての好意'],['intimacy','大人の距離感']])if(res.motives[k]!==null)lines.push(l+'：'+res.motives[k]+'%');
 lines.push('','全回答（24問）：');
 data.questions.forEach((q,i)=>lines.push('Q'+pad(i+1)+' ［'+q.stage+'］ '+q.prompt,'回答：'+q.options[answers[i]].text,''));
 return lines.join('\n');
}
function togglePrivateReport(){
 if(!res)return;
 if(!$('private-report').hidden){resetPrivateReport();return}
 $('private-report').hidden=false;$('show-private-report').setAttribute('aria-expanded','true');
 const out=doc.createElement('pre');out.textContent=privateReportText();$('private-report-preview').replaceChildren(out);
}
function savePrivateCard(){
 if(!res||$('private-report').hidden||!$('private-confirm').checked)return;
 const base=renderShareCanvas(res),out=doc.createElement('canvas');out.width=base.width;out.height=base.height+70;const ctx=out.getContext('2d');ctx.fillStyle='#f5eee3';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(base,0,0);
 drawTextFit(ctx,encodeAnswers(answers),54,1396,972,28,25,800,'#40584a');
 out.toBlob(blob=>status(download(blob,'compatibility-answer-code.png')?'回答コード付き画像を保存しました。':'画像を保存できませんでした。'),'image/png');
}
function savePrivateReport(){
 if(!res||$('private-report').hidden||!$('private-confirm').checked)return;
 const blob=new Blob([privateReportText()],{type:'text/plain;charset=utf-8'});
 status(download(blob,'compatibility-answers.txt')?'回答付きレポートを保存しました。':'保存できませんでした。');
}
function shareText(){return named('雄大との相性診断：')+res.profile.name+'\n'+res.profile.quote+'\n'+named('雄大好き度 ')+res.liking+'% ／ 相性度 '+res.compatibility+'%\n（娯楽診断）\n診断はこちら：'+quizURL()}
function status(t){$('share-status').textContent=t}
async function share(){
 if(!res)return;
 const b=shareBlob||await sharePromise;
 if(!b){status('画像を作れなかったため、診断リンクをコピーしてください。');return}
 const title=named('雄大との相性診断'),text=shareText();
 try{
  const file=new File([b],'yudai-match-type-'+pad(res.typeNo)+'.png',{type:'image/png'});
  const payload={title,text,files:[file]};
  if(navigator.share&&navigator.canShare?.(payload)){await navigator.share(payload);status('共有しました。');return}
 }catch(e){if(e.name==='AbortError'){status('共有をキャンセルしました。');return}console.warn(e)}
 // Native file sharing is not universal (especially desktop). Keep the
 // image local and make a public quiz link available, without posting anywhere.
 const saved=download(b),copied=await copyLink();
 status((saved?'結果画像を保存しました。':'画像を保存できませんでした。')+(copied?' 診断リンクもコピーしました。':' リンクは「リンクをコピー」から共有できます。'));
}
try{
 rawData=validateData(global.YUDAI_QUIZ_DATA);data=rawData;
 $('start').onclick=start;$('name-form').onsubmit=enterName;$('nickname').oninput=e=>{const el=$('nickname');el.setCustomValidity('');if(!e.isComposing&&Array.from(el.value).length>16)el.value=Array.from(el.value).slice(0,16).join('');};$('name-back').onclick=()=>show('home');$('back').onclick=back;$('next').onclick=advance;
 $('restart').onclick=start;$('edit-answer').onclick=()=>{analyzing++;current=data.questions.length-1;show('quiz',false);renderQuestion();};
 $('share').onclick=share;$('show-private-report').onclick=togglePrivateReport;$('private-confirm').onchange=()=>{$('save-private-report').disabled=!$('private-confirm').checked;$('save-private-card').disabled=!$('private-confirm').checked};$('save-private-card').onclick=savePrivateCard;$('save-private-report').onclick=savePrivateReport;
 $('save').onclick=async()=>{const blob=shareBlob||await sharePromise;status(download(blob)?'結果画像を保存しました。':'画像の保存に失敗しました。')};
 $('copy').onclick=async()=>{status(await copyLink()?'診断リンクをコピーしました。':'コピーできませんでした：'+quizURL())};
 doc.addEventListener('keydown',e=>{
  if(screen!=='quiz'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  if(/^[1-4]$/.test(e.key)){e.preventDefault();select(Number(e.key)-1)}
  else if(e.key==='ArrowLeft'&&e.target.tagName!=='BUTTON'){e.preventDefault();back()}
  else if(e.key==='Enter'&&e.target.tagName!=='BUTTON'&&answers[current]!==null){e.preventDefault();advance()}
 });
 $('reload').onclick=()=>location.reload();
 show('home',false);
}catch(e){console.error(e);$('reload').onclick=()=>location.reload();show('error')}
})(typeof window!=='undefined'?window:globalThis);
