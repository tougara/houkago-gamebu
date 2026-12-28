/* Original presentation and explanatory text; gameplay follows the second edition of the base deck-building game. */
const make=(id,name,cost,type,art,icon,summary,detail,extra={})=>Object.freeze({id,name,cost,type,art,icon,summary,detail,...extra});
export const CARDS=Object.freeze(Object.fromEntries([
 make('copper','銅貨',0,'treasure',null,'◈','1 金','使うと購入に使える金量が1増える。',{money:1}),
 make('silver','銀貨',3,'treasure',null,'◈','2 金','使うと購入に使える金量が2増える。',{money:2}),
 make('gold','金貨',6,'treasure',null,'◈','3 金','使うと購入に使える金量が3増える。',{money:3}),
 make('estate','屋敷',2,'victory',null,'⌂','1 点','ゲーム終了時に1勝利点。',{vp:1}),
 make('duchy','公領',5,'victory',null,'♜','3 点','ゲーム終了時に3勝利点。',{vp:3}),
 make('province','属州',8,'victory',null,'♛','6 点','ゲーム終了時に6勝利点。属州の山がなくなると、そのターンで対戦終了。',{vp:6}),
 make('curse','呪い',0,'curse',null,'✦','−1 点','ゲーム終了時に1勝利点を失う。',{vp:-1}),
 make('cellar','地下貯蔵庫',2,'action',8,'↻','行動+1・交換','行動回数を1増やす。手札から好きな枚数を捨て、同じ枚数を引く。',{actions:1}),
 make('chapel','礼拝堂',2,'action',4,'✧','最大4枚廃棄','手札から0〜4枚を選んで廃棄する。廃棄したカードは自分のデッキに戻らない。'),
 make('moat','堀',2,'reaction',18,'⬡','引く+2・防御','2枚引く。他人のアタック時、手札の堀を公開すれば、そのアタックを自分だけ無効にできる。',{draw:2}),
 make('harbinger','先触れ',3,'action',1,'↥','引く+1・行動+1','1枚引いて行動を1増やす。捨て札を確認し、好きな1枚を山札の一番上へ戻してもよい。',{draw:1,actions:1}),
 make('merchant','商人',3,'action',2,'◈','引く+1・行動+1','1枚引いて行動を1増やす。このターン最初の銀貨を使うと、このカードを使った回数だけ金量が増える。',{draw:1,actions:1}),
 make('vassal','家臣',3,'action',5,'⚑','金+2・山札','金量を2増やす。山札の一番上を捨て、それがアクションなら行動回数を使わずにプレイしてもよい。',{coins:2}),
 make('village','村',3,'action',15,'⌂','引く+1・行動+2','1枚引き、行動回数を2増やす。',{draw:1,actions:2}),
 make('workshop','工房',3,'action',7,'⚒','4金以下を獲得','供給にある購入価格4以下のカードを1枚獲得し、捨て札に置く。'),
 make('bureaucrat','役人',4,'attack',6,'⚖','銀貨獲得・攻撃','銀貨を山札の上に獲得。他の各プレイヤーは手札の勝利点カード1枚を山札の上に公開して置く。持っていなければ手札を公開する。'),
 make('gardens','庭園',4,'victory',16,'❀','10枚ごとに1点','終了時、自分の全カード10枚につき1勝利点（端数切り捨て）。庭園1枚ごとに計算する。'),
 make('militia','民兵',4,'attack',0,'⚔','金+2・手札3枚','金量を2増やす。他の各プレイヤーは手札が3枚以下になるまでカードを捨てる。',{coins:2}),
 make('moneylender','金貸し',4,'action',11,'◈','銅貨廃棄→金+3','手札の銅貨1枚を廃棄してもよい。廃棄した場合だけ金量を3増やす。'),
 make('poacher','密猟者',4,'action',17,'➶','引+1 行+1 金+1','1枚引き、行動と金量を1増やす。その後、空になった供給の山の数だけ手札を捨てる。',{draw:1,actions:1,coins:1}),
 make('remodel','改築',4,'action',12,'⚒','廃棄→価格+2','手札から1枚を廃棄し、その価格に2を足した額以下のカードを獲得する。'),
 make('smithy','鍛冶屋',4,'action',13,'⚒','引く+3','カードを3枚引く。',{draw:3}),
 make('throne','玉座の間',4,'action',3,'♛','アクション2回','手札のアクション1枚を選び、行動回数を使わずに同じカードの効果を2回順に処理する。'),
 make('bandit','山賊',5,'attack',7,'⚔','金貨獲得・攻撃','金貨を獲得。他の各プレイヤーは山札上2枚を公開し、銅貨以外の財宝があれば1枚廃棄して残りを捨てる。'),
 make('council','議事堂',5,'action',9,'☷','引く+4・購入+1','4枚引いて購入回数を1増やす。他の全員も1枚ずつ引く。',{draw:4,buys:1}),
 make('festival','祝祭',5,'action',2,'✹','行+2 購+1 金+2','行動回数を2、購入回数を1、金量を2増やす。',{actions:2,buys:1,coins:2}),
 make('laboratory','研究所',5,'action',10,'⚗','引く+2・行動+1','2枚引き、行動回数を1増やす。',{draw:2,actions:1}),
 make('library','書庫',5,'action',4,'▤','手札7枚まで引く','手札が7枚になるまで引く。引いたアクションはその場で脇に置いてもよく、最後に脇に置いたカードを捨てる。'),
 make('market','市場',5,'action',1,'◈','引+1 行+1 購+1 金+1','1枚引き、行動・購入・金量をそれぞれ1増やす。',{draw:1,actions:1,buys:1,coins:1}),
 make('mine','鉱山',5,'action',5,'◆','財宝廃棄→価格+3','手札の財宝1枚を廃棄してもよい。廃棄したら、その価格+3以下の財宝を1枚獲得して手札に入れる。'),
 make('sentry','衛兵',5,'action',6,'⬡','引+1 行+1・整理','1枚引き行動を1増やす。山札上2枚を見て、廃棄・捨て札・山札上へ戻すカードを選ぶ。戻す順序も選べる。',{draw:1,actions:1}),
 make('witch','魔女',5,'attack',3,'✦','引く+2・呪い','2枚引く。他の各プレイヤーは供給から呪いを1枚獲得する。',{draw:2}),
 make('artisan','職人',6,'action',12,'⚒','5金以下を手札へ','価格5以下のカードを手札に獲得し、その後手札の1枚を山札の一番上へ置く。')
].map(c=>[c.id,c])));
export const BASIC=['copper','silver','gold','estate','duchy','province','curse'];
export const KINGDOM=Object.keys(CARDS).filter(x=>!BASIC.includes(x));
export const SETS={
 first:{name:'はじめての王国',desc:'基本の動きと財宝・攻撃・改築を学ぶ',cards:['cellar','market','merchant','militia','mine','moat','remodel','smithy','village','workshop']},
 size:{name:'膨らむ王国',desc:'廃棄・獲得・呪いと庭園',cards:['artisan','bandit','bureaucrat','chapel','festival','gardens','sentry','throne','witch','workshop']},
 top:{name:'山札の支配者',desc:'次のドローを操り、連続行動を狙う',cards:['artisan','bureaucrat','council','festival','harbinger','laboratory','moneylender','sentry','vassal','village']},
 skill:{name:'巧みな手札',desc:'手札と行動の連携を楽しむ',cards:['cellar','council','festival','gardens','library','harbinger','militia','poacher','smithy','throne']},
 upgrade:{name:'王国改造',desc:'財宝強化と手札の最適化',cards:['artisan','cellar','market','merchant','mine','moat','moneylender','poacher','remodel','witch']},
 money:{name:'銀と金',desc:'財宝と山札の質を高める',cards:['bandit','bureaucrat','chapel','harbinger','laboratory','merchant','mine','moneylender','throne','vassal']}
};
export const AVATARS=[
 ['雄大','00'],['松','01'],['もも','02'],['じゅり','03'],['ゆみ','04'],['けんすけ','05'],['トミー','06'],['ぶち','07'],['いーだー','08'],['もえ','09'],['りおな','10'],['えりぬ','11'],['舞','12'],['みおりん','13'],null,['きほ','15'],['いちか','16'],['からっぴぃ','karage'],['コア','core']
];
export const isAction=id=>['action','attack','reaction'].includes(CARDS[id]?.type);
export const isTreasure=id=>CARDS[id]?.type==='treasure';
export const isVictory=id=>CARDS[id]?.type==='victory';
export const typeName={action:'アクション',attack:'アクション / アタック',reaction:'アクション / リアクション',treasure:'財宝',victory:'勝利点',curse:'呪い'};
export const sorted=ids=>[...ids].sort((a,b)=>CARDS[a].cost-CARDS[b].cost||CARDS[a].name.localeCompare(CARDS[b].name,'ja'));
