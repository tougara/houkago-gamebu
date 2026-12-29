/* Presentation-only classification of an already resolved duel.
   Never selects an action, modifies scores, or influences game rules. */
const isSeat=seat=>seat===0||seat===1;
export function classifyHighlight(h,priorScores){
 const pre=h.preSupportWinner,win=h.winner;
 const abilityReverse=isSeat(pre)&&h.base[pre]<h.base[1-pre];
 const supportReverse=isSeat(pre)&&isSeat(win)&&win!==pre;
 const finalReverse=h.round===4&&isSeat(win)&&priorScores[win]<priorScores[1-win]&&priorScores[win]+h.point>priorScores[1-win];
 const wallSave=isSeat(h.ironWall);
 const used=h.supportIds.map(id=>id!=null);
 const anySupport=used.some(Boolean);
 const allSupportFailed=anySupport&&used.every((yes,i)=>!yes||!h.supportActive[i]);
 const tier=finalReverse?'final':supportReverse?'support':wallSave?'wall':abilityReverse?'ability':'normal';
 return {abilityReverse,supportReverse,finalReverse,wallSave,anySupport,allSupportFailed,tier};
}
