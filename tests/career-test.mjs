import * as C from '../src/game/career.js'
import { createRace, stepRace, results, qualifying } from '../src/game/race.js'
import { SERIES } from '../src/game/series.js'
let pass=0, fail=0; const ok=(c,m)=>{ if(c) pass++; else { fail++; console.log('FAIL', m) } }
function playRace(c){
  const track=C.nextTrack(c), series=SERIES[c.series]
  const pre=C.strategyPresets(series.laps)
  let ent=C.entrants(c, [pre[0], pre[1]])
  const q=qualifying({series, track, entrants:ent, seed:Math.floor(Math.random()*1e9)}); const by=Object.fromEntries(ent.map(e=>[e.id,e])); ent=q.map(x=>by[x.id])
  const race=createRace({series, track, entrants:ent, seed:Math.floor(Math.random()*1e9)})
  while(!race.done) stepRace(race, 60)
  return results(race)
}
for (const length of ['short','medium','long']){
  const summary={ length, careers:0, reachedTop:0, seasonsToTop:[], champions:0, broke:0, minBudget:Infinity }
  for(let k=0;k<8;k++){
    let c=C.newCareer({ teamName:'Test Racing', color:'#ff0000', color2:'#fff', length, slot:1 })
    let seasons=0, reached=null
    while(seasons<14 && c.phase!=='gameover'){
      if(c.phase==='preseason'){ c=C.pickSponsors(c, c.offers.title[0].id, c.offers.minor[0].id)
        // sign the best free agent we can afford, replacing our weaker driver
        const weak=c.team.drivers.map(id=>c.drivers[id]).sort((a,b)=>a.pace-b.pace)[0]
        const best=c.market.map(id=>c.drivers[id]).filter(d=>d.pace>weak.pace+3 && C.askingSalary(d,c.series)<c.team.budget*0.35).sort((a,b)=>b.pace-a.pace)[0]
        if(best) c=C.signDriver(c, best.id, weak.id, 2) }
      // spend: upgrades if we keep a reserve, staff now and then
      const u=C.unit(c.series)
      for(const part of ['aero','power','handling']) if(c.team.budget - C.upgradeCost(c, part) > 12*u) c=C.buyUpgrade(c, part)
      if(c.team.budget > 40*u){ const role=['designer','mechanic','engineer'].find(r=>c.team.staff[r]<5); if(role) c=C.upgradeStaff(c, role) }
      const res=playRace(c); ok(res.length===20 && new Set(res.map(r=>r.id)).size===20, '20 cars: got '+res.length+' ('+c.series+', '+C.nextTrack(c)?.id+', teams '+[c.team,...c.teams].map(t=>t.drivers.length).join('')+')')
      c=C.applyResults(c,res)
      summary.minBudget=Math.min(summary.minBudget, c.team.budget/u)
      if(c.phase==='seasonEnd'){ seasons++; if(k<2) process.stdout.write(`${length}#${k} s${seasons} ${c.series} P${c.seasonEnd.pos} budget ${Math.round(c.team.budget/C.unit(c.series))}u\n`); if(c.series==='wgp' && reached===null) reached=seasons; if(c.seasonEnd.champion) summary.champions++; c=C.nextSeason(c, c.seasonEnd.canPromote); JSON.stringify(c) }
    }
    if(c.phase==='gameover') summary.broke++
    if(reached!==null){ summary.reachedTop++; summary.seasonsToTop.push(reached) }
    summary.careers++
  }
  const avg=a=>a.length? (a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):'-'
  console.log({ ...summary, seasonsToTop: avg(summary.seasonsToTop), minBudgetUnits: Math.round(summary.minBudget) })
}
console.log(pass,'passed',fail,'failed')
