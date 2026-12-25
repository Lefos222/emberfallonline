import voidCrystalIcon from "@/assets/currency-void-crystal.png";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Gem, Diamond } from "lucide-react";
import { X } from "./PaintedIcons";
import { ArtIcon, type ArtIconName } from "./ArtIcon";
import { GoldCoin } from "./CoinIcon";
import { GearIcon } from "./GearIcon";
import { GemIcon } from "./MatIcon";
import { gemName, gemStatText, parseGem, socketCount, sockets } from "./crafting";
import { itemStats, itemScore, refineRank, RARITIES, type Item } from "./data";
import { itemName, useT , tr} from "./i18n";
import { ROOMS, type RoomName } from "./rooms";
import { uiSound } from "./ui-sound";

/** The windows currently on screen, innermost last: Escape only closes the top one. */
const panelStack: symbol[] = [];

/**
 * Close the calling window on Escape, but only while it is the innermost one on screen, so a
 * screen opened over another (the Forge's crafting table, the Vault, a battle's result) closes
 * alone. `active` lets a component that is always mounted sit outside the stack.
 */
export function useEscapeClose(onClose: () => void, active = true) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!active) return;
    const token = Symbol("window");
    panelStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || panelStack[panelStack.length - 1] !== token) return;
      e.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const at = panelStack.indexOf(token);
      if (at >= 0) panelStack.splice(at, 1);
    };
  }, [active]);
}

/**
 * Every window wears the same EmberFall frame: forged corner ornaments, a jewelled divider under
 * the title and, for a place in the castle, the painting of that room behind its name.
 */
export function Panel({ title, subtitle, art, scene, onClose, children, wide }: {
  title: string; subtitle?: string; art?: ArtIconName; scene?: RoomName; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  // Panel headings are translated in one place, so every screen keeps its frame in the
  // player's language even while its body copy is still English (see i18n.ts).
  const t = useT();
  // Escape closes a window the way its ✕ does.
  useEscapeClose(onClose);
  // A window opening and closing is heard as well as seen.
  useEffect(() => {
    uiSound("open");
    return () => uiSound("close");
  }, []);
  return (
    <div className="panel-veil fixed inset-0 z-30 flex items-center justify-center p-3" onClick={onClose}>
      <div
        className={`game-panel game-window anim-pop relative flex max-h-[calc(100dvh-1.5rem)] w-full flex-col sm:max-h-[92dvh] ${wide ? "max-w-6xl" : "max-w-3xl"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <i aria-hidden className="frame-corner frame-tl" />
        <i aria-hidden className="frame-corner frame-tr" />
        <i aria-hidden className="frame-corner frame-bl" />
        <i aria-hidden className="frame-corner frame-br" />
        <div className={`panel-head relative flex items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3 md:px-6 ${scene ? "panel-head-scene" : ""}`}>
          {scene && <img src={ROOMS[scene]} alt="" aria-hidden width={1280} height={549} className="panel-scene" />}
          {art && <span className="panel-crest relative shrink-0"><ArtIcon name={art} size={26} /></span>}
          {/* Long chapter and building names wrap on a phone instead of being cut off. */}
          <div className="relative min-w-0 flex-1">
            <h2 className="panel-title line-clamp-2 text-lg font-bold sm:text-xl md:text-3xl">{t(title)}</h2>
            {subtitle && <p className="panel-subtitle line-clamp-2 text-[11px] sm:truncate sm:text-xs md:text-sm">{t(subtitle)}</p>}
          </div>
          <button onClick={onClose} className="btn-blood relative flex h-9 w-9 shrink-0 items-center justify-center" aria-label={t("Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overscroll-contain overflow-y-auto p-3 sm:p-4 md:p-6">{children}</div>
      </div>
    </div>
  );
}

export function Gold({ n, className = "" }: { n: number; className?: string }) {
  const t = useT();
  return (
    <span className={`inline-flex items-center gap-1 font-bold text-gold ${className}`} title={t("Gold")}>
      <GoldCoin size={16} />
      {fmt(n)}
    </span>
  );
}

export function Diamonds({ n, className = "" }: { n: number; className?: string }) {
  const t = useT();
  return (
    <span className={"inline-flex items-center gap-1 font-bold text-r3 " + className} title={t("Diamonds")}>
      <ArtIcon name="diamond" size={15} />
      {fmt(n)}
    </span>
  );
}

/** Void Crystals: earned from level-ups and boss victories, spent on advanced barracks training. */
export function VoidCrystals({ n, className = "" }: { n: number; className?: string }) {
  const t = useT();
  return (
    <span className={"inline-flex items-center gap-1 font-bold text-void " + className} title={t("Void Crystals")}>
      <img src={voidCrystalIcon} alt="" width={128} height={128} className="h-5 w-5 object-contain" />
      {fmt(n)}
    </span>
  );
}

/** Compact tab row shared by the castle's buildings: small, tight and wrapping on narrow screens. */
export function GameTabs<T extends string>({ label, tabs, value, onChange }: {
  label: string; tabs: { id: T; name: string; badge?: number }[]; value: T; onChange: (id: T) => void;
}) {
  return (
    // A phone gets one swipeable row of tabs; a wider screen wraps them all into view.
    <div role="tablist" aria-label={label}
      className="mb-3 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}
          className={`${t.id === value ? "btn-gold" : "btn-ghost"} relative shrink-0 px-2.5 py-1 text-xs`}>
          {t.name}
          {!!t.badge && <span className="ml-1 rounded-full bg-blood px-1.5 text-[10px]">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function fmt(n: number) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e4) return (n / 1e3).toFixed(1) + "K";
  return Math.round(n).toLocaleString();
}

/**
 * Hover (desktop) or tap (phone) a bag tile to read what it is and what it's for.
 * Taps toggle the card because touch screens never fire hover.
 */
export function InfoTip({ title, lines, children }: { title: ReactNode; lines: ReactNode[]; children: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={120} closeDelay={60}>
      <HoverCardTrigger asChild onClickCapture={() => setOpen((o) => !o)}>{children}</HoverCardTrigger>
      <HoverCardContent side="top" className="game-panel w-60 p-3 text-xs" onPointerDownOutside={() => setOpen(false)}>
        <p className="font-display text-sm font-bold text-gold">{title}</p>
        {lines.filter(Boolean).map((l, i) => <p key={i} className="mt-1 text-foreground/85">{l}</p>)}
      </HoverCardContent>
    </HoverCard>
  );
}

export function ItemSlot({ item, size = 56, onClick, selected, empty, noHover }: { item?: Item; size?: number; onClick?: () => void; selected?: boolean; empty?: ReactNode; noHover?: boolean }) {
  const btn = (
    <button
      onClick={onClick}
      aria-label={item ? `${itemName(item.name)}${item.enh > 0 ? ` +${item.enh}` : ""} — ${RARITIES[item.rarity].name} item level ${item.ilvl}` : typeof empty === "string" ? `Empty ${empty.toLowerCase()} slot` : "Empty slot"}
      className={`slot relative flex shrink-0 items-center justify-center transition hover:scale-105 ${item ? `rarity-${item.rarity}` : ""} ${selected ? "ring-2 ring-gold" : ""}`}
      style={{ width: size + 8, height: size + 8 }}
    >
      {item ? <GearIcon item={item} size={size} /> : <span className="text-muted-foreground/50">{empty}</span>}
      {item && item.enh > 0 && <span className="absolute right-0.5 top-0 font-display text-xs font-black text-gold drop-shadow-[0_1px_1px_black]">+{item.enh}</span>}
      {item && <span className="absolute bottom-0 left-1 text-[10px] font-bold drop-shadow-[0_1px_1px_black]">{item.ilvl}</span>}
    </button>
  );
  if (!item || noHover) return btn;
  // Hovering a piece shows its whole card (stats, gems, set) without clicking it.
  return (
    <HoverCard openDelay={120} closeDelay={60}>
      <HoverCardTrigger asChild>{btn}</HoverCardTrigger>
      <HoverCardContent side="right" align="start" className="item-hover w-72 border-0 bg-transparent p-0 shadow-none">
        <ItemCard item={item} />
      </HoverCardContent>
    </HoverCard>
  );
}

export function ItemCard({ item, compare, actions }: { item: Item; compare?: Item; actions?: ReactNode }) {
  const s = itemStats(item);
  const c = compare ? itemStats(compare) : null;
  const delta = compare ? Math.round(itemScore(item) - itemScore(compare)) : null;
  // Every socketed gem the piece carries, shown the moment its card opens (empty sockets stay hidden here).
  const gemKeys = sockets(item).filter((g): g is string => !!g && !!parseGem(g));
  const row = (label: string, v: number, cv?: number) =>
    v || cv ? (
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span>
          {v.toLocaleString()}
          {cv !== undefined && v !== cv && <span className={v > cv ? "ml-2 text-r1" : "ml-2 text-hp"}>{v > cv ? "▲" : "▼"}{Math.abs(v - cv).toLocaleString()}</span>}
        </span>
      </div>
    ) : null;
  return (
    <div className="slot w-full p-3 anim-pop" style={{ borderColor: `var(--r${item.rarity})` }}>
      <div className="flex gap-3">
        <ItemSlot item={item} size={64} noHover />
        <div className="min-w-0">
          <div className="font-display font-bold leading-tight" style={{ color: `var(--r${item.rarity})` }}>
            {itemName(item.name)} {item.enh > 0 && `+${item.enh}`}
          </div>
          <div className="text-xs text-muted-foreground">{RARITIES[item.rarity].name} · {item.slot}  {tr("· iLvl")} {item.ilvl}</div>
          {refineRank(item) > 0 && <div className="text-xs font-bold text-gold">{tr("Fate")} +{refineRank(item)}</div>}
          {delta !== null && <div className={`text-xs font-bold ${delta >= 0 ? "text-r1" : "text-hp"}`}>{delta >= 0 ? tr("▲ Upgrade") : tr("▼ Weaker")} ({delta >= 0 ? "+" : ""}{delta}  {tr("power)")}</div>}
        </div>
      </div>
      <div className="mt-2 space-y-0.5">
        {row("Attack", s.atk, c?.atk)}
        {row("Defense", s.def, c?.def)}
        {row("Health", s.hp, c?.hp)}
        {row("Crit %", s.crit, c?.crit)}
      </div>
      {gemKeys.length > 0 && (
        <div className="mt-2 border-t border-border/40 pt-2">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 font-display text-gold"><Gem className="h-3.5 w-3.5" />{tr("Socketed gems")}</span>
            <span className="text-muted-foreground">{gemKeys.length}/{socketCount(item)}</span>
          </div>
          <ul className="space-y-0.5">
            {gemKeys.map((k, i) => (
              <li key={i} className="flex items-center gap-1 text-xs">
                <GemIcon type={parseGem(k)!.type} size={16} />
                <span className="font-bold">{gemName(k)}</span>
                <span className="ml-auto text-muted-foreground">{gemStatText(k)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
