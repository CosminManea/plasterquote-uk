const $=id=>document.getElementById(id)
const base='https://bleqoqezqxffcydpiojp.supabase.co',key='sb_publishable_URJ1Fh9JB55f0YG3BCMn5Q_QjUq3Xdx'
let token=sessionStorage.getItem('pq-token'),timer,epoch=0
const message=t=>$('notice').textContent=t
const hide=()=>{$('frame').hidden=true;$('frame').removeAttribute('srcdoc');clearTimeout(timer)}
async function request(path,data,auth=false){
 const response=await fetch(base+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)})
 if(!response.ok){if(response.status===401&&auth){sessionStorage.removeItem('pq-token');location.reload()}throw Error()}
 return response.status===204?{}:response.json()
}
async function run(fn){
 const buttons=[...document.querySelectorAll('button:not(#logout)')]
 buttons.forEach(b=>b.disabled=true)
 message('Please wait…')
 try{await fn()}catch{message('Could not complete this step. Check your email or reload and try again.')}
 finally{buttons.forEach(b=>b.disabled=false)}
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
 if(mode==='trial')timer=setTimeout(()=>{hide();run(openStudio)},Math.max(100,remaining-performance.now()+start))
}
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{
 await request('/auth/v1/otp',{email:$('email').value.trim(),create_user:true})
 $('login').hidden=true;$('verify').hidden=false;message('Enter the code sent to your email.');$('code').focus()
})}
$('back').onclick=()=>{$('login').hidden=false;$('verify').hidden=true;message('')}
$('verify').onsubmit=e=>{e.preventDefault();run(async()=>{
 const data=await request('/auth/v1/verify',{email:$('email').value.trim(),token:$('code').value.trim(),type:'email'})
 if(!data.access_token)throw Error()
 token=data.access_token;sessionStorage.setItem('pq-token',token);$('code').value=''
 await openStudio()
})}
$('logout').onclick=()=>{++epoch;hide();sessionStorage.removeItem('pq-token');location.reload()}
async function redirect(data){
 const {url}=await api(data)
 if(!['https://checkout.stripe.com','https://billing.stripe.com'].includes(new URL(url).origin))throw Error()
 location.assign(url)
}
for(const b of document.querySelectorAll('[data-plan]'))b.onclick=()=>run(()=>redirect({action:'checkout',plan:b.dataset.plan}))
$('manage').onclick=()=>run(()=>redirect({action:'portal'}))
if(!base.startsWith('https://')){$('login').hidden=true;message('Registration is not open yet.')}
else if(token)run(openStudio)
