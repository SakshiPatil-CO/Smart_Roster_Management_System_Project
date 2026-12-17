/* Pure scheduling logic: data in, roster + issues out. */
const CAP = 6, MAXSTREAK = 6;            // process slots per day, working days in a row
const CALS = {all:'365 days', noHol:'Daily, holidays off', noSunHol:'Sundays and holidays off'};

function sampleData(){
  const names='Aarav,Diya,Kabir,Isha,Rohan,Meera,Vivaan,Anaya,Arjun,Sara,Neil,Tara,Yash,Pooja,Dev,Riya,Kunal,Nisha,Farhan,Sneha,Om,Priya,Harsh,Zoya,Aditya,Kavya,Manav,Ira,Sahil,Juhi,Ritu,Imran,Gauri,Nikhil,Leena,Varun'.split(',').slice(0,31);
  const pods=['Ananya','Rahul','Fatima','Joseph','Simran'].map((lead,i)=>({id:'P'+(i+1),name:'Pod '+(i+1),lead}));
  const employees=names.map((name,i)=>({id:'E'+(i+1),name,pod:'P'+(i<25?Math.floor(i/5)+1:(i-25)%5+1),reliever:i>=25,unavailable:[],weeklyOff:[i%7]}));
  const brands=[],reqs=[],assignments=[],cals=['all','noHol','noSunHol'];
  let e=0;
  for(let b=0;b<25;b++){
    const id='B'+(b+1); brands.push({id,name:'Brand '+String.fromCharCode(65+b)});
    const size=[4,9,14].includes(b)?2:b===19?3:b===24?2:1;   // 20 single, 5 shared
    const again=[3,8,13,18,23].includes(b);       // owner of the previous brand takes this one too
    const team=again?employees.slice(e-1,e):employees.slice(e,e+size); if(!again) e+=size;
    const cal=cals[b%3];
    if(cal==='noSunHol') team.forEach(x=>x.weeklyOff=[0]);
    ['CS','ACC','NDR'].forEach((p,k)=>{
      const overlap=size>1&&k===0;          // CS shared by two people
      reqs.push({brand:id,process:p,calendar:p==='CS'?cal:'noSunHol',min:1,shift:'Day',dayMin:overlap?{1:2}:{}});
      assignments.push({brand:id,process:p,emp:team[k%size].id});
      if(overlap) assignments.push({brand:id,process:p,emp:team[1].id});
    });
  }
  return {pods,employees,brands,reqs,assignments,holidays:['2026-12-25','2027-01-26'],leaves:[{emp:'E1',date:'2027-01-12',type:'Leave'}],overrides:{}};
}

const runs=(cal,dow,hol)=>cal==='all'||(cal==='noHol'&&!hol)||(cal==='noSunHol'&&!hol&&dow!==0);

function generate(data,month){
  const [y,m]=month.split('-').map(Number), n=new Date(y,m,0).getDate();
  const days=[], streak={}, calls={};
  for(let d=1;d<=n;d++){
    const date=`${month}-${String(d).padStart(2,'0')}`, dow=new Date(y,m-1,d).getDay(), hol=data.holidays.includes(date);
    const active=data.reqs.filter(r=>runs(r.calendar,dow,hol));
    const status={}, load={}, slots=[], issues=[], shift={};
    const issue=(level,text,fix)=>issues.push({level,date,text,fix});
    const name=id=>data.employees.find(x=>x.id===id)?.name||id;
    for(const e of data.employees){
      const leave=data.leaves.find(l=>l.emp===e.id&&l.date===date), manual=data.overrides[e.id+'|'+date];
      const own=data.assignments.filter(a=>a.emp===e.id);
      status[e.id]=leave?leave.type:manual?manual:e.unavailable?.includes(dow)?'Off':
        hol&&!own.some(a=>active.some(r=>r.brand===a.brand&&r.process===a.process))&&!e.reliever?'Holiday':
        e.weeklyOff.includes(dow)||(streak[e.id]||0)>=MAXSTREAK?'Off':'Work';
      load[e.id]=0;
    }
    const jobs=active.map(r=>{
      const owners=data.assignments.filter(a=>a.brand===r.brand&&a.process===r.process).map(a=>a.emp);
      const need=r.dayMin?.[dow]??r.min;
      const staff=owners.filter(id=>status[id]==='Work');
      staff.forEach(id=>{load[id]++;const s=r.shift||'Day';
        if(shift[id]&&shift[id]!==s) issue('hard',`${name(id)} has both Day and Night shift work`,'Reassign one of the processes');
        shift[id]=s;});
      return {r,owners,need,staff};
    });
    for(const j of jobs){
      const {r,owners,need,staff}=j, label=`${data.brands.find(b=>b.id===r.brand)?.name} ${r.process}`;
      const pods=owners.map(id=>data.employees.find(x=>x.id===id)?.pod);
      while(staff.length<need){
        const free=e=>!staff.includes(e.id)&&load[e.id]<CAP&&(!shift[e.id]||shift[e.id]===(r.shift||'Day'));
        const rank=(a,b)=>(pods.includes(b.pod)-pods.includes(a.pod))||(b.reliever-a.reliever)||((calls[a.id]||0)-(calls[b.id]||0))||(load[a.id]-load[b.id]);
        let pick=data.employees.filter(e=>status[e.id]==='Work'&&free(e)).sort(rank)[0];
        if(!pick){
          // Required coverage beats a preferred weekly off. Leave and manual edits are never overridden.
          pick=data.employees.filter(e=>status[e.id]==='Off'&&!data.overrides[e.id+'|'+date]&&!e.unavailable?.includes(dow)&&(streak[e.id]||0)<MAXSTREAK&&free(e)).sort(rank)[0];
          if(pick){status[pick.id]='Work';calls[pick.id]=(calls[pick.id]||0)+1;
            issue('soft',`${pick.name} works on a weekly off to cover ${label}`,'Give a comp-off later');}
        }
        if(!pick) break;
        staff.push(pick.id); load[pick.id]++; shift[pick.id]=r.shift||'Day';
      }
      if(staff.length<need) issue('hard',`${label}: ${staff.length}/${need} covered (owners: ${owners.map(id=>name(id)+' '+status[id]).join(', ')||'none assigned'})`,
        (()=>{const c=data.employees.filter(e=>!staff.includes(e.id)&&status[e.id]!=='Work'&&load[e.id]<CAP)
          .sort((a,b)=>(owners.includes(b.id)-owners.includes(a.id))||(pods.includes(b.pod)-pods.includes(a.pod))).slice(0,3);
          return c.length?'Possible backups if approved: '+c.map(e=>`${e.name} (${status[e.id]})`).join(', '):'No one has spare capacity: add an employee or lower the minimum';})());
      else if(owners.length&&!staff.some(id=>owners.includes(id))) issue('info',`${label} covered by backup ${staff.map(name).join(', ')}`,'Share a handover note');
      slots.push({brand:r.brand,process:r.process,need,staff});
    }
    for(const e of data.employees){
      if(load[e.id]>CAP) issue('hard',`${e.name} has ${load[e.id]} processes (limit ${CAP})`,'Move an assignment');
      streak[e.id]=status[e.id]==='Work'?(streak[e.id]||0)+1:0;
      if(streak[e.id]>MAXSTREAK) issue('hard',`${e.name} works ${streak[e.id]} days in a row`,'Set an off day');
    }
    days.push({date,dow,hol,status,load,slots,issues});
  }
  return days;
}
if(typeof module!=='undefined') module.exports={sampleData,generate};
