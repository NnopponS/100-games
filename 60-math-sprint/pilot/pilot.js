(function () {
  'use strict';
  const rules = window.MathSprintRules;
  const $ = (id) => document.getElementById(id);
  const lanes = $('lanes'), match = $('match'), winner = $('winner');
  const keySets = ['qwer','uiop'];
  let epoch = 0, phase = 'ready', lastStatus = '', seats = [], timer;
  const seedParam = new URLSearchParams(location.search).get('seed');
  let rounds = 0;
  const refs = keySets.map((keys, lane) => {
    const card = $('lane').content.firstElementChild.cloneNode(true);
    card.querySelector('.number').textContent = '0' + (lane+1);
    card.querySelector('h2').textContent = 'Player ' + (lane+1);
    const r = {
      card,clock:card.querySelector('.seat-clock span'), timer:card.querySelector('.timer div'),
      score:card.querySelector('.score'), streak:card.querySelector('.streak'), tier:card.querySelector('.tier'),
      eq:card.querySelector('.equation'), feedback:card.querySelector('.feedback'), buttons:[],
      painted:null, last:null, ended:false
    };
    Array.from(keys).forEach((key, i) => {
      const b=document.createElement('button');
      b.type='button'; b.className='ans'; b.disabled=true;
      const k=document.createElement('kbd');k.textContent=key.toUpperCase();k.setAttribute('aria-hidden','true');
      const n=document.createElement('span');n.textContent='—';b.append(k,n);
      b.setAttribute('aria-keyshortcuts',key.toUpperCase());
      b.addEventListener('click',()=>answer(lane,i));
      r.buttons.push(b);card.querySelector('.answers').append(b);
    });
    lanes.append(card);return r;
  });
  function setText(el, text){
    if(el.textContent!==String(text))el.textContent=text;
  }
  function setPhase(value){
    phase=value;document.body.dataset.phase=value;
  }
  function status(value){
    if(lastStatus!==value){setText($('race-status'),value);lastStatus=value;}
  }
  function now() {return performance.now()-epoch;}
  function start() {
    if (phase==='countdown'||phase==='running') return;
    clearInterval(timer);
    const useSeed = rounds===0 && /^[A-Za-z0-9_-]{1,64}$/.test(seedParam || '');
    const uuid = typeof crypto.randomUUID === 'function' ? crypto.randomUUID().slice(0,8) :
      crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0');
    const seed = useSeed ? seedParam : 'heat-'+uuid;
    rounds++;seats=[rules.createSeat(seed),rules.createSeat(seed)];
    refs.forEach(r=>{
      r.painted=null;r.last=null;r.ended=false;
      setText(r.feedback,''); r.feedback.dataset.miss='false';setText(r.eq,'Get ready');
      setText(r.clock,60);setText(r.score,0);setText(r.streak,0);setText(r.tier,1);r.timer.style.transform='scaleX(1)';
      r.buttons.forEach(b=>{b.classList.remove('good','bad');b.disabled=true;setText(b.lastElementChild,'—');});
    });
    $('seed').textContent='Heat '+rounds; $('seed').title='Match seed: '+seed;
    $('prep').hidden=true;match.hidden=false;$('result').hidden=true;setPhase('countdown');
    epoch=performance.now()+3000;
    timer=setInterval(tick,48);tick();
  }
  function render(lane, elapsed){
    const r=refs[lane],s=seats[lane],q=s.deck[s.index],left=rules.remaining(s,elapsed);
    setText(r.clock, Math.ceil(left/1000));
    r.timer.style.transform='scaleX('+left/rules.DURATION+')';
    setText(r.score,s.score);setText(r.streak,s.streak);
    if (!left || !q){
      if (!r.ended) {
        r.ended=true;setText(r.eq,'Finished');
        setText(r.feedback,'Score locked');r.feedback.dataset.miss='false';
        r.buttons.forEach(b=>{b.classList.remove('good','bad');b.disabled=true;});
      }
      return;
    }
    if (elapsed<s.readyAt) return;
    if (r.painted!==s.index){
      r.painted=s.index;setText(r.eq,q.text+' = ?');setText(r.tier,q.level+1);
      r.buttons.forEach((b,i)=>{
        b.classList.remove('good','bad');b.removeAttribute('aria-disabled');
        setText(b.lastElementChild,q.choices[i]);b.disabled=false;
        b.setAttribute('aria-label','Answer '+q.choices[i]);
      });
    }
  }
  function tick() {
    const raw=now(),elapsed=Math.max(0,raw);
    if(raw<0){status('Starting in '+Math.ceil(-raw/1000));return;}
    if(phase==='countdown'){setPhase('running');status('Race is live');}
    refs.forEach((_,lane)=>render(lane,elapsed));
    if(refs.every(r=>r.ended)){
      clearInterval(timer);setPhase('complete');status('Heat complete');
      const totals=seats.map(rules.result);
      const a=totals[0],b=totals[1];
      setText(winner,a.score===b.score?'Dead heat':a.score>b.score?'Player 1 wins':'Player 2 wins');
      setText($('totals'),a.score+' – '+b.score+' points · '+a.correct+' / '+a.answered+' and '+b.correct+' / '+b.answered+' correct');
      $('result').hidden=false;winner.focus({preventScroll:true});
    }
  }
  function answer(lane,choice) {
    if(phase!=='running') return;
    const r=refs[lane],elapsed=now();
    const next=rules.submit(seats[lane],{index:r.painted,choice},elapsed);
    if(!next.ok)return;
    seats[lane]=next.seat;
    r.buttons.forEach((b,i)=>{
      b.setAttribute('aria-disabled','true');
      b.classList.toggle('good',i===next.correctChoice);
      b.classList.toggle('bad',i===choice&&!next.good);
    });
    setText(r.feedback,next.good?(next.seat.streak%5===0?next.seat.streak+' in a row · +'+next.points:'Correct · +'+next.points):'Wrong answer · −2s');
    r.feedback.dataset.miss=String(!next.good);tick();
  }
  $('start').addEventListener('click',start);$('rematch').addEventListener('click',start);
  document.addEventListener('keydown', (e)=>{
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || phase!=='running')return;
    const key=e.key.toLowerCase(),lane=keySets.findIndex(keys=>keys.includes(key));
    if (lane<0)return;
    e.preventDefault();answer(lane,keySets[lane].indexOf(key));
  });
})();
