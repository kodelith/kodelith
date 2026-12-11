import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const URL=Deno.env.get("SUPABASE_URL")!;
const ANON=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??Deno.env.get("SUPABASE_SECRET_KEY")!;
const ORIGINS=new Set(["https://kodelith.github.io","https://save-codes.github.io","http://localhost:3000","http://127.0.0.1:3000"]);
const ITEMS:any={dark_theme:{price:0.75,limit:1},launch_slot:{price:1.50,limit:5},verified_badge:{price:4.00,limit:1},extra_pin:{price:1.25,limit:5}};
const TASKS:any={daily_build:{reward:0.01},profile_complete:{reward:0.02},two_projects:{reward:0.01},three_projects:{reward:0.02},five_projects:{reward:0.03},first_deploy:{reward:0.02},two_deploys:{reward:0.03},three_deploys:{reward:0.04},accepted_friend:{reward:0.01},three_friends:{reward:0.02}};
function response(status:number,data:any,origin:string|null){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Access-Control-Allow-Origin":origin&&ORIGINS.has(origin)?origin:"https://kodelith.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin");if(req.method==="OPTIONS")return response(200,{ok:true},origin);if(req.method!=="POST")return response(405,{ok:false,error:"Method not allowed."},origin);
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return response(401,{ok:false,error:"Sign in required."},origin);
  const auth=createClient(URL,ANON,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:authData,error:authError}=await auth.auth.getUser(token);if(authError||!authData.user)return response(401,{ok:false,error:"Your session has expired. Sign in again."},origin);
  const userId=authData.user.id,db=createClient(URL,SERVICE,{auth:{autoRefreshToken:false,persistSession:false}});
  const body=await req.json().catch(()=>({})),action=String(body.action||"");
  const {error:walletInitError}=await db.from("kodelith_wallets").upsert({user_id:userId},{onConflict:"user_id",ignoreDuplicates:true});if(walletInitError)throw walletInitError;
  if(action==="submit-feedback"){
   const category=String(body.category||""),message=String(body.message||"").trim();if(!["bug","idea","feedback","other"].includes(category)||message.length<10||message.length>3000)return response(400,{ok:false,error:"Choose a feedback type and enter 10–3000 characters."},origin);
   const {count,error:rateError}=await db.from("kodelith_feedback").select("id",{count:"exact",head:true}).eq("user_id",userId).gte("created_at",new Date(Date.now()-3600000).toISOString());if(rateError)throw rateError;if((count||0)>=5)return response(429,{ok:false,error:"Feedback limit reached. Please try again later."},origin);
   const {error}=await db.from("kodelith_feedback").insert({user_id:userId,category,message,page_context:String(body.pageContext||"Kodelith").slice(0,100)});if(error)throw error;return response(200,{ok:true},origin);
  }
  if(["get-shop","purchase","claim-task"].includes(action))return response(503,{ok:false,error:"The Kodelith Shop is temporarily under construction. Purchases and reward claims are paused."},origin);
  if(action==="get-shop"){
   const [wallet,entitlements,transactions,claims]=await Promise.all([
    db.from("kodelith_wallets").select("balance").eq("user_id",userId).single(),
    db.from("kodelith_entitlements").select("entitlement_key,quantity").eq("user_id",userId),
    db.from("kodelith_transactions").select("amount,reason,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(20),
    db.from("kodelith_task_claims").select("task_key,reward,claimed_at").eq("user_id",userId)
   ]);
   for(const r of [wallet,entitlements,transactions,claims])if(r.error)throw r.error;
   return response(200,{ok:true,balance:Number(wallet.data.balance||0),entitlements:entitlements.data||[],transactions:transactions.data||[],claims:claims.data||[]},origin);
  }
  if(action==="purchase"){
   const key=String(body.itemKey||""),item=ITEMS[key];if(!item)return response(400,{ok:false,error:"Unknown shop item."},origin);
   const {data,error}=await db.rpc("kodelith_shop_purchase",{p_user_id:userId,p_key:key,p_price:item.price,p_limit:item.limit});if(error)throw error;
   if(key==="verified_badge"){const {error:badgeError}=await db.from("profiles").update({has_shop_badge:true}).eq("id",userId);if(badgeError)console.error("Shop badge display sync failed:",badgeError.message);}
   return response(200,{ok:true,balance:data?.balance},origin);
  }
  if(action==="claim-task"){
   const key=String(body.taskKey||""),task=TASKS[key];if(!task)return response(400,{ok:false,error:"Unknown task."},origin);
   let eligible=false;let claimKey=key;
   if(key==="daily_build"){
    claimKey="daily_build_"+new Date().toISOString().slice(0,10);
    const cutoff=new Date(Date.now()-24*60*60*1000).toISOString();
    const {count,error}=await db.from("projects").select("id",{count:"exact",head:true}).eq("user_id",userId).gte("updated_at",cutoff);if(error)throw error;eligible=(count||0)>=1;
   }else if(key==="profile_complete"){
    const {data,error}=await db.from("profiles").select("display_name,bio,featured_project_ids").eq("id",userId).maybeSingle();if(error)throw error;
    eligible=Boolean(data?.display_name?.trim()&&String(data.bio||"").trim().length>=80&&Array.isArray(data.featured_project_ids)&&data.featured_project_ids.length>0);
   }else if(key.endsWith("_projects")){
    const required=Number(key.split("_")[0]);const {count,error}=await db.from("projects").select("id",{count:"exact",head:true}).eq("user_id",userId);if(error)throw error;eligible=(count||0)>=required;
   }else if(key.endsWith("_deploys")||key==="first_deploy"){
    const required=key==="first_deploy"?1:Number(key.split("_")[0]);const {count,error}=await db.from("orbit_deployments").select("id",{count:"exact",head:true}).eq("user_id",userId);if(error)throw error;eligible=(count||0)>=required;
   }else if(key==="accepted_friend"||key==="three_friends"){
    const {count,error}=await db.from("friend_requests").select("id",{count:"exact",head:true}).eq("status","accepted").or("sender_id.eq."+userId+",recipient_id.eq."+userId);if(error)throw error;eligible=(count||0)>=(key==="accepted_friend"?1:3);
   }
   if(!eligible)return response(409,{ok:false,error:"Task requirements have not been met yet. Only completed milestones can be claimed."},origin);
   const {data,error}=await db.rpc("kodelith_shop_claim",{p_user_id:userId,p_key:claimKey,p_reward:task.reward});if(error)throw error;
   return response(200,{ok:true,balance:data?.balance,reward:task.reward},origin);
  }
  return response(400,{ok:false,error:"Unknown Shop action."},origin);
 }catch(error){const detail=error instanceof Error?error.message:String(error);console.error("Kodelith economy request failed:",detail);return response(500,{ok:false,error:detail||"Shop request failed."},origin);}
});