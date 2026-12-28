/* Shared visual formatting. Each game retains authority over its own round/score rules. */
(function(root){
 'use strict';
 const num=n=>Number.isInteger(n)&&n>=0?n:0;
 function headerHTML({label,honba,remaining,final}){
  const settled=label==='終局'||label==='精算中';
  return '<span class="round-name">'+label+'</span>'+(!settled?'<span class="round-honba">'+num(honba)+'本場</span>':'')+'<span class="round-rest '+(final?'final':'')+'">'+(final&&remaining>0?'<span class="round-final-long">オーラス・</span><span class="round-final-short" aria-hidden="true">最終・</span>':'')+'残り'+num(remaining)+'局</span>';
 }
 function bannerText({label,honba,final},single=false){
  const special=single?'一局勝負':final?'オーラス':'';
  return {title:special||label,detail:(special?label+' ':'')+num(honba)+'本場',final:!!(single||final)};
 }
 root.BodojanRoundDisplay={headerHTML,bannerText};
})(typeof window!=='undefined'?window:globalThis);
