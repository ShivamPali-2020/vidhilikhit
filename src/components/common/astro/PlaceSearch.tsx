"use client";

import { Loader2, MapPin } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { fillTemplate } from "@/lib/format";
import { loadPlaces, mergeMatches, placeTimeZones, searchPlaces, searchVillages, villageFileFor, type PlaceMatch } from "@/lib/astro/places";
import { cn } from "@/lib/utils/cn";
import type { GeoPlace, UiDictionary } from "@/types";
import { fieldClass, hintClass, labelClass } from "../form/styles";

type PlaceSearchProps = {
  /** Id of the text input (the label points at it). */
  id: string;
  value: GeoPlace | null;
  onChange: (place: GeoPlace | null) => void;
  labels: UiDictionary["tools"]["form"];
  /** Show the "choose a place" error. */
  invalid?: boolean;
  /** Field label; defaults to "Place of birth". */
  label?: string;
};

type Status = "idle" | "loading" | "ready" | "error";
type PlacesFile = Awaited<ReturnType<typeof loadPlaces>>;

/** Every IANA zone the browser knows, for manual entry (falls back to the place list's zones). */
const browserZones = (): string[] => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [];
  }
};

/**
 * Birth-place field: a combobox over the bundled place lists, with a fallback
 * to typing coordinates and a time zone. The main list (towns and cities)
 * downloads on first focus; India's villages come in from a small file once
 * three letters are typed.
 * Keyboard: ↑/↓ move, Enter chooses, Escape closes.
 */
export function PlaceSearch({ id, value, onChange, labels, invalid, label }: PlaceSearchProps) {
  const [file, setFile] = useState<PlacesFile | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  // What the visitor has typed; a chosen place (or one from a shared link) shows its own name instead.
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [manual, setManual] = useState(false);
  const [coords, setCoords] = useState({ latitude: "", longitude: "", timeZone: "Asia/Kolkata" });
  const listId = useId();
  const hintId = useId();
  const blurTimer = useRef<number>(undefined);

  const ensureLoaded = () => {
    if (status === "loading" || status === "ready") return;
    setStatus("loading");
    loadPlaces()
      .then((data) => {
        setFile(data);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  };

  const towns = useMemo(() => (file && !value ? searchPlaces(file, query) : []), [file, query, value]);
  // Villages for what's typed now (their file loads in the background; a failed one just adds none).
  const [villages, setVillages] = useState<{ query: string; matches: PlaceMatch[] | null }>({ query: "", matches: [] });
  const villageKey = file && !value ? villageFileFor(file.shards, query) : null;
  useEffect(() => {
    if (!file || !villageKey) return;
    let active = true;
    searchVillages(file, query).then(
      (found) => active && setVillages({ query, matches: found }),
      () => active && setVillages({ query, matches: [] }),
    );
    return () => {
      active = false;
    };
  }, [file, query, villageKey]);
  const villagesNow = villageKey && villages.query === query ? villages.matches : villageKey ? null : [];
  const matches: PlaceMatch[] = mergeMatches(towns, villagesNow ?? []);

  const choose = (match: PlaceMatch) => {
    onChange({ name: match.name, latitude: match.latitude, longitude: match.longitude, timeZone: match.timeZone });
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (matches.length > 0) {
        setActive((current) => (current + (event.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
      }
    } else if (event.key === "Enter" && open && matches[active]) {
      event.preventDefault();
      choose(matches[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const zones = useMemo(() => {
    const all = browserZones();
    return all.length > 0 ? all : file ? placeTimeZones(file) : ["Asia/Kolkata"];
  }, [file]);

  const updateCoords = (next: typeof coords) => {
    setCoords(next);
    const latitude = Number(next.latitude);
    const longitude = Number(next.longitude);
    const valid =
      next.latitude !== "" && next.longitude !== "" && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
    onChange(
      valid
        ? {
            name: fillTemplate(labels.manualPlace, { latitude: latitude.toFixed(2), longitude: longitude.toFixed(2) }),
            latitude,
            longitude,
            timeZone: next.timeZone,
          }
        : null,
    );
  };

  const toggleManual = () => {
    setManual((current) => !current);
    onChange(null);
    setQuery("");
    if (!manual) ensureLoaded();
  };

  const showList = open && !value && query.trim().length >= 2;
  const message =
    status === "error"
      ? labels.placeError
      : (status === "loading" || (villagesNow === null && matches.length === 0)) && query.trim().length >= 2
        ? labels.placeLoading
        : showList && status === "ready" && matches.length === 0
          ? labels.placeEmpty
          : invalid
            ? labels.placeRequired
            : null;

  if (manual) {
    return (
      <fieldset>
        <legend className={labelClass}>{label ?? labels.place}</legend>
        <div className="mt-1.5 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs text-muted">{labels.latitude}</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.0001"
              min={-90}
              max={90}
              required
              value={coords.latitude}
              placeholder="19.91"
              onChange={(event) => updateCoords({ ...coords, latitude: event.target.value })}
              className={cn(fieldClass, "mt-1")}
              aria-describedby={hintId}
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted">{labels.longitude}</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.0001"
              min={-180}
              max={180}
              required
              value={coords.longitude}
              placeholder="77.58"
              onChange={(event) => updateCoords({ ...coords, longitude: event.target.value })}
              className={cn(fieldClass, "mt-1")}
              aria-describedby={hintId}
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted">{labels.timeZone}</span>
            <select
              value={coords.timeZone}
              onChange={(event) => updateCoords({ ...coords, timeZone: event.target.value })}
              className={cn(fieldClass, "mt-1")}
            >
              {zones.map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </select>
          </label>
        </div>
        <p id={hintId} className={hintClass}>
          {labels.latitudeHint} · {labels.longitudeHint}
        </p>
        <button
          type="button"
          onClick={toggleManual}
          className="mt-2 text-sm font-medium text-accent-ink hover:underline"
        >
          {labels.search}
        </button>
      </fieldset>
    );
  }

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label ?? labels.place}
      </label>
      <div className="relative">
        <MapPin
          className="pointer-events-none absolute left-4 top-1/2 mt-[3px] size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-expanded={showList && matches.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && matches[active] ? `${listId}-${active}` : undefined}
          aria-invalid={invalid && !value ? true : undefined}
          aria-describedby={hintId}
          placeholder={labels.placePlaceholder}
          value={value ? value.name : query}
          onFocus={() => {
            ensureLoaded();
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 120);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
            if (value) onChange(null);
          }}
          onKeyDown={onKeyDown}
          className={cn(fieldClass, "pl-10 pr-10")}
        />
        {status === "loading" ? (
          <Loader2
            className="absolute right-4 top-1/2 mt-[3px] size-4 -translate-y-1/2 animate-spin text-muted"
            aria-hidden
          />
        ) : null}
        {showList && matches.length > 0 ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={label ?? labels.place}
            className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-xl"
          >
            {matches.map((match, index) => (
              <li
                key={`${match.name}-${match.latitude}-${match.longitude}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  window.clearTimeout(blurTimer.current);
                  choose(match);
                }}
                onMouseEnter={() => setActive(index)}
                className="cursor-pointer rounded-xl px-3 py-2.5 aria-selected:bg-subtle"
              >
                <span className="block font-medium text-fg">
                  {match.city}
                  {match.also ? <span className="font-normal text-muted"> ({match.also})</span> : null}
                </span>
                <span className="block text-xs text-muted">{match.region}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <p
        id={hintId}
        className={cn(hintClass, invalid && !value && "text-red-700 dark:text-red-300")}
        aria-live="polite"
      >
        {message ?? (value ? `${value.latitude.toFixed(2)}°, ${value.longitude.toFixed(2)}° · ${value.timeZone}` : "")}
      </p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <button type="button" onClick={toggleManual} className="text-sm font-medium text-accent-ink hover:underline">
          {labels.manual}
        </button>
        {/* The place list's licence (CC BY 4.0) asks for this credit where its data is used. */}
        <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer" className="text-[11px] text-muted underline-offset-2 hover:underline">
          {labels.placesCredit}
        </a>
      </div>
    </div>
  );
}
