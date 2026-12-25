import artCatacomb from "@/assets/spire-catacomb.jpg";
import artObservatory from "@/assets/spire-observatory.jpg";
import { InviteFriends } from "./PartyInvite";
import { takeAccepted, useInvites } from "./party-invites";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { tr } from "./i18n";
import { fmt, GameTabs, Panel } from "./ui";
import { Meter } from "./GateUI";
import { Button } from "@/components/ui/button";
import { CharacterModel } from "./CharacterModel";
import { SkillIcon } from "./SkillIcon";
import { arenaFor } from "./Battle";
import { MATS, type Mat } from "./crafting";
import { update, useGame } from "./store";
import { openParty, type PartyLink, type PartyMsg } from "./spire-sync";
import {
  SPIRE_DUNGEONS,
  SPIRE_PARTY_MAX,
  SPIRE_RUNS_PER_DAY,
  TICK_MS,
  beginSpire,
  cleanPartyCode,
  dungeonOf,
  dungeonUnlocked,
  endSpire,
  kitOf,
  loadSpire,
  memberOf,
  newBattle,
  openSpireChest,
  partyCode,
  reportClear,
  skillReady,
  tick,
  useVulcanCard,
  type SpireBattle,
  type SpireMember,
  type SpireReward,
  type SpireState,
} from "./spire-party";
import { vulcanCards } from "./vulcan";
import vulcanArt from "@/assets/vulcan-card.jpg";
import arenaCrypt from "@/assets/arena-crypt.jpg";
import arenaLair from "@/assets/arena-lair.jpg";
import arenaRift from "@/assets/arena-rift.jpg";
import arenaField from "@/assets/arena-field.jpg";
import spireChest from "@/assets/spire-chest.webp";
import gateDungeon from "@/assets/gate-dungeon.webp";

/** The painted doorway of each dungeon of the gate. */
const DUNGEON_ART: Record<string, string> = {
  cinder: arenaCrypt,
  ember: arenaLair,
  frost: arenaField,
  obsidian: arenaRift,
  catacomb: artCatacomb,
  observatory: artObservatory,
  spire: spireChest,
};

/** The dungeon the player picked last time; a fresh player starts at the shallowest one. */
const PICK_KEY = "emberfall.spire.dungeon";
const readPick = (): string => {
  if (typeof localStorage === "undefined") return SPIRE_DUNGEONS[0].id;
  try {
    return dungeonOf(localStorage.getItem(PICK_KEY)).id;
  } catch {
    return SPIRE_DUNGEONS[0].id;
  }
};
const savePick = (id: string) => {
  try {
    localStorage.setItem(PICK_KEY, id);
  } catch {
    /* Private mode: the pick simply lasts for this visit. */
  }
};

const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/**
 * The Party Spire: three server-run climbs a day, 1-4 heroes in one continuous fight, a Spire
 * Chest for every floor the party clears. The leader's client runs the fight and broadcasts every
 * tick; the others only send their casts back. Runs, floors, chests and their rewards are minted
 * by the `spire_*` RPCs, so nothing here can be forged from the browser.
 */
export function SpireGate({ onClose, onBattleVisible, header }: { onClose: () => void; onBattleVisible?: (visible: boolean) => void; header?: import("react").ReactNode }) {
  const { hero, heroId, gender } = useGame();
  const [st, setSt] = useState<SpireState | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(() => partyCode());
  const [joinCode, setJoinCode] = useState("");
  const [leader, setLeader] = useState(true);
  const [dungeon, setDungeon] = useState<string>(readPick);
  const [copied, setCopied] = useState(false);
  const [mates, setMates] = useState<SpireMember[]>([]);
  const [members, setMembers] = useState<SpireMember[]>([]);
  const [battle, setBattle] = useState<SpireBattle | null>(null);
  useEffect(() => {
    onBattleVisible?.(battle !== null);
    return () => onBattleVisible?.(false);
  }, [battle !== null, onBattleVisible]);
  const [earned, setEarned] = useState(0);
  const [live, setLive] = useState(false);
  /** Climb first, then the party's seats, then what the chests hold. */
  const [tab, setTab] = useState<"climb" | "party" | "rewards">("climb");

  const self = useMemo(() => (hero && heroId ? memberOf(hero, gender, heroId) : null), [hero, heroId, gender]);
  const selfRef = useRef<SpireMember | null>(null);
  selfRef.current = self;
  const link = useRef<PartyLink>({ live: false, send: () => {}, close: () => {} });
  const leaderRef = useRef(true);
  const matesRef = useRef<SpireMember[]>([]);
  const membersRef = useRef<SpireMember[]>([]);
  const battleRef = useRef<SpireBattle | null>(null);
  const casts = useRef<{ hero: string; skill: string }[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const starting = useRef(false);

  const refresh = useCallback(async () => {
    try {
      setSt(await loadSpire());
      setError("");
    } catch (e) {
      setError(message(e, tr("The Spire could not be reached.")));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const stopFight = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    battleRef.current = null;
    casts.current = [];
    setBattle(null);
  }, []);

  /** The run is over for this hero: the server closes it and the ledger is read back. */
  const finishRun = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    // The fight is over for this hero: the next join must be free to start a fresh climb.
    battleRef.current = null;
    casts.current = [];
    void endSpire()
      .catch(() => {})
      .then(() => refresh());
  }, [refresh]);

  /** Every cleared floor is one Spire Chest: the server mints it, the panel counts it at once. */
  const creditChest = useCallback((floor: number, which: string) => {
    setEarned((n) => n + 1);
    setNote(tr("Spire Chest won — floor {floor}.", { floor }));
    // The dungeon's own best floor is the hero's record, so a party sees who has climbed how far.
    update((h) => {
      const best = h.spireFloors ?? {};
      h.spireFloors = { ...best, [which]: Math.max(best[which] ?? 0, floor) };
    });
    void reportClear(floor, which, (mats) => {
      const text = Object.entries(mats).map(([k, n]) => `+${n} ${MATS[k as Mat]?.name ?? k}`).join(", ");
      setNote(tr("Dungeon drop — floor {floor}: {text}", { floor, text }));
    }).then((paid) => {
      if (!paid) return;
      setSt((s) => (s ? { ...s, chests: s.chests + 1, best: Math.max(s.best, floor) } : s));
    });
  }, []);

  const onMessage = useCallback(
    (m: PartyMsg) => {
      switch (m.kind) {
        case "hello": {
          // Only the leader keeps the roster, and it never grows past four heroes.
          if (!leaderRef.current) return;
          const partyNow = () =>
            (selfRef.current ? [selfRef.current, ...matesRef.current] : matesRef.current).slice(0, SPIRE_PARTY_MAX);
          // A hero who already joined may have lost the start or a tick: hand them the live fight
          // again (or the roster while it waits), so a dropped broadcast heals by itself.
          if (matesRef.current.some((x) => x.id === m.member.id)) {
            const live = battleRef.current;
            if (live) link.current.send({ kind: "tick", battle: live, cleared: null });
            else link.current.send({ kind: "roster", members: partyNow() });
            return;
          }
          // A fight cannot take a new hero halfway through: their own run would be out of order.
          if (battleRef.current) {
            link.current.send({ kind: "busy", hero: m.member.id });
            return;
          }
          if (matesRef.current.length >= SPIRE_PARTY_MAX - 1) return;
          const next = [...matesRef.current, m.member];
          matesRef.current = next;
          setMates(next);
          const roster = partyNow();
          membersRef.current = roster;
          setMembers(roster);
          link.current.send({ kind: "roster", members: roster });
          break;
        }
        case "roster": {
          const others = m.members.filter((x) => x.id !== selfRef.current?.id);
          matesRef.current = others;
          setMates(others);
          membersRef.current = m.members;
          setMembers(m.members);
          break;
        }
        case "begin": {
          membersRef.current = m.members;
          setMembers(m.members);
          setEarned(0);
          // The whole party climbs the dungeon the leader picked.
          setDungeon(dungeonOf(m.dungeon).id);
          if (leaderRef.current) return;
          // Every hero spends their own run, so every hero opens one on the server.
          battleRef.current = null;
          setBattle(null);
          void beginSpire().catch((e) => setError(message(e, tr("The climb could not start."))));
          break;
        }
        case "tick": {
          battleRef.current = m.battle;
          setBattle(m.battle);
          // Each hero is paid their own chest by their own server run.
          if (m.cleared) creditChest(m.cleared, dungeonOf(m.battle.dungeon).id);
          if (m.battle.over) finishRun();
          break;
        }
        case "busy": {
          if (leaderRef.current) return;
          setNote(tr("The party's climb is already underway — wait for the next one."));
          break;
        }
        case "cast": {
          if (leaderRef.current) casts.current.push({ hero: m.hero, skill: m.skill });
          break;
        }
        case "bye": {
          // Only the leader's departure disbands the party: another hero leaving must never
          // tear down everyone else's fight.
          if (m.leader) {
            stopFight();
            setNote(tr("The party disbanded."));
            finishRun();
            return;
          }
          const next = matesRef.current.filter((x) => x.id !== m.hero);
          matesRef.current = next;
          setMates(next);
          const rest = membersRef.current.filter((x) => x.id !== m.hero);
          membersRef.current = leaderRef.current ? (selfRef.current ? [selfRef.current, ...next] : next) : rest;
          setMembers(membersRef.current);
          if (leaderRef.current) link.current.send({ kind: "roster", members: membersRef.current });
          break;
        }
      }
    },
    [creditChest, finishRun, stopFight],
  );

  // One broadcast channel per party code. Without Realtime the climb still runs, as a party of one.
  useEffect(() => {
    const opened = openParty(code, onMessage, () => {
      // The greeting is only sent once the socket is subscribed; earlier messages are dropped.
      if (!leaderRef.current && selfRef.current) link.current.send({ kind: "hello", member: selfRef.current });
    });
    link.current = opened;
    setLive(opened.live);
    return () => opened.close();
  }, [code, onMessage]);

  // A joiner greets again until the shared fight arrives, so a lost greeting — or a lost start —
  // cannot leave their screen behind the rest of the party.
  useEffect(() => {
    if (leader) return;
    const id = setInterval(() => {
      const member = selfRef.current;
      if (!member || battleRef.current) return;
      link.current.send({ kind: "hello", member });
    }, 3000);
    return () => clearInterval(id);
  }, [leader]);

  // The leader repeats the roster while nobody is fighting, the same self-healing way.
  useEffect(() => {
    if (!leader) return;
    const id = setInterval(() => {
      const member = selfRef.current;
      if (!member || battleRef.current) return;
      link.current.send({ kind: "roster", members: [member, ...matesRef.current].slice(0, SPIRE_PARTY_MAX) });
    }, 5000);
    return () => clearInterval(id);
  }, [leader]);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const roster = self ? [self, ...mates.filter((m) => m.id !== self.id)].slice(0, SPIRE_PARTY_MAX) : mates;

  const startRun = async () => {
    // A double tap must never open two runs (or two fight loops).
    if (!self || starting.current) return;
    const picked = dungeonOf(dungeon);
    starting.current = true;
    setBusy(true);
    setError("");
    try {
      const began = await beginSpire();
      // An abandoned run is resumed rather than recharged: the climb picks up on the next floor.
      const from = began.resumed ? began.floor + 1 : 1;
      if (from > picked.floors) {
        setError(tr("The Spire is already conquered."));
        return;
      }
      const party = [self, ...matesRef.current.filter((m) => m.id !== self.id)].slice(0, SPIRE_PARTY_MAX);
      membersRef.current = party;
      setMembers(party);
      setEarned(0);
      const first = newBattle(party, from, picked.id);
      battleRef.current = first;
      setBattle(first);
      link.current.send({ kind: "begin", members: party, floor: from, dungeon: picked.id });
      setSt((s) => (s ? { ...s, active: true, runs_left: began.resumed ? s.runs_left : Math.max(0, s.runs_left - 1) } : s));
      timer.current = setInterval(() => {
        const prev = battleRef.current;
        if (!prev || prev.over) return;
        const pending = casts.current;
        casts.current = [];
        const result = tick(prev, membersRef.current, pending);
        battleRef.current = result.battle;
        setBattle(result.battle);
        link.current.send({ kind: "tick", battle: result.battle, cleared: result.cleared });
        if (result.cleared) creditChest(result.cleared, picked.id);
        if (result.battle.over) finishRun();
      }, TICK_MS);
    } catch (e) {
      setError(message(e, tr("The climb could not start.")));
    } finally {
      starting.current = false;
      setBusy(false);
    }
  };

  const cast = (skill: string) => {
    const me = battle?.heroes.find((h) => h.id === heroId);
    if (!me || !skillReady(me, skill)) return;
    if (leaderRef.current) casts.current.push({ hero: me.id, skill });
    else link.current.send({ kind: "cast", hero: me.id, skill });
  };

  const leaveFight = () => {
    const wasFighting = !!battleRef.current;
    stopFight();
    link.current.send({ kind: "bye", hero: heroId ?? "", leader: leaderRef.current });
    if (wasFighting) finishRun();
    else void refresh();
  };

  /** Moves this hero into another party's channel: typed by hand or from an accepted invite. */
  const joinParty = (raw: string) => {
    const next = cleanPartyCode(raw);
    if (next.length !== 5) {
      setError(tr("A party code is five letters."));
      return;
    }
    if (battleRef.current) {
      setError(tr("Finish your climb before joining another party."));
      return;
    }
    setError("");
    matesRef.current = [];
    setMates([]);
    setMembers([]);
    setJoinCode("");
    leaderRef.current = false;
    setLeader(false);
    setCode(next);
    setNote(tr("Joining party {code}…", { code: next }));
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    joinParty(joinCode);
  };

  // An invite accepted from the popup lands here: join it exactly as if the code had been typed.
  const { accepted } = useInvites();
  useEffect(() => {
    if (!accepted.spire || !self) return;
    const invited = takeAccepted("spire");
    if (invited) joinParty(invited);
  }, [accepted.spire, self]);

  const openChest = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const reward = await openSpireChest();
      setNote(`${tr("The chest held")}: ${rewardLine(reward)}`);
      setSt((s) => (s ? { ...s, chests: Math.max(0, s.chests - 1) } : s));
    } catch (e) {
      setError(message(e, tr("The chest would not open.")));
    } finally {
      setBusy(false);
    }
  };

  // A Vulcan Card is burned for one more run today; the server takes the card and mints the run.
  const burnCard = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const left = await useVulcanCard();
      setSt((s) => (s ? { ...s, runs_left: left } : s));
      setNote(tr("The Vulcan Card burns away — one more climb today."));
    } catch (e) {
      setError(message(e, tr("The card could not be used.")));
    } finally {
      setBusy(false);
    }
  };

  const copyCode = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  const close = () => {
    const wasFighting = !!battleRef.current;
    stopFight();
    if (wasFighting) {
      link.current.send({ kind: "bye", hero: heroId ?? "", leader: leaderRef.current });
      finishRun();
    }
    onClose();
  };

  // Only a real run starts a climb: an abandoned run cannot be resumed by the server, so a stale
  // `active` flag must never arm a button that the server would refuse.
  const picked = dungeonOf(dungeon);
  const heroLevel = (hero?.level ?? 1) + (hero?.paragon ?? 0);
  const gateOpen = dungeonUnlocked(picked, heroLevel);
  const ready = !!st && st.runs_left > 0 && gateOpen;
  const cards = vulcanCards(hero ?? {});
  const bests = hero?.spireFloors ?? {};
  const me = battle?.heroes.find((h) => h.id === heroId);
  /** The hero's own abilities — the same kit the rest of the game fights with. */
  const myKit = self ? kitOf(self) : [];

  return (
    <>
      <Panel title="Spire Gate" subtitle="Party dungeons, warden hunts and rift paths" art="swords" scene="gates" onClose={close} wide>
        {!battle && header}

        {/* Three tight counters instead of three tall cards: the whole climb at a glance. */}
        <div className="grid grid-cols-3 gap-2">
          <div className="slot px-2 py-2 text-center sm:px-3">
            <span className="block text-[10px] uppercase leading-tight tracking-wide text-muted-foreground sm:text-[11px]">{tr("Runs left today")}</span>
            <div className="font-display text-lg leading-tight sm:text-xl">
              <b>{st ? st.runs_left : "…"}</b>
              <span className="text-xs text-muted-foreground"> / {Math.max(SPIRE_RUNS_PER_DAY, st?.runs_left ?? 0)}</span>
            </div>
            <span className="mt-1 block h-1.5 w-full overflow-hidden rounded bg-background/70">
              <span
                className="block h-full bg-gold"
                style={{ width: `${st ? Math.round((st.runs_left / Math.max(SPIRE_RUNS_PER_DAY, st.runs_left)) * 100) : 0}%` }}
              />
            </span>
          </div>
          <div className="slot px-2 py-2 text-center sm:px-3">
            <span className="block text-[10px] uppercase leading-tight tracking-wide text-muted-foreground sm:text-[11px]">{tr("Best floor")}</span>
            <div className="font-display text-lg leading-tight sm:text-xl">
              <b>{st ? st.best : (bests[picked.id] ?? 0)}</b>
              <span className="text-xs text-muted-foreground"> / {picked.floors}</span>
            </div>
            <span className="mt-1 block truncate text-[10px] text-muted-foreground sm:text-[11px]">{tr(picked.name)}</span>
          </div>
          <div className="slot flex flex-col items-center justify-center px-2 py-2 sm:px-3">
            <span className="block text-[10px] uppercase leading-tight tracking-wide text-muted-foreground sm:text-[11px]">{tr("Spire Chests")}</span>
            <b className="font-display text-lg leading-tight text-gold sm:text-xl">{st ? st.chests : "…"}</b>
            <Button
              variant="ghost"
              className="btn-gold mt-0.5 w-full px-1.5 py-1 text-[10px] sm:text-[11px]"
              onClick={() => void openChest()}
              disabled={busy || !st || st.chests < 1}
            >
              {tr("Open a chest")}
            </Button>
          </div>
        </div>

        {note && (
          <p role="status" className="slot mt-2 p-2 text-xs text-gold">
            {note}
          </p>
        )}
        {error && (
          <p role="alert" className="slot mt-2 border-blood p-2 text-xs text-blood">
            {error}
          </p>
        )}

        <div className="mt-3">
          <GameTabs label={tr("Spire Gate sections")} value={tab} onChange={setTab} tabs={[
            { id: "climb", name: tr("Climb") },
            { id: "party", name: tr("Party") },
            { id: "rewards", name: tr("Rewards") },
          ]} />
        </div>

        {tab === "climb" && (
          <div className="space-y-3">
            {/* The chosen climb and the way in, so Start is never buried under six cards. */}
            <div className="slot flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
              <span className="relative hidden h-14 w-14 shrink-0 overflow-hidden rounded-md sm:block">
                <img src={DUNGEON_ART[picked.id] ?? gateDungeon} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-lg text-gold">{tr(picked.name)}</span>
                  <span className="text-[11px] text-muted-foreground">{picked.floors} {tr("floors")}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{tr(picked.blurb)}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {tr("Best")} <b className="text-gold">{bests[picked.id] ?? 0}</b>/{picked.floors} · {tr("Drops")}: <b className="text-gold">{MATS[picked.mat].name}</b>
                </p>
              </div>
              {leader ? (
                <Button
                  className="btn-gold w-full shrink-0 px-5 py-3 text-lg sm:w-auto"
                  onClick={() => void startRun()}
                  disabled={busy || !ready}
                >
                  {!gateOpen
                    ? tr("Unlocks at level {n}", { n: picked.level })
                    : ready
                      ? tr("Start the climb")
                      : tr("No runs left today")}
                </Button>
              ) : (
                <p className="text-center text-xs text-muted-foreground sm:text-right">{tr("Waiting for the party leader…")}</p>
              )}
            </div>
            <p className="text-center text-[11px] text-muted-foreground">{tr("The climb goes on until the summit or the whole party falls.")}</p>

            {/* The Vulcan Card the hero carries: one more climb today. */}
            {cards > 0 && (
              <div role="group" aria-label={tr("Vulcan Card")} className="slot flex flex-wrap items-center gap-3 border-gold p-2.5">
                <img src={vulcanArt} alt="" aria-hidden="true" className="h-12 w-9 shrink-0 rounded object-cover" />
                <div className="min-w-0 flex-1">
                  <b className="block font-display text-sm text-gold">{tr("Vulcan Card")} ×{cards}</b>
                  <span className="text-[11px] text-muted-foreground">{tr("Select a Vulcan Card for one more climb today.")}</span>
                </div>
                <Button
                  variant="ghost"
                  className="btn-gold w-full px-3 py-1.5 text-xs sm:w-auto"
                  disabled={busy || !!battle}
                  title={tr("Burn one Vulcan Card for one more run today")}
                  onClick={() => void burnCard()}
                >
                  {tr("Use a Vulcan Card · +1 run")}
                </Button>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="font-display text-sm text-gold">{tr("Choose a dungeon")}</span>
                <span className="text-[11px] text-muted-foreground">{heroLevel} {tr("Lv")}</span>
              </div>
              <div role="radiogroup" aria-label={tr("Dungeons of the Spire Gate")} className="grid grid-cols-2 gap-2 lg:grid-cols-3">
                {SPIRE_DUNGEONS.map((d) => {
                  const open = dungeonUnlocked(d, heroLevel);
                  const best = bests[d.id] ?? 0;
                  const on = d.id === picked.id;
                  const pct = d.floors ? Math.min(100, Math.round((best / d.floors) * 100)) : 0;
                  return (
                    <button
                      key={d.id}
                      role="radio"
                      aria-checked={on}
                      disabled={!open || !!battle}
                      onClick={() => {
                        setDungeon(d.id);
                        savePick(d.id);
                        setNote("");
                      }}
                      className={`slot overflow-hidden p-0 text-left disabled:opacity-60 ${on ? "ring-2 ring-gold" : ""}`}
                    >
                      <span className="relative block h-16 sm:h-20">
                        <img src={DUNGEON_ART[d.id] ?? gateDungeon} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
                        <span className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                        <span className="absolute left-2 top-1.5 max-w-[calc(100%-1rem)] truncate font-display text-sm text-gold">{tr(d.name)}</span>
                        <span className="absolute right-1.5 top-1.5 rounded bg-background/80 px-1 py-0.5 text-[10px] font-bold">
                          {open ? `${d.floors} ${tr("floors")}` : `Lv ${d.level}`}
                        </span>
                        {on && (
                          <span className="absolute bottom-1 left-2 rounded bg-gold/90 px-1.5 py-0.5 text-[10px] font-bold text-background">
                            {tr("Selected")}
                          </span>
                        )}
                        {best >= d.floors && (
                          <span className="absolute bottom-1 right-2 text-[10px] font-bold text-gold">{tr("Conquered")}</span>
                        )}
                      </span>
                      <span className="block px-2 py-1.5">
                        <span className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{open ? <>{tr("Best")} <b className="text-gold">{best}</b>/{d.floors}</> : tr("Unlocks at level {n}", { n: d.level })}</span>
                          <span>{open ? `${pct}%` : ""}</span>
                        </span>
                        <span className="mt-1 block h-1.5 w-full overflow-hidden rounded bg-background/70">
                          <span className="block h-full bg-gold" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="mt-1 hidden truncate text-[10px] text-muted-foreground sm:block">
                          {tr("Drops")}: <b className="text-gold">{MATS[d.mat].name}</b>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === "party" && (
          <div className="grid gap-3 md:grid-cols-2">
            <section className="slot p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-gold">{tr("Party code")}</span>
                <b className="font-display text-2xl tracking-[0.3em]">{code}</b>
                <Button variant="ghost" className="btn-ghost px-2 py-1 text-xs" onClick={copyCode}>
                  {copied ? tr("Copied") : tr("Copy code")}
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {leader
                  ? tr("Friends join with this code. One fight is shared by up to four heroes.")
                  : tr("You joined this party. The party's leader starts the climb.")}
                {live ? "" : ` · ${tr("Playing alone — the party channel is closed.")}`}
              </p>

              {leader && heroId && hero && <InviteFriends heroId={heroId} kind="spire" code={code} from={{ name: hero.name, level: hero.level }} full={roster.length >= SPIRE_PARTY_MAX} />}

              {leader && (
                <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={join}>
                  <input
                    aria-label={tr("Party code to join")}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                    placeholder={tr("Party code")}
                    className="h-10 w-28 rounded border border-border bg-background px-2 text-sm tracking-[0.2em]"
                  />
                  <Button type="submit" variant="ghost" className="btn-ghost px-3 py-2 text-xs">
                    {tr("Join party")}
                  </Button>
                </form>
              )}
              <p className="mt-3 text-[11px] text-muted-foreground">{tr("1. Pick a dungeon · 2. Share the code or invite friends · 3. Start the climb")}</p>
            </section>

            <section className="slot p-3">
              <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">
                {tr("Party")} · {roster.length}/{SPIRE_PARTY_MAX}
              </span>
              <ul aria-label={tr("Party")} className="mt-1.5 grid gap-1.5">
                {roster.map((m) => (
                  <li key={m.id} className="slot flex items-center gap-2 p-2 text-xs">
                    <CharacterModel cls={m.cls} gender={m.gender} synth={m.synth} look={m.look} className="h-10 w-10" />
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    <span className="text-muted-foreground">{tr("Lv")} {m.level}</span>
                    {m.id === self?.id && <span className="text-gold">{tr("You")}</span>}
                  </li>
                ))}
                {Array.from({ length: Math.max(0, SPIRE_PARTY_MAX - roster.length) }, (_, i) => (
                  <li key={`seat-${i}`} className="slot flex items-center justify-center p-2 text-xs text-muted-foreground">
                    {tr("Empty seat")}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {tab === "rewards" && (
          <div className="space-y-3">
            <div className="slot flex flex-wrap items-center gap-3 p-3">
              <img src={spireChest} alt="" aria-hidden="true" className="h-16 w-16 shrink-0 object-contain" />
              <div className="min-w-0 flex-1">
                <b className="block font-display text-lg text-gold">{st ? st.chests : "…"} {tr("Spire Chests")}</b>
                <p className="text-xs text-muted-foreground">{tr("Every floor your party clears earns a Spire Chest. Opening one pays gold and materials scaled by your best floor.")}</p>
              </div>
              <Button
                variant="ghost"
                className="btn-gold w-full px-4 py-2 text-sm sm:w-auto"
                onClick={() => void openChest()}
                disabled={busy || !st || st.chests < 1}
              >
                {tr("Open a chest")}
              </Button>
            </div>

            <div className="slot p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-display text-sm text-gold">{tr("Best floors")}</span>
                <span className="text-[11px] text-muted-foreground">{tr("Drops")}</span>
              </div>
              <ul className="space-y-2">
                {SPIRE_DUNGEONS.map((d) => {
                  const best = bests[d.id] ?? 0;
                  const pct = d.floors ? Math.min(100, Math.round((best / d.floors) * 100)) : 0;
                  return (
                    <li key={d.id} className="flex items-center gap-2 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <b className="truncate font-display">{tr(d.name)}</b>
                          <span className="shrink-0 text-muted-foreground">{best}/{d.floors}</span>
                        </span>
                        <span className="mt-1 block h-1.5 w-full overflow-hidden rounded bg-background/70">
                          <span className="block h-full bg-gold" style={{ width: `${pct}%` }} />
                        </span>
                      </span>
                      <span className="w-20 shrink-0 truncate text-right text-[10px] text-gold">{MATS[d.mat].name}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </Panel>

      {battle && (
        <div className="battle-screen fixed inset-0 z-40 flex flex-col overflow-hidden bg-background anim-pop">
          <img
            src={arenaFor("spire", battle.floor % 10 === 0)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 vignette" />

          <div className="safe-top relative z-10 flex items-center justify-between gap-2 p-3">
            <div className="font-display panel-title text-lg md:text-2xl">
              <span className="block text-xs font-normal uppercase tracking-wide text-muted-foreground">
                {tr(dungeonOf(battle.dungeon).name)}
              </span>
              {tr("Floor")} {battle.floor}{" "}
              <span className="text-sm text-muted-foreground">/ {battle.floors ?? dungeonOf(battle.dungeon).floors}</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="slot px-2 py-1">
                {tr("Chests won")} <b className="text-gold">{earned}</b>
              </span>
              <Button variant="ghost" className="btn-ghost px-2 py-1 text-xs" onClick={leaveFight}>
                {tr("Leave")}
              </Button>
            </div>
          </div>

          {/* How far up the dungeon this climb has got, so the climb never feels endless. */}
          <div className="relative z-10 px-3 md:px-10" aria-hidden="true">
            <div className="h-1.5 w-full overflow-hidden rounded bg-background/70">
              <div
                className="h-full bg-gold transition-[width] duration-500"
                style={{
                  width: `${Math.min(100, Math.round((battle.floor / (battle.floors ?? dungeonOf(battle.dungeon).floors)) * 100))}%`,
                }}
              />
            </div>
          </div>

          <div className="relative z-10 flex flex-1 items-end justify-between gap-2 px-3 pb-3 md:px-10">
            <div className="flex items-end justify-start gap-1 md:gap-3">
              {battle.heroes.map((h) => {
                const m = members.find((x) => x.id === h.id) ?? (h.id === self?.id ? self : undefined);
                const down = h.hp <= 0;
                const struck = battle.fx.some((f) => f.tgt === h.id || f.src === h.id);
                return (
                  <div
                    key={h.id}
                    className={`relative flex w-20 flex-col items-center md:w-28 ${down ? "opacity-40" : ""}`}
                  >
                    {/* The model needs its own box: `.hero-model` is absolutely laid out inside it. */}
                    <div className={`h-24 w-20 shrink-0 md:h-36 md:w-28 ${struck ? "anim-lunge-r" : ""}`}>
                      <CharacterModel
                        cls={m?.cls ?? "warrior"}
                        gender={m?.gender ?? "male"}
                        synth={m?.synth}
                        look={m?.look ?? null}
                        pose={struck ? "action" : "auto"}
                        className="h-full w-full"
                      />
                    </div>
                    <span className="w-full truncate text-center text-[10px] font-bold">{m?.name ?? ""}</span>
                    <Meter value={h.hp} max={h.max} fill="bar-hp" label={`${m?.name ?? ""} ${tr("Health")}`} />
                    {h.guard ? <span className="text-[9px] font-bold text-r2">◈ {tr("Guard")}</span> : null}
                    {down ? <span className="text-[9px] font-bold text-blood">{tr("Fallen")}</span> : null}
                    {battle.fx
                      .filter((f) => f.tgt === h.id)
                      .map((f, i) => (
                        <span
                          key={`${battle.t}-${i}`}
                          className={`pointer-events-none absolute left-1/2 top-2 anim-float font-display font-black drop-shadow-[0_2px_2px_black] ${
                            f.kind === "heal" ? "text-r1" : f.kind === "miss" ? "text-muted-foreground" : "text-blood"
                          }`}
                        >
                          {f.kind === "heal" ? `+${f.value}` : f.kind === "miss" ? tr("Miss") : `-${f.value}`}
                        </span>
                      ))}
                  </div>
                );
              })}
            </div>

            <div className="battle-foes flex flex-1 items-end justify-end gap-1 md:gap-4">
              {battle.foes.map((f) => (
                <div
                  key={f.uid}
                  className={`relative flex flex-col items-center ${f.hp <= 0 ? "opacity-30" : ""}`}
                  style={{ width: f.boss ? 150 : 96, maxWidth: "32%" }}
                >
                  <img
                    src={f.img}
                    alt={f.name}
                    className={`max-h-24 object-contain md:max-h-36 ${f.boss ? "scale-110" : ""} ${
                      battle.fx.some((x) => x.tgt === f.uid) ? "anim-hit" : ""
                    }`}
                  />
                  <span className="w-full truncate text-center text-[10px] font-bold">{f.name}</span>
                  <Meter value={f.hp} max={f.max} fill="bar-hp" label={`${f.name} ${tr("Health")}`} />
                  {battle.fx
                    .filter((x) => x.tgt === f.uid)
                    .map((x, i) => (
                      <span
                        key={`${battle.t}-${i}`}
                        className={`pointer-events-none absolute left-1/2 top-1 anim-float font-display font-black drop-shadow-[0_2px_2px_black] ${
                          x.kind === "crit" ? "text-gold" : x.kind === "miss" ? "text-muted-foreground" : "text-foreground"
                        }`}
                      >
                        {x.kind === "miss" ? tr("Miss") : `-${x.value}`}
                      </span>
                    ))}
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-col items-center gap-2 bg-gradient-to-t from-background via-background/90 to-transparent pb-3">
            {/* A fallen hero does not end the climb: the rest of the party fights on without him. */}
            {me && me.hp <= 0 && !battle.over && (
              <p role="status" className="slot mx-3 px-2 py-1 text-center text-[11px] text-gold">
                {tr("Your hero has fallen — the climb goes on without you until the party wins or falls.")}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {myKit.map((sk) => {
                const cd = me?.cd?.[sk.id] ?? 0;
                const readyNow = skillReady(me, sk.id);
                return (
                  <Button
                    key={sk.id}
                    variant="ghost"
                    onClick={() => cast(sk.id)}
                    disabled={!readyNow || battle.over}
                    className={`slot relative flex h-16 w-16 flex-col items-center justify-center gap-0.5 rarity-4 transition hover:scale-105 disabled:opacity-50 md:h-20 md:w-20 ${
                      readyNow ? "ring-1 ring-gold/60" : ""
                    }`}
                    title={sk.name}
                  >
                    <SkillIcon icon={sk.icon} className="h-8 w-8 md:h-10 md:w-10" />
                    <span className="px-0.5 text-center text-[9px] font-bold uppercase leading-tight">{sk.name}</span>
                    {cd > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-md bg-background/75 font-display text-xl">
                        {Math.ceil(cd / 1000)}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
            <div className="max-h-20 w-full max-w-2xl overflow-y-auto px-3 text-center text-[11px] text-muted-foreground">
              {battle.log.map((line, i) => (
                <div key={`${i}-${line}`} className={i === battle.log.length - 1 ? "text-foreground" : ""}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          {battle.over && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/80 p-4">
              <div className="game-panel anim-pop w-full max-w-sm p-6 text-center">
                <h2 className={`font-display text-3xl font-black ${battle.outcome === "summit" ? "panel-title" : "text-blood"}`}>
                  {battle.outcome === "summit" ? tr("Summit conquered") : tr("The party fell")}
                </h2>
                <p className="mt-2 text-sm">
                  {tr("Chests won this run")}: <b className="text-gold">{earned}</b>
                </p>
                <Button
                  className="btn-gold mt-4 w-full py-2"
                  onClick={() => {
                    stopFight();
                    void refresh();
                  }}
                >
                  {tr("Continue")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** A chest's payout in the player's language: gold, then each material by its painted name. */
function rewardLine(reward: SpireReward): string {
  const parts: string[] = [];
  if (reward.gold > 0) parts.push(`${fmt(reward.gold)} ${tr("Gold")}`);
  for (const [k, v] of Object.entries(reward.mats)) {
    const name = MATS[k as Mat]?.name ?? k;
    parts.push(`${v} × ${name}`);
  }
  return parts.length ? parts.join(" · ") : tr("nothing at all");
}
