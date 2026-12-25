import crest from "@/assets/identity/crest.webp";
import { useState } from "react";
import { Loader2, Plus, Trash2, Play, ArrowLeft } from "lucide-react";
import { LogOut, RefreshCw } from "./PaintedIcons";
import { CharacterModel } from './CharacterModel';
import { CharacterPose } from './CharacterPose';
import selectionBackground from "@/assets/heroes/selection-bloodmoon.jpg";
import { Button } from "@/components/ui/button";
import { RefreshCw as PoseIcon, Sword, Sparkles, Crosshair } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CLASSES, type HeroClass } from "./data";
import {
  createCharacter, deleteCharacter, lastCharacterId, loadCharacters, selectCharacter, useGame, type CharacterRow, type Gender,
} from "./store";
import { fmt } from "./ui";
import { useT , t} from "./i18n";
import { LanguagePicker } from "./LanguagePicker";
import { AnticheatNotice } from "./AnticheatNotice";
import { BanNotice } from "./BanNotice";

export function Portrait({ cls, gender, className = "", synth, look }: { cls: HeroClass; gender: Gender; className?: string; synth?: number | null; look?: number | null }) {
  return <CharacterModel cls={cls} gender={gender} className={className} synth={synth} look={look} />;
}

const DESC: Record<HeroClass, { style: string; text: string }> = {
  warrior: { style: "Melee · Tank", text: "Durable frontline fighter. Heavy physical blows, high armor and health." },
  mage: { style: "Ranged · Spells", text: "Elemental spellcaster. Devastating magic damage, fragile defenses." },
  archer: { style: "Ranged · Crits", text: "Agile marksman. High critical chance and dodge, precise arrows." },
};

export function CharacterSelect() {
  const t = useT();
  const { chars, charsError, email } = useGame();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<CharacterRow | null>(null);

  const enter = async (id: string) => {
    setBusy(id); setErr(null);
    const e = await selectCharacter(id);
    if (e) setErr(e);
    setBusy(null);
  };

  const showCreate = creating || (chars !== null && chars.length === 0 && !charsError);
  const last = chars?.find((c) => c.id === lastCharacterId()) ?? chars?.[0];

  return (
    <div className="absolute inset-0 overflow-y-auto">
      <img src={selectionBackground} alt="" aria-hidden="true" className="hero-selection-backdrop" />
      <div className="vignette fixed inset-0" />
      <div className="relative mx-auto flex min-h-full max-w-6xl flex-col items-center p-4 pt-8">
        <div className="mb-2 flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{email}</span>
          <div className="flex items-center gap-2">
            <LanguagePicker />
            <button className="flex items-center gap-1 hover:text-gold" onClick={() => supabase.auth.signOut()}><LogOut className="h-4 w-4" />{t("Sign out")}</button>
          </div>
        </div>
        <div className="mb-6 text-center"><img src={crest} alt="" width={512} height={516} className="ember-crest mx-auto mb-2 h-20 w-20 object-contain md:h-28 md:w-28" /><p className="mb-2 font-display text-sm tracking-[0.4em] text-gold">{t("EMBER FALL")}</p><h1 className="hero-selection-title font-display text-3xl font-black text-foreground md:text-5xl">{t("Select Your Hero")}</h1></div>

        {chars === null && <div className="flex items-center gap-2 py-20 font-display text-lg"><Loader2 className="h-5 w-5 animate-spin" />{t("Loading your characters…")}</div>}
        {charsError && (
          <div className="game-panel p-6 text-center">
            <p className="mb-3 text-hp">{t("Couldn't load characters: {error}", { error: charsError })}</p>
            <button className="btn-gold px-4 py-2" onClick={() => loadCharacters()}><RefreshCw className="mr-1 inline h-4 w-4" />{t("Retry")}</button>
          </div>
        )}

        {chars && !showCreate && (
          <>
            {last && (
              <button className="btn-gold mb-6 flex items-center gap-2 px-8 py-3 text-xl" disabled={!!busy} onClick={() => enter(last.id)}>
                {busy === last.id ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}{t("Continue as {name}", { name: last.name })}
              </button>
            )}
            <div className="grid w-full grid-cols-2 gap-4 md:grid-cols-4">
              {chars.map((c) => (
                <div key={c.id} className="game-panel flex flex-col p-2">
                  <CharacterPose cls={c.hero_class} gender={c.gender} className="aspect-square w-full" />
                  <div className="mt-2 truncate text-center font-display text-lg">{c.name}</div>
                  <div className="text-center text-xs text-muted-foreground">{t(CLASSES[c.hero_class].name)} · {t(c.gender)}</div>
                  <div className="text-center text-xs">{t("Lv {n}", { n: c.level })}{c.stats?.paragon ? ` · ${t("Asc")} ${c.stats.paragon}` : ""}  {t("· BR")} {fmt(c.power)}</div>
                  <div className="text-center text-[10px] text-muted-foreground">{t("Last played {date}", { date: new Date(c.last_played).toLocaleDateString() })}</div>
                  <div className="mt-2 flex gap-1">
                    <button className="btn-gold flex-1 py-1.5 text-sm" disabled={!!busy} onClick={() => enter(c.id)}>
                      {busy === c.id ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : t("Play")}
                    </button>
                    <button className="slot px-2" aria-label={t("Delete")} onClick={() => setConfirmDel(c)}><Trash2 className="h-4 w-4 text-hp" /></button>
                  </div>
                </div>
              ))}
              {chars.length < 4 && (
                <button className="game-panel flex min-h-60 flex-col items-center justify-center gap-2 opacity-70 hover:opacity-100" onClick={() => setCreating(true)}>
                  <Plus className="h-10 w-10 text-gold" /><span className="font-display">{t("New character")}</span>
                </button>
              )}
            </div>
          </>
        )}

        {showCreate && <CreateCharacter canCancel={(chars?.length ?? 0) > 0} onCancel={() => setCreating(false)} />}
        {err && <p className="mt-4 text-center text-hp">{err}</p>}
      </div>

      <AnticheatNotice />
      <BanNotice />
      {confirmDel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4">
          <div className="game-panel anim-pop w-full max-w-sm p-6 text-center">
            <h2 className="mb-2 font-display text-2xl">{t("Delete {name}?", { name: confirmDel.name })}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t("This permanently erases this character and all its progress.")}</p>
            <div className="flex gap-2">
              <button className="slot flex-1 py-2" onClick={() => setConfirmDel(null)}>{t("Cancel")}</button>
              <button className="btn-blood flex-1 py-2" onClick={async () => {
                const e = await deleteCharacter(confirmDel.id); setConfirmDel(null); if (e) setErr(e);
              }}>{t("Delete forever")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateCharacter({ canCancel, onCancel }: { canCancel: boolean; onCancel: () => void }) {
  const t = useT();
  const [cls, setCls] = useState<HeroClass>("warrior");
  const [gender, setGender] = useState<Gender>("male");
  const [pose, setPose] = useState<"idle" | "action">("idle");
  const [name, setName] = useState("");
  const [step, setStep] = useState<"pick" | "confirm">("pick");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const valid = /^[A-Za-z0-9 _-]{3,18}$/.test(name.trim());

  if (step === "confirm") {
    return (
      <div className="game-panel anim-pop flex w-full max-w-md flex-col items-center p-6">
        <CharacterPose cls={cls} gender={gender} className="h-80 w-64" />
        <div className="mt-3 font-display text-3xl">{name.trim()}</div>
        <div className="text-muted-foreground">{t(gender === "male" ? "Male" : "Female")} {t(CLASSES[cls].name)}</div>
        <p className="mt-2 text-center text-sm">{t(DESC[cls].text)}</p>
        {err && <p className="mt-3 text-hp">{err}</p>}
        <div className="mt-5 flex w-full gap-2">
          <button className="slot flex-1 py-2" onClick={() => setStep("pick")}><ArrowLeft className="mr-1 inline h-4 w-4" />{t("Back")}</button>
          <button className="btn-gold flex-1 py-2" disabled={busy} onClick={async () => {
            setBusy(true); setErr(null);
            const e = await createCharacter(name.trim(), cls, gender);
            if (e) setErr(e);
            setBusy(false);
          }}>{busy ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : t("Enter the castle")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center">
      <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-3">
        {(["warrior", "mage", "archer"] as HeroClass[]).map((c) => {
          const Icon = c === "warrior" ? Sword : c === "mage" ? Sparkles : Crosshair;
          return <section key={c} className={`hero-class-group hero-class-${c}`} aria-label={t(CLASSES[c].name)}>
            <h2 className="hero-class-heading flex items-center justify-center gap-2 py-3 font-display text-2xl"><Icon className="h-6 w-6" />{t(CLASSES[c].name)}</h2>
            <div className="grid grid-cols-2">
              {(["female", "male"] as Gender[]).map(g => <Button key={g} variant="ghost" className="hero-choice" aria-label={t("Select {gender} {class}", { gender: t(g === "male" ? "Male" : "Female"), class: t(CLASSES[c].name) })} aria-pressed={cls === c && gender === g} onClick={() => { setCls(c); setGender(g); }}>
                <CharacterModel cls={c} gender={g} pose={pose} />
                <span className="hero-choice-label font-display text-xs text-foreground">{t(g === "male" ? "Male" : "Female")}</span>
              </Button>)}
            </div>
            <p className="hero-class-heading pb-3 text-center text-xs">{t(DESC[c].style)}</p>
          </section>;
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <span className="font-display text-gold">{t(gender === "female" ? "Female" : "Male")} {t(CLASSES[cls].name)}</span>
        <Button variant="outline" size="icon" title={t("Change hero poses")} aria-label={t("Change hero poses")} aria-pressed={pose === "action"} onClick={() => setPose(p => p === "idle" ? "action" : "idle")}><PoseIcon className="h-4 w-4" /></Button>
      </div>
      <p className="mt-2 text-center text-sm text-foreground">{DESC[cls].text}</p>
      <div className="mt-4 flex w-full max-w-md gap-2">
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 18))} placeholder={t("Character name (3–18)")}
          aria-label={t("Character name")} className="hero-selection-input slot flex-1 px-4 py-3 font-display text-lg outline-none" />
        <Button className="btn-gold h-auto px-6 text-lg" disabled={!valid} onClick={() => setStep("confirm")}>{t("Next")}</Button>
      </div>
      {name && !valid && <p className="mt-2 text-xs text-hp">{t("Use 3–18 letters, numbers, spaces, - or _")}</p>}
      {canCancel && <button className="mt-3 text-sm text-muted-foreground hover:text-gold" onClick={onCancel}>{t("Back to my characters")}</button>}
    </div>
  );
}
