const $=id=>document.getElementById(id)
const base='https://bleqoqezqxffcydpiojp.supabase.co',key='sb_publishable_URJ1Fh9JB55f0YG3BCMn5Q_QjUq3Xdx'
let token=sessionStorage.getItem('pq-token'),timer,epoch=0
const message=t=>$('notice').textContent=t
const hide=()=>{$('frame').hidden=true;$('frame').removeAttribute('srcdoc');clearTimeout(timer)}
async function request(path,data,auth=false){
 const response=await fetch(base+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)})
 if(!response.ok){if(response.status===401&&auth){sessionStorage.removeItem('pq-token');location.reload()}const error=new Error()
 error.status=response.status
 throw error}
 return response.status===204?{}:response.json()
}
let busy=false
async function run(fn,fallback='Could not complete this step. Reload and try again.'){
 if(busy)return
 busy=true
 const buttons=[...document.querySelectorAll('button:not(#logout)')]
 buttons.forEach(b=>b.disabled=true)
 message('Please wait…')
 try{await fn()}catch(error){message(error.status===429?'Too many attempts. Wait a few minutes before trying again.':typeof fallback==='function'?fallback(error):fallback)}
 finally{busy=false;buttons.forEach(b=>b.disabled=false);updateResend()}
}
const api=data=>request('/functions/v1/pro',data,true)
async function openStudio(){
 const current=++epoch
 $('logout').hidden=false
 const start=performance.now()
 const result=await api({action:'open'})
 if(current!==epoch)return
 hide();message('');$('gate').hidden=true
 const {mode,remaining,html,testBilling}=result
 $('ended').hidden=mode!=='expired'
 $('manage').hidden=mode!=='subscriber'
 if(mode==='expired'){
 $('clock').textContent='Trial ended'
 $('test').hidden=!testBilling
 if(testBilling)$('plans').textContent='Stripe test mode only. Use test cards only. No real payments.'
 return
 }
 if(!html)throw Error()
 $('clock').textContent=mode==='trial'?'Trial ends '+new Date(result.end).toLocaleString('en-GB'):'Test plan · '+mode
 $('frame').srcdoc=html;$('frame').hidden=false
 if(mode==='trial')timer=setTimeout(()=>{hide();if(!busy)run(openStudio);else message('Access expired. Reload to check your plan.')},Math.max(100,remaining-performance.now()+start))
}
const resend=document.createElement('button')
resend.type='button'
$('back').before(resend)
const hint=document.createElement('p')
$('verify').prepend(hint)
let address='',nextSend=0,countdown
function updateResend(){
 const seconds=Math.ceil((nextSend-Date.now())/1000)
 resend.disabled=busy||seconds>0
 resend.textContent=seconds>0?'Resend in '+seconds+'s':'Resend code'
 if(seconds<=0)clearInterval(countdown)
}
function sendCode(){
 const email=$('email').value.trim()
 if(email===address&&Date.now()<nextSend){
  $('login').hidden=true
  $('verify').hidden=false
  message('Use the latest code or wait for the resend button.')
  return
 }
 return run(async()=>{
  await request('/auth/v1/otp',{email,create_user:true})
  address=email
  nextSend=Date.now()+60000
  clearInterval(countdown)
  countdown=setInterval(updateResend,1000)
  $('login').hidden=true
  $('verify').hidden=false
  hint.textContent='Check '+address+' for your code. If it hasn’t arrived, check your spam folder or change the email address.'
  message('Enter the most recent code.')
  $('code').value=''
  $('code').focus()
 },'We couldn’t send a code. Check your email address and try again shortly.')
}
$('login').onsubmit=e=>{e.preventDefault();return sendCode()}
resend.onclick=sendCode
$('back').onclick=()=>{
 $('code').value=''
 $('login').hidden=false
 $('verify').hidden=true
 message('')
 $('email').focus()
}
$('verify').onsubmit=e=>{e.preventDefault();run(async()=>{
 const data=await request('/auth/v1/verify',{email:address,token:$('code').value.trim(),type:'email'})
 if(!data.access_token)throw Error()
 token=data.access_token;sessionStorage.setItem('pq-token',token);$('code').value=''
 $('verify').hidden=true
 $('gate').hidden=true
 await openStudio()
},error=>token?'Signed in. Reload to retry opening Pro.': [400,401,403,422].includes(error.status)?'That code is invalid or has expired. Try the latest code or request another.':'Could not verify the code. Check your connection and retry.')}
$('logout').onclick=()=>{++epoch;hide();sessionStorage.removeItem('pq-token');location.reload()}
async function redirect(data){
 const {url}=await api(data)
 if(!['https://checkout.stripe.com','https://billing.stripe.com'].includes(new URL(url).origin))throw Error()
 location.assign(url)
}
for(const b of document.querySelectorAll('[data-plan]'))b.onclick=()=>run(()=>redirect({action:'checkout',plan:b.dataset.plan}))
$('manage').onclick=()=>run(()=>redirect({action:'portal'}))
if(!base.startsWith('https://')){$('login').hidden=true;message('Registration is not open yet.')}
else if(token){$('gate').hidden=true;run(openStudio)}
