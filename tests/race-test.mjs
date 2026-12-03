import { createRace, stepRace, results, qualifying, timing } from '../src/game/race.js'
import { SERIES } from '../src/game/series.js'
import { TRACKS } from '../src/game/tracks.js'
let pass=0, fail=0; const ok=(c,m)=>{ if(c) pass++; else { fail++; console.log('FAIL', m) } }
const mk=(n, rnd)=>Array.from({length:n},(_,i)=>{ const q=1-i/(n-1); return { id:'c'+i, teamId:'t'+Math.floor(i/2), team:'T'+Math.floor(i/2), color:'#fff', isPlayer:false, pitTime:2.5,
  driver:{ name:'Driver '+i, short:'D'+String(i).padStart(2,'0'), pace:45+q*40, racecraft:50+rnd()*30, consistency:55+rnd()*35 },
  car:{ power:40+q*45, aero:40+q*45, handling:40+q*45, reliability:85+rnd()*12 },
  strategy: rnd()<0.5 ? { start:'medium', stops:[{lap:7, tyre:'hard'}], push:'normal' } : { start:'soft', stops:[{lap:4, tyre:'medium'},{lap:10, tyre:'soft'}], push:'normal' } } })
let seed=1; const rnd=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647 }
const stats={ races:0, winsTop4:0, overtakes:0, sc:0, dnf:0, penalties:0, maxT:0, lead:0 }
for (let r=0;r<300;r++){
  const series=Object.values(SERIES)[r%5], track=TRACKS[r%TRACKS.length]
  let ent=mk(20, rnd)
  // grid from qualifying, with some shuffle
  const q=qualifying({series, track, entrants:ent, seed:r+7}); const byId=Object.fromEntries(ent.map(e=>[e.id,e])); ent=q.map(x=>byId[x.id])
  const race=createRace({series, track, entrants:ent, seed:r+99})
  let guard=0; while(!race.done && guard++<20000) stepRace(race, 2)
  ok(race.done, 'race finishes '+r)
  const res=results(race)
  ok(res.length===20 && new Set(res.map(x=>x.pos)).size===20, 'classification complete')
  ok(res.filter(x=>!x.dnf).every((x,i,a)=> i===0 || x.gap>=a[i-1].gap-1e-6), 'gaps increase')
  ok(res[0].points===25 && res.reduce((a,x)=>a+x.points,0)===101 - res.slice(0,10).filter(x=>x.dnf).length*0 , 'points')
  const winnerIdx=Number(res[0].id.slice(1)); if(winnerIdx<4) stats.winsTop4++
  stats.races++; stats.overtakes+=race.events.filter(e=>e.kind==='overtake').length; stats.sc+=race.events.filter(e=>e.kind==='sc' && e.text.startsWith('Safety car!')).length; stats.dnf+=res.filter(x=>x.dnf).length
  stats.penalties+=res.filter(x=>x.penalty).length; stats.maxT=Math.max(stats.maxT, race.t)
  if(r%5===4) stats.lead += race.t
}
console.log({ ...stats, avgOvertakes:(stats.overtakes/stats.races).toFixed(1), scPerRace:(stats.sc/stats.races).toFixed(2), dnfPerRace:(stats.dnf/stats.races).toFixed(2), wgpAvgSecs:Math.round(stats.lead/60) })
console.log(pass,'passed',fail,'failed')
