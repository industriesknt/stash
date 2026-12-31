import json, urllib.request, urllib.error, secrets, string, time

REF='bbsyabpzkeixddjtplqy'
BASE=f'https://{REF}.supabase.co'
env=dict(l.split('=',1) for l in open('/tmp/kntsec/supabase.env').read().splitlines() if '=' in l)
SBP=env['SBP_TOKEN'].strip()
keys={k['name']:k['api_key'] for k in json.load(open('/tmp/keys.json'))}
ANON=keys['anon']; SERVICE=keys['service_role']

def mgmt_sql(q):
    req=urllib.request.Request(f'https://api.supabase.com/v1/projects/{REF}/database/query',
        data=json.dumps({'query':q}).encode(),
        headers={'Content-Type':'application/json','Authorization':f'Bearer {SBP}'})
    with urllib.request.urlopen(req,timeout=110) as r: return json.loads(r.read().decode() or 'null')

def http(method, path, token=None, body=None, schema=None, prefer=None):
    headers={'apikey':ANON,'Content-Type':'application/json'}
    if token: headers['Authorization']=f'Bearer {token}'
    if schema:
        headers['Accept-Profile']=schema; headers['Content-Profile']=schema
    if prefer: headers['Prefer']=prefer
    data=json.dumps(body).encode() if body is not None else None
    req=urllib.request.Request(BASE+path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req,timeout=45) as r:
            raw=r.read().decode()
            return r.status, (json.loads(raw) if raw.strip() else None)
    except urllib.error.HTTPError as e:
        raw=e.read().decode()
        try: parsed=json.loads(raw)
        except Exception: parsed=raw[:200]
        return e.code, parsed

results=[]
def check(name, ok, detail):
    results.append((name, ok, detail))
    print(('PASS ' if ok else 'FAIL ')+name+' :: '+str(detail)[:220])

# ---------- 1. synthetic identities ----------
def ensure_user(email, password):
    code, res = http('POST','/auth/v1/admin/users', SERVICE,
        {'email':email,'password':password,'email_confirm':True}, )
    if code in (200,201): return res['id']
    code2, res2 = http('GET', '/auth/v1/admin/users?per_page=200', SERVICE)
    users = res2.get('users', res2) if isinstance(res2, dict) else res2
    for u in users or []:
        if u.get('email')==email:
            http('PUT', f"/auth/v1/admin/users/{u['id']}", SERVICE, {'password':password,'email_confirm':True})
            return u['id']
    raise RuntimeError(f'cannot create {email}: {code} {res}')

pwA='Stash-'+''.join(secrets.choice(string.ascii_letters+string.digits) for _ in range(16))
pwB='Stash-'+''.join(secrets.choice(string.ascii_letters+string.digits) for _ in range(16))
A_ID=ensure_user('stash-test-a@example.com', pwA)
B_ID=ensure_user('stash-test-b@example.com', pwB)
json.dump({'A':{'id':A_ID,'email':'stash-test-a@example.com','pw':pwA},
           'B':{'id':B_ID,'email':'stash-test-b@example.com','pw':pwB}}, open('/tmp/stashsec/test_users.json','w'))
print('users', A_ID, B_ID)

def signin(email, pw):
    code,res=http('POST','/auth/v1/token?grant_type=password', None, {'email':email,'password':pw})
    if code!=200: raise RuntimeError(f'signin failed {code} {res}')
    return res['access_token']
TA=signin('stash-test-a@example.com', pwA)
TB=signin('stash-test-b@example.com', pwB)
print('tokens ok')

# ---------- 2. seed A's stash data ----------
seed=f"""
delete from stash.periods where user_id in ('{A_ID}','{B_ID}');
delete from stash.goals where user_id in ('{A_ID}','{B_ID}');
delete from stash.settings where user_id in ('{A_ID}','{B_ID}');
insert into stash.settings (user_id, timezone) values ('{A_ID}','Australia/Brisbane');
insert into stash.goals (id,user_id,name,icon,target_cents,start_date,target_date,frequency,pay_day,min_cents,max_cents,reveal_date)
values ('11111111-1111-1111-1111-111111111111','{A_ID}','Secret goal','target',500000,(now() at time zone 'Australia/Brisbane')::date,(now() at time zone 'Australia/Brisbane')::date+300,'daily',null,100,2600,(now() at time zone 'Australia/Brisbane')::date+300),
       ('22222222-2222-2222-2222-222222222222','{A_ID}','Revealed goal','beach',10000,(now() at time zone 'Australia/Brisbane')::date-40,(now() at time zone 'Australia/Brisbane')::date-10,'daily',null,100,500,(now() at time zone 'Australia/Brisbane')::date-10);
insert into stash.periods (goal_id,user_id,period_start,period_end,amount_cents,status,confirmed_at)
values ('11111111-1111-1111-1111-111111111111','{A_ID}',(now() at time zone 'Australia/Brisbane')::date,(now() at time zone 'Australia/Brisbane')::date,1234,'due',null),
       ('22222222-2222-2222-2222-222222222222','{A_ID}',(now() at time zone 'Australia/Brisbane')::date-30,(now() at time zone 'Australia/Brisbane')::date-30,250,'transferred',now()),
       ('22222222-2222-2222-2222-222222222222','{A_ID}',(now() at time zone 'Australia/Brisbane')::date-29,(now() at time zone 'Australia/Brisbane')::date-29,300,'transferred',now());
select 1;
"""
mgmt_sql(seed)
pid=mgmt_sql(f"select id from stash.periods where goal_id='11111111-1111-1111-1111-111111111111'")[0]['id']
print('seeded, period', pid)

# ---------- 3. matrix ----------
S='stash'
# own reads
c,r = http('GET','/rest/v1/goals?select=id,name',TA,schema=S)
check('A can read own goals', c==200 and isinstance(r,list) and len(r)==2, (c,len(r) if isinstance(r,list) else r))
c,r = http('GET','/rest/v1/goals?select=id,name',TB,schema=S)
check('B sees no goals', c==200 and r==[], (c,r))
c,r = http('GET','/rest/v1/goals?select=id,name',None,schema=S)
check('signed-out cannot read goals', c in (401,403), (c,str(r)[:120]))

# periods: amounts must be unreadable even for the owner
c,r = http('GET','/rest/v1/periods?select=amount_cents',TA,schema=S)
check('A cannot read period amounts', c in (401,403), (c,str(r)[:160]))
c,r = http('GET','/rest/v1/periods?select=id,status,period_start',TA,schema=S)
check('A can read own period status without amounts', c==200 and len(r)==3 and 'amount_cents' not in json.dumps(r), (c,r if c!=200 else len(r)))
c,r = http('GET','/rest/v1/periods?select=id,status,period_start',TB,schema=S)
check('B sees no periods', c==200 and r==[], (c,r))

# writes across users
c,r = http('PATCH',f'/rest/v1/goals?id=eq.11111111-1111-1111-1111-111111111111',TB,{'name':'hacked'},schema=S,prefer='return=representation')
check('B cannot rename A goal', c in (200,204) and (r in (None,[],{}) ), (c,r))
c,r = http('DELETE','/rest/v1/goals?id=eq.11111111-1111-1111-1111-111111111111',TB,schema=S,prefer='return=representation')
check('B cannot delete A goal', c in (200,204) and (r in (None,[],{})), (c,r))
c,r = http('POST','/rest/v1/goals',TB,{'user_id':A_ID,'name':'planted','icon':'target','target_cents':1000,
    'start_date':'2027-01-01','target_date':'2027-12-31','frequency':'daily','min_cents':100,'max_cents':200,'reveal_date':'2027-12-31'},schema=S)
check('B cannot insert a goal as A', c in (401,403), (c,str(r)[:160]))
c,r = http('GET','/rest/v1/settings?select=*',TB,schema=S)
check('B sees no settings', c==200 and r==[], (c,r))
c,r = http('POST','/rest/v1/settings',TB,{'user_id':A_ID,'currency':'USD'},schema=S,prefer='resolution=merge-duplicates')
check('B cannot write A settings', c in (401,403), (c,str(r)[:160]))

# rpc surface
c,r = http('POST','/rest/v1/rpc/home_state',TA,{},schema=S)
check('A home_state returns own due payment', c==200 and isinstance(r,list) and len(r)>=1 and r[0].get('amount_cents')==1234, (c,r))
c,r = http('POST','/rest/v1/rpc/home_state',TB,{},schema=S)
check('B home_state returns nothing of A', c==200 and r==[], (c,r))
c,r = http('POST','/rest/v1/rpc/home_state',None,{},schema=S)
check('signed-out cannot call home_state', c in (401,403,404), (c,str(r)[:120]))
c,r = http('POST','/rest/v1/rpc/confirm_periods',TB,{'p_period_ids':[pid]},schema=S)
check('B cannot confirm A payment', c==200 and r==0, (c,r))
c,r = http('POST','/rest/v1/rpc/undo_confirm',TB,{'p_period_ids':[pid]},schema=S)
check('B cannot undo A payment', c==200 and r==0, (c,r))
c,r = http('POST','/rest/v1/rpc/reveal',TB,{'p_goal_id':'22222222-2222-2222-2222-222222222222'},schema=S)
check('B cannot reveal A total', c in (400,403,404) or r in ([],None), (c,str(r)[:160]))
c,r = http('POST','/rest/v1/rpc/reveal',TA,{'p_goal_id':'11111111-1111-1111-1111-111111111111'},schema=S)
check('A cannot reveal before reveal date', c in (400,403) or (isinstance(r,dict) and 'error' in r) or r==[], (c,str(r)[:160]))
c,r = http('POST','/rest/v1/rpc/reveal',TA,{'p_goal_id':'22222222-2222-2222-2222-222222222222'},schema=S)
saved = r[0]['saved_cents'] if isinstance(r,list) and r else None
check('A reveal after date returns own total only', saved==550, (c,r))
c,r = http('POST','/rest/v1/rpc/reveal',None,{'p_goal_id':'22222222-2222-2222-2222-222222222222'},schema=S)
check('signed-out cannot reveal', c in (401,403,404), (c,str(r)[:120]))
c,r = http('POST','/rest/v1/rpc/today_for',TA,{'p_user':B_ID},schema=S)
check('today_for is closed to callers', c in (401,403,404), (c,str(r)[:120]))
c,r = http('POST','/rest/v1/rpc/ensure_periods',TB,{'p_goal_id':'11111111-1111-1111-1111-111111111111'},schema=S)
check('B cannot generate periods on A goal', c in (400,401,403,404) or r is None, (c,str(r)[:160]))

# ---------- 4. KNT app unaffected ----------
for tbl in ['transactions','members','rent_payments','accounts','settings']:
    c,r = http('GET',f'/rest/v1/{tbl}?select=*',TB)
    empty = (c==200 and r==[]) or c in (401,403,404)
    check(f'KNT {tbl} not readable by a non-member (B)', empty, (c,str(r)[:120]))
    c2,r2 = http('GET',f'/rest/v1/{tbl}?select=*',None)
    check(f'KNT {tbl} not readable signed-out', (c2==200 and r2==[]) or c2 in (401,403,404), (c2,str(r2)[:120]))
c,r = http('GET','/rest/v1/transactions?select=*',TA)
check('KNT transactions not readable by stash-only user (A)', (c==200 and r==[]) or c in (401,403,404), (c,str(r)[:120]))


# ---------- 4b. sweep every public (KNT) table as B, anon and A ----------
tables=[r['table_name'] for r in mgmt_sql("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1")]
leaks=[]
for tbl in tables:
    for who,tok in (('B',TB),('anon',None),('A',TA)):
        c,r = http('GET',f'/rest/v1/{tbl}?select=*&limit=1',tok)
        rows = isinstance(r,list) and len(r)>0
        if rows: leaks.append((tbl,who,c,str(r)[:80]))
check(f'all {len(tables)} KNT tables deny B, anon and stash-only A', not leaks, leaks[:5] if leaks else 'no rows returned to any of them')

print('\nSUMMARY', sum(1 for _,ok,_ in results if ok), 'pass /', len(results), 'checks')
json.dump([{'name':n,'ok':ok,'detail':str(d)[:300]} for n,ok,d in results], open('/tmp/stash_sec_results.json','w'), indent=1)
