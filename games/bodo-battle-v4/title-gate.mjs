// First title entry only; direct game/online routes must remain uninterrupted.
export const isTitleEntry=mode=>!['online','cpu','local','catalog','effects'].includes(mode);
export function createTitleGate({dialog,button,unlock}){
 let pending=false,shown=false;
 function show(){if(shown)return;shown=true;pending=true;dialog.showModal()}
 button.addEventListener('click',()=>{
  if(!pending)return;
  pending=false;
  // Both Web Audio contexts resume inside this trusted gesture.
  unlock();
  dialog.close();
 });
 dialog.addEventListener('cancel',event=>{if(pending)event.preventDefault()});
 return {show,isPending:()=>pending};
}
