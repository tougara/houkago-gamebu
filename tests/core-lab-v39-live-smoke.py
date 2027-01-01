import json,time,urllib.request,sys
from websockets.sync.client import connect
base='https://houkago-online-api.kenkyo11.workers.dev'
origin='https://houkago-gamebu.pages.dev'
def req(path,data=None):
 r=urllib.request.Request(base+path,data=None if data is None else json.dumps(data).encode(),headers={'Origin':origin,'Content-Type':'application/json'})
 with urllib.request.urlopen(r,timeout=15) as f:
  assert f.headers.get('Access-Control-Allow-Origin')==origin
  return json.load(f)
formation=sys.argv[1]
for attempt in range(30):
 try:
  health=req('/api/health');assert health.get('bodoBattleHiddenSupport') and health.get('version')==55;break
 except Exception:
  if attempt==29:raise
  time.sleep(5)
print('live worker version',health['version'],flush=True)
a=req('/api/rooms',{'name':'CORE検証A','gameId':'bodo-battle-v4-standard','formation':formation,'lobbyRoles':True});assert a['ok']
code=a['code'];b=req('/api/rooms/'+code+'/join',{'name':'CORE検証B','expectedGameId':'bodo-battle-v4-standard','supportsFormation':True,'currentBodoBattleOnly':True});assert b['ok']
socks=[]
def socket(p):return connect(base.replace('https','wss')+'/api/rooms/'+code+'/ws?token='+p['token'],origin=origin,open_timeout=15)
def wait(s,fn,timeout=20):
 until=time.monotonic()+timeout
 while time.monotonic()<until:
  data=json.loads(s.recv(timeout=max(.1,until-time.monotonic())))
  if data.get('type')=='error':raise RuntimeError(data.get('error'))
  if fn(data):return data['room']
 raise TimeoutError('room transition')
def emit(s,d):s.send(json.dumps(d))
def battle(r):return r.get('bodoBattle',{}).get('game')
def both(fn):
 return [wait(s,lambda d:bool(d.get('room')) and fn(d['room'])) for s in socks]
def assert_private(rooms):
 for i,r in enumerate(rooms):
  g=battle(r);j=1-i
  assert g['supportVisibility']=='hidden'
  assert g['supportChoices'][j] is None and g['supportPending'][j] is None and g['choices'][j] is None
  assert g['supports'][j]==g['supportUsed'][j]
  assert g['supportHidden'][j]==(all(g['supportCommitted']) and not g['supportUsed'][j])
def cmd(r,action):
 g=battle(r);return dict(type='bodo-battle-action',ruleVersion=4,format='standard',formation=formation,matchId=r['bodoBattle']['matchId'],phase=g['phase'],turn=0 if g['phase']=='support' else g['draftIndex'] if g['phase']=='draft' else g['round'],action=action)
try:
 socks=[socket(a),socket(b)];both(lambda r:len(r['members'])==2 and all(m.get('connected') for m in r['members']))
 for s in socks:emit(s,{'type':'ready','ready':True})
 both(lambda r:r.get('allReady'))
 emit(socks[0],{'type':'bodo-battle-start','ruleVersion':4,'format':'standard','formation':formation})
 rooms=both(lambda r:r.get('bodoBattle') and battle(r)['phase']==('draft' if formation=='draft' else 'support'));print(formation,'online test room started',flush=True)
 if formation=='draft':
  for d in range(12):
   g=battle(rooms[0]);i=g['draftTurn'];emit(socks[i],cmd(rooms[i],{'type':'draft','card':g['pool'][0]}));rooms=both(lambda r:battle(r)['draftIndex']==d+1);assert_private(rooms)
 emit(socks[0],cmd(rooms[0],{'type':'support','supports':['rally']}))
 rooms=both(lambda r:battle(r)['supportCommitted'][0]);assert_private(rooms)
 socks[1].close();socks[1]=socket(b);rooms[1]=wait(socks[1],lambda d:bool(d.get('room',{}).get('bodoBattle')) and battle(d['room'])['supportCommitted'][0]);assert_private(rooms)
 emit(socks[1],cmd(rooms[1],{'type':'support','supports':['wall']}))
 rooms=both(lambda r:battle(r)['phase']=='battle');assert_private(rooms)
 for r in range(5):
  for i in range(2):
   g=battle(rooms[i]);card=next(c for c in g['hands'][i] if c not in g['used'][i]);sup='rally' if i==0 and r==0 else 'wall' if i==1 and r==3 else None
   emit(socks[i],cmd(rooms[i],{'type':'play','card':card,'support':sup}))
   if i==0:
    rooms=both(lambda rr:battle(rr)['round']==r and battle(rr)['committed'][0]);assert_private(rooms)
  rooms=both(lambda rr:battle(rr)['round']==r+1);assert_private(rooms);assert battle(rooms[0])['history']==battle(rooms[1])['history']
 print('live 5 rounds / reconnect / hidden support / fizzle / scores match',flush=True)
finally:
 for s in socks:
  try:s.close()
  except:pass
 for p in [b,a]:
  try:req('/api/rooms/'+code+'/exit',{'token':p['token'],'mode':'leave'})
  except:pass
