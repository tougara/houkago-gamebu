ボドバト ブランド素材 v1 — CHAPI GUILD × CORE LAB
制作承認済みの素材案。正式版への適用は雄大さんの別途承認後。

■ ファイル
title-logo.png     1600×550  透過PNG、正式ロゴ案
game-icon.png      512×512   ゲーム一覧用
hero-portrait.png  1080×1350 縦向け集合ビジュアル（ロゴ入り）
hero-landscape.png 1920×1080 横向け集合ビジュアル（ロゴ入り）
social-og.png      1200×630  SNS/OGP用
favicon-16.png     16×16
favicon-32.png     32×32
favicon-48.png     48×48
favicon.ico       16/32/48px
icon-192.png       192×192
icon-512.png       512×512
apple-touch-icon.png 180×180
source-art-git-hashes.txt 元画像18点の照合用

■ 適用方法
試遊版内に専用 brand/ ディレクトリを作り、新規ファイルとして配置。
既存キャラ画像の変更・上書きは禁止。
画像を再加工する場合も、キャラ自体の生成や変更は行わない。
縦横の集合画像に既にロゴがあるため、同時に大きな別ロゴを重ねない。
想定: 縦画面では上部ビジュアル＋下部メニュー、横画面では左右分割。
画面高さが不足する場合は、単独ロゴとCSSで既存キャラを並べる方式も可。

<head> 設定例（brand/ 配置を想定）
<link rel="icon" type="image/png" sizes="32x32" href="./brand/favicon-32.png">
<link rel="icon" type="image/png" sizes="48x48" href="./brand/favicon-48.png">
<link rel="apple-touch-icon" href="./brand/apple-touch-icon.png">
<meta property="og:title" content="ボドバト | 放課後ゲーム部">
<meta property="og:description" content="選べ。読め。切り札を切れ。仲間たちの5番勝負！">
<meta property="og:image" content="公開時に確定するsocial-og.pngの絶対HTTPS URL">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">

ホーム画面アイコンはボドバト固有manifestで192/512を指定。
既存の放課後ゲーム部共通manifestとservice workerは変更しない。
OGPの取得・キャッシュ更新はサービスによって異なるため公開後に確認。
既存ゲームエンジン・オンライン・ルールは変更しない。

■ 原画像保証
core-lab-bodobat-wall-trial の games/bodojan/plus/art/ 内の18 WebPと、
作業用原本のGit blob SHAが18/18一致。
画像生成は使用せず、元の絵を等比で配置・合成した。
元ファイルは一切上書きしていない。
タイプ分類はsupport4→6aのエンジンに従う。
攻め: 雄大・けんすけ・ぶち・もえ・舞・からっぴぃ
守り: 松・ゆみ・いーだー・みおりん・いちか・コア
技巧: もも・じゅり・トミー・りおな・えりぬ・きほ
集合画像は各タイプ6人の配置順をデザイン上選択。
ロゴ・アイコンは独自の図形・文字組みで制作。
色とレイアウトは初稿案。ユーザー試遊後の調整可。
今回の納品にゲームコード変更・GitHub反映・デプロイは含まない。
