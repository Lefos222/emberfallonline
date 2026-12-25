import { t } from "./i18n";
import { warDropKind, dungeonDrops } from "./war-drops";
import { Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EXPEDITIONS, expeditionFoe } from './building-content';
import { useGame, update } from './store';
import { Panel, fmt } from './ui';
import { Sprite } from './Sprite';
import { MatIcon } from './MatIcon';
import { MATS, addMats } from './crafting';
import { stageRewards, type Item } from './data';
import { recordRosterEncounter } from './bestiary';
import { scrollXp } from './scrolls';
import type { StartBattle } from './panels';

export function Expeditions({onClose,start}:{onClose:()=>void;start:StartBattle}) {
  const {hero}=useGame(); if(!hero) return null;
  const fight=(index:number)=>{
    const expedition=EXPEDITIONS[index]; if(!expedition || hero.level+hero.paragon<expedition.level)return;
    const foe=expeditionFoe(hero,index); const rw=stageRewards(foe.level,foe.boss?1.5:1);
    start({title:`Dungeon Expedition · ${expedition.name}`,right:foe,dungeon:true,onResult:async(won,xpMultiplier=1)=>{
      if(!won)return {lines:['The expedition failed. No treasure recovered.']};
      const {grant,rollLoot,addLoot}=await import('./logic');
      let loot:Item|null=null; const lines:string[]=[];
      update(h=>{
        const xp=scrollXp(rw.xp,xpMultiplier);const {levels}=grant(h,xp,rw.gold);
        h.wins++; recordRosterEncounter(h,foe.rosterId,true);
        const drops=dungeonDrops();
        if(drops&&warDropKind()==="materials") { addMats(h,{[expedition.material]:expedition.quantity}); lines.push(`+${expedition.quantity} ${MATS[expedition.material].name}`); }
        else if(drops) { loot=rollLoot(h,foe.level,1,foe.boss?1:0);if(loot)addLoot(h,loot); }
        lines.push(`+${fmt(xp)} XP`,`+${fmt(rw.gold)} gold`);
        if(levels)lines.push(`Level up ×${levels}`);
      });return {lines,loot};
    }});
  };
  return <Panel title={t("Dungeon Gate · Expeditions")} subtitle={t("70% materials · 30% equipment")} art="goblet" scene="gates" onClose={onClose} wide><div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{EXPEDITIONS.map((e,i)=>{
    const foe=expeditionFoe(hero,i);const unlocked=hero.level+hero.paragon>=e.level;
    return <article key={e.id} className="slot flex flex-col gap-2 p-4"><Sprite rect={foe.sprite} className="mx-auto h-28 w-28"/><h3 className="font-display text-xl text-gold">{e.name}</h3><p className="text-sm text-muted-foreground">{e.desc}</p><p className="text-sm">{foe.name}  {t("· Lv")} {foe.level}</p><p className="text-xs text-muted-foreground">{t("HP")} {fmt(foe.hp)}  {t("· ATK")} {fmt(foe.atk)}  {t("· DEF")} {fmt(foe.def)}</p><p className="text-sm"><MatIcon mat={e.material}/> +{e.quantity} {MATS[e.material].name}</p><Button className="mt-auto" disabled={!unlocked} onClick={()=>fight(i)}><Swords/>{unlocked?t("Enter expedition"):`Level ${e.level} required`}</Button></article>;
  })}</div></Panel>;
}