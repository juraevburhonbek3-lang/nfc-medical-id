const pages=['home','reception','patient','doctor','admin'];
const titles={home:'Обзор платформы',reception:'Регистратура',patient:'Карта пациента',doctor:'Кабинет врача',admin:'Администрирование'};
const API_BASE_URL=document.querySelector('meta[name="api-base-url"]')?.content||'http://127.0.0.1:8000';
let apiToken=null;
let apiTokenExpiresAt=0;
let apiSessionVersion=0;
const demoPeople=[
 {id:'NFC-DEMO-2048',name:'Тестовый пациент 2048',birth:'Не указана',gender:'Не указан'},
 {id:'NFC-DEMO-2051',name:'Тестовый пациент 2051',birth:'Не указана',gender:'Женский'},
 {id:'NFC-DEMO-2063',name:'Тестовый пациент 2063',birth:'Не указана',gender:'Мужской'}
];
let people=demoPeople.map(p=>({...p}));
let labResults=[];
let labOrders=[];
let medicalProfiles={};
let diseaseHistory={};
let vaccineHistory={};
let nfcCards=[];
let nfcAudit=[];
let selectedNfcPatientId='';
try{const saved=JSON.parse(localStorage.getItem('nfcMedicalDemoLabs')||'{}');labResults=Array.isArray(saved.results)?saved.results:[];labOrders=Array.isArray(saved.orders)?saved.orders:[];medicalProfiles=saved.medicalProfiles&&typeof saved.medicalProfiles==='object'?saved.medicalProfiles:{};diseaseHistory=saved.diseaseHistory&&typeof saved.diseaseHistory==='object'?saved.diseaseHistory:{};vaccineHistory=saved.vaccineHistory&&typeof saved.vaccineHistory==='object'?saved.vaccineHistory:{};people=Array.isArray(saved.people)&&saved.people.length?saved.people:demoPeople.map(p=>({...p}));nfcCards=Array.isArray(saved.nfcCards)?saved.nfcCards:[];nfcAudit=Array.isArray(saved.nfcAudit)?saved.nfcAudit:[];}catch(e){labResults=[];labOrders=[];medicalProfiles={};diseaseHistory={};vaccineHistory={};people=demoPeople.map(p=>({...p}));nfcCards=[];nfcAudit=[]}
function persistLabs(){try{localStorage.setItem('nfcMedicalDemoLabs',JSON.stringify({results:labResults,orders:labOrders,medicalProfiles,diseaseHistory,vaccineHistory,people,nfcCards,nfcAudit}));return true}catch(e){toast('Не удалось сохранить данные браузера. Возможно, хранилище заполнено.');return false}}
function ensureDemoCards(){
 let changed=false;
 people.forEach((patient,index)=>{
  if(!nfcCards.some(card=>card.patientId===patient.id)){
   nfcCards.push({
    patientId:patient.id,
    cardId:`DEMO-CARD-${String(index+2048)}`,
    previousCardId:'',
    status:'active',
    issuedAt:new Date(2026,0,1).toISOString(),
   });
   changed=true;
  }
 });
 nfcCards=nfcCards.filter(card=>people.some(patient=>patient.id===card.patientId));
 if(changed)persistLabs();
}
function addNfcAudit(action,card){
 nfcAudit.unshift({
  id:`CARD-AUDIT-${Date.now()}`,
  action,
  cardId:card.cardId,
  patientId:card.patientId,
  patientName:people.find(patient=>patient.id===card.patientId)?.name||'Тестовый пациент',
  occurredAt:new Date().toISOString(),
 });
 nfcAudit=nfcAudit.slice(0,50);
}
function renderAdminCards(){
 ensureDemoCards();
 const registry=document.getElementById('nfcCardRegistry');
 const patientSelect=document.getElementById('nfcPatientSelect');
 if(!registry||!patientSelect)return;
 const active=nfcCards.filter(card=>card.status==='active').length;
 const cardCount=document.getElementById('adminCardCount');
 const auditCount=document.getElementById('adminAuditCount');
 if(cardCount)cardCount.textContent=String(active);
 if(auditCount)auditCount.textContent=String(nfcAudit.length);
 if(!nfcCards.length){
  patientSelect.innerHTML='';
  patientSelect.disabled=true;
  registry.className='empty-data';
  registry.textContent='Нет синтетических пациентов с назначенной демо-картой.';
 }else{
  patientSelect.disabled=false;
  patientSelect.innerHTML=nfcCards.map(card=>{
   const patient=people.find(item=>item.id===card.patientId);
   return `<option value="${esc(card.patientId)}">${esc(patient?.name||'Тестовый пациент')} · ${esc(card.cardId)}</option>`;
  }).join('');
  if(!nfcCards.some(card=>card.patientId===selectedNfcPatientId)){
   selectedNfcPatientId=nfcCards[0].patientId;
  }
  patientSelect.value=selectedNfcPatientId;
  patientSelect.onchange=()=>{
   selectedNfcPatientId=patientSelect.value;
   renderAdminCards();
  };
  const card=nfcCards.find(item=>item.patientId===selectedNfcPatientId)||nfcCards[0];
  const patient=people.find(item=>item.id===card.patientId);
  const blocked=card.status==='blocked';
  registry.className='nfc-card-selection';
  registry.innerHTML=`<article class="nfc-selected-card">
   <div class="mini-card">▦ NFC<small>DEMO CARD</small></div>
   <div class="nfc-card-info"><b>${esc(patient?.name||'Тестовый пациент')}</b><small>ID пациента: ${esc(card.patientId)}</small><small>Текущая карта: ${esc(card.cardId)}</small>${card.previousCardId?`<small>Предыдущая карта: ${esc(card.previousCardId)}</small>`:''}</div>
   <span class="nfc-card-status ${blocked?'blocked':'active'}">${blocked?'Заблокирована (демо)':'Активна (демо)'}</span>
   <div class="nfc-card-actions"><button class="btn secondary" type="button" id="blockSelectedCard" ${blocked?'disabled':''}>Заблокировать (демо)</button><button class="btn primary" type="button" id="reissueSelectedCard">Перевыпуск (демо)</button></div>
  </article>`;
  document.getElementById('blockSelectedCard').addEventListener('click',()=>{
   card.status='blocked';
   addNfcAudit('Демо-карта заблокирована',card);
   persistLabs();
   document.getElementById('cardStatus').textContent=`Демо-карта ${card.cardId} пациента ${patient?.name||'Тестовый пациент'} отмечена заблокированной. Физического блокирования не выполнялось.`;
   renderAdminCards();
   renderNfcAudit();
   toast('Демо-карта заблокирована.');
  });
  document.getElementById('reissueSelectedCard').addEventListener('click',()=>{
   card.previousCardId=card.cardId;
   card.cardId=`DEMO-CARD-${Date.now().toString().slice(-8)}`;
   card.status='active';
   card.issuedAt=new Date().toISOString();
   addNfcAudit('Демо-карта перевыпущена',card);
   persistLabs();
   document.getElementById('cardStatus').textContent=`Демо-перевыпуск для пациента ${patient?.name||'Тестовый пациент'} выполнен: новая тестовая карта ${card.cardId}.`;
   renderAdminCards();
   renderNfcAudit();
   toast('Демо-карта перевыпущена.');
  });
 }
}
function renderNfcAudit(){
 const target=document.getElementById('adminAuditLog');
 if(!target)return;
 if(!nfcAudit.length){
  target.className='empty-data';
  target.textContent='Демо-события блокировки и перевыпуска будут показаны здесь.';
  return;
 }
 target.className='nfc-audit-list';
 target.innerHTML=nfcAudit.map(event=>{
  const date=new Date(event.occurredAt).toLocaleString('ru-RU');
  return `<article class="audit"><b>${esc(event.action)}</b><small>${esc(event.patientName)} · Карта ${esc(event.cardId)}</small><span>${esc(date)}</span></article>`;
 }).join('');
}
const labUnits={WBC:'×10⁹/л',RBC:'×10¹²/л',HGB:'г/л',HCT:'%',MCV:'фл',MCH:'пг',MCHC:'г/л',RDW:'%',PLT:'×10⁹/л',NEUT:'%',LYMPH:'%',MONO:'%',EOS:'%',BASO:'%',ESR:'мм/ч',GLU:'ммоль/л',ALT:'Ед/л',AST:'Ед/л',CREA:'мкмоль/л',UREA:'ммоль/л',BIL:'мкмоль/л',TP:'г/л',PT:'с',INR:'',APTT:'с',FIB:'г/л',TSH:'мМЕ/л',T4:'пмоль/л',T3:'пмоль/л',CRP:'мг/л',IGG:'г/л',IGM:'г/л',IGA:'г/л'};
const labTemplates={cbc:[['WBC','Лейкоциты'],['RBC','Эритроциты'],['HGB','Гемоглобин'],['HCT','Гематокрит'],['MCV','Средний объём эритроцита'],['MCH','Среднее содержание Hb'],['MCHC','Средняя концентрация Hb'],['RDW','Ширина распределения эритроцитов'],['PLT','Тромбоциты'],['NEUT','Нейтрофилы'],['LYMPH','Лимфоциты'],['MONO','Моноциты'],['EOS','Эозинофилы'],['BASO','Базофилы'],['ESR','СОЭ']],biochem:[['GLU','Глюкоза'],['ALT','АЛТ'],['AST','АСТ'],['CREA','Креатинин'],['UREA','Мочевина'],['BIL','Билирубин общий'],['TP','Общий белок']],urine:[['COLOR','Цвет'],['DENS','Относительная плотность'],['PH','pH'],['PROT','Белок'],['GLU','Глюкоза'],['RBC','Эритроциты'],['WBC','Лейкоциты']],coag:[['PT','Протромбиновое время'],['INR','МНО'],['APTT','АЧТВ'],['FIB','Фибриноген']],hormones:[['TSH','ТТГ'],['T4','Свободный Т4'],['T3','Свободный Т3'],['FT','Другой гормон']],immuno:[['CRP','С-реактивный белок'],['IGG','IgG'],['IGM','IgM'],['IGA','IgA']],other:[['OTHER','Показатель'] ]};
let selectedPatient=people[0];
let doctorPatient=people[0];
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2800)}
function go(page){if(!pages.includes(page))return;document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===page));document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.page===page));document.getElementById('crumb').textContent=titles[page];document.getElementById('sidebar').classList.remove('open');location.hash=page}
function initials(name){return name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toLocaleUpperCase('ru')}
function openPatient(id){const p=people.find(x=>x.id===id);if(!p)return;selectedPatient=p;renderPatient();go('patient')}
function getMedicalProfile(id){return medicalProfiles[id]||{bloodGroup:'',bloodRh:'',allergies:'',chronic:''}}
function getDiseaseHistory(id){return Array.isArray(diseaseHistory[id])?diseaseHistory[id]:[]}
function renderDiseaseHistory(id){
 const items=getDiseaseHistory(id).slice().sort((a,b)=>(b.startDate||'').localeCompare(a.startDate||''));
 const patientTarget=document.getElementById('patientDiseaseHistory'),doctorTarget=document.getElementById('doctorDiseaseHistory');
 const labels={recovered:'Выздоровел',ongoing:'Продолжается',chronic:'Хроническое',unknown:'Статус неизвестен'};
 const empty='<div class="empty-data">Записи о заболеваниях пока не добавлены.</div>';
 const markup=items.length?`<div class="disease-list">${items.map(d=>`<article class="disease-card"><div class="disease-card-head"><div><b>${esc(d.name)}</b><small>${esc(d.type||'Тип не указан')} · ${esc(d.startDate?d.startDate.split('-').reverse().join('.'):'Дата не указана')}${d.endDate?' — '+esc(d.endDate.split('-').reverse().join('.')):''}</small></div><span class="disease-status status-${esc(d.status)}">${esc(labels[d.status]||labels.unknown)}</span></div>${d.treatment?`<p><b>Лечение:</b> ${esc(d.treatment)}</p>`:''}${d.facility?`<p><b>Медорганизация:</b> ${esc(d.facility)}</p>`:''}<p><b>Источник:</b> ${esc(d.source||'Не указан')}</p>${d.notes?`<p><b>Комментарий:</b> ${esc(d.notes)}</p>`:''}</article>`).join('')}</div>`:empty;
 if(patientTarget)patientTarget.innerHTML=markup;if(doctorTarget)doctorTarget.innerHTML=markup;
 const count=document.getElementById('profileDiseaseCount');if(count)count.textContent=items.length?String(items.length):'Нет записей';
}
function medicalInfoState(value){
 const normalized=String(value??'').trim().toLocaleLowerCase('ru').replace(/[.!?;]+$/,'').replace(/\s+/g,' ');
 if(!normalized)return 'unknown';
 if(/^(нет(?:у)?(?:\s+(?:аллергии|аллергий|хронических заболеваний|заболеваний|данных))?|отсутств(?:ует|уют)|не\s+(?:внесены|указано|указана|имеется|имеются|выявлено|выявлены))$/.test(normalized))return 'absent';
 return 'present';
}
function renderMedicalProfile(id){
 const m=getMedicalProfile(id);
 const blood=m.bloodGroup?(m.bloodGroup+(m.bloodRh?' '+m.bloodRh:'')):'Не указана';
 const allergyState=medicalInfoState(m.allergies),chronicState=medicalInfoState(m.chronic);
 const allergy=m.allergies.trim()||'Не внесены',chronic=m.chronic.trim()||'Не внесены';
 const statusValue=state=>state==='present'?'Есть':state==='absent'?'Нет':'—';
 const statusSummary=state=>state==='present'?'Информация внесена':state==='absent'?'Отсутствие отмечено':'Нет внесённых данных';
 const set=(key,value)=>{const el=document.getElementById(key);if(el)el.textContent=value};
 set('profileBloodGroup',m.bloodGroup||'—');set('profileBloodRh',m.bloodRh||'Не указана');set('profileBloodDetail',blood);
 set('profileAllergyCount',statusValue(allergyState));set('profileAllergySummary',statusSummary(allergyState));
 set('profileChronicCount',statusValue(chronicState));set('profileChronicSummary',statusSummary(chronicState));
 set('profileAllergyDetail',allergy);set('profileChronicDetail',chronic);
 set('doctorBloodSummary',blood);set('doctorAllergySummary',allergy);set('doctorChronicSummary',chronic);
 const bg=document.getElementById('doctorBloodGroup'),rh=document.getElementById('doctorBloodRh'),al=document.getElementById('doctorAllergies'),ch=document.getElementById('doctorChronic');if(bg&&id===doctorPatient.id){bg.value=m.bloodGroup;rh.value=m.bloodRh;al.value=m.allergies;ch.value=m.chronic;}
}
const vaccineSchedule=[
 {months:0,label:'Первые 24 часа',items:['Гепатит B — первая вакцинация']},
 {months:0,label:'3–7-й день жизни',items:['Туберкулёз (БЦЖ/БЦЖ-М)']},
 {months:1,label:'1 месяц',items:['Гепатит B — вторая вакцинация']},
 {months:2,label:'2 месяца',items:['Пневмококковая инфекция — первая вакцинация','Гепатит B — третья вакцинация (для групп риска)']},
 {months:3,label:'3 месяца',items:['Дифтерия, коклюш, столбняк — первая вакцинация','Полиомиелит — первая вакцинация','Гемофильная инфекция типа b — первая вакцинация (для групп риска)']},
 {months:4.5,label:'4,5 месяца',items:['Дифтерия, коклюш, столбняк — вторая вакцинация','Полиомиелит — вторая вакцинация','Пневмококковая инфекция — вторая вакцинация','Hib — вторая вакцинация (для групп риска)']},
 {months:6,label:'6 месяцев',items:['Дифтерия, коклюш, столбняк — третья вакцинация','Гепатит B — третья вакцинация','Полиомиелит — третья вакцинация','Hib — третья вакцинация (для групп риска)']},
 {months:12,label:'12 месяцев',items:['Корь, краснуха, эпидемический паротит','Гепатит B — четвёртая вакцинация (для групп риска)']},
 {months:15,label:'15 месяцев',items:['Пневмококковая инфекция — ревакцинация']},
 {months:18,label:'18 месяцев',items:['Дифтерия, коклюш, столбняк — первая ревакцинация','Полиомиелит — первая ревакцинация','Hib — ревакцинация (для групп риска)']},
 {months:20,label:'20 месяцев',items:['Полиомиелит — вторая ревакцинация']}
];
function getVaccines(id){return Array.isArray(vaccineHistory[id])?vaccineHistory[id]:[]}
function addMonths(date,months){const d=new Date(date+'T12:00:00');const whole=Math.floor(months),fraction=months-whole;d.setMonth(d.getMonth()+whole);if(fraction)d.setDate(d.getDate()+Math.round(fraction*30.4375));return d}
function fmtDate(d){return d.toLocaleDateString('ru-RU')}
function renderVaccines(id){
 const records=getVaccines(id).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 const history=records.length?`<div class="vaccine-list">${records.map(v=>`<article class="vaccine-card"><div><b>${esc(v.name)}</b><small>${esc(v.date? v.date.split('-').reverse().join('.'):'Дата не указана')} · ${esc(v.dose||'Доза не указана')}</small>${v.manufacturer?`<small>Производитель: ${esc(v.manufacturer)}</small>`:''}${v.batch?`<small>Серия: ${esc(v.batch)}</small>`:''}${v.facility?`<small>Организация: ${esc(v.facility)}</small>`:''}${v.nextDate?`<small>Следующая дата: ${esc(v.nextDate.split('-').reverse().join('.'))}</small>`:''}${v.notes?`<p>${esc(v.notes)}</p>`:''}</div><span class="vaccine-status vaccine-${esc(v.status)}">${({done:'Проведена',planned:'Запланирована',deferred:'Отложена врачом',refusal:'Отказ зафиксирован'})[v.status]||'Статус не указан'}</span></article>`).join('')}</div>`:'<div class="empty-data">Записи о вакцинации пока не добавлены.</div>';
 ['patientVaccineHistory','doctorVaccineHistory'].forEach(k=>{const el=document.getElementById(k);if(el)el.innerHTML=history});
 const p=people.find(x=>x.id===id),target=document.getElementById('patientVaccineSchedule');if(!target)return;
 const birth=p&&p.birth&&p.birth!=='Не указана'?p.birth.split('.').reverse().join('-'):'';
 if(!birth){target.className='empty-data';target.textContent='Укажите дату рождения пациента, чтобы рассчитать ориентировочные возрастные этапы календаря.';return}
 const doneNames=new Set(records.filter(x=>x.status==='done').map(x=>(x.name||'').toLocaleLowerCase('ru')));
 target.className='vaccine-schedule';target.innerHTML=`<p class="sub vaccine-disclaimer">Ориентир по Национальному календарю РФ (приказ Минздрава № 1122н). Это не индивидуальное назначение: фактический график, противопоказания и догоняющую вакцинацию определяет врач.</p>`+vaccineSchedule.map(row=>{const due=addMonths(birth,row.months),items=row.items.map(item=>{const found=records.some(r=>r.status==='done'&&(r.name||'').toLocaleLowerCase('ru').includes(item.split(' — ')[0].toLocaleLowerCase('ru')));return `<li>${esc(item)} <span class="vaccine-status ${found?'vaccine-done':'vaccine-check'}">${found?'Есть запись о выполнении':'Проверить карту'}</span></li>`}).join('');return `<div class="schedule-row"><div><b>${esc(row.label)}</b><small>Ориентировочная дата: ${fmtDate(due)}</small></div><ul>${items}</ul></div>`}).join('');
}
function renderPatientPicker(){
 const patientPage=document.getElementById('patient');
 const banner=patientPage?.querySelector('.patient-banner');
 if(!patientPage||!banner)return;
 let panel=document.getElementById('profilePatientPicker');
 if(!panel){
  panel=document.createElement('div');
  panel.id='profilePatientPicker';
  panel.className='panel profile-patient-picker';
  const label=document.createElement('label');
  label.htmlFor='profilePatientSelect';
  label.textContent='Выберите пациента';
  const select=document.createElement('select');
  select.id='profilePatientSelect';
  select.addEventListener('change',()=>{
   const patient=people.find(item=>item.id===select.value);
   if(!patient)return;
   selectedPatient=patient;
   renderPatient();
  });
  panel.append(label,select);
  patientPage.insertBefore(panel,banner);
 }
 const select=panel.querySelector('select');
 select.replaceChildren(...people.map(patient=>{
  const option=document.createElement('option');
  option.value=patient.id;
  option.textContent=`${patient.name} · ${patient.id}`;
  return option;
 }));
 select.value=selectedPatient?.id||'';
 select.disabled=people.length<2;
}
function renderPatient(){
 const p=selectedPatient;if(!p)return;
 renderPatientPicker();
 document.getElementById('profileName').textContent=p.name;
 document.getElementById('profileMeta').textContent=`ID: ${p.id} · Дата рождения: ${p.birth} · Пол: ${p.gender}`;
 document.getElementById('profileAvatar').textContent=initials(p.name);
 document.getElementById('editPatientName').value=p.name;
 document.getElementById('editPatientBirth').value=p.birth==='Не указана'?'':p.birth.split('.').reverse().join('-');
 document.getElementById('editPatientGender').value=p.gender;
 renderLabResults(p.id,'patientLabResults');renderMedicalProfile(p.id);renderDiseaseHistory(p.id);renderVaccines(p.id);
}
function renderLabResults(patientId,targetId){
 const target=document.getElementById(targetId);if(!target)return;
 const orders=labOrders.filter(o=>o.patientId===patientId).sort((a,b)=>b.date.localeCompare(a.date));
 if(!orders.length){target.className='empty-data';target.textContent='Лабораторные исследования пока не добавлены.';renderLabChart(patientId,targetId==='patientLabResults'?'patientLabChart':'doctorLabChart');return}
 target.className='lab-history';
 target.innerHTML=orders.map(o=>{const rs=labResults.filter(r=>r.orderId===o.id);return `<article class="history-order"><div class="history-head"><div><b>${esc(o.name)}</b><small>${esc(o.date.split('-').reverse().join('.'))} · ${esc(o.laboratory||'Лаборатория не указана')} · ${esc(o.specimen||'Образец не указан')}</small></div><span class="pill blue-pill">${esc(o.status||'Черновик')}</span></div><div class="history-results">${rs.map(r=>`<div><span>${esc(r.parameter)}</span><b>${esc(r.value)} ${esc(r.unit)}</b><small>${esc(r.reference?'Референс: '+r.reference:'Референс не указан')}</small></div>`).join('')}</div>${o.comment?`<p class="history-comment">${esc(o.comment)}</p>`:''}</article>`}).join('');
 renderLabChart(patientId,targetId==='patientLabResults'?'patientLabChart':'doctorLabChart');
}
function renderLabChart(patientId,targetId){
 const el=document.getElementById(targetId);if(!el)return;
 const wanted=['HGB','RBC','WBC','PLT'];
 const data=labResults.filter(r=>r.patientId===patientId&&wanted.includes((r.parameter.split(' — ')[0]||'').trim())&&Number.isFinite(Number(String(r.value).replace(',','.')))).sort((a,b)=>a.date.localeCompare(b.date));
 const groups={};data.forEach(r=>{const code=r.parameter.split(' — ')[0].trim();(groups[code]??=[]).push(r)});
 const series=Object.entries(groups).filter(([,v])=>v.length>=2);
 if(!series.length){el.className='empty-data';el.textContent='Для графика добавьте минимум два числовых результата одного показателя в разные даты.';return}
 el.className='lab-chart';el.innerHTML=series.map(([code,items])=>{const vals=items.map(x=>Number(String(x.value).replace(',','.'))),min=Math.min(...vals),max=Math.max(...vals),range=max-min||Math.abs(max)||1,points=vals.map((v,i)=>`${24+i*(252/Math.max(1,vals.length-1))},${82-((v-min)/range)*58}`).join(' ');return `<div class="chart-series"><div class="chart-title"><b>${esc(code)}</b><span>${esc(items[items.length-1].value)} ${esc(items[items.length-1].unit)}</span></div><svg viewBox="0 0 300 100" role="img" aria-label="Динамика ${esc(code)}"><line x1="20" y1="84" x2="280" y2="84"/><polyline points="${points}"/><text x="20" y="98">${esc(items[0].date.split('-').reverse().join('.'))}</text><text x="280" y="98" text-anchor="end">${esc(items[items.length-1].date.split('-').reverse().join('.'))}</text></svg></div>`}).join('');
}
function renderLabRows(){
 const key=document.getElementById('labTemplate').value,rows=labTemplates[key]||labTemplates.other;
 document.getElementById('labParameterRows').innerHTML=rows.map(([code,label])=>`<tr><td><b>${esc(code)}</b><small>${esc(label)}</small></td><td><input class="lab-result-value" data-code="${esc(code)}" aria-label="Результат ${esc(label)}" placeholder="—" inputmode="decimal"></td><td><input class="lab-result-unit" data-code="${esc(code)}" aria-label="Единица ${esc(label)}" value="${esc(labUnits[code]||'')}" placeholder="Укажите единицу"></td><td><input class="lab-result-ref" data-code="${esc(code)}" aria-label="Референс ${esc(label)}" placeholder="По бланку лаборатории"></td></tr>`).join('');
}
function renderLabHistory(patientId){
 const target=document.getElementById('doctorLabHistory');if(!target)return;
 const orders=labOrders.filter(o=>o.patientId===patientId).sort((a,b)=>b.date.localeCompare(a.date));
 if(!orders.length){target.className='empty-data';target.textContent='Исследований пока нет.';return}
 target.className='lab-history';target.innerHTML=orders.map(o=>{const rs=labResults.filter(r=>r.orderId===o.id);return `<article class="history-order"><div class="history-head"><div><b>${esc(o.name)}</b><small>${esc(o.date.split('-').reverse().join('.'))} · ${esc(o.laboratory||'Лаборатория не указана')} · ${esc(o.specimen)}</small></div><span class="pill blue-pill">${esc(o.status)}</span></div><div class="history-meta">${esc(o.method||'Метод не указан')}</div><div class="history-results">${rs.map(r=>`<div><span>${esc(r.parameter)}</span><b>${esc(r.value)} ${esc(r.unit)}</b><small>${esc(r.reference?'Референс: '+r.reference:'Референс не указан')}</small></div>`).join('')}</div>${o.comment?`<p class="history-comment">${esc(o.comment)}</p>`:''}</article>`}).join('');
}
function renderDoctorPatients(){
 const select=document.getElementById('doctorPatientSelect');
 select.innerHTML=people.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)})</option>`).join('');
 select.value=doctorPatient.id;renderDoctorPatient();
}
function renderDoctorPatient(){
 const p=doctorPatient;document.getElementById('doctorPatientName').childNodes[0].textContent=p.name;
 document.getElementById('doctorPatientMeta').textContent=`${p.id} · ${p.birth}`;
 document.getElementById('doctorAvatar').textContent=initials(p.name);
 renderLabResults(p.id,'doctorLabResults');renderLabHistory(p.id);renderMedicalProfile(p.id);renderDiseaseHistory(p.id);renderVaccines(p.id);
}
document.querySelectorAll('[data-page]').forEach(x=>x.addEventListener('click',()=>go(x.dataset.page)));
document.querySelectorAll('[data-go]').forEach(x=>x.addEventListener('click',()=>go(x.dataset.go)));
document.getElementById('menu').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('open'));
function startPrint(mode){
 const stamp=document.getElementById('printGeneratedAt');
 if(stamp) stamp.textContent=new Date().toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'});
 document.body.classList.remove('print-profile','print-labs');
 document.body.classList.add(mode==='labs'?'print-labs':'print-profile');
 go('patient');
 setTimeout(()=>window.print(),80);
}
document.getElementById('printProfileBtn')?.addEventListener('click',()=>startPrint('profile'));
document.getElementById('printLabsBtn')?.addEventListener('click',()=>startPrint('labs'));
window.addEventListener('afterprint',()=>document.body.classList.remove('print-profile','print-labs'));

function search(){
 const q=document.getElementById('query').value.trim().toLocaleLowerCase('ru'),box=document.getElementById('results');
 if(!q){box.innerHTML='<div class="empty">⌕<b>Введите ФИО или идентификатор</b><small>Поиск по тестовым записям</small></div>';return}
 const found=people.filter(p=>(p.id+' '+p.name).toLocaleLowerCase('ru').includes(q));
 if(!found.length){box.innerHTML='<div class="empty">⌕<b>Пациент не найден</b><small>Проверьте ФИО или идентификатор</small></div>';return}
 box.innerHTML=found.map(p=>`<div class="result"><div><b>${esc(p.name)}</b><small>${esc(p.id)} · ${esc(p.birth)} · Демо-запись</small></div><button data-open="${esc(p.id)}">Открыть карту</button></div>`).join('');
 box.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>openPatient(b.dataset.open)));
}
document.getElementById('search').addEventListener('click',search);
document.getElementById('query').addEventListener('keydown',e=>{if(e.key==='Enter')search()});
document.getElementById('patientForm').addEventListener('submit',e=>{
 e.preventDefault();const name=document.getElementById('newPatientName').value.trim(),birthRaw=document.getElementById('newPatientBirth').value,gender=document.getElementById('newPatientGender').value;
 if(!name)return;
 if(people.some(p=>p.name.toLocaleLowerCase('ru')===name.toLocaleLowerCase('ru'))){document.getElementById('patientFormStatus').textContent='Пациент с таким ФИО уже есть в демо-списке.';return}
 const id='NFC-'+Date.now().toString().slice(-8),birth=birthRaw?birthRaw.split('-').reverse().join('.'):'Не указана';
 const patient={id,name,birth,gender};people.push(patient);nfcCards.push({patientId:id,cardId:`DEMO-CARD-${String(Date.now()).slice(-8)}`,previousCardId:'',status:'active',issuedAt:new Date().toISOString()});if(!persistLabs()){people.pop();nfcCards=nfcCards.filter(card=>card.patientId!==id);return}
 document.getElementById('patientForm').reset();document.getElementById('patientFormStatus').textContent=`Пациент добавлен. Идентификатор: ${id}. Данные сохранены в LocalStorage этого браузера на этом устройстве.`;
 document.getElementById('query').value=id;search();renderDoctorPatients();toast('Тестовый пациент добавлен. На сервер данные не отправлялись.');
});
document.getElementById('editPatientForm').addEventListener('submit',e=>{
 e.preventDefault();if(!selectedPatient)return;
 const name=document.getElementById('editPatientName').value.trim(),date=document.getElementById('editPatientBirth').value,gender=document.getElementById('editPatientGender').value;
 if(!name)return;
 const previous={name:selectedPatient.name,birth:selectedPatient.birth,gender:selectedPatient.gender};selectedPatient.name=name;selectedPatient.birth=date?date.split('-').reverse().join('.'):'Не указана';selectedPatient.gender=gender;if(!persistLabs()){Object.assign(selectedPatient,previous);return}
 document.getElementById('editPatientStatus').textContent='Изменения применены в демо-интерфейсе. Серверное сохранение пока не подключено.';
 renderPatient();renderDoctorPatients();renderLabRows();toast('Данные пациента обновлены в демонстрационной версии.');
});
document.getElementById('doctorPatientSelect').addEventListener('change',e=>{doctorPatient=people.find(p=>p.id===e.target.value)||people[0];renderDoctorPatient()});
document.getElementById('addLabFromPatient').addEventListener('click',()=>{doctorPatient=selectedPatient;renderDoctorPatients();document.getElementById('doctorPatientSelect').value=selectedPatient.id;go('doctor');document.getElementById('labForm').scrollIntoView({behavior:'smooth',block:'start'});toast('Выбран пациент: '+selectedPatient.name);});
document.getElementById('doctorMedicalForm').addEventListener('submit',e=>{e.preventDefault();const p=doctorPatient;if(!p)return;medicalProfiles[p.id]={bloodGroup:document.getElementById('doctorBloodGroup').value,bloodRh:document.getElementById('doctorBloodRh').value,allergies:document.getElementById('doctorAllergies').value.trim(),chronic:document.getElementById('doctorChronic').value.trim()};if(!persistLabs())return;renderMedicalProfile(p.id);if(selectedPatient.id===p.id)renderPatient();document.getElementById('doctorMedicalStatus').textContent='Медицинский профиль сохранён в демо-хранилище этого браузера.';toast('Группа крови, аллергии и хронические заболевания сохранены.');});
document.getElementById('diseaseForm').addEventListener('submit',e=>{
 e.preventDefault();const p=doctorPatient;if(!p)return;
 const name=document.getElementById('diseaseName').value.trim(),startDate=document.getElementById('diseaseStartDate').value,endDate=document.getElementById('diseaseEndDate').value;
 if(!name){toast('Укажите название заболевания.');return}
 if(startDate&&endDate&&endDate<startDate){toast('Дата выздоровления не может быть раньше даты диагноза.');return}
 const entry={id:'DIS-'+Date.now(),name,startDate,endDate,type:document.getElementById('diseaseType').value,status:document.getElementById('diseaseStatus').value,treatment:document.getElementById('diseaseTreatment').value.trim(),facility:document.getElementById('diseaseFacility').value.trim(),source:document.getElementById('diseaseSource').value,notes:document.getElementById('diseaseNotes').value.trim(),createdAt:new Date().toISOString()};
 diseaseHistory[p.id]=[...getDiseaseHistory(p.id),entry];
 if(!persistLabs()){diseaseHistory[p.id].pop();return}
 document.getElementById('diseaseForm').reset();document.getElementById('diseaseFormStatus').textContent='Запись сохранена в демонстрационной истории выбранного пациента.';
 renderDiseaseHistory(p.id);if(selectedPatient.id===p.id)renderPatient();toast('Запись о заболевании добавлена в историю пациента.');
});
document.getElementById('vaccineForm').addEventListener('submit',e=>{
 e.preventDefault();const p=doctorPatient;if(!p)return;const date=document.getElementById('vaccineDate').value,nextDate=document.getElementById('vaccineNextDate').value;
 if(!date){toast('Укажите дату записи о вакцинации.');return}if(nextDate&&nextDate<date){toast('Следующая дата не может быть раньше даты вакцинации.');return}
 const entry={id:'VAC-'+Date.now(),name:document.getElementById('vaccineName').value.trim(),date,dose:document.getElementById('vaccineDose').value.trim(),nextDate,manufacturer:document.getElementById('vaccineManufacturer').value.trim(),batch:document.getElementById('vaccineBatch').value.trim(),facility:document.getElementById('vaccineFacility').value.trim(),status:document.getElementById('vaccineStatus').value,notes:document.getElementById('vaccineNotes').value.trim(),createdAt:new Date().toISOString()};
 if(!entry.name){toast('Укажите название вакцины или инфекции.');return}vaccineHistory[p.id]=[...getVaccines(p.id),entry];if(!persistLabs()){vaccineHistory[p.id].pop();return}
 document.getElementById('vaccineForm').reset();document.getElementById('vaccineFormStatus').textContent='Запись сохранена в демонстрационной истории вакцинации.';renderVaccines(p.id);toast('Запись о вакцинации сохранена.');
});
document.getElementById('labTemplate').addEventListener('change',renderLabRows);
document.getElementById('labForm').addEventListener('submit',e=>{
 e.preventDefault();const date=document.getElementById('labDate').value;if(!date){toast('Укажите дату исследования.');return}
 const key=document.getElementById('labTemplate').value, names={cbc:'Общий анализ крови (ОАК)',biochem:'Биохимический анализ крови',urine:'Общий анализ мочи (ОАМ)',coag:'Коагулограмма',hormones:'Гормональные исследования',immuno:'Иммунологические исследования',other:'Другой анализ'};
 const values=[...document.querySelectorAll('.lab-result-value')].map(input=>({input,value:input.value.trim()})).filter(x=>x.value);
 if(!values.length){toast('Введите хотя бы один результат анализа.');return}
 const id='ORDER-'+(labOrders.length+1),order={id,patientId:doctorPatient.id,name:names[key],date,laboratory:document.getElementById('labLaboratory').value.trim(),specimen:document.getElementById('labSpecimen').value,method:document.getElementById('labMethod').value.trim(),status:document.getElementById('labStatus').value,comment:document.getElementById('labComment').value.trim()};labOrders.push(order);
 values.forEach(({input})=>{const code=input.dataset.code,unit=document.querySelector(`.lab-result-unit[data-code="${code}"]`).value.trim(),reference=document.querySelector(`.lab-result-ref[data-code="${code}"]`).value.trim(),label=(labTemplates[key].find(x=>x[0]===code)||[code,code])[1];labResults.push({id:'LAB-'+(labResults.length+1),orderId:id,patientId:doctorPatient.id,name:order.name,date,parameter:`${code} — ${label}`,value:input.value.trim(),unit,reference,comment:order.comment})});
 if(!persistLabs()){labOrders=labOrders.filter(x=>x.id!==id);labResults=labResults.filter(x=>x.orderId!==id);return}
 document.getElementById('labForm').reset();renderLabRows();document.getElementById('labFormStatus').textContent=`Исследование добавлено в демо-карту пациента ${doctorPatient.name}.`;
 renderLabResults(doctorPatient.id,'doctorLabResults');renderLabHistory(doctorPatient.id);if(selectedPatient.id===doctorPatient.id)renderLabResults(selectedPatient.id,'patientLabResults');toast('Исследование добавлено в демонстрационную карту.');
});
document.getElementById('demoNfc').addEventListener('click',()=>{
 document.getElementById('nfcStatus').textContent='● Тестовая карта распознана (симуляция)';
 document.getElementById('results').innerHTML=`<div class="result"><div><b>${esc(people[0].name)}</b><small>${people[0].id} · Тестовая карта · Симуляция</small></div><button id="openSim">Открыть карту</button></div>`;
 document.getElementById('openSim').addEventListener('click',()=>openPatient(people[0].id));toast('Демо-событие NFC. Физическое считывание не выполнялось.');
});
document.getElementById('clearNote').addEventListener('click',()=>{document.getElementById('conclusion').value='';document.getElementById('noteStatus').textContent='Поле очищено. Запись не отправлялась.'});
document.getElementById('saveNote').addEventListener('click',()=>{const v=document.getElementById('conclusion').value.trim();document.getElementById('noteStatus').textContent=v?'Демо: текст проверен в интерфейсе, но не сохранён на сервере.':'Сначала введите текст заключения.';toast(v?'Backend ещё не подключён — запись не сохранена.':'Введите текст заключения.')});
ensureDemoCards();
renderPatient();renderDoctorPatients();renderLabRows();renderAdminCards();renderNfcAudit();
const start=location.hash.slice(1);go(pages.includes(start)?start:'home');
