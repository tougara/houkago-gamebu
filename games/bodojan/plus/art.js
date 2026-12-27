const NAMES=['雄大','松','もも','じゅり','ゆみ','けんすけ','トミー','ぶち','いーだー','もえ','りおな','えりぬ','舞','みおりん','リスト','きほ','いちか','からあげチャン','コア'];
const COLORS=['#e34444','#36a7c5','#ef87b5','#9861cb','#d9b52c','#38a064','#3064ce','#ed9136','#8c2748','#969696','#db4a8d','#79c8ef','#a87343','#7e858d'];
const C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
const TILE_ART_WIDTHS=[125,150,202,202,147,181,200,181,151,149,164,142,218,212,160,218,218,218,218];
const ART=["./art/00.webp", "./art/01.webp", "./art/02.webp", "./art/03.webp", "./art/04.webp", "./art/05.webp", "./art/06.webp", "./art/07.webp", "./art/08.webp", "./art/09.webp", "./art/10.webp", "./art/11.webp", "./art/12.webp", "./art/13.webp", "./art/14.webp","./art/15.webp","./art/16.webp","./art/karage.webp","./art/core.webp"];

// Keep the reserved legacy list ID 14 out of the selectable Plus roster.
const PLUS_AVATARS=Object.freeze([...Array.from({length:14},(_,i)=>i),15,16,17,18]);
const isPlusOnlyAvatar=n=>n===15||n===16;
const isPlusHead=n=>isPlusOnlyAvatar(n)||n===17||n===18;
