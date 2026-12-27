const NAMES=['雄大','松','もも','じゅり','ゆみ','けんすけ','トミー','ぶち','いーだー','もえ','りおな','えりぬ','舞','みおりん','リスト','きほ','いちか','からあげチャン','コア'];
const COLORS=['#e34444','#36a7c5','#ef87b5','#9861cb','#d9b52c','#38a064','#3064ce','#ed9136','#8c2748','#969696','#db4a8d','#79c8ef','#a87343','#7e858d'];
const C=[0,1,2,3,4,5,6,6,6,7,7,7,8,8,9,10,11,12,13];
const TILE_ART_WIDTHS=[125,150,202,202,147,181,200,181,151,149,164,142,218,212,160,218,218,218,218];
const ART=["../plus/art/00.webp", "../plus/art/01.webp", "../plus/art/02.webp", "../plus/art/03.webp", "../plus/art/04.webp", "../plus/art/05.webp", "../plus/art/06.webp", "../plus/art/07.webp", "../plus/art/08.webp", "../plus/art/09.webp", "../plus/art/10.webp", "../plus/art/11.webp", "../plus/art/12.webp", "../plus/art/13.webp", "../plus/art/14.webp","../plus/art/15.webp","../plus/art/16.webp","../plus/art/karage.webp","../plus/art/core.webp"];

// Keep the reserved legacy list ID 14 out of the selectable Plus roster.
const PLUS_AVATARS=Object.freeze([...Array.from({length:14},(_,i)=>i),15,16,17,18]);
const isPlusOnlyAvatar=n=>n===15||n===16;
const isPlusHead=n=>isPlusOnlyAvatar(n)||n===17||n===18;
