import {createClient} from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'
import {access} from '../pro/access.mjs'
import {studio,owner} from '../pro/studio.ts'
const env=(k:string)=>Deno.env.get(k)||''
const origin='https://plasterquote.co.uk'
const home=origin+'/pro/sandbox/'
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(data:unknown,status=200)=>Response.json(data,{headers,status})

 const prices=new Map([['monthly',env('MONTHLY_PRICE')||'price_1Ut81SJN0nNSZ7CnPcweq0cC'],['annual',env('ANNUAL_PRICE')||'price_1Ut81VJN0nNSZ7CnLDhndnGq'],['purchase',env('PURCHASE_PRICE')||'price_1Ut81PJN0nNSZ7CnieD1D0t4']])
 const expected=new Map([['monthly',999],['annual',9900],['purchase',19900]])
async function testCheckout(uid:string,plan:string){
 const secret=env('STRIPE_TEST_SECRET')
 const id=prices.get(plan)
 if(!expected.has(plan))return reply({},400)
 if(!/^(sk|rk)_test_/.test(secret)||!id?.startsWith('price_'))return reply({error:'Test checkout is not configured'},503)
 const stripe=new Stripe(secret,{httpClient:Stripe.createFetchHttpClient()})
 const price=await stripe.prices.retrieve(id)
 const interval=plan==='monthly'?'month':'year'
 const valid=plan==='purchase'?price.type==='one_time':price.recurring?.interval===interval&&price.recurring.interval_count===1&&price.recurring.usage_type==='licensed'
 if(price.livemode||!price.active||price.currency!=='gbp'||price.unit_amount!==expected.get(plan)||!valid)return reply({error:'Check sandbox price settings'},409)
 const session=await stripe.checkout.sessions.create({
  mode:plan==='purchase'?'payment':'subscription',client_reference_id:uid,
  metadata:{plan,source:'pro_trial_sandbox'},payment_method_types:['card'],
  line_items:[{price:id,quantity:1}],success_url:home+'?sandbox=returned&session_id={CHECKOUT_SESSION_ID}',cancel_url:home+'?sandbox=cancelled'
 },{idempotencyKey:'pq-test-'+uid+'-'+id+'-'+Math.floor(Date.now()/1800000)})
 if(session.livemode||!session.url||new URL(session.url).origin!=='https://checkout.stripe.com')return reply({},503)
 await remember(uid,session.id)
 return reply({url:session.url})
}
async function verify(uid:string,id:string){
 const secret=env('STRIPE_TEST_SECRET')
 if(!/^(sk|rk)_test_/.test(secret)||!/^cs_test_[a-zA-Z0-9]+$/.test(id))return false
 const stripe=new Stripe(secret,{httpClient:Stripe.createFetchHttpClient()})
 const s=await stripe.checkout.sessions.retrieve(id,{expand:['line_items','subscription','payment_intent.latest_charge']})
 const plan=s.metadata?.plan||''
 const item=s.line_items?.data[0]
 if(s.livemode||s.status!=='complete'||s.payment_status!=='paid'||s.client_reference_id!==uid||s.metadata?.source!=='pro_trial_sandbox'||!prices.has(plan)||s.currency!=='gbp'||s.amount_total!==expected.get(plan)||item?.price?.id!==prices.get(plan)||item?.quantity!==1)return false
 if(plan==='purchase'){
 const pi=s.payment_intent
 const ch=pi&&typeof pi!=='string'?pi.latest_charge:null
 return !!(s.mode==='payment'&&ch&&typeof ch!=='string'&&ch.paid&&!ch.amount_refunded&&!ch.disputed)
 }
 const sub=s.subscription
 return !!(s.mode==='subscription'&&sub&&typeof sub!=='string'&&sub.status==='active'&&sub.items.data.some(i=>i.price.id===prices.get(plan)))
}
async function remember(uid:string,id:string){
 const {error}=await db.from('pro_sandbox_sessions').upsert({trial_id:uid,session_id:id},{onConflict:'session_id',ignoreDuplicates:true})
 if(error)throw error
}
async function paidAccess(uid:string,returned?:string){
 const {data,error}=await db.from('pro_sandbox_sessions').select('session_id').eq('trial_id',uid).order('created_at',{ascending:false}).limit(5)
 if(error)throw error
 for(const row of data){
 if(await verify(uid,row.session_id))return true
 }
 if(returned&&!data.some(row=>row.session_id===returned)&&await verify(uid,returned)){
 await remember(uid,returned)
 return true
 }
 return false
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({},405)
 try{
 const requested=new URL(req.url).searchParams.get('trial')
 if(requested==='ready')return reply({testKeyConfigured:/^(sk|rk)_test_/.test(env('STRIPE_TEST_SECRET'))})
 if(requested!==null){
 if(req.headers.get('origin')!==origin)return reply({},403)
 const trials=()=>db.from('pro_trial_codes')
 const fresh=requested==='start'
 if(!fresh&&requested!=='open'&&requested!=='checkout')return reply({},400)
 const body=fresh?{}:await req.json()
 const code=fresh?crypto.randomUUID().replaceAll('-','').toUpperCase():body.code
 if(typeof code!=='string'||!/^[A-F0-9]{32}$/.test(code))return reply({},400)
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))
 const code_hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
 if(fresh){
 const {count,error}=await trials().select('id',{count:'exact',head:true}).gte('started_at',new Date(Date.now()-60000).toISOString())
 if(error)throw error
 if((count||0)>=60)return reply({},429)
 }
 const query=fresh?trials().insert({code_hash}).select('id,started_at'):trials().select('id,started_at').eq('code_hash',code_hash)
 const {data,error}=await query.maybeSingle()
 if(error)throw error
 if(!data)return reply({},404)
 const verified=!fresh&&await paidAccess(data.id,requested==='open'?body.session_id:undefined)
 if(requested==='checkout')return verified?reply({error:'Already paid'},409):await testCheckout(data.id,body.plan)
 const state=access(data.started_at,Date.now(),verified)
 
 return reply({...state,code:fresh?code:undefined,verified,html:state.mode!=='expired'?studio.replace('ACCOUNT_SCOPE',data.id):undefined})
 }
 return reply({},400)
 }catch(e){return reply({error:(e as any)?.type==='StripePermissionError'?'permission':'unavailable'},503)}
})