"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useAppData } from "../../lib/app-data";
import { formatPriceOrPending, type Home } from "../../lib/homes";
import { useI18n } from "../../lib/i18n";
import {
  clampSwipeOffset,
  shouldSnapOpen,
  SWIPE_ACTION_WIDTH,
  SWIPE_LOCK_THRESHOLD,
} from "../../lib/swipe";
import { PropertyPhoto } from "../property-photo";
import { RemoveHomeDialog } from "../remove-home-dialog";
import {
  ChevronRightIcon,
  HomesIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "../icons";

export function HomesScreen({
  onOpenProperty,
  onEditProperty,
  onCompare,
  onAddHome,
}: {
  onOpenProperty: (homeId: string) => void;
  onEditProperty: (homeId: string) => void;
  onCompare: () => void;
  onAddHome: () => void;
}) {
  const { homes, getScoreForHome, removeHome } = useAppData();
  const { t } = useI18n();
  const saved = homes.filter((home) => home.saved);
  const list = saved.length > 0 ? saved : homes;
  const [openId, setOpenId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Home | null>(null);
  const [menuHome, setMenuHome] = useState<Home | null>(null);

  return (
    <div className="flex flex-1 flex-col">
      <header className="px-6 pt-8">
        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-muted">
          {t("homes.eyebrow")}
        </p>
        <h1 className="mt-1 font-serif text-[31px] leading-none tracking-[-0.02em] text-ink">
          {t("homes.title")}
        </h1>
        <p className="mt-2 text-[11px] leading-5 text-muted">{t("homes.intro")}</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onAddHome}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-olive px-4 text-[11px] font-medium text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
          >
            <PlusIcon className="h-4 w-4" />
            {t("homes.addHome")}
          </button>
          {list.length > 1 && (
            <button
              type="button"
              onClick={onCompare}
              className="min-h-10 rounded-full border border-line bg-white/60 px-4 text-[11px] font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
            >
              {t("homes.compare")}
            </button>
          )}
        </div>
      </header>

      <div className="px-6 pb-9 pt-5">
        {list.length === 0 ? (
          <div className="rounded-[22px] border border-line bg-white/55 px-4 py-6 text-center">
            <p className="text-[13px] font-medium text-ink">{t("homes.emptyTitle")}</p>
            <p className="mt-1 text-[11px] leading-5 text-muted">{t("homes.emptyBody")}</p>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {list.map((home) => (
                <li key={home.id}>
                  <SwipeableHomeCard
                    home={home}
                    scoreRounded={getScoreForHome(home.id)?.scoreRounded ?? null}
                    open={openId === home.id}
                    onOpenChange={(open) => setOpenId(open ? home.id : null)}
                    onNavigate={() => onOpenProperty(home.id)}
                    onRequestRemove={() => setPendingRemove(home)}
                    onLongPress={() => {
                      setOpenId(null);
                      setMenuHome(home);
                    }}
                  />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-center text-[10px] text-muted">
              {t("homes.swipeHint")}
            </p>
          </>
        )}
      </div>

      {menuHome && (
        <HomeActionsMenu
          home={menuHome}
          onClose={() => setMenuHome(null)}
          onOpenDetails={() => {
            setMenuHome(null);
            onOpenProperty(menuHome.id);
          }}
          onEdit={() => {
            setMenuHome(null);
            onEditProperty(menuHome.id);
          }}
          onCompare={() => {
            setMenuHome(null);
            onCompare();
          }}
          onRemove={() => {
            setMenuHome(null);
            setPendingRemove(menuHome);
          }}
        />
      )}

      <RemoveHomeDialog
        open={Boolean(pendingRemove)}
        title={t("compare.removeConfirmTitle", {
          address: pendingRemove?.address ?? "",
        })}
        body={t("compare.removeConfirmBody")}
        keepLabel={t("common.keepHome")}
        removeLabel={t("common.remove")}
        onCancel={() => {
          setPendingRemove(null);
          setOpenId(null);
        }}
        onConfirm={() => {
          if (pendingRemove) removeHome(pendingRemove.id);
          setPendingRemove(null);
          setOpenId(null);
        }}
      />
    </div>
  );
}

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  baseOffset: number;
  lock: "horizontal" | "vertical" | null;
  lastX: number;
  lastTime: number;
  velocityX: number;
};

function SwipeableHomeCard({
  home,
  scoreRounded,
  open,
  onOpenChange,
  onNavigate,
  onRequestRemove,
  onLongPress,
}: {
  home: Home;
  scoreRounded: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: () => void;
  onRequestRemove: () => void;
  onLongPress: () => void;
}) {
  const { t, locale, number } = useI18n();
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);
  const [pressing, setPressing] = useState(false);

  function clearLongPress() {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setPressing(false);
  }

  useEffect(() => clearLongPress, []);

  // Follow the parent's one-open-at-a-time state when not mid-drag.
  useEffect(() => {
    if (!dragRef.current) {
      setOffset(open ? -SWIPE_ACTION_WIDTH : 0);
    }
  }, [open]);

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    setPressing(true);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      suppressClickRef.current = true;
      setPressing(false);
      navigator.vibrate?.(10);
      onLongPress();
    }, 500);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseOffset: open ? -SWIPE_ACTION_WIDTH : 0,
      lock: null,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocityX: 0,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 10) clearLongPress();

    if (!drag.lock) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_LOCK_THRESHOLD) return;
      // Direction lock: only steal the gesture for clear horizontal intent,
      // so vertical scrolling is never hijacked.
      drag.lock =
        Math.abs(dx) > Math.abs(dy) * 1.2 ? "horizontal" : "vertical";
      if (drag.lock === "vertical") return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    if (drag.lock !== "horizontal") return;

    const dt = event.timeStamp - drag.lastTime;
    if (dt > 0) {
      drag.velocityX = (event.clientX - drag.lastX) / dt;
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;
    }
    setOffset(clampSwipeOffset(drag.baseOffset + dx));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    clearLongPress();
    if (drag.lock !== "horizontal") return;

    suppressClickRef.current = true;
    const dx = event.clientX - drag.startX;
    const finalOffset = clampSwipeOffset(drag.baseOffset + dx);
    const snapOpen = !cancelled && shouldSnapOpen(finalOffset, drag.velocityX);
    setOffset(snapOpen ? -SWIPE_ACTION_WIDTH : 0);
    onOpenChange(snapOpen);
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (open) {
      onOpenChange(false);
      return;
    }
    onNavigate();
  }

  return (
    <div className="relative overflow-hidden rounded-[22px]">
      <button
        type="button"
        onClick={onRequestRemove}
        onFocus={() => onOpenChange(true)}
        aria-label={t("common.removeAddress", { address: home.address })}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        className="absolute inset-y-0 right-0 flex w-[88px] flex-col items-center justify-center gap-1 bg-clay text-[11px] font-medium text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cream/70"
      >
        <TrashIcon className="h-4 w-4" />
        {t("common.remove")}
      </button>
      <button
        type="button"
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => endDrag(event, false)}
        onPointerCancel={(event) => endDrag(event, true)}
        onContextMenu={(event) => {
          event.preventDefault();
          clearLongPress();
          suppressClickRef.current = true;
          onLongPress();
        }}
        aria-label={t("common.view", { address: home.address })}
        aria-expanded={open}
        style={{
          transform: `translateX(${offset}px) scale(${pressing ? 0.985 : 1})`,
          touchAction: "pan-y",
        }}
        className={`relative flex w-full select-none items-center gap-3 rounded-[22px] border border-line bg-[#fdfaf5] p-3 text-left [-webkit-touch-callout:none] [&_img]:pointer-events-none hover:bg-parchment focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30 ${
          dragging ? "" : "transition-transform duration-200 ease-out"
        } ${pressing ? "shadow-[0_10px_30px_-12px_rgba(36,34,31,0.35)]" : ""}`}
      >
        <PropertyPhoto
          home={home}
          className="h-16 w-20 shrink-0 rounded-2xl border border-line/70"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-serif text-[17px] leading-tight text-ink">
            {home.address}
          </span>
          <span className="mt-0.5 block truncate text-[10px] text-muted">
            {home.city || t("common.cityToConfirm")}
          </span>
          <span className="mt-1.5 block text-[11px] tabular-nums text-ink/85">
            {formatPriceOrPending(home.price, locale)}
            {home.beds > 0 && ` · ${home.beds} ${t("common.beds")}`}
            {home.baths > 0 && ` · ${home.baths} ${t("common.baths")}`}
            {home.sqft > 0 && (
              <span className="whitespace-nowrap">
                {` · ${number(home.sqft)} ${t("common.sqft")}`}
              </span>
            )}
          </span>
          {scoreRounded !== null && (
            <span className="mt-1 inline-block rounded-full bg-olive/10 px-2 py-0.5 text-[9px] font-medium text-olive">
              {t("common.match", { percent: scoreRounded })}
            </span>
          )}
        </span>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
      </button>
    </div>
  );
}

function HomeActionsMenu({
  home,
  onClose,
  onOpenDetails,
  onEdit,
  onCompare,
  onRemove,
}: {
  home: Home;
  onClose: () => void;
  onOpenDetails: () => void;
  onEdit: () => void;
  onCompare: () => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const actions = [
    {
      label: t("homes.openDetails"),
      Icon: ChevronRightIcon,
      onClick: onOpenDetails,
      danger: false,
    },
    {
      label: t("property.edit"),
      Icon: PencilIcon,
      onClick: onEdit,
      danger: false,
    },
    {
      label: t("homes.compare"),
      Icon: HomesIcon,
      onClick: onCompare,
      danger: false,
    },
    {
      label: t("property.deleteHome"),
      Icon: TrashIcon,
      onClick: onRemove,
      danger: true,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="menu"
        aria-label={t("homes.homeActions", { address: home.address })}
        className="w-full max-w-[430px] overflow-hidden rounded-t-[28px] border border-line bg-cream shadow-[0_-20px_60px_-20px_rgba(36,34,31,0.45)] sm:rounded-[28px]"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2 className="truncate font-serif text-[22px] leading-tight tracking-[-0.01em] text-ink">
              {home.address}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {home.city || t("common.cityToConfirm")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-parchment/70 text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {actions.map(({ label, Icon, onClick, danger }, index) => (
            <button
              key={label}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              role="menuitem"
              onClick={onClick}
              className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-olive/30 ${
                danger
                  ? "text-clay hover:bg-clay/10"
                  : "text-ink hover:bg-parchment/70"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
