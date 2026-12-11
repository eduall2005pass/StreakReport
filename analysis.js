(function(root){
  'use strict';

  const DAY=86400000;
  const FACTORS=[
    ['sleepShort',ci=>typeof ci.sleep==='number'?ci.sleep<6:null],
    ['stressHigh',ci=>typeof ci.stress==='number'?ci.stress>=4:null],
    ['moodLow',ci=>typeof ci.mood==='number'?ci.mood<=2:null],
    ['alone',ci=>typeof ci.alone==='boolean'?ci.alone:null],
    ['lonely',ci=>typeof ci.lonely==='boolean'?ci.lonely:null],
    ['bored',ci=>typeof ci.bored==='boolean'?ci.bored:null],
    ['phone',ci=>typeof ci.phone==='boolean'?ci.phone:null],
    ['exam',ci=>typeof ci.exam==='boolean'?ci.exam:null],
    ['exercise',ci=>typeof ci.exercise==='boolean'?ci.exercise:null],
    ['productive',ci=>typeof ci.productive==='boolean'?ci.productive:null]
  ];
  const COMBINATIONS=[
    ['sleepShort','stressHigh'],['moodLow','alone'],['moodLow','lonely'],
    ['bored','phone'],['lonely','phone'],['sleepShort','moodLow'],['bored','alone']
  ];
  const ACTIONS={
    sleepShort:['sleep','Make a plan for an earlier bedtime and protect your sleep window.'],
    stressHigh:['stress','Break the next task into a small step and schedule a short pause.'],
    moodLow:['mood','Choose one low-effort supportive activity and check in with someone you trust.'],
    alone:['alone','Plan time in a shared space or contact someone you trust.'],
    lonely:['lonely','Arrange a brief conversation or supportive company ahead of time.'],
    bored:['bored','Choose a specific activity before the difficult time starts.'],
    phone:['phone','Leave the phone outside the bedroom or set a planned screen break.'],
    exam:['exam','Use a short study block with a planned break rather than staying up late.'],
    exercise:['exercise','Try a short walk or gentle movement if it is suitable for you.'],
    productive:['productive','Schedule one small meaningful task before the difficult window.'],
    recentFall:['recentFall','After a fall, make the next day easier: reduce access to triggers and add support.'],
    cycleWindow:['cycleWindow','Use this historical timing as a reminder to prepare, not as a prediction.']
  };
  const LABELS={
    sleepShort:'Under 6 hours of sleep',stressHigh:'High stress',moodLow:'Low mood',
    alone:'Being alone',lonely:'Feeling lonely',bored:'Boredom',phone:'Nighttime phone use',
    exam:'Exam pressure',exercise:'Exercise or walking',productive:'Productive activity',
    recentFall:'A fall in the previous 2 days',cycleWindow:'Usual cycle window',
    'cycle:0-2':'0–2 days since previous fall','cycle:3-7':'3–7 days since previous fall',
    'cycle:8+':'8+ days since previous fall'
  };

  function toDate(value){
    if(value instanceof Date)return new Date(value.getFullYear(),value.getMonth(),value.getDate(),12);
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const [y,m,d]=value.split('-').map(Number);
    const out=new Date(y,m-1,d,12);
    return out.getFullYear()===y&&out.getMonth()===m-1&&out.getDate()===d?out:null;
  }
  function dateKey(value){
    const d=toDate(value);
    if(!d)return'';
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  function shiftDay(value,n){
    const d=toDate(value);
    if(!d)return'';
    d.setDate(d.getDate()+n);
    return dateKey(d);
  }
  function dayDiff(a,b){
    const x=toDate(a),y=toDate(b);
    return x&&y?Math.round((Date.UTC(y.getFullYear(),y.getMonth(),y.getDate())-Date.UTC(x.getFullYear(),x.getMonth(),x.getDate()))/DAY):NaN;
  }
  function validDays(days,today){
    return Object.entries(days||{}).filter(([date,result])=>dateKey(date)===date&&date<=today&&(result==='c'||result==='x')).sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function median(values){
    if(!values.length)return null;
    const v=[...values].sort((a,b)=>a-b),mid=Math.floor(v.length/2);
    return v.length%2?v[mid]:(v[mid-1]+v[mid])/2;
  }
  function rate(group){
    return group.total?(group.falls+1)/(group.total+2):null;
  }
  function evidence(yes,no,key,label){
    const yesRate=yes.total?yes.falls/yes.total:null,noRate=no.total?no.falls/no.total:null;
    const smoothedYes=rate(yes),smoothedNo=rate(no);
    const rr=smoothedYes!==null&&smoothedNo?smoothedYes/smoothedNo:null;
    const enough=yes.total>=5&&no.total>=5&&yes.falls+no.falls>=3;
    let direction='uncertain';
    if(enough&&rr>=1.4&&yes.falls>=2)direction='higher';
    if(yes.total>=8&&no.total>=8&&yes.falls+no.falls>=5&&rr<=.7&&no.falls>=3)direction='lower';
    const confidence=yes.total>=15&&no.total>=15&&yes.falls+no.falls>=8?'high':
      yes.total>=8&&no.total>=8&&yes.falls+no.falls>=4?'medium':'low';
    return{key,label,yes:{...yes,rate:yesRate},no:{...no,rate:noRate},relativeRisk:rr,direction,confidence,enough,preliminary:!enough};
  }
  function previousFallsBefore(falls,date){
    return falls.filter(k=>k<date);
  }
  function featuresFor(ci,targetDate,priorFalls){
    const date=toDate(targetDate),features={};
    FACTORS.forEach(([key,test])=>features[key]=test(ci||{}));
    if(!date)return{features,cycleDay:null};
    const cycleDay=priorFalls.length?dayDiff(priorFalls[priorFalls.length-1],targetDate):null;
    features.recentFall=cycleDay===null?null:cycleDay<=2;
    const intervals=priorFalls.slice(1).map((d,i)=>dayDiff(priorFalls[i],d)).filter(n=>Number.isFinite(n)&&n>0);
    const typical=intervals.length>=3?median(intervals):null;
    features.cycleWindow=typical&&cycleDay!==null?cycleDay>=typical*.75&&cycleDay<=typical*1.25:null;
    if(cycleDay!==null){
      features['cycle:0-2']=cycleDay<=2;
      features['cycle:3-7']=cycleDay>=3&&cycleDay<=7;
      features['cycle:8+']=cycleDay>=8;
    }else{
      features['cycle:0-2']=null;features['cycle:3-7']=null;features['cycle:8+']=null;
    }
    for(let i=0;i<7;i++)features['weekday:'+i]=date.getDay()===i;
    const time=ci&&['0','1','2','3'].includes(String(ci.riskTime))?String(ci.riskTime):null;
    for(let i=0;i<4;i++)features['time:'+i]=time===null?null:time===String(i);
    return{features,cycleDay};
  }
  function buildObservations(days,checkins,today){
    const outcomes=validDays(days,today),falls=outcomes.filter(([,v])=>v==='x').map(([d])=>d);
    const byDate=new Map(outcomes);
    return Object.entries(checkins||{}).flatMap(([checkinDate,ci])=>{
      if(dateKey(checkinDate)!==checkinDate||checkinDate>today)return[];
      const targetDate=shiftDay(checkinDate,1),outcome=byDate.get(targetDate);
      if(outcome!=='c'&&outcome!=='x')return[];
      const prior=previousFallsBefore(falls,targetDate);
      return[{date:targetDate,checkinDate,fall:outcome==='x',features:featuresFor(ci,toDate(targetDate),prior).features}];
    }).sort((a,b)=>a.date.localeCompare(b.date));
  }
  function fit(train,features,targetDate){
    let total=0,fallWeight=0;
    for(const o of train){
      const age=Math.max(0,dayDiff(o.date,targetDate)),w=Math.pow(.5,age/45);
      total+=w;if(o.fall)fallWeight+=w;
    }
    const base=(fallWeight+1)/(total+2);
    let odds=base/(1-base);
    const effects=[];
    Object.entries(features||{}).forEach(([name,on])=>{
      if(on===null||on===undefined)return;
      if((name.startsWith('weekday:')||name.startsWith('time:')||name.startsWith('cycle:'))&&!on)return;
      let yes=0,yesFalls=0,no=0,noFalls=0;
      for(const o of train){
        const value=o.features[name];
        if(value===null||value===undefined)continue;
        if(name.startsWith('time:')&&!Object.entries(o.features).some(([k,v])=>k.startsWith('time:')&&v===true))continue;
        const age=Math.max(0,dayDiff(o.date,targetDate)),w=Math.pow(.5,age/45);
        if(value){yes+=w;if(o.fall)yesFalls+=w}else{no+=w;if(o.fall)noFalls+=w}
      }
      if(!yes||!no)return;
      const pYes=(yesFalls+1)/(yes+2),pNo=(noFalls+1)/(no+2);
      const raw=Math.max(.4,Math.min(2.5,pYes/pNo));
      const shrink=(yes/(yes+4))*(no/(no+4));
      const rr=1+(raw-1)*shrink;
      odds*=on?rr:1/rr;
      if(on&&rr>1.08)effects.push({key:name,relativeRisk:rr,exposed:yes,unexposed:no});
    });
    return{probability:Math.max(.02,Math.min(.75,odds/(1+odds))),baseline:base,effects:effects.sort((a,b)=>b.relativeRisk-a.relativeRisk)};
  }
  function walkForward(observations){
    let model=0,baseline=0,count=0,falls=0;
    const start=Math.max(8,observations.length-90);
    for(let i=start;i<observations.length;i++){
      const sample=observations[i],train=observations.slice(0,i);
      const res=fit(train,sample.features,sample.date);
      const actual=sample.fall?1:0;
      model+=(res.probability-actual)**2;baseline+=(res.baseline-actual)**2;count++;if(actual)falls++;
    }
    const modelBrier=count?model/count:null,baselineBrier=count?baseline/count:null;
    return{count,falls,modelBrier,baselineBrier,better:count>=10&&falls>=2&&modelBrier<baselineBrier-.01};
  }
  function comparisonRows(observations,keys){
    return keys.map(([key,label])=>{
      const yes={total:0,falls:0},no={total:0,falls:0};
      observations.forEach(o=>{
        const v=o.features[key];
        if(v===null||v===undefined)return;
        const group=v?yes:no;group.total++;if(o.fall)group.falls++;
      });
      return evidence(yes,no,key,label);
    });
  }
  function categoricalComparisons(observations,prefix,categories,labelOf){
    return categories.map(value=>{
      const yes={total:0,falls:0},no={total:0,falls:0},key=prefix+value;
      observations.forEach(o=>{
        const present=o.features[key];
        if(typeof present!=='boolean')return;
        const group=present?yes:no;group.total++;if(o.fall)group.falls++;
      });
      return evidence(yes,no,key,labelOf(value));
    });
  }
  function triggerAnalysis(fallNotes){
    const triggers=new Map(),combos=new Map(),notes=fallNotes.filter(e=>Array.isArray(e.trig)&&e.trig.length);
    notes.forEach(e=>{
      const values=[...new Set(e.trig)].filter(Boolean).sort();
      values.forEach(v=>triggers.set(v,(triggers.get(v)||0)+1));
      for(let i=0;i<values.length;i++)for(let j=i+1;j<values.length;j++){
        const combo=values[i]+' + '+values[j];combos.set(combo,(combos.get(combo)||0)+1);
      }
    });
    return{
      noteCount:notes.length,
      triggers:[...triggers].map(([label,count])=>({label,count,share:notes.length?count/notes.length:0})).sort((a,b)=>b.count-a.count).slice(0,6),
      combinations:[...combos].map(([label,count])=>({label,count})).filter(x=>x.count>=2&&notes.length>=5).sort((a,b)=>b.count-a.count).slice(0,5)
    };
  }
  function recoveryAnalysis(outcomes){
    const records=[];let nextClean=null;
    for(let i=outcomes.length-1;i>=0;i--){
      const [date,status]=outcomes[i];
      if(status==='c')nextClean=date;
      else if(status==='x'&&nextClean)records.push({from:date,to:nextClean,days:dayDiff(date,nextClean)});
    }
    records.reverse();
    return{count:records.length,medianDays:median(records.map(x=>x.days)),records:records.slice(-8)};
  }
  function runLengths(outcomes){
    const lengths=[];
    for(let i=0;i<outcomes.length;i++){
      if(outcomes[i][1]!=='x')continue;
      let n=0,j=i-1;
      while(j>=0&&outcomes[j][1]==='c'&&dayDiff(outcomes[j][0],j+1<outcomes.length?outcomes[j+1][0]:outcomes[i][0])===1){n++;j--}
      if(n)lengths.push(n);
    }
    return{beforeFalls:lengths,medianBeforeFall:median(lengths),sampleSize:lengths.length};
  }
  function windowSummary(days,today,width){
    const from=shiftDay(today,-width+1),values=validDays(days,today).filter(([d])=>d>=from);
    return{width,recorded:values.length,falls:values.filter(([,v])=>v==='x').length,clean:values.filter(([,v])=>v==='c').length,cleanRate:values.length?values.filter(([,v])=>v==='c').length/values.length:null,missing:Math.max(0,width-values.length)};
  }
  function trendSummary(days,today){
    const recent7=windowSummary(days,today,7),previous7=windowSummary(days,shiftDay(today,-7),7);
    const recent30=windowSummary(days,today,30),previous30=windowSummary(days,shiftDay(today,-30),30);
    const change=(a,b)=>a.cleanRate===null||b.cleanRate===null?null:a.cleanRate-b.cleanRate;
    return{recent7,previous7,recent30,previous30,change7:change(recent7,previous7),change30:change(recent30,previous30)};
  }
  function urgeAnalysis(log,days,today){
    const events=(log||[]).filter(e=>e&&['fall','urge'].includes(e.type)&&dateKey(e.date)===e.date&&e.date<=today);
    const urges=events.filter(e=>e.type==='urge'),intensities=events.map(e=>e.intensity).filter(n=>Number.isFinite(n)&&n>=1&&n<=5);
    const durations=events.map(e=>e.duration).filter(n=>Number.isFinite(n)&&n>=0&&n<=1440);
    const strategyMap=new Map();
    events.forEach(e=>(Array.isArray(e.act)?[...new Set(e.act)]:[]).forEach(action=>{
      const item=strategyMap.get(action)||{action,resisted:0,fall:0};
      item[e.type==='urge'?'resisted':'fall']++;strategyMap.set(action,item);
    }));
    const strategies=[...strategyMap.values()].map(s=>{
      const n=s.resisted+s.fall,eligible=s.resisted>=5&&s.fall>=5;
      return{...s,total:n,successRate:(s.resisted+1)/(n+2),eligible,confidence:eligible?'medium':'low'};
    }).sort((a,b)=>b.successRate-a.successRate);
    const recovery=recoveryAnalysis(validDays(days,today));
    const run=runLengths(validDays(days,today));
    return{
      total:urges.length,totalFalls:events.filter(e=>e.type==='fall').length,totalEvents:events.length,intensityCount:intensities.length,meanIntensity:intensities.length?intensities.reduce((a,b)=>a+b,0)/intensities.length:null,
      durationCount:durations.length,medianDuration:median(durations),strategies:strategies.slice(0,6),recovery,streaks:run,
      count7:events.filter(e=>e.date>=shiftDay(today,-6)).length,
      countPrevious7:events.filter(e=>e.date>=shiftDay(today,-13)&&e.date<=shiftDay(today,-7)).length,
      count30:events.filter(e=>e.date>=shiftDay(today,-29)).length,
      countPrevious30:events.filter(e=>e.date>=shiftDay(today,-59)&&e.date<=shiftDay(today,-30)).length,
      resisted7:urges.filter(e=>e.date>=shiftDay(today,-6)).length,
      resistedPrevious7:urges.filter(e=>e.date>=shiftDay(today,-13)&&e.date<=shiftDay(today,-7)).length,
      resisted30:urges.filter(e=>e.date>=shiftDay(today,-29)).length,
      resistedPrevious30:urges.filter(e=>e.date>=shiftDay(today,-59)&&e.date<=shiftDay(today,-30)).length
    };
  }
  function analyzeHighRisk(input){
    const today=dateKey(input.today)||dateKey(new Date());
    const hr=(input.highrisk||[]).filter(e=>e&&dateKey(e.date)===e.date&&e.date<=today);
    const log=(input.log||[]).filter(e=>e&&dateKey(e.date)===e.date&&e.date<=today);
    const hours=Array.from({length:24},(_,h)=>({hour:h,total:0,happened:0,handled:0,riskScore:0}));
    let timedCount=0;
    const parseHour=e=>{
      if(Number.isInteger(e.hour)&&e.hour>=0&&e.hour<=23)return e.hour;
      if(typeof e.time==='string'&&/^\d{2}:\d{2}$/.test(e.time))return Number(e.time.slice(0,2));
      return null;
    };
    hr.forEach(e=>{
      const h=parseHour(e);
      if(h===null)return;
      timedCount++;hours[h].total++;
      if(e.outcome==='happened'){hours[h].happened++;hours[h].riskScore+=2}
      else if(e.outcome==='handled'){hours[h].handled++;hours[h].riskScore+=1}
      else hours[h].riskScore+=1;
    });
    log.forEach(e=>{
      const h=parseHour(e);
      if(h===null)return;
      timedCount++;hours[h].total++;
      if(e.type==='fall'){hours[h].happened++;hours[h].riskScore+=2}
      else{hours[h].handled++;hours[h].riskScore+=1}
    });
    const peakSorted=[...hours].filter(x=>x.total>0).sort((a,b)=>b.happened-a.happened||b.riskScore-a.riskScore||b.total-a.total);
    const peakHour=peakSorted.length?peakSorted[0].hour:null;
    const inBed={total:0,happened:0,handled:0},outBed={total:0,happened:0,handled:0};
    const lowEnergy={total:0,happened:0,handled:0},okEnergy={total:0,happened:0,handled:0};
    const actionMap=new Map();
    hr.forEach(e=>{
      if(e.outcome!=='happened'&&e.outcome!=='handled')return;
      if(typeof e.inBed==='boolean'){
        const g=e.inBed?inBed:outBed;g.total++;g[e.outcome]++;
      }
      if(Number.isFinite(e.energy)){
        const g=e.energy<=2?lowEnergy:okEnergy;g.total++;g[e.outcome]++;
      }
      if(e.action){
        const a=actionMap.get(e.action)||{action:e.action,handled:0,happened:0};
        a[e.outcome]++;actionMap.set(e.action,a);
      }
    });
    log.forEach(e=>{
      if(Array.isArray(e.place)&&e.place.length){
        const isBed=e.place.includes('Bed');
        const g=isBed?inBed:outBed;g.total++;
        if(e.type==='fall')g.happened++;else g.handled++;
      }
      if(Array.isArray(e.act))e.act.forEach(act=>{
        if(!act)return;
        const a=actionMap.get(act)||{action:act,handled:0,happened:0};
        if(e.type==='urge')a.handled++;else a.happened++;
        actionMap.set(act,a);
      });
    });
    const actions=[...actionMap.values()].map(a=>{
      const total=a.handled+a.happened;
      return{...a,total,rate:total?a.handled/total:0,preliminary:total<4};
    }).sort((a,b)=>b.rate-a.rate||b.handled-a.handled).slice(0,5);

    // Daily episode count (happened in highrisk + fall in log, deduplicated by day/time if needed, or summed from episodes)
    const countOnDay=d=>{
      const hrCount=hr.filter(e=>e.date===d&&e.outcome==='happened').length;
      const logFalls=log.filter(e=>e.date===d&&e.type==='fall').length;
      // Avoid double-counting if user logged both HR happened and fall note for same moment; use max(hrCount, logFalls) if hrCount===0, else hrCount + any extra logFalls without matching hr
      return hrCount||logFalls;
    };
    const todayCount=countOnDay(today);
    const yesterday=shiftDay(today,-1);
    const yesterdayCount=countOnDay(yesterday);
    let sum7=0,daysWithCount7=0,sumPrev7=0,daysWithPrev7=0;
    for(let i=0;i<7;i++){
      const d1=shiftDay(today,-i),c1=countOnDay(d1);
      if(c1>0||input.days?.[d1]==='c'||input.days?.[d1]==='x'){sum7+=c1;daysWithCount7++}
      const d2=shiftDay(today,-7-i),c2=countOnDay(d2);
      if(c2>0||input.days?.[d2]==='c'||input.days?.[d2]==='x'){sumPrev7+=c2;daysWithPrev7++}
    }
    const avg7=daysWithCount7?sum7/daysWithCount7:null;
    const prevAvg7=daysWithPrev7?sumPrev7/daysWithPrev7:null;
    let dailyTrend='none';
    if(avg7!==null&&prevAvg7!==null){
      if(avg7<prevAvg7-.15)dailyTrend='improving';
      else if(avg7>prevAvg7+.15)dailyTrend='worsening';
      else dailyTrend='steady';
    }
    return{
      totalEvents:hr.length,
      timedCount,
      preliminary:timedCount<5,
      hours,
      peakHour,
      peakHours:peakSorted.slice(0,3).map(x=>x.hour),
      inBed:{...inBed,rate:inBed.total?inBed.happened/inBed.total:null},
      outBed:{...outBed,rate:outBed.total?outBed.happened/outBed.total:null},
      bedPreliminary:inBed.total<3||outBed.total<3,
      lowEnergy:{...lowEnergy,rate:lowEnergy.total?lowEnergy.happened/lowEnergy.total:null},
      okEnergy:{...okEnergy,rate:okEnergy.total?okEnergy.happened/okEnergy.total:null},
      actions,
      todayCount,
      yesterdayCount,
      avg7,
      prevAvg7,
      dailyTrend
    };
  }
  function analyze(input){
    const today=dateKey(input.today)||dateKey(new Date()),days=input.days||{},checkins=input.checkins||{},log=input.log||[],highrisk=input.highrisk||[];
    const outcomes=validDays(days,today),falls=outcomes.filter(([,v])=>v==='x').map(([d])=>d);
    const observations=buildObservations(days,checkins,today);
    const factors=comparisonRows(observations,FACTORS.map(([key])=>[key,LABELS[key]]));
    const weekdays=categoricalComparisons(observations,'weekday:',[0,1,2,3,4,5,6],i=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i]);
    const riskTimes=categoricalComparisons(observations,'time:',['0','1','2','3'],i=>['12 AM–6 AM','6 AM–12 PM','12 PM–6 PM','6 PM–12 AM'][+i]);
    const cycleGroups=categoricalComparisons(observations,'cycle:',['0-2','3-7','8+'],k=>LABELS['cycle:'+k]);
    const combos=COMBINATIONS.map(([a,b])=>{
      const yes={total:0,falls:0},no={total:0,falls:0};
      observations.forEach(o=>{
        const x=o.features[a],y=o.features[b];
        if(typeof x!=='boolean'||typeof y!=='boolean')return;
        const group=x&&y?yes:no;group.total++;if(o.fall)group.falls++;
      });
      return{...evidence(yes,no,a+'+'+b,LABELS[a]+' + '+LABELS[b]),members:[a,b]};
    }).filter(x=>x.yes.total>=5&&x.no.total>=5&&x.yes.falls+x.no.falls>=3)
      .sort((a,b)=>Math.abs(Math.log(b.relativeRisk||1))-Math.abs(Math.log(a.relativeRisk||1))).slice(0,4);
    const fallNotes=log.filter(e=>e&&e.type==='fall'&&days[e.date]==='x');
    const missingCheckins=outcomes.filter(([target])=>!checkins[shiftDay(target,-1)]).length;

    // Unified descriptive cycle & weekday signals (replacing separate legacy analyse())
    const gaps=falls.slice(1).map((k,i)=>dayDiff(falls[i],k)).filter(n=>Number.isFinite(n)&&n>0);
    const lastFall=falls.length?falls[falls.length-1]:null;
    const daysSinceLastFall=lastFall?dayDiff(lastFall,today):null;
    let cycleWindow=null;
    if(gaps.length>=4){
      const g=[...gaps].sort((a,b)=>a-b);
      const lo=g[Math.round((g.length-1)*.25)],hi=g[Math.round((g.length-1)*.75)];
      const chain=gaps.filter(x=>x<=2).length;
      cycleWindow={lo,hi,since:daysSinceLastFall,inWindow:daysSinceLastFall!==null&&daysSinceLastFall>=lo&&daysSinceLastFall<=hi&&daysSinceLastFall>0,repeatRate:chain/gaps.length,repeatHigh:chain>=3&&chain/gaps.length>=.4};
    }
    let riskyWeekday=null;
    if(falls.length>=5&&outcomes.length>=10){
      const base=falls.length/outcomes.length;
      riskyWeekday=[0,1,2,3,4,5,6].map(i=>{
        const d=outcomes.filter(([k])=>toDate(k).getDay()===i);
        const f=d.filter(([,v])=>v==='x').length;
        return{day:i,falls:f,total:d.length,rate:d.length?f/d.length:0,base};
      }).filter(x=>x.falls>=3&&x.rate>=base*1.5).sort((a,b)=>b.rate-a.rate)[0]||null;
    }

    return{
      today,outcomes:outcomes.length,fallDays:falls.length,cleanDays:outcomes.length-falls.length,
      observations,pairedDays:observations.length,missingCheckins,
      missingCheckins7:Math.max(0,7-windowSummary(days,today,7).recorded),
      factors,weekdayPatterns:weekdays,riskTimes,cycleGroups,combinations:combos,
      comparisons:[...factors,...weekdays,...riskTimes,...cycleGroups],
      triggers:triggerAnalysis(fallNotes),fallTimeWindows:fallNotes.reduce((acc,e)=>{
        if(!/^\d{2}:\d{2}$/.test(e.time||''))return acc;
        const i=Math.floor(Number(e.time.slice(0,2))/6),item=acc[i]||{slot:i,count:0};item.count++;acc[i]=item;return acc;
      },[]).filter(Boolean).sort((a,b)=>b.count-a.count),
      streaks:runLengths(outcomes),recovery:recoveryAnalysis(outcomes),
      trends:trendSummary(days,today),urges:urgeAnalysis(log,days,today),
      reliability:walkForward(observations),
      daysSinceLastFall,cycleWindow,riskyWeekday,
      highRisk:analyzeHighRisk({highrisk,log,days,today})
    };
  }
  function forecast(input){
    const {targetDate,checkin,days={},observations=[]}=input,target=dateKey(targetDate);
    if(!target||!checkin)return{available:false,reason:'missing-checkin'};
    const train=observations.filter(o=>o.date<target);
    const allFalls=validDays(days,target).filter(([,v])=>v==='x').map(([d])=>d);
    const prior=previousFallsBefore(allFalls,target),built=featuresFor(checkin,toDate(target),prior);
    const fitResult=fit(train,built.features,target),fallCount=train.filter(o=>o.fall).length,cleanCount=train.length-fallCount;
    const enough=train.length>=21&&fallCount>=3&&cleanCount>=7;
    return{
      available:enough,targetDate:target,reason:enough?'':'insufficient-sample',
      probability:fitResult.probability,baseline:fitResult.baseline,effects:fitResult.effects,
      sampleSize:train.length,fallCount,cleanCount,cycleDay:built.cycleDay,
      level:!enough?'insufficient':fitResult.probability>=.35?'high':fitResult.probability>=.18?'moderate':'low',
      reliability:walkForward(observations),features:built.features
    };
  }
  function syncPredictions(existing,days,prediction){
    const next={...(existing||{})};let changed=false;
    Object.entries(next).forEach(([date,item])=>{
      const actual=days[date]==='c'||days[date]==='x'?days[date]:null;
      if(item.actual!==actual){next[date]={...item,actual};changed=true}
    });
    if(prediction&&prediction.available&&!days[prediction.targetDate]&&!next[prediction.targetDate]){
      next[prediction.targetDate]={targetDate:prediction.targetDate,probability:prediction.probability,baseline:prediction.baseline,level:prediction.level,createdAt:new Date().toISOString(),actual:null};
      changed=true;
    }
    return{predictions:next,changed};
  }
  function predictionAccuracy(predictions,days){
    const scored=Object.values(predictions||{}).filter(p=>(days[p.targetDate]==='c'||days[p.targetDate]==='x'));
    if(!scored.length)return{count:0,missing:Object.keys(predictions||{}).length,modelBrier:null,baselineBrier:null,better:false};
    let model=0,baseline=0;
    scored.forEach(p=>{
      const actual=days[p.targetDate]==='x'?1:0;
      model+=(p.probability-actual)**2;baseline+=((p.baseline??.5)-actual)**2;
    });
    return{count:scored.length,missing:Object.keys(predictions||{}).length-scored.length,modelBrier:model/scored.length,baselineBrier:baseline/scored.length,better:scored.length>=10&&model/scored.length<baseline/scored.length-.01};
  }
  function recommendations(analysis,forecastResult){
    const active=new Set((forecastResult?.effects||[]).map(x=>x.key));
    const risk=(analysis.factors||[]).filter(x=>x.direction==='higher'&&x.confidence!=='low'&&active.has(x.key)&&ACTIONS[x.key])
      .sort((a,b)=>(b.relativeRisk||0)-(a.relativeRisk||0));
    const recs=risk.map(x=>({factor:x.key,action:ACTIONS[x.key]?.[1],evidence:x})).filter(x=>x.action).slice(0,3);
    const featureValues=forecastResult?.features||{};
    const combo=(analysis.combinations||[]).find(x=>x.direction==='higher'&&x.confidence!=='low'&&x.members?.every(k=>featureValues[k]===true));
    if(combo&&recs.length<3){
      const action=ACTIONS[combo.members.find(k=>ACTIONS[k])]?.[1];
      if(action)recs.push({factor:combo.key,action,evidence:combo});
    }
    const activeKeys=new Set((forecastResult?.effects||[]).map(x=>x.key));
    const timing=[...(analysis.riskTimes||[]),...(analysis.weekdayPatterns||[])]
      .filter(x=>x.direction==='higher'&&x.confidence!=='low'&&activeKeys.has(x.key))
      .sort((a,b)=>(b.relativeRisk||0)-(a.relativeRisk||0))[0];
    if(timing&&recs.length<3)recs.push({
      factor:timing.key,
      action:timing.key.startsWith('time:')?'Plan support and a brief activity before this historically harder time window.':'Add support and plan a manageable activity for this historically harder weekday.',
      evidence:timing
    });
    if((featureValues.exercise===false||featureValues.productive===false)&&recs.length<3){
      const habit=(analysis.factors||[]).find(x=>x.direction==='lower'&&x.confidence!=='low'&&featureValues[x.key]===false&&ACTIONS[x.key]);
      if(habit)recs.push({factor:habit.key,action:ACTIONS[habit.key][1],evidence:habit});
    }
    (analysis.urges?.strategies||[]).filter(x=>x.eligible&&x.successRate>=.65).slice(0,1).forEach(s=>{
      if(recs.length<3)recs.push({factor:'coping',action:'Use your previously logged coping action: '+s.action+'.',evidence:s});
    });
    if(forecastResult&&forecastResult.available&&forecastResult.level==='high'&&!recs.some(x=>x.factor==='recentFall')){
      const latest=forecastResult.effects.find(x=>x.key==='recentFall'||x.key==='cycleWindow');
      if(latest&&ACTIONS[latest.key])recs.push({factor:latest.key,action:ACTIONS[latest.key][1],evidence:null});
    }
    return recs.length?recs:[{factor:null,action:'Keep recording both clean and fall days. No individual recommendation is supported by enough comparable data yet.',evidence:null}];
  }


  function analyzeRecoveryLab(input){
    const today=dateKey(input.today)||dateKey(new Date());
    const checkins=input.checkins||{};
    const hr=Array.isArray(input.highrisk)?input.highrisk:[];
    const rests=Array.isArray(input.rests)?input.rests:[];
    const returns=Array.isArray(input.returns)?input.returns:[];

    const ciList=Object.entries(checkins).filter(([d])=>dateKey(d)===d&&d<=today).sort((a,b)=>a[0].localeCompare(b[0])).map(([d,v])=>({date:d,...v}));
    const last7=ciList.slice(-7);
    const meanOf=(arr,k)=>{const vals=arr.map(x=>x[k]).filter(n=>typeof n==='number'&&Number.isFinite(n));return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null};

    const avgEnergy=meanOf(ciList,'energy');
    const avgClarity=meanOf(ciList,'clarity');
    const avgInterest=meanOf(ciList,'interest');
    const avgEnergy7=meanOf(last7,'energy');
    const avgClarity7=meanOf(last7,'clarity');
    const avgInterest7=meanOf(last7,'interest');

    const lowEnergyDays7=last7.filter(x=>typeof x.energy==='number'&&x.energy<=2).length;
    const unrefreshingSleep7=last7.filter(x=>x.sleepQuality==='Tired even after sleep').length;

    const returnMins=returns.map(r=>r&&typeof r.minutes==='number'&&Number.isFinite(r.minutes)?r.minutes:null).filter(n=>n!==null);
    const avgReturnMin=returnMins.length?returnMins.reduce((a,b)=>a+b,0)/returnMins.length:null;

    const restTotal=rests.length;
    const restEasy=rests.filter(r=>r&&r.result==='Easily').length;
    const restHard=rests.filter(r=>r&&r.result==='With some effort').length;
    const restFailed=rests.filter(r=>r&&r.result==='Could not return').length;

    const stateCounts={},contextCounts={};
    hr.forEach(e=>{
      if(e&&e.state)stateCounts[e.state]=(stateCounts[e.state]||0)+1;
      if(e&&e.context)contextCounts[e.context]=(contextCounts[e.context]||0)+1;
    });
    const topState=Object.entries(stateCounts).sort((a,b)=>b[1]-a[1])[0]||null;
    const topContext=Object.entries(contextCounts).sort((a,b)=>b[1]-a[1])[0]||null;

    return{
      checkinDays:ciList.length,
      preliminary:ciList.length<7,
      avgEnergy,avgClarity,avgInterest,
      avgEnergy7,avgClarity7,avgInterest7,
      lowEnergyDays7,unrefreshingSleep7,
      returnCount:returnMins.length,avgReturnMin,
      restTotal,restEasy,restHard,restFailed,
      topState:topState?{label:topState[0],count:topState[1]}:null,
      topContext:topContext?{label:topContext[0],count:topContext[1]}:null
    };
  }

  root.StreakAnalysis=Object.freeze({analyze,analyzeHighRisk,analyzeRecoveryLab,forecast,fit,featuresFor,buildObservations,walkForward,syncPredictions,predictionAccuracy,recommendations});
})(globalThis);
