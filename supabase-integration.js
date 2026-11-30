(() => {
const URL = "https://fthroeksftqmmambwmii.supabase.co";
const KEY = "sb_publishable_5hTSlP87-RCUxAq2bjRKmw_fAmck73G";
const db = window.supabase.createClient(URL, KEY);
window.cecytoSupabase = db;
let user = null, profile = null, rules = [];
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const page = () => location.pathname.split("/").pop() || "index.html";
const admin = () => ["administrador","admin"].includes(String(profile?.rol || "").trim().toLowerCase());
function toast(message) { const el=$("#toast"); if(el){el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),3500);} else alert(message); }
function initials(name){return String(name||"U").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();}
function showAvatar(el,url,name){if(!el)return;el.innerHTML=url?`<img src="${esc(url)}" alt="Foto de perfil" class="avatar-photo" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">`:esc(initials(name));}
async function getProfile(u){let {data,error}=await db.from("profiles").select("*").eq("id",u.id).maybeSingle();if(error)throw error;const metadataName=u.user_metadata?.nombre||u.user_metadata?.full_name||u.email.split("@")[0];if(!data){const r=await db.from("profiles").insert({id:u.id,nombre:metadataName,correo:u.email,rol:"Conductor"}).select().single();if(r.error)throw r.error;data=r.data;}else if(!data.nombre||data.nombre==="Usuario"){const r=await db.from("profiles").update({nombre:metadataName,correo:u.email}).eq("id",u.id).select().single();if(!r.error)data=r.data;}return data;}
function applyProfile(){if(!profile)return;document.documentElement.classList.add("auth-ready");document.querySelectorAll("[data-admin-only]").forEach(x=>x.hidden=!admin());document.querySelectorAll("[data-driver-only]").forEach(x=>x.hidden=admin());["headerName"].forEach(id=>{if($("#"+id))$("#"+id).textContent=profile.nombre;});if($("#headerRole"))$("#headerRole").textContent=admin()?"Administración":"Conductor";showAvatar($("#headerAvatar"),profile.avatar_url,profile.nombre);if($("#dashboardGreeting"))$("#dashboardGreeting").textContent=`Bienvenida, ${profile.nombre.split(" ")[0]}`;
if($("#profileName"))$("#profileName").textContent=profile.nombre;if($("#profileEmail"))$("#profileEmail").textContent=user.email;if($("#profileEmail2"))$("#profileEmail2").textContent=user.email;if($("#profileRole"))$("#profileRole").textContent=profile.rol;showAvatar($("#profileInitials"),profile.avatar_url,profile.nombre);if($("#editName"))$("#editName").value=profile.nombre;if($("#editEmail"))$("#editEmail").value=user.email;if($("#editRole"))$("#editRole").value=profile.rol;
}
function publicPage(){return ["index.html","registro.html","reset-password.html"].includes(page());}
async function guard(){const {data,error}=await db.auth.getSession();if(error)throw error;const session=data.session;if(!session){if(!publicPage())location.replace("index.html");return null;}user=session.user;profile=await getProfile(user);if(profile.activo===false){await db.auth.signOut();if(!publicPage())location.replace("index.html");return null;}applyProfile();if(publicPage())location.replace("dashboard.html");if(["conductores.html","nuevo-conductor.html","estadisticas.html","reportes.html"].includes(page())&&!admin()){location.replace("dashboard.html");return null;}return session;}
async function uploadAvatar(file){if(!file)return;if(file.size>1.5*1024*1024)throw new Error("La imagen no debe superar 1.5 MB.");if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Usa una imagen JPG, PNG o WebP.");const ext=file.type.split("/")[1].replace("jpeg","jpg"),path=`${user.id}/avatar.${ext}`;const {error}=await db.storage.from("avatars").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"0"});if(error)throw error;const {data}=db.storage.from("avatars").getPublicUrl(path);const avatarUrl=`${data.publicUrl}?v=${Date.now()}`;const result=await db.from("profiles").update({avatar_url:avatarUrl}).eq("id",user.id);if(result.error)throw result.error;profile.avatar_url=avatarUrl;applyProfile();document.querySelectorAll("#profilePhotoInput,#editPhotoInput").forEach(x=>x.value="");toast("Foto de perfil guardada.");}

async function renderDrivers(){
if(!$("#driverRows")||!admin())return;
const [{data:records,error:recordError},{data:profiles,error:profileError}]=await Promise.all([
db.from("conductores").select("*").order("fecha",{ascending:false}),
db.from("profiles").select("id,nombre,correo,rol,activo").eq("rol","Conductor").eq("activo",true).order("nombre")
]);
if(recordError)throw recordError;
if(profileError)throw profileError;
const linked=new Set((records||[]).map(x=>x.perfil_id).filter(Boolean));
const pending=(profiles||[]).filter(p=>!linked.has(p.id)).map(p=>({id:`perfil-${p.id}`,perfil_id:p.id,nombre:p.nombre,correo:p.correo,falta:"Sin falta registrada",fecha:"—",estado:"Sin seguimiento",pending:true}));
const all=[...(records||[]),...pending];
const faultSelect=$("#driverFault");if(faultSelect){const selected=faultSelect.value;const values=[...new Set((records||[]).map(x=>x.falta).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));faultSelect.innerHTML='<option value="">Todas las faltas</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");faultSelect.value=values.includes(selected)?selected:"";}
const statusSelect=$("#driverStatus");if(statusSelect){const selected=statusSelect.value;const values=[...new Set(all.map(x=>x.estado||"Sin seguimiento"))].sort((a,b)=>a.localeCompare(b,"es"));statusSelect.innerHTML='<option value="">Todos los estados</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");statusSelect.value=values.includes(selected)?selected:"";}
const q=$("#driverSearch")?.value.toLowerCase()||"",f=$("#driverFault")?.value||"",st=$("#driverStatus")?.value||"";
const rows=all.filter(x=>(`${x.nombre} ${x.id} ${x.correo||""}`).toLowerCase().includes(q)&&(!f||x.falta===f)&&(!st||x.estado===st));
$("#driverRows").innerHTML=rows.map(x=>x.pending
?`<tr><td><strong>${esc(x.nombre)}</strong></td><td>${esc(x.correo||"Cuenta registrada")}</td><td>${x.falta}</td><td>${x.fecha}</td><td><span class="badge">Sin seguimiento</span></td><td><a class="ghost small" href="nuevo-conductor.html?perfil_id=${encodeURIComponent(x.perfil_id)}">Crear seguimiento</a> <button type="button" class="ghost small" data-edit-profile="${esc(x.perfil_id)}">Editar</button> <button type="button" class="danger small" data-deactivate-profile="${esc(x.perfil_id)}">Eliminar</button></td></tr>`
:`<tr><td><strong>${esc(x.nombre)}</strong></td><td>${esc(x.id)}</td><td>${esc(x.falta)}</td><td>${esc(x.fecha)}</td><td><span class="badge ${x.estado==="Atendido"?"good":"warn"}">${esc(x.estado)}</span></td><td><button class="ghost small" data-view="${x.id}">Consultar</button> <button class="ghost small" data-edit="${x.id}">Editar todos los datos</button> <button class="danger small" data-delete="${x.id}">Eliminar registro</button></td></tr>`
).join("")||'<tr><td colspan="6">No hay conductores registrados.</td></tr>';
if($("#driverCount"))$("#driverCount").textContent=`${rows.length} registros`;
$("#driverRows").querySelectorAll("[data-view]").forEach(b=>b.onclick=async()=>{const {data,error}=await db.from("conductores").select("*").eq("id",b.dataset.view).single();if(error)return toast(error.message);alert(`Conductor: ${data.nombre}\nTeléfono: ${data.telefono||"—"}\nDirección: ${data.direccion||"—"}\nFalta: ${data.falta}\nFecha: ${data.fecha}\nEstado: ${data.estado}\nObservaciones: ${data.observaciones||"—"}`);});
$("#driverRows").querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("¿Eliminar este registro de seguimiento? La cuenta del conductor no será eliminada."))return;const {error}=await db.from("conductores").delete().eq("id",b.dataset.delete);if(error)toast(error.message);else{toast("Registro eliminado.");await renderDrivers();}});
$("#driverRows").querySelectorAll("[data-edit-profile]").forEach(b=>b.onclick=async()=>{const current=b.closest("tr")?.querySelector("td strong")?.textContent||"";const nombre=prompt("Nombre del conductor:",current);if(nombre===null)return;if(!nombre.trim())return toast("El nombre es obligatorio.");const {error}=await db.rpc("admin_actualizar_conductor",{p_perfil_id:b.dataset.editProfile,p_nombre:nombre.trim()});if(error)return toast(error.message);toast("Nombre actualizado.");await renderDrivers();});
$("#driverRows").querySelectorAll("[data-deactivate-profile]").forEach(b=>b.onclick=async()=>{if(!confirm("¿Eliminar este conductor del listado? Su cuenta se desactivará, pero no se borrará de Auth ni se eliminará su historial."))return;const {error}=await db.rpc("admin_desactivar_conductor",{p_perfil_id:b.dataset.deactivateProfile});if(error)return toast(error.message);toast("Conductor eliminado del listado.");await renderDrivers();});
}
function ruleManager(){const box=$("#ruleManager");if(!box)return;if(!admin()){box.innerHTML="";return;}box.innerHTML=`<section class="card" style="margin-bottom:16px"><div class="page-head"><div><h2>Administrar reglas</h2><p>Añade, edita o elimina contenidos del catálogo.</p></div><button id="addRuleBtn" type="button">＋ Añadir regla</button></div></section>`;$("#addRuleBtn").onclick=()=>editRule();}
async function chooseRuleImage(){return new Promise(resolve=>{const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp,image/gif";input.style.display="none";document.body.appendChild(input);input.addEventListener("change",()=>{const file=input.files?.[0]||null;input.remove();resolve(file);},{once:true});input.addEventListener("cancel",()=>{input.remove();resolve(null);},{once:true});input.click();});}
async function uploadRuleImage(file){if(!file)return null;if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type))throw new Error("Usa una imagen JPG, PNG, WebP o GIF.");if(file.size>5*1024*1024)throw new Error("La imagen no debe superar 5 MB.");const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];const path=`${user.id}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from("rule-images").upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});if(error)throw error;const {data}=db.storage.from("rule-images").getPublicUrl(path);return data.publicUrl;}
async function editRule(row=null){if(!admin())return toast("Solo administración puede modificar el catálogo.");const title=prompt("Título de la regla:",row?.titulo||"");if(title===null)return;if(!title.trim())return toast("El título es obligatorio.");const categoria=prompt("Categoría:",row?.categoria||"Seguridad vial");if(categoria===null)return;const descripcion=prompt("Descripción:",row?.descripcion||"");if(descripcion===null)return;const rec=prompt("Recomendaciones (separadas por |):",(row?.recomendaciones||[]).join(" | "));if(rec===null)return;const replace=confirm(row?.image_url?"¿Quieres seleccionar y subir una imagen nueva? Pulsa Cancelar para conservar la imagen actual.":"¿Quieres subir una imagen para esta regla?");let image_url=row?.image_url||null;if(replace){const file=await chooseRuleImage();if(file){try{image_url=await uploadRuleImage(file);}catch(error){return toast(error.message||"No se pudo subir la imagen.");}}else if(!row?.image_url){image_url=null;}}const payload={titulo:title.trim(),categoria:categoria.trim(),descripcion:descripcion.trim(),recomendaciones:rec.split("|").map(x=>x.trim()).filter(Boolean),image_url,fuente:row?.fuente||"Contenido educativo"};const result=row?await db.from("reglamento").update(payload).eq("id",row.id):await db.from("reglamento").insert(payload);if(result.error)return toast(result.error.message);toast("Regla guardada.");await renderRules();}
async function renderRules(){if(!$("#ruleCards"))return;const {data,error}=await db.from("reglamento").select("*").order("id");if(error)throw error;rules=data||[];ruleManager();const categorySelect=$("#ruleCategory"),previousCategory=categorySelect?.value||"";if(categorySelect){const values=[...new Set(rules.map(r=>r.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));categorySelect.innerHTML='<option value="">Todas las categorías</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");categorySelect.value=values.includes(previousCategory)?previousCategory:"";}const q=$("#ruleSearch")?.value.toLowerCase()||"",cat=categorySelect?.value||"",sort=$("#ruleSort")?.value||"az";let rows=rules.filter(r=>(`${r.titulo} ${r.descripcion} ${r.categoria}`).toLowerCase().includes(q)&&(!cat||r.categoria===cat));rows.sort((a,b)=>sort==="za"?b.titulo.localeCompare(a.titulo):a.titulo.localeCompare(b.titulo));$("#ruleCards").innerHTML=rows.map(r=>{const img=r.image_url;return `<article class="card quick-card">${img?`<img class="topic-photo" src="${esc(img)}" alt="${esc(r.titulo)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.classList.add('image-unavailable');this.alt='No se pudo cargar la imagen de este enlace';this.removeAttribute('src')">`:`<div class="topic-photo image-unavailable" role="img" aria-label="Sin imagen"></div>`}<div><span class="badge">${esc(r.categoria)}</span><h3>${esc(r.titulo)}</h3><p>${esc(r.descripcion)}</p></div><div class="form-actions"><a class="btn secondary small" href="detalle-reglamento.html?id=${r.id}">Ver detalles →</a></div><div class="form-actions"><button class="secondary small" data-rule-save="${r.id}">☆ Guardar regla</button></div>${admin()?`<div class="form-actions"><button class="secondary small" data-rule-edit="${r.id}">Editar</button><button class="danger small" data-rule-delete="${r.id}">Eliminar</button></div>`:""}</article>`;}).join("")||'<div class="empty">No hay reglas registradas.</div>';if($("#ruleCount"))$("#ruleCount").textContent=`${rows.length} reglas`;$("#ruleCards").querySelectorAll("[data-rule-save]").forEach(b=>b.onclick=async()=>{const {error}=await db.from("reglas_guardadas").upsert({usuario_id:user.id,reglamento_id:Number(b.dataset.ruleSave)},{onConflict:"usuario_id,reglamento_id"});if(error)return toast(error.message);toast("Regla guardada en tu cuenta.");});$("#ruleCards").querySelectorAll("[data-rule-edit]").forEach(b=>b.onclick=()=>editRule(rules.find(x=>String(x.id)===b.dataset.ruleEdit)));$("#ruleCards").querySelectorAll("[data-rule-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("¿Eliminar esta regla?"))return;const {error}=await db.from("reglamento").delete().eq("id",b.dataset.ruleDelete);if(error)toast(error.message);else{toast("Regla eliminada.");renderRules();}});}
async function loadStats(){
if(!$("#statsDrivers")&&!$("#statDrivers"))return;
const [{data:profiles,error:profileError},{data:evaluations,error:evalError},{data:drivers,error:driverError}]=await Promise.all([
 db.from("profiles").select("id,nombre,rol,activo").eq("rol","Conductor").eq("activo",true),
 db.from("evaluaciones").select("id,porcentaje,fecha"),
 db.from("conductores").select("falta,fecha,estado")
]);
for(const e of [profileError,evalError,driverError])if(e)throw e;
const periodSelect=$("#statsPeriod"),categorySelect=$("#statsCategory");
const previousPeriod=periodSelect?.value||"Todos los periodos",previousCategory=categorySelect?.value||"Todas las categorías";
if(periodSelect){const months=[...new Set([...(evaluations||[]).map(x=>String(x.fecha||x.created_at||"").slice(0,7)),...(drivers||[]).map(x=>String(x.fecha||"").slice(0,7))].filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().reverse();const labels=months.map(key=>{const [y,m]=key.split("-").map(Number);return `${new Date(y,m-1,1).toLocaleDateString("es-MX",{month:"long",year:"numeric"}).replace(/^./,c=>c.toUpperCase())}`;});const mapping=new Map(months.map((m,i)=>[labels[i],m]));periodSelect.innerHTML='<option value="Todos los periodos">Todos los periodos</option>'+labels.map(l=>`<option value="${esc(l)}">${esc(l)}</option>`).join("");periodSelect.dataset.monthMap=JSON.stringify(Object.fromEntries(mapping));periodSelect.value=labels.includes(previousPeriod)?previousPeriod:"Todos los periodos";}
if(categorySelect){const values=[...new Set((drivers||[]).map(x=>x.falta).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));categorySelect.innerHTML='<option value="Todas las categorías">Todas las categorías</option>'+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");categorySelect.value=values.includes(previousCategory)?previousCategory:"Todas las categorías";}
const periodValue=periodSelect?.value||"Todos los periodos";
const categoryValue=categorySelect?.value||"Todas las categorías";
const monthMap=JSON.parse(periodSelect?.dataset.monthMap||"{}");
const inPeriod=row=>{if(periodValue==="Todos los periodos")return true;const stamp=row.fecha||row.created_at||"";return String(stamp).slice(0,7)===monthMap[periodValue];};
const filteredEvaluations=(evaluations||[]).filter(inPeriod);
const filteredDrivers=(drivers||[]).filter(r=>inPeriod(r)&&(!categoryValue||categoryValue==="Todas las categorías"||r.falta===categoryValue));
const total=filteredEvaluations.length,passed=filteredEvaluations.filter(x=>Number(x.porcentaje)>=80).length,rate=total?Math.round(passed/total*100):0;
if($("#statsDrivers"))$("#statsDrivers").textContent=(profiles||[]).length;
if($("#statDrivers"))$("#statDrivers").textContent=(profiles||[]).length;
if($("#statsQuizCount"))$("#statsQuizCount").textContent=total;
if($("#statsQuizCountSecondary"))$("#statsQuizCountSecondary").textContent=total;
if($("#statsApproval"))$("#statsApproval").textContent=rate+"%";
if($("#statsApprovalSecondary"))$("#statsApprovalSecondary").textContent=rate+"%";
if($("#statsPassCount"))$("#statsPassCount").textContent=passed;
if($("#statsFailCount"))$("#statsFailCount").textContent=total-passed;
const faultBox=$("#frequentFaults");if(faultBox){const grouped={};filteredDrivers.forEach(x=>{const label=x.falta||"Sin especificar";grouped[label]=(grouped[label]||0)+1;});const entries=Object.entries(grouped).sort((a,b)=>b[1]-a[1]);const max=Math.max(1,...entries.map(x=>x[1]));faultBox.innerHTML=entries.length?entries.map(([name,n])=>`<div class="bar-row"><span>${esc(name)}</span><div class="bar-track"><div class="bar-fill" style="width:${n/max*100}%"></div></div><b>${n}</b></div>`).join(""):"No hay registros para los filtros seleccionados.";}
}

const quizQuestions=[
{q:"¿Qué debes hacer al acercarte a un cruce peatonal?",a:["Acelerar","Reducir la velocidad y ceder el paso","Tocar el claxon"],c:1},
{q:"¿Qué debes hacer si necesitas leer un mensaje mientras conduces?",a:["Leerlo rápido","Detenerte en un lugar seguro","Mirar solo un segundo"],c:1},
{q:"¿Cuándo debes usar el cinturón de seguridad?",a:["Solo en carretera","En todos los trayectos y ocupantes","Solo el conductor"],c:1},
{q:"¿Cómo debes conducir cuando llueve?",a:["Reducir velocidad y aumentar distancia","Mantener velocidad","Frenar bruscamente"],c:0},
{q:"¿Dónde debes estacionarte?",a:["En cualquier espacio","En un sitio permitido","Sobre la banqueta"],c:1},
{q:"¿Qué indica una señal de alto?",a:["Reducir un poco","Detenerse completamente y verificar","Acelerar"],c:1},
{q:"¿Qué distancia debes mantener con el vehículo de adelante?",a:["La mínima","Una distancia que permita detenerte con seguridad","Ninguna"],c:1},
{q:"¿Qué debes hacer antes de cambiar de carril?",a:["Usar direccional y revisar puntos ciegos","Cambiar rápido","Tocar el claxon"],c:0},
{q:"¿Qué haces si estás cansado al conducir?",a:["Seguir","Subir la música","Detenerte en un lugar seguro y descansar"],c:2},
{q:"¿Qué debes hacer en una zona escolar?",a:["Reducir velocidad y estar atento","Rebasar","Mantener velocidad"],c:0}
];
let quizIndex=0,quizAnswers={};
function renderQuiz(){if(!$("#questionText"))return;const q=quizQuestions[quizIndex];$("#questionNumber").textContent=`Pregunta ${quizIndex+1} de ${quizQuestions.length}`;$("#questionCategory").textContent="Seguridad vial";$("#questionText").textContent=q.q;$("#quizProgress").style.width=((quizIndex+1)/quizQuestions.length*100)+"%";$("#answerOptions").innerHTML=q.a.map((a,i)=>`<label class="quiz-option ${quizAnswers[quizIndex]===i?"selected":""}"><input type="radio" name="answer" value="${i}" ${quizAnswers[quizIndex]===i?"checked":""}><span>${esc(a)}</span></label>`).join("");$("#answerOptions").querySelectorAll("input").forEach(x=>x.addEventListener("change",()=>{quizAnswers[quizIndex]=Number(x.value);renderQuiz();}));const count=Object.keys(quizAnswers).length;$("#pendingText").textContent=`Quedan ${quizQuestions.length-count} preguntas sin responder.`;$("#answerProgress").style.width=(count/quizQuestions.length*100)+"%";$("#confirmText").textContent=`Has respondido ${count} de ${quizQuestions.length} preguntas.`;$("#prevQuestion").disabled=quizIndex===0;$("#nextQuestion").textContent=quizIndex===quizQuestions.length-1?"Ver resultado →":"Siguiente →";}
async function finishQuiz(){const correct=quizQuestions.reduce((n,q,i)=>n+(quizAnswers[i]===q.c?1:0),0),total=quizQuestions.length,percent=Math.round(correct/total*100);const {data,error}=await db.from("evaluaciones").insert({usuario_id:user.id,aciertos:correct,total_preguntas:total,porcentaje:percent}).select().single();if(error)return toast(error.message);const answers=quizQuestions.map((q,i)=>({evaluacion_id:data.id,pregunta:q.q,respuesta:q.a[quizAnswers[i]],respuesta_correcta:q.a[q.c],es_correcta:quizAnswers[i]===q.c}));const saved=await db.from("respuestas_evaluacion").insert(answers);if(saved.error){await db.from("evaluaciones").delete().eq("id",data.id);return toast("No se pudieron guardar las respuestas: "+saved.error.message);}sessionStorage.setItem("cecyto_last_result",JSON.stringify({correct,total,percent}));location.href="resultado.html";}
function initQuiz(){if($("#questionText")){renderQuiz();$("#prevQuestion").onclick=()=>{quizIndex=Math.max(0,quizIndex-1);renderQuiz();};$("#nextQuestion").onclick=()=>{if(quizAnswers[quizIndex]===undefined)return toast("Selecciona una respuesta antes de continuar.");if(quizIndex<quizQuestions.length-1){quizIndex++;renderQuiz();}else finishQuiz();};$("#finishQuiz").onclick=()=>{const missing=quizQuestions.findIndex((q,i)=>quizAnswers[i]===undefined);if(missing!==-1){quizIndex=missing;renderQuiz();return toast("Responde todas las preguntas antes de finalizar.");}finishQuiz();};$("#reviewQuiz").onclick=()=>{const i=quizQuestions.findIndex((q,n)=>quizAnswers[n]===undefined);quizIndex=i<0?0:i;renderQuiz();};}if($("#resultSummary")){const r=JSON.parse(sessionStorage.getItem("cecyto_last_result")||"null");$("#resultSummary").innerHTML=r?`<h2>Resultado final: ${r.correct}/${r.total}</h2><p>${r.percent}% de respuestas correctas.</p><span class="badge ${r.percent>=80?"good":"warn"}">${r.percent>=80?"Aprobado":"Requiere repaso"}</span>`:"No hay un resultado reciente para mostrar.";}$("#retryQuiz")?.addEventListener("click",()=>{sessionStorage.removeItem("cecyto_last_result");location.href="cuestionario.html";});}

const checklistItems=["Llantas: presión y estado general","Frenos: respuesta adecuada","Luces delanteras, traseras y direccionales","Espejos y parabrisas limpios","Cinturones de seguridad funcionando","Niveles de aceite, refrigerante y combustible","Documentos y equipo de emergencia"];
const dailyTips = [
    'Antes de arrancar, ajusta el asiento, los espejos y el cinturón. Hazlo con el vehículo detenido.',
    'Respeta los límites de velocidad y reduce aún más cuando haya peatones, escuelas o zonas concurridas.',
    'Mantén una distancia suficiente con el vehículo de adelante para poder frenar sin riesgo.',
    'No uses el celular mientras conduces. Si necesitas atenderlo, estaciónate en un lugar seguro.',
    'Todos los ocupantes deben utilizar el cinturón de seguridad, incluso en los asientos traseros.',
    'Antes de cambiar de carril, revisa los espejos, activa la direccional y verifica el punto ciego.',
    'En lluvia, disminuye la velocidad y aumenta la distancia de frenado.',
    'Detente por completo ante una señal de alto y continúa solo cuando sea seguro.',
    'En un cruce peatonal, reduce la velocidad y cede el paso a quienes cruzan.',
    'Evita conducir con sueño. Descansa antes de iniciar un trayecto largo.',
    'Revisa la presión y el estado de las llantas con regularidad.',
    'Utiliza las direccionales con anticipación para comunicar tus movimientos.',
    'No estaciones en rampas, banquetas, cruces peatonales ni lugares que obstruyan la circulación.',
    'Si se aproxima una ambulancia, patrulla o vehículo de emergencia con señales activadas, facilita el paso con seguridad.',
    'Respeta la distancia lateral al rebasar a ciclistas y nunca invadas espacios destinados a su circulación.',
    'En motocicleta, utiliza casco certificado y abrochado; también protege manos, pies y cuerpo.',
    'Antes de salir, comprueba que funcionen las luces, los frenos y los limpiaparabrisas.',
    'No conduzcas bajo los efectos del alcohol, drogas o medicamentos que reduzcan tu capacidad de reacción.',
    'Al acercarte a una zona escolar, reduce la velocidad y mantente atento a niñas, niños y personas acompañantes.',
    'Evita frenar o acelerar bruscamente; una conducción suave ayuda a mantener el control del vehículo.',
    'En una glorieta, reduce la velocidad, respeta la preferencia de paso y señaliza tu salida.',
    'Si una llanta revienta, sujeta firmemente el volante y reduce la velocidad gradualmente; evita frenar de golpe.',
    'No arrojes basura por la ventana. Además de contaminar, puede convertirse en un peligro para otros usuarios.',
    'Cuando haya poca visibilidad, enciende las luces adecuadas y aumenta la distancia con otros vehículos.',
    'Antes de abrir la puerta del automóvil, revisa que no se aproximen ciclistas, motociclistas u otros vehículos.',
    'Transporta a niñas y niños en un sistema de retención infantil adecuado a su talla y peso.',
    'Obedece las indicaciones de los agentes de tránsito y la señalización vial.',
    'Si encuentras un bache o un obstáculo, reduce la velocidad y evita maniobras repentinas.',
    'Planea tu ruta antes de comenzar a conducir para no distraerte buscando direcciones.',
    'Ser paciente también es seguridad vial: evita competir, presionar o responder agresivamente a otros conductores.'
];
function renderDailyTip(){
const target=$("#dailyTip");
if(!target)return;
const now=new Date();
const dayNumber=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
const index=((dayNumber%dailyTips.length)+dailyTips.length)%dailyTips.length;
target.innerHTML=`<strong>Consejo ${index+1} de ${dailyTips.length}</strong><p>${esc(dailyTips[index])}</p><small class="muted">Consejo del ${now.toLocaleDateString("es-MX",{day:"numeric",month:"long",year:"numeric"})}</small>`;
}

async function loadDriverDashboard(){
if(!$("#myQuizHistory"))return;
renderDailyTip();

/* Cada módulo se carga por separado para que un error de una tabla no deje
   en blanco el checklist, el consejo, los logros y los reportes. */
const safeQuery=async(label,query)=>{
  try{
    const result=await query;
    if(result.error){console.error(`CECyTO Vial · ${label}:`,result.error);return {data:null,error:result.error};}
    return result;
  }catch(error){console.error(`CECyTO Vial · ${label}:`,error);return {data:null,error};}
};
const [historyResult,favResult,checkResult,reportResult]=await Promise.all([
 safeQuery("historial",db.from("evaluaciones").select("id,aciertos,total_preguntas,porcentaje,fecha").eq("usuario_id",user.id).order("fecha",{ascending:false})),
 safeQuery("reglas guardadas",db.from("reglas_guardadas").select("reglamento_id,reglamento(id,titulo,categoria,descripcion)").eq("usuario_id",user.id)),
 safeQuery("checklist",db.from("checklists_vehiculo").select("items").eq("usuario_id",user.id).maybeSingle()),
 safeQuery("reportes",db.from("reportes_riesgo").select("id,tipo,ubicacion,descripcion,imagen_url,created_at").eq("usuario_id",user.id).order("created_at",{ascending:false}))
]);
const history=historyResult.data||[];
const favorites=favResult.data||[];
const checked=checkResult.data?.items||[];
const reports=reportResult.data||[];
const bestScore=history.length?Math.max(...history.map(x=>Number(x.porcentaje)||0)):null;
const approvedCount=history.filter(x=>Number(x.porcentaje)>=80).length;
const perfectCount=history.filter(x=>Number(x.porcentaje)===100).length;

if($("#myQuizCount"))$("#myQuizCount").textContent=history.length;
if($("#myBestScore"))$("#myBestScore").textContent=bestScore===null?"—":`${bestScore}%`;
$("#myQuizHistory").innerHTML=history.length?history.map(x=>`<tr><td>${x.fecha?new Date(x.fecha).toLocaleString("es-MX"):"—"}</td><td>${x.aciertos}/${x.total_preguntas}</td><td>${Number(x.porcentaje)}%</td><td><span class="badge ${Number(x.porcentaje)>=80?"good":"warn"}">${Number(x.porcentaje)>=80?"Aprobado":"No aprobado"}</span> <button class="secondary small" type="button" data-quiz-review="${x.id}">Ver respuestas</button></td></tr>`).join(""):'<tr><td colspan="4">Todavía no has completado un cuestionario.</td></tr>';
$("#myQuizHistory").querySelectorAll("[data-quiz-review]").forEach(b=>b.onclick=async()=>{const {data,error}=await db.from("respuestas_evaluacion").select("*").eq("evaluacion_id",b.dataset.quizReview).order("id");if(error)return toast(error.message);const lines=(data||[]).map((a,i)=>`${i+1}. ${a.pregunta}\nTu respuesta: ${a.respuesta}\nRespuesta correcta: ${a.respuesta_correcta||"No disponible"}\n${a.es_correcta?"Correcta":"Incorrecta"}`).join("\n\n");alert(lines||"No hay respuestas guardadas para este intento.");});

if($("#myFavoriteCount"))$("#myFavoriteCount").textContent=favorites.length;
if($("#mySavedRules"))$("#mySavedRules").innerHTML=favorites.length?favorites.map(f=>`<div class="saved-rule-item"><strong>${esc(f.reglamento?.titulo||"Regla")}</strong><span>${esc(f.reglamento?.categoria||"")}</span><button class="secondary small" data-unsave-rule="${f.reglamento_id}">Quitar</button></div>`).join(""):'<p class="muted">Todavía no has guardado reglas. Entra al catálogo y pulsa “Guardar regla”.</p>';
$("#mySavedRules")?.querySelectorAll("[data-unsave-rule]").forEach(b=>b.onclick=async()=>{const {error}=await db.from("reglas_guardadas").delete().eq("usuario_id",user.id).eq("reglamento_id",b.dataset.unsaveRule);if(error)return toast(error.message);await loadDriverDashboard();});

if($("#vehicleChecklist"))$("#vehicleChecklist").innerHTML=checklistItems.map((label,i)=>`<label class="checklist-item"><input type="checkbox" data-check-item="${i}" ${checked.includes(i)?"checked":""}><span>${esc(label)}</span></label>`).join("");
const updateProgress=()=>{const count=$("#vehicleChecklist")?.querySelectorAll("input:checked").length||0;if($("#checklistProgress"))$("#checklistProgress").textContent=`${count} de ${checklistItems.length} revisados`;return count;};
const renderAchievements=()=>{
 const checklistCount=updateProgress();
 const achievementItems=[
  {icon:"★",title:"Primer intento",detail:"Completaste tu primer cuestionario",unlocked:history.length>=1},
  {icon:"✓",title:"Conocimiento vial",detail:"Aprobaste un cuestionario con 80% o más",unlocked:approvedCount>=1},
  {icon:"3",title:"Constancia",detail:"Completaste tres cuestionarios",unlocked:history.length>=3},
  {icon:"100",title:"Puntuación perfecta",detail:"Obtuviste 100% en un cuestionario",unlocked:perfectCount>=1},
  {icon:"✓",title:"Vehículo revisado",detail:"Completaste los siete puntos del checklist",unlocked:checklistCount===checklistItems.length},
  {icon:"★",title:"Conductor prevenido",detail:"Guardaste tres reglas para repasarlas",unlocked:favorites.length>=3}
 ];
 if($("#myAchievements"))$("#myAchievements").innerHTML=achievementItems.map(a=>`<div class="achievement-badge ${a.unlocked?"unlocked":"locked"}" title="${esc(a.detail)}"><span class="achievement-icon">${a.unlocked?a.icon:"🔒"}</span><span><strong>${esc(a.title)}</strong><small>${esc(a.unlocked?a.detail:"Aún no desbloqueado · "+a.detail)}</small></span></div>`).join("");
};
renderAchievements();
$("#vehicleChecklist")?.querySelectorAll("input").forEach(input=>input.onchange=async()=>{const items=[...$("#vehicleChecklist").querySelectorAll("input:checked")].map(x=>Number(x.dataset.checkItem));const {error}=await db.from("checklists_vehiculo").upsert({usuario_id:user.id,items,updated_at:new Date().toISOString()},{onConflict:"usuario_id"});if(error){toast("No se pudo guardar el checklist: "+error.message);return;}renderAchievements();});
$("#resetChecklist")?.addEventListener("click",async()=>{const {error}=await db.from("checklists_vehiculo").upsert({usuario_id:user.id,items:[],updated_at:new Date().toISOString()},{onConflict:"usuario_id"});if(error)return toast(error.message);$("#vehicleChecklist").querySelectorAll("input").forEach(x=>x.checked=false);renderAchievements();});
if($("#myRiskReports"))$("#myRiskReports").innerHTML=reports.length?reports.map(r=>`<article class="risk-report-item"><strong>${esc(r.tipo)}</strong><p>${esc(r.ubicacion)} · ${r.created_at?new Date(r.created_at).toLocaleString("es-MX"):"Fecha no disponible"}</p><p>${esc(r.descripcion)}</p>${r.imagen_url?`<img src="${esc(r.imagen_url)}" alt="Fotografía del riesgo" style="max-width:100%;max-height:180px;border-radius:10px">`:"<p class='muted'>Sin fotografía adjunta.</p>"}</article>`).join(""):'<p class="muted">Todavía no has enviado reportes.</p>';

if(historyResult.error||favResult.error||checkResult.error||reportResult.error){
 const failed=[["historial",historyResult],["reglas guardadas",favResult],["checklist",checkResult],["reportes",reportResult]].filter(([,r])=>r.error).map(([n])=>n);
 toast("Algunos módulos no pudieron cargar: "+failed.join(", ")+". Revisa permisos y tablas en Supabase.");
}
}

async function loadAdminReports(){
const body=$("#adminReportRows");if(!body||!admin())return;
const [{data:reports,error},{data:profiles, error:profileError}]=await Promise.all([
 db.from("reportes_riesgo").select("id,usuario_id,tipo,ubicacion,descripcion,imagen_url,created_at,estado").order("created_at",{ascending:false}),
 db.from("profiles").select("id,nombre,correo")
]);
if(error)throw error;if(profileError)throw profileError;
const byId=new Map((profiles||[]).map(p=>[p.id,p]));
const q=$("#reportSearch")?.value.trim().toLowerCase()||"";const status=$("#reportStatusFilter")?.value||"";
const rows=(reports||[]).filter(r=>{const p=byId.get(r.usuario_id);const text=`${r.tipo} ${r.ubicacion} ${r.descripcion} ${p?.nombre||""} ${p?.correo||""}`.toLowerCase();return text.includes(q)&&(!status||((r.estado||"Pendiente")===status));});
body.innerHTML=rows.map(r=>{const p=byId.get(r.usuario_id);return `<tr><td>${new Date(r.created_at).toLocaleString("es-MX")}</td><td>${esc(p?.nombre||p?.correo||"Conductor")}</td><td>${esc(r.tipo)}</td><td>${esc(r.ubicacion)}</td><td>${esc(r.descripcion)}</td><td>${r.imagen_url?`<a href="${esc(r.imagen_url)}" target="_blank" rel="noopener">Ver fotografía</a>`:"Sin fotografía"}</td><td><select data-report-state="${r.id}"><option ${((r.estado||"Pendiente")==="Pendiente")?"selected":""}>Pendiente</option><option ${r.estado==="En revisión"?"selected":""}>En revisión</option><option ${r.estado==="Atendido"?"selected":""}>Atendido</option></select></td></tr>`;}).join("")||'<tr><td colspan="7">No hay reportes que coincidan con la búsqueda.</td></tr>';
if($("#adminReportCount"))$("#adminReportCount").textContent=`${rows.length} reportes`;
body.querySelectorAll("[data-report-state]").forEach(sel=>sel.addEventListener("change",async()=>{const {error}=await db.from("reportes_riesgo").update({estado:sel.value}).eq("id",sel.dataset.reportState);if(error){toast(error.message);return;}toast("Estado del reporte actualizado.");}));
}

async function submitRiskReport(form){
const file=$("#riskPhoto")?.files?.[0]||null;
let imageUrl=null;
if(file){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("La fotografía debe ser JPG, PNG o WebP.");
 if(file.size>5*1024*1024)throw Error("La fotografía no debe superar 5 MB.");
 const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[file.type];
 const path=`${user.id}/${crypto.randomUUID()}.${ext}`;
 const uploadResult=await db.storage.from("risk-reports").upload(path,file,{upsert:false,contentType:file.type});
 if(uploadResult.error)throw uploadResult.error;
 imageUrl=db.storage.from("risk-reports").getPublicUrl(path).data.publicUrl;
}
const report={usuario_id:user.id,tipo:$("#riskType").value,ubicacion:$("#riskLocation").value.trim(),descripcion:$("#riskDescription").value.trim(),imagen_url:imageUrl};
const {error}=await db.from("reportes_riesgo").insert(report);
if(error)throw error;
form.reset();toast("Reporte guardado correctamente.");await loadDriverDashboard();
}


async function bindForms(){document.addEventListener("submit",async ev=>{const f=ev.target;if(!["loginForm","registerForm","driverForm","profileForm","passwordForm","resetPasswordForm","riskReportForm"].includes(f.id))return;ev.preventDefault();try{if(f.id==="riskReportForm"){await submitRiskReport(f);}else if(f.id==="loginForm"){const {error}=await db.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#password").value});if(error)throw error;location.href="dashboard.html";}else if(f.id==="registerForm"){const name=$("#regName").value.trim(),email=$("#regEmail").value.trim(),password=$("#regPass").value;if(password!==$("#regConfirm").value)throw Error("Las contraseñas no coinciden.");const {data,error}=await db.auth.signUp({email,password,options:{data:{nombre:name}}});if(error)throw error;if(data.session)location.href="dashboard.html";else toast("Cuenta creada. Confirma tu correo para iniciar sesión.");}else if(f.id==="driverForm"){if(!admin())throw Error("Solo administración puede registrar conductores.");const params=new URLSearchParams(location.search);const row={nombre:$("#driverName").value.trim(),telefono:$("#driverPhone").value.trim(),direccion:$("#driverAddress").value.trim(),falta:$("#driverType").value,fecha:$("#driverDate").value,estado:$("#driverRecordStatus")?.value||"Seguimiento",observaciones:$("#driverNotes").value.trim(),perfil_id:params.get("perfil_id")||null};if(!row.nombre||!row.telefono||!row.direccion||!row.falta||!row.fecha)throw Error("Completa nombre, teléfono, dirección, falta y fecha.");if(!/^\d{10}$/.test(row.telefono))throw Error("El teléfono debe contener exactamente 10 dígitos.");const id=new URLSearchParams(location.search).get("editar")==="1"?sessionStorage.getItem("cecyto_driver_edit_id"):null;const result=id?await db.from("conductores").update(row).eq("id",id):await db.from("conductores").insert(row);if(result.error)throw result.error;sessionStorage.removeItem("cecyto_driver_edit_id");location.href="conductores.html";}else if(f.id==="profileForm"){const name=$("#editName").value.trim();const {error:authError}=await db.auth.updateUser({data:{nombre:name}});if(authError)throw authError;const newPass=$("#editNewPass")?.value||"",confirmPass=$("#editConfirmPass")?.value||"",currentPass=$("#editCurrentPass")?.value||"";if(newPass||confirmPass||currentPass){if(newPass.length<8||newPass!==confirmPass||!currentPass)throw Error("Para cambiar la contraseña, confirma la actual y escribe dos veces una nueva de al menos 8 caracteres.");const check=await db.auth.signInWithPassword({email:user.email,password:currentPass});if(check.error)throw Error("La contraseña actual no coincide.");const passResult=await db.auth.updateUser({password:newPass});if(passResult.error)throw passResult.error;}const {data,error}=await db.from("profiles").update({nombre:name,correo:user.email}).eq("id",user.id).select().single();if(error)throw error;profile=data;applyProfile();f.reset();toast("Perfil actualizado.");}else if(f.id==="passwordForm"){const current=$("#currentPassword").value,next=$("#newPassword").value;if(next.length<8||next!==$("#confirmPassword").value)throw Error("La nueva contraseña debe tener al menos 8 caracteres y coincidir.");const check=await db.auth.signInWithPassword({email:user.email,password:current});if(check.error)throw Error("La contraseña actual no coincide.");const {error}=await db.auth.updateUser({password:next});if(error)throw error;f.reset();toast("Contraseña actualizada.");}else if(f.id==="resetPasswordForm"){const next=$("#resetNewPassword").value;if(next.length<8||next!==$("#resetConfirmPassword").value)throw Error("Las contraseñas no coinciden o son demasiado cortas.");const {error}=await db.auth.updateUser({password:next});if(error)throw error;toast("Contraseña actualizada.");setTimeout(()=>location.href="index.html",1200);}}catch(err){toast(err.message||"No se pudo completar la operación.");}},true);
$("#forgotLink")?.addEventListener("click",async ev=>{ev.preventDefault();const email=$("#email")?.value.trim();if(!email)return toast("Escribe tu correo primero.");const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:`${location.origin}${location.pathname.replace(/[^/]*$/,"")}reset-password.html`});toast(error?error.message:"Revisa tu correo para continuar con la recuperación.");});
$("#profilePhotoInput")?.addEventListener("change",ev=>uploadAvatar(ev.target.files[0]).catch(e=>toast(e.message)));$("#editPhotoInput")?.addEventListener("change",ev=>uploadAvatar(ev.target.files[0]).catch(e=>toast(e.message)));
document.addEventListener("click",async ev=>{const logout=ev.target.closest("[data-logout]");if(logout){ev.preventDefault();await db.auth.signOut();location.href="index.html";return;}const del=ev.target.closest("[data-delete]");if(del&&admin())return;const edit=ev.target.closest("[data-edit]");if(edit&&admin()){const {data,error}=await db.from("conductores").select("*").eq("id",edit.dataset.edit).single();if(error)return toast(error.message);sessionStorage.setItem("cecyto_driver_edit_id",data.id);sessionStorage.setItem("cecyto_driver_edit",JSON.stringify(data));location.href="nuevo-conductor.html?editar=1";}});
}
async function init(){try{await bindForms();if(page()==="reset-password.html"){const {data}=await db.auth.getSession();if(!data.session&&$("#resetPasswordForm"))$("#resetPasswordForm").hidden=true;await bindForms();return;}const session=await guard();if(!session)return;if($("#driverForm")){if(!admin())return location.replace("dashboard.html");const row=JSON.parse(sessionStorage.getItem("cecyto_driver_edit")||"null");if(row){if($("h1"))$("h1").textContent="Editar todos los datos del conductor";if($("#driverForm button[type=submit]"))$("#driverForm button[type=submit]").textContent="Guardar todos los cambios";$("#driverName").value=row.nombre;$("#driverPhone").value=row.telefono||"";$("#driverAddress").value=row.direccion||"";$("#driverType").value=row.falta;$("#driverDate").value=row.fecha;$("#driverNotes").value=row.observaciones||"";if($("#driverRecordStatus"))$("#driverRecordStatus").value=row.estado||"Seguimiento";}}
await renderDrivers();await renderRules();await loadStats();initQuiz();if(page()==="dashboard.html"&&!admin())await loadDriverDashboard();if(page()==="reportes.html"&&admin())await loadAdminReports();if(page()==="detalle-reglamento.html"){const id=new URLSearchParams(location.search).get("id");if(id){const {data,error}=await db.from("reglamento").select("*").eq("id",id).single();if(error)throw error;const target=$("#ruleDetail");if(target)target.innerHTML=`${data.image_url?`<img class="topic-photo" style="height:auto;max-height:360px;margin-bottom:20px" src="${esc(data.image_url)}" alt="${esc(data.titulo)}" onerror="this.onerror=null;this.classList.add('image-unavailable');this.alt='No se pudo cargar esta imagen. Revisa que el enlace sea directo.';this.removeAttribute('src')">`:""}<h1>${esc(data.titulo)}</h1><p>${esc(data.categoria)}</p><p>${esc(data.descripcion)}</p><ul>${(data.recomendaciones||[]).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`;}}$("#driverFilter")?.addEventListener("click",renderDrivers);$("#driverSearch")?.addEventListener("input",renderDrivers);$("#driverFault")?.addEventListener("change",renderDrivers);$("#driverStatus")?.addEventListener("change",renderDrivers);$("#ruleFilter")?.addEventListener("click",renderRules);$("#ruleSearch")?.addEventListener("input",renderRules);$("#ruleCategory")?.addEventListener("change",renderRules);$("#ruleSort")?.addEventListener("change",renderRules);$("#statsApply")?.addEventListener("click",loadStats);$("#statsPeriod")?.addEventListener("change",loadStats);$("#statsCategory")?.addEventListener("change",loadStats);$("#reportStatusFilter")?.addEventListener("change",loadAdminReports);$("#reportSearch")?.addEventListener("input",loadAdminReports);
}catch(e){toast("Error de Supabase: "+e.message);}}
db.auth.onAuthStateChange((_event,session)=>{if(!session&&!publicPage())location.replace("index.html");});init();
})();
