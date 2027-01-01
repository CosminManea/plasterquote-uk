import {createClient} from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'
import {access} from './access.mjs'
import {studio,owner} from './studio.ts'
const env=(k:string)=>Deno.env.get(k)||''
const origin='https://plasterquote.co.uk'
const home=origin+'/pro/'
const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(data:unknown,status=200)=>Response.json(data,{headers,status})
async function testCheckout(uid:string,plan:string){
 const prices=new Map([['monthly',env('MONTHLY_PRICE')||'price_1Ut81SJN0nNSZ7CnPcweq0cC'],['annual',env('ANNUAL_PRICE')||'price_1Ut81VJN0nNSZ7CnLDhndnGq'],['purchase',env('PURCHASE_PRICE')||'price_1Ut81PJN0nNSZ7CnieD1D0t4']])
 const expected=new Map([['monthly',999],['annual',9900],['purchase',19900]])
 const secret=env('STRIPE_TEST_SECRET')
 const id=prices.get(plan)
 if(!expected.has(plan))return reply({},400)
 if(!secret.startsWith('sk_test_')||!id?.startsWith('price_'))return reply({error:'Test checkout is not configured'},503)
 const stripe=new Stripe(secret,{httpClient:Stripe.createFetchHttpClient()})
 const price=await stripe.prices.retrieve(id)
 const interval=plan==='monthly'?'month':'year'
 const valid=plan==='purchase'?price.type==='one_time':price.recurring?.interval===interval&&price.recurring.interval_count===1&&price.recurring.usage_type==='licensed'
 if(price.livemode||!price.active||price.currency!=='gbp'||price.unit_amount!==expected.get(plan)||!valid)return reply({error:'Check sandbox price settings'},409)
 const session=await stripe.checkout.sessions.create({
  mode:plan==='purchase'?'payment':'subscription',client_reference_id:uid,
  metadata:{plan,source:'pro_trial_sandbox'},payment_method_types:['card'],
  line_items:[{price:id,quantity:1}],success_url:home+'?sandbox=returned',cancel_url:home+'?sandbox=cancelled'
 },{idempotencyKey:'pq-test-'+uid+'-'+id+'-'+Math.floor(Date.now()/1800000)})
 if(session.livemode||!session.url||new URL(session.url).origin!=='https://checkout.stripe.com')return reply({},503)
 return reply({url:session.url})
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({},405)
 try{
 const requested=new URL(req.url).searchParams.get('trial')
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
 if(requested==='checkout')return await testCheckout(data.id,body.plan)
 const state=access(data.started_at,Date.now())
 return reply({...state,code:fresh?code:undefined,html:state.mode==='trial'?studio.replace('ACCOUNT_SCOPE',data.id):undefined})
 }
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
 if(!token)return reply({},401)
 const {data:{user},error}=await db.auth.getUser(token)
 if(error||!user?.email_confirmed_at||!user.email)return reply({},401)
 const uid=user.id
 const table=()=>db.from('pro_accounts')
 const insert=await table().upsert({user_id:uid},{onConflict:'user_id',ignoreDuplicates:true})
 if(insert.error)throw insert.error
 const read=async()=>{const {data,error}=await table().select('*').eq('user_id',uid).single();if(error)throw error;return data}
 const account=await read()
 const {action,plan}=await req.json()
 const ids=new Map([['monthly',env('MONTHLY_PRICE')||'price_1Ut81SJN0nNSZ7CnPcweq0cC'],['annual',env('ANNUAL_PRICE')||'price_1Ut81VJN0nNSZ7CnLDhndnGq'],['purchase',env('PURCHASE_PRICE')||'price_1Ut81PJN0nNSZ7CnieD1D0t4']])
 const secret=env('STRIPE_TEST_SECRET')
 const stripe=secret.startsWith('sk_test_')&&[...ids.values()].every(x=>x.startsWith('price_'))?new Stripe(secret,{httpClient:Stripe.createFetchHttpClient()}):null
 let customer=account.stripe_customer
 let paid=false,sub=false
 if(stripe&&customer){
 const subscriptions=await stripe.subscriptions.list({customer,status:'active',limit:100})
 sub=subscriptions.data.some(s=>s.items.data.some(i=>[ids.get('monthly'),ids.get('annual')].includes(i.price.id)))
 if(account.checkout_id){
 const session=await stripe.checkout.sessions.retrieve(account.checkout_id,{expand:['line_items','payment_intent.latest_charge']})
 const pi=session.payment_intent
 const charge=pi&&typeof pi!=='string'?pi.latest_charge:null
 paid=Boolean(session.customer===customer&&session.client_reference_id===uid&&session.mode==='payment'&&session.payment_status==='paid'&&session.line_items?.data[0]?.price?.id===ids.get('purchase')&&charge&&typeof charge!=='string'&&charge.paid&&!charge.amount_refunded&&!charge.disputed)
 }
 }
 const state=access(account.started_at,Date.now(),sub,paid)
 if(action==='portal'&&stripe&&customer&&sub){
 const portal=await stripe.billingPortal.sessions.create({customer,return_url:home})
 return reply({url:portal.url})
 }
 if(action==='checkout'){
 if(!stripe||!ids.has(plan)||state.mode!=='expired')return reply({},403)
 if(!customer){
 const created=await stripe.customers.create({email:user.email,metadata:{uid}},{idempotencyKey:'pq-'+uid})
 const result=await table().update({stripe_customer:created.id}).eq('user_id',uid).is('stripe_customer',null)
 if(result.error)throw result.error
 customer=(await read()).stripe_customer
 }
 if(account.checkout_id){
 const previous=await stripe.checkout.sessions.retrieve(account.checkout_id)
 if(previous.status==='open'){
 if(previous.metadata?.plan===plan)return reply({url:previous.url})
 await stripe.checkout.sessions.expire(previous.id)
 }
 }
 const next=await stripe.checkout.sessions.create({customer,client_reference_id:uid,metadata:{plan},mode:plan==='purchase'?'payment':'subscription',payment_method_types:['card'],line_items:[{price:ids.get(plan),quantity:1}],success_url:home,cancel_url:home})
 const result=await table().update({checkout_id:next.id}).eq('user_id',uid)
 if(result.error)throw result.error
 return reply({url:next.url})
 }
 return reply({...state,testBilling:!!stripe,html:action==='open'&&state.mode!=='expired'?(paid?owner:studio).replace('ACCOUNT_SCOPE',uid):undefined})
 }catch{return reply({error:'Unable to verify access. Please retry.'},503)}
})
