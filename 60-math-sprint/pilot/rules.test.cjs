const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('./rules.js');
const make=()=>m.createSeat('CASTRO-CLASSIC-01');
const correct=s=>s.deck[s.index].choices.indexOf(s.deck[s.index].answer);
const apply=(s,choice,at,index=s.index)=>m.submit(s,{index,choice},at);
test('same seed produces the same ordered equations and answer slots regardless of each seat’s clock and misses',()=>{
  let a=make(),b=make();
  assert.deepEqual(a.deck,b.deck);
  for(let i=0;i<32;i++){
    assert.deepEqual(a.deck[a.index],b.deck[b.index]);
    a=apply(a,correct(a),i*340).seat;
    b=apply(b,i%7===0?(correct(b)+1)%4:correct(b),i*685).seat;
  }
  assert.equal(a.index,32); assert.equal(b.index,32);
  assert.notDeepEqual(a.deck,m.createSeat('CASTRO-CLASSIC-02').deck);
  assert.deepEqual(a.deck.slice(0,1),[{text:'9 − 3',answer:6,choices:[16,7,6,2],level:0}]);
});
test('streak points, miss, recovery and end-of-round scoring',()=>{
  let s=make();
  s=apply(s,correct(s),120).seat;
  s=apply(s,correct(s),420).seat;
  assert.equal(s.score,22);
  s=apply(s,(correct(s)+1)%4,740).seat;
  assert.equal(s.streak,0);assert.equal(s.deadline,58000);
  s=apply(s,correct(s),1200).seat;
  assert.equal(s.score,32);
  assert.deepEqual(m.result(s),{score:32,correct:3,answered:4,bestStreak:2,accuracy:75});
});
test('timestamps, duplicate question IDs, invalid choices and deadlines',()=>{
  const s=make();
  const first=apply(s,correct(s),1000);
  assert.equal(first.ok,true);
  for(const [index,choice,time] of [[0,0,1500],[1,4,1500],[1,1,900],[1,1,60000],[1,1,1100],[1,1,NaN]]) {
    const bad=apply(first.seat,choice,time,index);assert.equal(bad.ok,false);assert.equal(bad.seat,first.seat);
  }
  const late=apply(s,(correct(s)+1)%4,59000);
  assert.equal(late.seat.deadline,59000);assert.equal(m.remaining(late.seat,59000),0);
});
test('seeded decks contain accurate math, four distinct choices, and fixed tier transitions',()=>{
  for(let seed=0;seed<100;seed++){
    const {deck}=m.createSeat('sprint-'+seed);
    assert.equal(deck.length,400);
    for(let i=0;i<deck.length;i++){
      const q=deck[i];const [a,op,b]=q.text.split(' ');
      const x=Number(a),y=Number(b);
      const expected={'+':x+y,'−':x-y,'×':x*y,'÷':x/y}[op];
      assert.equal(q.answer,expected);
      assert.equal(new Set(q.choices).size,4);assert.ok(q.choices.includes(expected));
      assert.equal(q.level,Math.min(3,Math.floor(i/8)));
    }
  }
});
