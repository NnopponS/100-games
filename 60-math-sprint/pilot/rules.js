/* Math Sprint Classic match rules — copyright Worapon Sangsasri (NnopponS), MIT. */
(function (root, factory) {
  const rules = factory();
  if (typeof module === 'object' && module.exports) module.exports = rules;
  else root.MathSprintRules = rules;
})(globalThis, function () {
  'use strict';
  const DURATION = 60000, PENALTY = 2000, TIER_SIZE = 8, SIZE = 400;
  const VERSION = 'classic-duel-v1';
  function random(seed) {
    let n = 2166136261;
    for (let i = 0; i < seed.length; i++) n = Math.imul(n ^ seed.charCodeAt(i), 16777619);
    return function () {
      let v = n = (n + 0x6d2b79f5) | 0;
      v = Math.imul(v ^ (v >>> 15), v | 1);
      v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeDeck(seed) {
    if (typeof seed !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(seed)) throw new TypeError('Expected a 1–64 character match seed');
    const rng = random(VERSION + ':' + seed);
    const int = (n) => Math.floor(rng() * n);
    const range = (min, max) => min + int(max - min + 1);
    const pick = (values) => values[int(values.length)];
    const offsets = [1,-1,2,-2,3,-3,10,-10,5,-5,11,-11,4,-4,20,-20];
    return Object.freeze(Array.from({length: SIZE}, (_, index) => {
      const level = Math.min(3, Math.floor(index / TIER_SIZE));
      const op = pick(['++−','+−××','××÷+−','×÷+−'][level].split(''));
      let a, b, answer;
      if (op === '×') {
        a = level === 1 ? range(2,7) : level === 2 ? range(3,12) : pick([range(11,19),range(12,25)]);
        b = level === 1 ? range(2,7) : level === 2 ? range(3,12) : range(3,9);
        answer = a * b;
      } else if (op === '÷') {
        b = level === 2 ? range(2,9) : range(3,12);
        answer = level === 2 ? range(2,12) : range(6,20);
        a = b * answer;
      } else {
        const bands = [[2,12,2,12],[5,25,3,20],[15,60,12,50],[40,99,25,99]][level];
        a = range(bands[0], bands[1]); b = range(bands[2], bands[3]);
        if (op === '−' && b > a) [a,b] = [b,a];
        answer = op === '+' ? a+b : a-b;
      }
      const choices = [answer];
      for (let i=0;i<32 && choices.length<4;i++) {
        const c = choices.length === 3 && rng() < .3 ? answer * 2 + pick([1,-1,0]) : answer + pick(offsets);
        if (c >= 0 && !choices.includes(c)) choices.push(c);
      }
      for (let c=answer+21; choices.length<4; c++) if (c >= 0 && !choices.includes(c)) choices.push(c);
      for (let i=choices.length-1;i>0;i--) {
        const j=int(i+1); [choices[i],choices[j]]=[choices[j],choices[i]];
      }
      return Object.freeze({text: a+' '+op+' '+b, answer, choices:Object.freeze(choices), level});
    }));
  }
  function createSeat(seed) {
    return Object.freeze({deck:makeDeck(seed), index:0, deadline:DURATION, readyAt:0, score:0, streak:0, bestStreak:0, correct:0});
  }
  function remaining(seat, elapsed) {
    return Math.max(0, seat.deadline - elapsed);
  }
  function submit(seat, input, elapsed) {
    const q=seat.deck[seat.index];
    if (!Number.isFinite(elapsed) || elapsed < seat.readyAt || !remaining(seat,elapsed) || !q ||
        !input || input.index !== seat.index || !Number.isInteger(input.choice) || input.choice<0 || input.choice>3)
      return {ok:false,seat};
    const good=q.choices[input.choice]===q.answer;
    const streak=good?seat.streak+1:0;
    const points=good?10+5*q.level+2*Math.min(seat.streak,10):0;
    return {ok:true,good,points,nextAt:elapsed+(good?160:420),correctChoice:q.choices.indexOf(q.answer),
      seat:Object.freeze({deck:seat.deck,index:seat.index+1,deadline:good?seat.deadline:Math.max(elapsed,seat.deadline-PENALTY),
        readyAt:elapsed+(good?160:420),score:seat.score+points,streak,bestStreak:Math.max(seat.bestStreak,streak),
        correct:seat.correct+Number(good)})};
  }
  function result(seat) {
    return {score:seat.score,correct:seat.correct,answered:seat.index,bestStreak:seat.bestStreak,
      accuracy:seat.index ? Math.round(100 * seat.correct / seat.index) : 0};
  }
  return Object.freeze({VERSION,DURATION,PENALTY,TIER_SIZE,makeDeck,createSeat,remaining,submit,result});
});
