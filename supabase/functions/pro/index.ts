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
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return reply({},405)
 try{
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
 const ids=new Map([['monthly',env('MONTHLY_PRICE')],['annual',env('ANNUAL_PRICE')],['purchase',env('PURCHASE_PRICE')]])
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
