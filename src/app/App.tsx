import { createPortal } from "react-dom";
import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Camera, Download, Printer, RefreshCw, Settings,
  LayoutDashboard, LogOut, ArrowRight,
  Search, Trash2, Edit3, Copy, CheckCircle, Menu, Film, Eye,
  Plus, Filter, Clock, Check, Users,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { androidBooth, api, desktopBooth, IS_DESKTOP, type ApiSession } from "./api";
import { loadBoothTemplate, saveBoothTemplate, validateTemplate, type BoothTemplate, type PhotoWindow } from "./template-store";

// ─── Global CSS Animations ────────────────────────────────────────────────────

const FIXED_BUILD = import.meta.env.VITE_FIXED_BUILD === "true";
const TWO_STRIP_HEIGHT = 1890;
const EVENT_ARTWORK = "/templates/we-for-us-4r.png";
const EVENT_NAVY = "#131d48";
const EVENT_CYAN = "#2da8d3";
const EVENT_YELLOW = "#fff000";
const BOTANICAL_TEXTURE = `url("${EVENT_ARTWORK}") left bottom / max(180%, 335dvh) auto no-repeat`;
const STYLES = `
  #photo-strip-print { display: none; }
  @media print {
    @page { size: ${FIXED_BUILD ? "6.3in 4.3in" : "4in 6in"}; margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; background: white !important; }
    body > * { display: none !important; }
    body > #photo-strip-print { display: flex !important; position: relative; width: ${FIXED_BUILD ? "6.3in" : "4in"}; height: ${FIXED_BUILD ? "4.3in" : "6in"}; margin: 0; padding: 0; overflow: hidden; }
    #photo-strip-print img.event-sheet { flex-basis: 4in; width: 4in; }
    #photo-strip-print img.full-sheet { position: absolute; left: 50%; top: 50%; width: 4.3in; height: 6.3in; object-fit: fill; transform: translate(-50%, -50%) rotate(90deg); }
    #photo-strip-print img { display: block; flex: 0 0 2in; width: 2in; height: 6in; object-fit: contain; transform: none; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  }

  @keyframes float-strip {
    0%, 100% { transform: translateY(0px) rotate(var(--r, -8deg)); }
    50% { transform: translateY(-22px) rotate(var(--r, -8deg)); }
  }
  @keyframes camera-flash {
    0% { opacity: 0; }
    15% { opacity: 1; }
    100% { opacity: 0; }
  }
  @keyframes count-pop {
    0% { transform: scale(2.2); opacity: 0; }
    25% { transform: scale(1); opacity: 1; }
    75% { transform: scale(1); opacity: 1; }
    100% { transform: scale(0.7); opacity: 0; }
  }
  @keyframes strip-enter {
    from { transform: translateY(60px) scale(0.85); opacity: 0; }
    to { transform: translateY(0) scale(1); opacity: 1; }
  }
  @keyframes shimmer-bg {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  @keyframes pulse-ring-anim {
    0% { transform: scale(1); opacity: 0.6; }
    100% { transform: scale(1.9); opacity: 0; }
  }
  @keyframes glow-pulse {
    0%, 100% { opacity: 0.15; transform: scale(1); }
    50% { opacity: 0.28; transform: scale(1.08); }
  }
  .float-strip { animation: float-strip 4.2s ease-in-out infinite; }
  .camera-flash { animation: camera-flash 0.55s ease-out forwards; }
  .count-pop { animation: count-pop 0.95s ease-out forwards; }
  .strip-enter { animation: strip-enter 0.65s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
  .shimmer-text {
    background: linear-gradient(90deg, #fff000 0%, #fff9a1 45%, #fff000 100%);
    background-size: 200% auto;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    animation: shimmer-bg 2.4s linear infinite;
  }
  .glass {
    background: rgba(255, 255, 255, 0.06);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border: 1px solid rgba(255, 255, 255, 0.11);
  }
  .glass-strong {
    background: rgba(255, 255, 255, 0.09);
    backdrop-filter: blur(24px);
    -webkit-backdrop-filter: blur(24px);
    border: 1px solid rgba(255, 255, 255, 0.16);
  }
  .btn-grad {
    background: linear-gradient(112deg, #6dd4ee, ${EVENT_CYAN});
    color: #101a3b;
    border: 1px solid #7bd9f4;
    transition: filter 0.18s ease, transform 0.15s ease, box-shadow 0.18s ease;
  }
  .btn-grad:hover:not(:disabled) {
    filter: brightness(1.12);
    transform: translateY(-1px);
    box-shadow: 0 8px 28px rgba(43,172,220,0.3);
  }
  .btn-grad:active:not(:disabled) { transform: translateY(0); }
  .btn-grad:focus-visible { outline: 2px solid #fff44d; outline-offset: 4px; }
  .booth-heading {
    font-family: "Barlow Condensed", "Arial Narrow", sans-serif;
    font-weight: 900;
    letter-spacing: -0.015em;
    text-wrap: balance;
  }
  .strip-display {
    position: relative;
    isolation: isolate;
    border: 1px solid rgba(126, 213, 242, 0.27);
    background: radial-gradient(ellipse at 55% 35%, rgba(54, 94, 143, 0.42), rgba(12, 21, 53, 0.88) 78%);
    box-shadow: inset 0 0 48px rgba(8, 13, 35, 0.42), 0 28px 62px rgba(7, 11, 32, 0.32);
  }
  .strip-display::before {
    content: "";
    position: absolute;
    inset: 8px;
    border: 1px solid rgba(126, 213, 242, 0.11);
    pointer-events: none;
  }
  .frame-choice {
    border: 1px solid rgba(126, 213, 242, 0.27);
    background: linear-gradient(160deg, rgba(42, 53, 104, 0.94), rgba(19, 29, 72, 0.94));
    transition: border-color 180ms ease, box-shadow 180ms ease;
  }
  .frame-choice:hover:not(:disabled), .frame-choice:focus-visible {
    border-color: #33b4df;
    box-shadow: 0 10px 32px rgba(7, 11, 32, 0.44);
  }
  .booth {
    position: relative;
    isolation: isolate;
    min-height: 100dvh;
  }
  .booth-backdrop {
    position: fixed;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    background: ${EVENT_NAVY};
  }
  .booth-backdrop::before, .booth-backdrop::after {
    content: "";
    position: absolute;
    inset: -9%;
  }
  .booth-backdrop::before {
    background: ${BOTANICAL_TEXTURE};
    animation: contour-drift 24s ease-in-out infinite alternate;
  }
  .booth-backdrop::after {
    background:
      radial-gradient(ellipse at 21% 27%, rgba(36, 170, 216, 0.16), transparent 38%),
      radial-gradient(ellipse at 78% 73%, rgba(64, 90, 158, 0.2), transparent 32%),
      radial-gradient(ellipse at 48% 43%, rgba(12, 22, 56, 0.16), rgba(7, 12, 35, 0.72));
    animation: backdrop-light 19s ease-in-out infinite alternate;
  }
  @keyframes contour-drift {
    from { transform: translate3d(-4%, -2%, 0); }
    to { transform: translate3d(4%, 3%, 0) scale(1.04); }
  }
  @keyframes backdrop-light {
    from { transform: translate3d(-3%, 2%, 0); }
    to { transform: translate3d(4%, -3%, 0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .booth-backdrop::before, .booth-backdrop::after { animation: none; }
  }
  .glow-blob { animation: glow-pulse 5s ease-in-out infinite; }
  ::-webkit-scrollbar { width: 3px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.18); border-radius: 2px; }
`;

const BG = `linear-gradient(#131d4838, #0c1436bc), ${BOTANICAL_TEXTURE} ${EVENT_NAVY}`;

function EventLogo({ className }: { className: string }) {
  return <div role="img" aria-label="We For Us, Season 2" className={className} style={{
    aspectRatio: "265 / 270",
    backgroundImage: `url("${EVENT_ARTWORK}")`,
    backgroundSize: "453.21% 666.67%",
    backgroundPosition: "95.62% 94.64%",
    borderRadius: "6%",
  }} />;
}

// ─── Types ────────────────────────────────────────────────────────────────────

type BoothScreen =
  | "welcome" | "frames"
  | "capture" | "generating"
  | "result" | "thankyou";
type AdminSection = "dashboard" | "templates" | "sessions" | "settings";

// ─── Template Types ───────────────────────────────────────────────────────────

interface FrameConfig {
  shape: "rectangle" | "rounded" | "polaroid";
  borderWidth: number;
  borderColor: string;
  borderRadius: number;
  shadow: boolean;
}

interface LogoConfig {
  url: string | null;
  x: number;
  y: number;
  size: number;
  opacity: number;
  enabled: boolean;
}

const PHOTO_WINDOWS = [47, 258, 469].map(y => ({ x: 29 / 289 * 600, y: y / 865 * 1800, width: 232 / 289 * 600, height: 185 / 865 * 1800 }));

const EVENT_FRAMES: BoothTemplate[] = [
  {
    name: "2R · Three-photo strip",
    image: "/templates/we-for-us-2r-sheet.png",
    width: 1200,
    // The two columns use the same three captures in order.
    windows: [
      { x: 55, y: 93, width: 500, height: 425 },
      { x: 55, y: 553, width: 500, height: 426 },
      { x: 55, y: 1014, width: 500, height: 425 },
      { x: 647, y: 92, width: 500, height: 425 },
      { x: 647, y: 552, width: 500, height: 426 },
      { x: 647, y: 1013, width: 500, height: 426 },
    ],
  },
  {
    name: "4R · Single portrait",
    image: EVENT_ARTWORK,
    width: 1200,
    windows: [{ x: 49 / 1201 * 1200, y: 121, width: 1103 / 1201 * 1200, height: 1241 }],
  },
];

const captureCount = (frame: BoothTemplate) => Math.min(frame.windows.length, 3);

const FIXED_SHEET_FRAME: BoothTemplate = {
  name: "Skitto Yellow and Purple",
  image: "/templates/skitto-4r-bordered.png",
  windows: [
    [95, 91, 551, 501], [95, 593, 551, 1003], [94, 1094, 552, 1506],
    [763, 182, 1137, 571], [763, 660, 1137, 1049], [763, 1139, 1137, 1527],
  ].map(([left, top, right, bottom]) => ({
    x: left - 1, y: top - 1, width: right - left + 2, height: bottom - top + 2,
  })),
};

interface TemplateConfig {
  backgroundImage?: string;
  artworkWidth?: number;
  photoWindows?: PhotoWindow[];
  id: number;
  name: string;
  status: "draft" | "active" | "archived";
  updated: string;
  bg: { type: "gradient" | "solid"; color1: string; color2: string };
  campaignLogo: LogoConfig;
  sponsorLogo: LogoConfig;
  frames: [FrameConfig, FrameConfig, FrameConfig];
  title: string;
  eventName: string;
  footerText: string;
  titleFontSize: number;
  fontFamily: string;
  textAlign: "left" | "center" | "right";
}

function makeDefaultTemplate(name = EVENT_FRAMES[0].name, artwork = EVENT_FRAMES[0]): TemplateConfig {
  const defaultFrame: FrameConfig = { shape: "rectangle", borderWidth: 0, borderColor: "#fff000", borderRadius: 0, shadow: false };
  return {
    backgroundImage: artwork.image,
    artworkWidth: artwork.width,
    photoWindows: artwork.windows,
    id: Date.now(),
    name,
    status: "draft",
    updated: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    bg: { type: "solid", color1: EVENT_NAVY, color2: EVENT_YELLOW },
    campaignLogo: { url: null, x: 150, y: 30, size: 200, opacity: 1, enabled: true },
    sponsorLogo: { url: null, x: 350, y: 1720, size: 150, opacity: 0.8, enabled: true },
    frames: [{ ...defaultFrame }, { ...defaultFrame }, { ...defaultFrame }],
    title: "",
    eventName: "",
    footerText: "",
    titleFontSize: 54,
    fontFamily: "Barlow Condensed",
    textAlign: "center",
  };
}

// ─── Canvas Helpers ───────────────────────────────────────────────────────────

async function buildStrip(photos: string[], template: BoothTemplate): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = FIXED_BUILD ? 1280 : (template.width ?? 600);
  const isTwoStripSheet = template === EVENT_FRAMES[0];
  canvas.height = FIXED_BUILD ? 1875 : isTwoStripSheet ? TWO_STRIP_HEIGHT : 1800;
  const ctx = canvas.getContext("2d")!;
  const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load photo strip image"));
    image.src = src;
  });
  const frame = FIXED_BUILD ? FIXED_SHEET_FRAME : template;
  const [artwork, images] = await Promise.all([
    loadImage(frame.image),
    Promise.all(photos.slice(0, 3).map(loadImage)),
  ]);
  const artworkWidth = FIXED_BUILD ? artwork.naturalWidth : canvas.width;
  const artworkHeight = FIXED_BUILD ? artwork.naturalHeight : canvas.height;
  if (isTwoStripSheet && !FIXED_BUILD) {
    // Extend the navy paper around the artwork while preserving photo proportions.
    ctx.fillStyle = EVENT_NAVY;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(0, (canvas.height - artworkHeight) / 2);
  } else {
    ctx.scale(canvas.width / artworkWidth, canvas.height / artworkHeight);
  }
  ctx.drawImage(artwork, 0, 0, artworkWidth, artworkHeight);
  frame.windows.forEach((opening, index) => {
    const image = images[index % images.length];
    if (!image) return;
    const scale = Math.max(opening.width / image.width, opening.height / image.height);
    const width = image.width * scale, height = image.height * scale;
    ctx.save(); ctx.beginPath();
    ctx.rect(opening.x, opening.y, opening.width, opening.height); ctx.clip();
    ctx.drawImage(image, opening.x + (opening.width - width) / 2, opening.y + (opening.height - height) / 2, width, height);
    ctx.restore();
  });
  return canvas.toDataURL("image/jpeg", FIXED_BUILD ? 1 : 0.95);
}


function Toggle({ defaultOn = false, onChange }: { defaultOn?: boolean; onChange?: (v: boolean) => void }) {
  const [on, setOn] = useState(defaultOn);
  return (
    <button
      onClick={() => { const next = !on; setOn(next); onChange?.(next); }}
      className={`relative w-12 h-6 rounded-full transition-all duration-300 flex-shrink-0 ${
        on ? "bg-cyan-400" : "bg-white/15"
      }`}
    >
      <div
        className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all duration-300 ${
          on ? "left-7" : "left-1"
        }`}
      />
    </button>
  );
}

function StatCard({
  label, value, icon, color,
}: {
  label: string; value: string | number; icon: React.ReactNode; color: string;
}) {
  return (
    <div className="glass rounded-2xl p-5 flex items-center gap-4">
      <div
        className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: color }}
      >
        {icon}
      </div>
      <div>
        <p className="text-white/45 text-xs font-semibold uppercase tracking-wider mb-0.5">{label}</p>
        <p
          className="text-white text-2xl font-black leading-none"
          style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

// ─── POSES ────────────────────────────────────────────────────────────────────

const POSES = [
  { emoji: "😊", text: "Smile naturally!" },
  { emoji: "🤪", text: "Strike a fun pose!" },
  { emoji: "✨", text: "Your signature move!" },
];

// ─── Screen 1 — Welcome ───────────────────────────────────────────────────────

type CaptureMode = "auto" | "manual";

function WelcomeScreen({ onStart, onStartCustom, requesting = false, error, captureMode, onCaptureModeChange, mirrorPhotos, onMirrorPhotosChange, template, onTemplateChange }: { onStart: () => void; onStartCustom: (frame: BoothTemplate) => void; requesting?: boolean; error?: string | null; captureMode: CaptureMode; onCaptureModeChange: (mode: CaptureMode) => void; mirrorPhotos: boolean; onMirrorPhotosChange: (enabled: boolean) => void; template: BoothTemplate | null; onTemplateChange: (template: BoothTemplate | null) => void }) {
  const [draft, setDraft] = useState<BoothTemplate | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [templateSaved, setTemplateSaved] = useState(false);
  const previewConfig = (value: BoothTemplate) => makeDefaultTemplate(value.name, value);
  const uploadTemplate = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setTemplateError(null); setTemplateSaved(false); setTemplateBusy(true);
    try {
      if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("Choose a PNG or JPG image.");
      if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image smaller than 8 MB.");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error("Could not read this image."));
        reader.readAsDataURL(file);
      });
      const image = new Image(); image.src = data; await image.decode();
      if (image.width > 8192 || image.height > 8192 || Math.abs(image.width / image.height - 1 / 3) > 0.015) throw new Error("Use a vertical 1:3 strip image, such as 600 x 1800 px.");
      setDraft({ image: data, name: file.name, windows: PHOTO_WINDOWS.map(frame => ({ ...frame })) });
    } catch (error) { setTemplateError(error instanceof Error ? error.message : "Could not open this image."); }
    finally { setTemplateBusy(false); }
  };
  const applyTemplate = async (value: BoothTemplate | null) => {
    setTemplateError(null); setTemplateBusy(true); setTemplateSaved(false);
    try {
      if (value) validateTemplate(value);
      await saveBoothTemplate(value);
      onTemplateChange(value); setDraft(null); setTemplateSaved(true);
    } catch (error) { setTemplateError(error instanceof Error ? error.message : "Could not save the template."); }
    finally { setTemplateBusy(false); }
  };

  return (
    <div
      className="min-h-dvh relative flex flex-col items-center justify-center px-6 pt-20 pb-10"
    >
      <details className="absolute top-5 right-5 z-30 group">
        <summary
          aria-label="Booth settings"
          title="Booth settings"
          className="ml-auto w-12 h-12 glass rounded-full flex items-center justify-center text-white cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
        >
          <Settings size={22} className="transition-transform group-open:rotate-90" />
        </summary>
        <div className="absolute right-0 top-16 w-80 max-h-[calc(100dvh-7rem)] overflow-y-auto max-w-[calc(100vw-2.5rem)] rounded-2xl border border-white/20 p-5 shadow-xl" style={{ background: "#202e59" }}>
          <fieldset disabled={requesting} className="w-full">
            <legend className="text-white text-sm font-semibold mb-2 flex items-center gap-2"><Settings size={16} /> Capture mode</legend>
            <div className="glass rounded-2xl p-1 flex gap-1">
              {(["auto", "manual"] as const).map(mode => (
                <label key={mode} className={`flex-1 cursor-pointer rounded-xl px-4 py-2 text-center text-sm text-white ${captureMode === mode ? "bg-white/25" : "hover:bg-white/10"}`}>
                  <input type="radio" name="capture-mode" value={mode} checked={captureMode === mode} onChange={() => onCaptureModeChange(mode)} className="sr-only peer" />
                  <span className="peer-focus-visible:outline peer-focus-visible:outline-2 rounded">{mode === "auto" ? "Auto" : "Manual"}</span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-white/75 text-xs">{captureMode === "auto" ? "Each photo is taken automatically after a 3-second countdown." : "Tap the camera button to start each photo's 3-second countdown."}</p>
          </fieldset>
          <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl glass px-3 py-3 text-sm text-white">
            <span>
              <span className="block font-semibold">Mirror photos</span>
              <span className="mt-1 block text-xs text-white/75">Flip the preview and captured photos horizontally.</span>
            </span>
            <input type="checkbox" checked={mirrorPhotos} disabled={requesting} onChange={event => onMirrorPhotosChange(event.target.checked)} className="size-5 shrink-0 accent-cyan-400" />
          </label>
          {!FIXED_BUILD && <fieldset disabled={requesting || templateBusy} className="mt-5 border-t border-white/20 pt-4 text-white">
            <legend className="font-semibold text-sm pt-4">Photo template</legend>
            <p className="text-xs text-white/75 mb-3 break-all">{template?.name || "We For Us frames"}</p>
            <label className="block rounded-xl bg-white/15 px-4 py-3 text-center text-sm cursor-pointer focus-within:outline focus-within:outline-white">
              {templateBusy ? "Please wait..." : "Upload / update template"}
              <input aria-label="Upload photo template" type="file" accept="image/png,image/jpeg" onChange={uploadTemplate} className="sr-only" />
            </label>
            <p className="mt-2 text-xs text-white/65">PNG or JPG, vertical 1:3 strip, up to 8 MB. Three photo openings.</p>
            {draft && <div className="mt-4 space-y-3">
              <p className="text-xs break-all">Preview: {draft.name}</p>
              <div className="flex justify-center"><StripPreview config={previewConfig(draft)} scale={0.18} /></div>
              <p className="text-xs text-white/75">Adjust each photo opening to match your artwork (percent).</p>
              {draft.windows.map((frame, index) => <fieldset key={index} className="rounded-xl bg-white/10 p-3">
                <legend className="text-xs px-1">Photo {index + 1}</legend>
                <div className="grid grid-cols-2 gap-2">{(["x", "y", "width", "height"] as const).map(key => {
                  const dimension = key === "x" || key === "width" ? 600 : 1800;
                  return <label key={key} className="text-xs capitalize">{key}
                    <input aria-label={`Photo ${index + 1} ${key} percent`} type="number" min={0} max={100} step={0.1} value={Math.round(frame[key] / dimension * 1000) / 10} onChange={event => {
                      const value = Number(event.target.value) / 100 * dimension;
                      setDraft(current => current && ({ ...current, windows: current.windows.map((window, i) => i === index ? { ...window, [key]: value } : window) }));
                    }} className="block w-full mt-1 rounded bg-white/15 px-2 py-2 text-white" />
                  </label>;
                })}</div>
              </fieldset>)}
              <button onClick={() => applyTemplate(draft)} className="btn-grad w-full rounded-xl px-4 py-3 text-sm font-semibold">Save template</button>
              <button onClick={() => setDraft(null)} className="w-full py-2 text-sm text-white/75">Cancel upload</button>
            </div>}
            {template && !draft && <>
              <button onClick={() => onStartCustom(template)} className="btn-grad mt-3 w-full rounded-xl px-4 py-3 text-sm font-semibold">Start with custom template</button>
              <button onClick={() => applyTemplate(null)} className="mt-2 w-full py-2 text-sm underline">Reset to default template</button>
            </>}
            {templateError && <p role="alert" className="mt-3 text-xs text-white">{templateError}</p>}
            {templateSaved && <p role="status" className="mt-3 text-xs text-white">Template saved on this device.</p>}
          </fieldset>}

        </div>
      </details>

      <div className="relative z-10 grid w-full max-w-lg items-center gap-8 md:landscape:max-w-5xl md:landscape:grid-cols-2 md:landscape:gap-16">
        <div className="strip-display order-2 flex min-h-80 items-center justify-center gap-3 px-8 py-8 md:landscape:order-1 lg:min-h-[440px]">
          {FIXED_BUILD ? (
            <img src={FIXED_SHEET_FRAME.image} alt="Yellow and purple photo strip sheet" className="w-44 rotate-3 shadow-2xl lg:w-56" />
          ) : (
            <>
              <div className="relative z-10 -rotate-12 shadow-2xl lg:scale-125">
                <StripPreview config={previewConfig(EVENT_FRAMES[1])} scale={0.09} />
              </div>
              <div className="rotate-8 -translate-y-3 shadow-2xl lg:scale-125">
                <StripPreview config={previewConfig(EVENT_FRAMES[0])} scale={0.09} />
              </div>
            </>
          )}
        </div>

        {/* Text + CTA */}
        <div className="order-1 flex flex-col items-center text-center md:landscape:order-2 md:landscape:items-start md:landscape:text-left">
          <EventLogo className="mb-5 w-24 md:w-28" />

          <h1 className="booth-heading mb-4 text-5xl leading-[0.98] text-[#f1faff] md:text-6xl lg:text-7xl">
            Capture the <span className="block text-[#51c5e6]">moment.</span>
          </h1>

          <p className="mb-7 max-w-xs text-sm leading-relaxed text-[#d9e9f8]">
            {FIXED_BUILD ? "Take three photos and get a yellow strip and a purple strip." : "Choose a 2R photo strip or a 4R portrait, then capture and print your photos."}
          </p>



          <button
            onClick={onStart}
            disabled={requesting || templateBusy}
            aria-busy={requesting || templateBusy}
            className="btn-grad flex w-full max-w-xs items-center justify-between gap-6 rounded-lg px-6 py-4 text-sm font-extrabold tracking-widest disabled:opacity-60 md:w-auto md:min-w-52"
          >
            <span>{requesting ? "OPENING CAMERA..." : "START NOW"}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>

          {desktopBooth?.showPhonePrint && (
            <button
              type="button"
              onClick={() => void desktopBooth.showPhonePrint?.()}
              className="glass mt-3 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"
            >
              <Printer size={16} aria-hidden="true" /> Phone printing
            </button>
          )}
          {error && <p role="alert" className="mt-3 text-white text-sm">{error}</p>}
        </div>
      </div>
    </div>
  );
}


function FramePicker({ onSelect, onBack, requesting, error }: {
  onSelect: (frame: BoothTemplate) => void;
  onBack: () => void;
  requesting: boolean;
  error: string | null;
}) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center px-4 py-8 text-white">
      <div className="w-full max-w-2xl">
        <button onClick={onBack} disabled={requesting} className="glass rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-50">← Back</button>
        <h1 className="booth-heading mt-5 text-center text-4xl text-[#f1faff] uppercase sm:text-5xl">CHOOSE YOUR FRAME</h1>
        <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5">
          {EVENT_FRAMES.map(frame => (
            <button key={frame.name} onClick={() => onSelect(frame)} disabled={requesting} className="frame-choice group flex flex-col items-center gap-5 rounded-xl px-1 py-5 text-center focus-visible:outline-2 focus-visible:outline-[#fff44d] disabled:opacity-60 sm:py-7">
              <StripPreview config={makeDefaultTemplate(frame.name, frame)} scale={0.105} />
              <span className="font-semibold text-[#f1faff] group-hover:text-[#fff44d]">{frame.name}</span>
            </button>
          ))}
        </div>
        {requesting && <p role="status" className="mt-4 text-center">Opening camera…</p>}
        {error && <p role="alert" className="mt-4 text-center text-sm">{error}</p>}
      </div>
    </main>
  );
}

function CaptureScreen({
  photoIndex, stream: initialStream, onCapture, captureMode, mirrorPhotos, frame,
}: {
  photoIndex: number;
  captureMode: CaptureMode;
  mirrorPhotos: boolean;
  stream: MediaStream;
  frame: BoothTemplate;
  onCapture: (dataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [photoToReview, setPhotoToReview] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [switching, setSwitching] = useState(false);
  const activeStreamRef = useRef<MediaStream>(initialStream);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Attach stream to video element whenever it changes
  const attachStream = useCallback((stream: MediaStream) => {
    setVideoReady(false);
    activeStreamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, []);

  useEffect(() => {
    attachStream(initialStream);
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
      activeStreamRef.current.getTracks().forEach(track => track.stop());
    };
  }, [initialStream, attachStream]);

  useEffect(() => {
    setCaptured(false);
    setCountdown(null);
  }, [photoIndex]);

  const switchCamera = useCallback(async () => {
    if (switching || countdown !== null || captured) return;
    setSwitching(true);
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      // Stop current tracks
      activeStreamRef.current.getTracks().forEach((t) => t.stop());
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setFacingMode(nextFacing);
      attachStream(newStream);
    } catch {
      // If back camera unavailable, reattach original
      attachStream(activeStreamRef.current);
    } finally {
      setSwitching(false);
    }
  }, [facingMode, switching, countdown, captured, attachStream]);

  const shoot = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setIsFlashing(true);
    setCaptured(true);
    setTimeout(() => setIsFlashing(false), 600);
    const cvs = document.createElement("canvas");
    cvs.width = video.videoWidth || 640;
    cvs.height = video.videoHeight || 480;
    const ctx = cvs.getContext("2d")!;
    if (mirrorPhotos) {
      ctx.translate(cvs.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    const photo = cvs.toDataURL("image/jpeg", 0.9);
    if (captureMode === "manual") setPhotoToReview(photo);
    else onCapture(photo);
  }, [captureMode, mirrorPhotos, onCapture]);

  const retakePhoto = () => {
    setPhotoToReview(null);
    setIsFlashing(false);
    setCaptured(false);
  };

  const usePhoto = () => {
    if (!photoToReview) return;
    setPhotoToReview(null);
    onCapture(photoToReview);
  };

  const startCountdown = useCallback(() => {
    if (countdown !== null || captured || !videoReady || switching) return;
    let c = 3;
    setCountdown(c);
    countdownRef.current = setInterval(() => {
      c--;
      if (c === 0) {
        if (countdownRef.current) clearInterval(countdownRef.current);
        setCountdown(null);
        shoot();
      } else {
        setCountdown(c);
      }
    }, 1000);
  }, [countdown, captured, shoot, videoReady, switching]);

  const shootRef = useRef(shoot);
  shootRef.current = shoot;
  useEffect(() => {
    if (captureMode !== "auto" || !videoReady || captured || switching) return;
    let remaining = 3;
    setCountdown(remaining);
    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining === 0) {
        clearInterval(timer);
        setCountdown(null);
        shootRef.current();
      } else {
        setCountdown(remaining);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [captureMode, videoReady, captured, switching, photoIndex]);

  const pose = POSES[photoIndex];
  const isFront = facingMode === "user";
  const photoCount = captureCount(frame);
  const opening = frame.windows[photoIndex];
  const aspectRatio = opening.width / opening.height;
  const previewMaxWidth = Math.min(54, aspectRatio * 49);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-6 sm:px-8">
      <div className="flex w-full flex-col gap-3" style={{ maxWidth: `min(480px, ${previewMaxWidth}dvh)` }}>
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="glass px-5 py-2 rounded-full">
            <span
              className="text-white font-black text-base tracking-wider"
              style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
            >
              PHOTO {photoIndex + 1} OF {photoCount}
            </span>
          </div>
          <div className="flex gap-2.5" aria-hidden="true">
              {Array.from({ length: photoCount }, (_, i) => (
                <div
                  key={i}
                  className={`w-3.5 h-3.5 rounded-full transition-all duration-300 ${
                    i < photoIndex ? "bg-emerald-400" : i === photoIndex ? "bg-[#fff44d] scale-110" : "bg-white/18"
                  }`}
                />
              ))}
          </div>
        </div>

        {/* Camera feed */}
        <div className="strip-display p-2">
          <div className="relative overflow-hidden bg-[#0c1431]" style={{ aspectRatio }}>
            <video
              ref={videoRef}
              onPlaying={() => setVideoReady(true)}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
              style={{ opacity: switching ? 0.4 : 1, transform: mirrorPhotos ? "scaleX(-1)" : undefined }}
            />

            {/* Switching indicator */}
            {switching && (
              <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                <div className="glass px-4 py-2 rounded-full flex items-center gap-2">
                  <RefreshCw size={14} className="text-white animate-spin" />
                  <span className="text-white text-xs font-semibold">Switching camera…</span>
                </div>
              </div>
            )}

            {photoToReview ? (
              <img src={photoToReview} alt={`Preview of photo ${photoIndex + 1}`} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div
                  className="h-[65%] w-[47%] max-w-44 rounded-full"
                  style={{ border: "2px dashed rgba(255,255,255,0.28)" }}
                />
              </div>
            )}

            {/* Camera label badge */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 glass px-3 py-1 rounded-full pointer-events-none">
              <span className="text-white/50 text-xs font-semibold">{isFront ? "Front Camera" : "Back Camera"}</span>
            </div>

            {/* Flash */}
            {isFlashing && (
              <div className="camera-flash absolute inset-0 bg-white pointer-events-none z-20" />
            )}

            {/* Countdown overlay */}
            {countdown !== null && (
              <div
                className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none"
                style={{ background: "rgba(0,0,0,0.45)" }}
              >
                <span
                  key={countdown}
                  className="count-pop text-[clamp(3rem,12vmin,7rem)] font-black text-white leading-none"
                  style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
                >
                  {countdown}
                </span>
              </div>
            )}

            {/* Captured tick */}
            {captured && !photoToReview && (
              <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none"
                style={{ background: "rgba(0,0,0,0.3)" }}>
                <div className="w-20 h-20 rounded-full bg-emerald-500/90 flex items-center justify-center">
                  <Check size={40} className="text-white" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-col items-center gap-3 pt-1">
          {photoToReview ? (
            <div className="grid w-full grid-cols-2 gap-3">
              <button type="button" onClick={retakePhoto} className="glass rounded-xl px-3 py-3 text-sm font-semibold text-white hover:bg-white/12">
                Retake
              </button>
              <button type="button" onClick={usePhoto} className="btn-grad rounded-xl px-3 py-3 text-sm font-semibold">
                Use photo
              </button>
            </div>
          ) : (
            <>
              <div className="glass rounded-xl px-4 py-2 text-center">
                <span className="text-2xl mr-2">{pose.emoji}</span>
                <span className="text-white font-semibold text-sm">{pose.text}</span>
              </div>

              <div className="flex items-center gap-6">
                {/* Spacer to balance layout */}
                <div className="w-14" />

                <button
                  onClick={startCountdown}
                  disabled={captureMode === "auto" || !videoReady || switching || countdown !== null || captured}
                  aria-label="Take photo with 3-second countdown"
                  className="h-16 w-16 rounded-full flex items-center justify-center disabled:opacity-40 transition-all active:scale-95"
                  style={{
                    background: "linear-gradient(135deg, #73d7f5, #2aa6d1)",
                    boxShadow: "0 0 0 4px rgba(115,215,245,0.24), 0 0 0 10px rgba(115,215,245,0.08)",
                  }}
                >
                  <Camera size={30} className="text-[#101a3b]" />
                </button>

                {/* Camera flip button (bottom row, larger touch target) */}
                <button
                  onClick={switchCamera}
                  disabled={switching || countdown !== null || captured}
                  title={isFront ? "Switch to back camera" : "Switch to front camera"}
                  className="w-14 h-14 glass rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/12 active:scale-90 transition-all disabled:opacity-30"
                >
                  <RefreshCw size={20} className={switching ? "animate-spin" : ""} />
                </button>
              </div>

              <p className="text-center text-xs text-white/65">{captureMode === "auto" ? "Auto capture: get ready for the next photo" : "Tap to start 3-second countdown"}</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

// ─── Screen 5 — Generating ───────────────────────────────────────────────────

function GeneratingScreen({ photos, frame }: { photos: string[]; frame: BoothTemplate }) {
  const [progress, setProgress] = useState(0);
  const labels = ["Analyzing photos…", "Applying template…", "Adding branding…", "Almost ready!"];
  const labelIdx = Math.min(Math.floor(progress / 30), 3);

  useEffect(() => {
    let p = 0;
    const t = setInterval(() => {
      p += Math.random() * 14 + 4;
      if (p >= 100) { p = 100; clearInterval(t); }
      setProgress(Math.min(p, 100));
    }, 380);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 py-12"
    >
      {!FIXED_BUILD && <div className="strip-enter mb-8 shadow-2xl">
        <StripPreview config={makeDefaultTemplate(frame.name, frame)} scale={0.17} photos={photos} />
      </div>}

      <h2
        className="booth-heading mb-2 text-center text-4xl text-[#f1faff]"
      >
        CREATING YOUR STRIP
      </h2>
      <p className="text-white/55 mb-9 text-sm">{labels[labelIdx]}</p>

      <div className="w-full max-w-xs">
        <div className="h-2 bg-white/10 rounded-full overflow-hidden mb-2">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progress}%`,
              background: EVENT_YELLOW,
            }}
          />
        </div>
        <div className="flex justify-between text-white/35 text-xs">
          <span>Processing</span>
          <span>{Math.round(progress)}%</span>
        </div>
      </div>
    </div>
  );
}

// ─── Screen 7 — Result ───────────────────────────────────────────────────────

function ResultScreen({
  stripUrl, userName, isPortrait, isPrintSheet, onDownload, onNext,
}: {
  stripUrl: string; userName: string; isPortrait: boolean; isPrintSheet: boolean; onDownload: () => void; onNext: () => void;
}) {
  const isTwoStripSheet = !FIXED_BUILD && isPrintSheet && !isPortrait;
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const handlePrint = async () => {
    if (printing) return;
    setPrinting(true);
    setPrintError(null);
    try {
      const image = new Image();
      image.src = stripUrl;
      await image.decode();
      if (androidBooth) {
        androidBooth.printSheet(stripUrl);
      } else if (IS_DESKTOP) {
        if (!desktopBooth) throw new Error("Please use the updated desktop app to print.");
        await desktopBooth.printStrip(stripUrl);
      } else {
        await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>("#photo-strip-print img"), image => image.decode()));
        window.print();
      }
    } catch (error) { setPrintError(error instanceof Error ? error.message : "Unable to print. Please check your printer and try again."); }
    finally { setPrinting(false); }
  };
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 py-10"
    >
      <div className="mb-8 text-center">
        <h2
          className="booth-heading text-4xl text-[#f1faff] sm:text-5xl"
        >
          {userName
            ? `LOOKING GREAT, ${userName.split(" ")[0].toUpperCase()}!`
            : isPortrait ? "PORTRAIT READY!" : "PHOTO STRIP READY!"}
        </h2>
      </div>

      <div className="flex w-full max-w-xl flex-col items-center justify-center gap-7 sm:landscape:flex-row sm:landscape:items-start">
        {/* Strip */}
        <div className="strip-display strip-enter flex-shrink-0 p-5">
          <img
            src={stripUrl}
            alt={isPortrait ? "Your 4R portrait" : isPrintSheet ? "Your two 2R photo strips" : "Your photo strip"}
            className={`${FIXED_BUILD || isPrintSheet ? "w-64" : "w-36"} max-w-full`}
            style={{
              boxShadow: "0 36px 72px rgba(0,0,0,0.65), 0 0 0 3px rgba(255,255,255,0.1)",
              transform: "rotate(-2.5deg)",
            }}
          />
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-4 w-full max-w-xs">


          {!FIXED_BUILD && !androidBooth && <button
            onClick={onDownload}
            className="btn-grad py-4 rounded-2xl font-black flex items-center justify-center gap-2"
            style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
          >
            <Download size={20} /> DOWNLOAD
          </button>}

          <button
            onClick={handlePrint}
            disabled={printing}
            aria-busy={printing}
            className="glass py-3 rounded-2xl text-white/75 font-bold flex items-center justify-center gap-2 hover:bg-white/10 transition-colors text-sm"
          >
            <Printer size={17} /> {printing ? "Opening printer..." : "Print Photo"}
          </button>
          <p className="text-white/75 text-xs text-center">
            {isPortrait ? "One portrait on a 4 × 6-inch sheet." : FIXED_BUILD ? "One yellow strip and one purple strip on a 6.3 × 4.3-inch sheet. Cut down the middle." : isTwoStripSheet ? "Two 2 × 6.3-inch strips on one 4 × 6.3-inch sheet. Cut down the middle." : "Two 2 × 6-inch strips on one 4 × 6-inch sheet. Cut down the middle."}
          </p>

          {printError && <p role="alert" className="text-white text-sm">{printError}</p>}

          <button
            onClick={onNext}
            className="text-white/40 text-sm text-center hover:text-white/70 transition-colors py-1.5"
          >
            Take New Photos ↩
          </button>
        </div>
      </div>
      {createPortal(<div id="photo-strip-print">{isTwoStripSheet && <style>{`@media print {
        @page { size: 4in 6.3in; margin: 0; }
        body > #photo-strip-print, #photo-strip-print img.event-sheet { height: 6.3in; }
      }`}</style>}<img className={FIXED_BUILD ? "full-sheet" : isPrintSheet ? "event-sheet" : undefined} src={stripUrl} alt="Printable photo strip, copy 1" />{!FIXED_BUILD && !isPrintSheet && <img src={stripUrl} alt="Printable photo strip, copy 2" />}</div>, document.body)}
    </div>
  );
}

// ─── Screen 8 — Thank You ─────────────────────────────────────────────────────

function ThankYouScreen({ onReset, stripUrl }: { onReset: () => void; stripUrl: string }) {
  const [timer, setTimer] = useState(15);

  useEffect(() => {
    const t = setInterval(() => {
      setTimer((p) => {
        if (p <= 1) { clearInterval(t); onReset(); return 0; }
        return p - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [onReset]);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 text-center"
    >
      <h2
        className="booth-heading mb-3 text-5xl text-[#f1faff]"
      >
        THANK YOU!
      </h2>
      {stripUrl && (
        <img
          src={stripUrl}
          alt="Your strip preview"
          className="mb-8 mt-3 w-24"
          style={{ transform: "rotate(3deg)", boxShadow: "0 16px 40px rgba(0,0,0,0.55)" }}
        />
      )}

      <button
        onClick={onReset}
        className="btn-grad px-10 py-4 rounded-2xl font-black text-xl mb-8"
        style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
      >
        TAKE NEW PHOTOS
      </button>

      <p className="text-white/30 text-sm">
        Auto-resetting in{" "}
        <span className="text-white/60 font-bold tabular-nums">{timer}s</span>
      </p>
    </div>
  );
}

// ─── Template Editor Helpers ──────────────────────────────────────────────────

function SliderField({
  label, min, max, step = 1, value, onChange, display,
}: {
  label: string; min: number; max: number; step?: number;
  value: number; onChange: (v: number) => void; display?: (v: number) => string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-white/50 text-xs">{label}</label>
        <span className="text-white/65 text-xs font-mono tabular-nums">{display ? display(value) : value}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
        style={{ accentColor: "#2387aa" }}
      />
    </div>
  );
}

function EditorTextInput({
  label, value, onChange, placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  return (
    <div>
      <label className="text-white/50 text-xs mb-1.5 block">{label}</label>
      <input
        value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full bg-white/8 border border-white/12 rounded-xl px-3 py-2.5 text-white text-sm outline-none focus:border-cyan-400 transition-colors placeholder:text-white/20"
      />
    </div>
  );
}

// ─── Strip Live Preview ───────────────────────────────────────────────────────

const SAMPLE_PHOTOS = [
  "/samples/photo-1.jpg",
  "/samples/photo-2.jpg",
  "/samples/photo-3.jpg",
];

function StripPreview({ config, scale = 0.3, photos = SAMPLE_PHOTOS }: { config: TemplateConfig; scale?: number; photos?: string[] }) {
  const W = config.artworkWidth ?? 600, H = 1800;
  const sW = W * scale, sH = H * scale;

  const bgStyle: React.CSSProperties =
    config.bg.type === "gradient"
      ? { background: `linear-gradient(180deg, ${config.bg.color1} 0%, ${config.bg.color2} 100%)` }
      : { background: config.bg.color1 };

  return (
    <div style={{ width: sW, height: sH, position: "relative", overflow: "hidden", flexShrink: 0, ...bgStyle, ...(config.backgroundImage ? { backgroundImage: `url(${config.backgroundImage})`, backgroundSize: "100% 100%" } : {}) }}>
      {/* Title */}
      {config.title && (
        <div style={{
          textAlign: config.textAlign as React.CSSProperties["textAlign"],
          color: "white",
          fontFamily: `'${config.fontFamily}', 'Arial Narrow', Arial`,
          fontSize: config.titleFontSize * scale,
          fontWeight: 900,
          paddingTop: 18 * scale,
          paddingLeft: 20 * scale,
          paddingRight: 20 * scale,
          lineHeight: 1.15,
        }}>
          {config.title}
        </div>
      )}

      {config.eventName && (
        <div style={{
          textAlign: config.textAlign as React.CSSProperties["textAlign"],
          color: "rgba(255,255,255,0.58)",
          fontSize: 21 * scale,
          paddingLeft: 20 * scale,
          paddingRight: 20 * scale,
          marginTop: 3 * scale,
        }}>
          {config.eventName}
        </div>
      )}

      {/* Photo frames */}
      {(config.photoWindows ?? config.frames).map((_, i) => {
        const frame = config.frames[i % 3];
        const photo = photos[i % 3];
        const isPolaroid = frame.shape === "polaroid";
        const window = config.backgroundImage ? (config.photoWindows || PHOTO_WINDOWS)[i] : { x: 48, y: 140 + i * 510, width: 504, height: 460 };
        const fx = window.x * scale, fy = window.y * scale;
        const fw = window.width * scale, fh = window.height * scale;
        const photoH = isPolaroid ? fh * 0.82 : fh;

        return (
          <div key={i} style={{
            position: "absolute", left: fx, top: fy, width: fw, height: fh,
            background: isPolaroid ? "white" : "transparent",
            borderRadius: frame.shape === "rounded" ? frame.borderRadius * scale : isPolaroid ? 4 * scale : 0,
            boxShadow: frame.shadow ? `0 ${8 * scale}px ${18 * scale}px rgba(0,0,0,0.4)` : "none",
            overflow: "hidden",
            border: !isPolaroid ? `${frame.borderWidth * scale}px solid ${frame.borderColor}` : `${2 * scale}px solid white`,
          }}>
            {photo && <img src={photo} alt="" style={{ width: "100%", height: photoH, objectFit: "cover", display: "block" }} />}
            {isPolaroid && (
              <div style={{
                height: fh - photoH, display: "flex", alignItems: "center", justifyContent: "center",
                color: "#555", fontSize: 11 * scale, fontWeight: 700,
              }}>
                Photo {i + 1}
              </div>
            )}
          </div>
        );
      })}

      {/* Campaign logo */}
      {config.campaignLogo.enabled && config.campaignLogo.url && (
        <img src={config.campaignLogo.url} alt="Campaign logo" style={{
          position: "absolute",
          left: config.campaignLogo.x * scale, top: config.campaignLogo.y * scale,
          width: config.campaignLogo.size * scale, opacity: config.campaignLogo.opacity, objectFit: "contain",
        }} />
      )}

      {/* Sponsor logo */}
      {config.sponsorLogo.enabled && config.sponsorLogo.url && (
        <img src={config.sponsorLogo.url} alt="Sponsor logo" style={{
          position: "absolute",
          left: config.sponsorLogo.x * scale, top: config.sponsorLogo.y * scale,
          width: config.sponsorLogo.size * scale, opacity: config.sponsorLogo.opacity, objectFit: "contain",
        }} />
      )}

      {/* Footer */}
      {config.footerText && (
        <div style={{
          position: "absolute", bottom: 22 * scale, left: 0, right: 0,
          textAlign: config.textAlign as React.CSSProperties["textAlign"],
          color: "rgba(255,255,255,0.52)", fontSize: 18 * scale,
          paddingLeft: 30 * scale, paddingRight: 30 * scale,
        }}>
          {config.footerText}
        </div>
      )}
    </div>
  );
}

// ─── Template Editor ──────────────────────────────────────────────────────────

type EditorTab = "background" | "logos" | "frames" | "text";

const BG_PRESETS = [
  { color1: "#202e59", color2: "#D97593" },
  { color1: "#0F172A", color2: "#1E3A5F" },
  { color1: "#14532D", color2: "#166534" },
  { color1: "#7F1D1D", color2: "#450A0A" },
  { color1: "#1C1917", color2: "#44403C" },
  { color1: "#312E81", color2: "#644ba4" },
];

function TemplateEditor({
  initial, onSave, onBack,
}: {
  initial: TemplateConfig;
  onSave: (t: TemplateConfig) => void;
  onBack: () => void;
}) {
  const [config, setConfig] = useState<TemplateConfig>(initial);
  const [activeTab, setActiveTab] = useState<EditorTab>("background");
  const campaignLogoRef = useRef<HTMLInputElement>(null);
  const sponsorLogoRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<TemplateConfig>) => setConfig((p) => ({ ...p, ...patch }));
  const updateBg = (patch: Partial<TemplateConfig["bg"]>) => setConfig((p) => ({ ...p, bg: { ...p.bg, ...patch } }));
  const updateLogo = (field: "campaignLogo" | "sponsorLogo", patch: Partial<LogoConfig>) =>
    setConfig((p) => ({ ...p, [field]: { ...p[field], ...patch } }));
  const updateFrame = (i: number, patch: Partial<FrameConfig>) =>
    setConfig((p) => {
      const frames = [...p.frames] as [FrameConfig, FrameConfig, FrameConfig];
      frames[i] = { ...frames[i], ...patch };
      return { ...p, frames };
    });
  const applyFrameToAll = (i: number) =>
    setConfig((p) => ({ ...p, frames: [p.frames[i], p.frames[i], p.frames[i]] }));

  const handleLogoUpload = (field: "campaignLogo" | "sponsorLogo") =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => updateLogo(field, { url: ev.target?.result as string });
      reader.readAsDataURL(file);
    };

  const tabs: { id: EditorTab; label: string }[] = [
    { id: "background", label: "Background" },
    { id: "logos", label: "Logos" },
    { id: "frames", label: "Frames" },
    { id: "text", label: "Text" },
  ];

  const statusCls = config.status === "active"
    ? "bg-emerald-500/20 text-emerald-400"
    : config.status === "archived"
      ? "bg-white/10 text-white/40"
      : "bg-amber-500/20 text-amber-400";

  return (
    <div className="min-h-screen flex flex-col" style={{ background: EVENT_NAVY }}>
      {/* Top bar */}
      <div
        className="flex items-center gap-3 px-5 py-3.5 flex-shrink-0"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
      >
        <button onClick={onBack} className="text-white/45 hover:text-white transition-colors text-sm whitespace-nowrap flex items-center gap-1.5">
          ← Templates
        </button>
        <input
          value={config.name}
          onChange={(e) => update({ name: e.target.value })}
          className="flex-1 bg-white/6 border border-white/12 rounded-xl px-4 py-2 text-white font-bold outline-none focus:border-cyan-400 transition-colors text-sm min-w-0"
          placeholder="Template name"
        />
        <span className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${statusCls}`}>
          {config.status.toUpperCase()}
        </span>
        <button
          onClick={() => onSave({ ...config, status: "draft", updated: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) })}
          className="glass px-4 py-2 rounded-xl text-white/65 text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap hidden sm:block"
        >
          Save Draft
        </button>
        <button
          onClick={() => onSave({ ...config, status: "active", updated: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) })}
          className="btn-grad px-4 py-2 rounded-xl text-white text-sm font-bold whitespace-nowrap"
        >
          Publish
        </button>
      </div>

      {/* Body: controls | preview */}
      <div className="flex-1 flex overflow-hidden">

        {/* Controls panel */}
        <div
          className="w-72 flex-shrink-0 flex flex-col overflow-hidden"
          style={{ borderRight: "1px solid rgba(255,255,255,0.08)" }}
        >
          {/* Tab bar */}
          <div className="flex flex-shrink-0" style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex-1 py-3 text-xs font-bold uppercase tracking-wide transition-colors ${
                  activeTab === t.id
                    ? "text-cyan-400 border-b-2 border-cyan-400"
                    : "text-white/35 hover:text-white/65"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Scrollable controls */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5">

            {/* ── Background ── */}
            {activeTab === "background" && (
              <>
                <div>
                  <label className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-2.5 block">Type</label>
                  <div className="flex gap-2">
                    {(["gradient", "solid"] as const).map((t) => (
                      <button key={t} onClick={() => updateBg({ type: t })}
                        className={`flex-1 py-2.5 rounded-xl text-sm font-bold capitalize transition-all ${
                          config.bg.type === t ? "btn-grad text-white" : "glass text-white/45 hover:text-white/75"
                        }`}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-2.5 block">Presets</label>
                  <div className="grid grid-cols-3 gap-2">
                    {BG_PRESETS.map((p, i) => (
                      <button key={i} onClick={() => updateBg({ type: "gradient", color1: p.color1, color2: p.color2 })}
                        className="h-11 rounded-xl transition-all hover:scale-105 active:scale-95"
                        style={{
                          background: `linear-gradient(135deg, ${p.color1}, ${p.color2})`,
                          outline: config.bg.color1 === p.color1 && config.bg.color2 === p.color2 ? "2px solid white" : "none",
                          outlineOffset: 2,
                        }} />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-white/50 text-xs mb-2 block">{config.bg.type === "gradient" ? "Start Color" : "Color"}</label>
                  <div className="flex items-center gap-3">
                    <input type="color" value={config.bg.color1} onChange={(e) => updateBg({ color1: e.target.value })}
                      className="w-11 h-9 rounded-lg border-0 cursor-pointer p-0.5 bg-white/10" />
                    <input value={config.bg.color1} onChange={(e) => updateBg({ color1: e.target.value })}
                      className="flex-1 bg-white/8 border border-white/12 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-cyan-400 font-mono uppercase" />
                  </div>
                </div>

                {config.bg.type === "gradient" && (
                  <div>
                    <label className="text-white/50 text-xs mb-2 block">End Color</label>
                    <div className="flex items-center gap-3">
                      <input type="color" value={config.bg.color2} onChange={(e) => updateBg({ color2: e.target.value })}
                        className="w-11 h-9 rounded-lg border-0 cursor-pointer p-0.5 bg-white/10" />
                      <input value={config.bg.color2} onChange={(e) => updateBg({ color2: e.target.value })}
                        className="flex-1 bg-white/8 border border-white/12 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-cyan-400 font-mono uppercase" />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ── Logos ── */}
            {activeTab === "logos" && (
              <>
                {(["campaignLogo", "sponsorLogo"] as const).map((field) => {
                  const logo = config[field];
                  const label = field === "campaignLogo" ? "Campaign Logo" : "Sponsor Logo";
                  const fileRef = field === "campaignLogo" ? campaignLogoRef : sponsorLogoRef;
                  return (
                    <div key={field} className="glass rounded-2xl p-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-white font-semibold text-sm">{label}</span>
                        <Toggle defaultOn={logo.enabled} onChange={(v) => updateLogo(field, { enabled: v })} />
                      </div>

                      {/* Upload zone */}
                      <div
                        onClick={() => fileRef.current?.click()}
                        className="relative h-20 rounded-xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-colors hover:border-cyan-400/50"
                        style={{ borderColor: logo.url ? "rgba(213,21,128,0.4)" : "rgba(255,255,255,0.18)" }}
                      >
                        {logo.url ? (
                          <>
                            <img src={logo.url} alt="" className="max-h-14 max-w-full object-contain" />
                            <div className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 rounded-xl flex items-center justify-center transition-opacity">
                              <span className="text-white text-xs font-bold">Replace</span>
                            </div>
                          </>
                        ) : (
                          <>
                            <Film size={18} className="text-white/28 mb-1" />
                            <span className="text-white/35 text-xs">Upload PNG / SVG</span>
                          </>
                        )}
                        <input ref={fileRef} type="file" accept="image/png,image/svg+xml,image/*"
                          className="hidden" onChange={handleLogoUpload(field)} />
                      </div>

                      {logo.url && (
                        <div className="space-y-3">
                          <SliderField label="Size (px)" min={40} max={400} value={logo.size}
                            onChange={(v) => updateLogo(field, { size: v })} display={(v) => `${v}px`} />
                          <SliderField label="Position X" min={0} max={550} value={logo.x}
                            onChange={(v) => updateLogo(field, { x: v })} />
                          <SliderField label="Position Y" min={0} max={1750} value={logo.y}
                            onChange={(v) => updateLogo(field, { y: v })} />
                          <SliderField label="Opacity" min={0} max={1} step={0.05} value={logo.opacity}
                            onChange={(v) => updateLogo(field, { opacity: v })} display={(v) => `${Math.round(v * 100)}%`} />
                          <button onClick={() => updateLogo(field, { url: null })}
                            className="w-full py-2 rounded-xl text-red-400 text-xs font-semibold glass hover:bg-red-500/10 transition-colors">
                            Remove Logo
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {/* ── Frames ── */}
            {activeTab === "frames" && (
              <>
                {([0, 1, 2] as const).map((i) => {
                  const frame = config.frames[i];
                  return (
                    <div key={i} className="glass rounded-2xl p-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-white font-semibold text-sm">Frame {i + 1}</span>
                        <button onClick={() => applyFrameToAll(i)}
                          className="text-cyan-400 text-xs font-semibold hover:text-cyan-300 transition-colors">
                          Apply to all
                        </button>
                      </div>

                      <div>
                        <label className="text-white/50 text-xs mb-2 block">Shape</label>
                        <div className="flex gap-1.5">
                          {(["rectangle", "rounded", "polaroid"] as const).map((s) => (
                            <button key={s} onClick={() => updateFrame(i, { shape: s })}
                              className={`flex-1 py-2 rounded-lg text-xs font-bold capitalize transition-all ${
                                frame.shape === s ? "btn-grad text-white" : "glass text-white/45 hover:text-white/75"
                              }`}>
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>

                      <SliderField label="Border Width" min={0} max={20} value={frame.borderWidth}
                        onChange={(v) => updateFrame(i, { borderWidth: v })} display={(v) => `${v}px`} />

                      <div>
                        <label className="text-white/50 text-xs mb-2 block">Border Color</label>
                        <div className="flex items-center gap-3">
                          <input type="color" value={frame.borderColor}
                            onChange={(e) => updateFrame(i, { borderColor: e.target.value })}
                            className="w-11 h-9 rounded-lg border-0 cursor-pointer p-0.5 bg-white/10" />
                          <input value={frame.borderColor}
                            onChange={(e) => updateFrame(i, { borderColor: e.target.value })}
                            className="flex-1 bg-white/8 border border-white/12 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-cyan-400 font-mono uppercase" />
                        </div>
                      </div>

                      {frame.shape === "rounded" && (
                        <SliderField label="Corner Radius" min={0} max={40} value={frame.borderRadius}
                          onChange={(v) => updateFrame(i, { borderRadius: v })} display={(v) => `${v}px`} />
                      )}

                      <div className="flex items-center justify-between">
                        <label className="text-white/50 text-xs">Drop Shadow</label>
                        <Toggle defaultOn={frame.shadow} onChange={(v) => updateFrame(i, { shadow: v })} />
                      </div>
                    </div>
                  );
                })}
              </>
            )}

            {/* ── Text ── */}
            {activeTab === "text" && (
              <div className="space-y-4">
                <EditorTextInput label="Campaign Title" value={config.title}
                  onChange={(v) => update({ title: v })} placeholder="✦ PHOTO BOOTH ✦" />
                <EditorTextInput label="Event Name" value={config.eventName}
                  onChange={(v) => update({ eventName: v })} placeholder="Summer Event 2025" />
                <EditorTextInput label="Footer Text" value={config.footerText}
                  onChange={(v) => update({ footerText: v })} placeholder="photobooth.app" />

                <SliderField label="Title Size" min={24} max={80} value={config.titleFontSize}
                  onChange={(v) => update({ titleFontSize: v })} display={(v) => `${v}px`} />

                <div>
                  <label className="text-white/50 text-xs mb-2.5 block">Font</label>
                  <div className="space-y-1.5">
                    {[
                      { name: "Barlow Condensed", label: "Barlow Condensed" },
                      { name: "Bebas Neue",        label: "Bebas Neue" },
                      { name: "Anton",             label: "Anton" },
                      { name: "Oswald",            label: "Oswald" },
                      { name: "Playfair Display",  label: "Playfair Display" },
                      { name: "Montserrat",        label: "Montserrat" },
                      { name: "Pacifico",          label: "Pacifico" },
                      { name: "Righteous",         label: "Righteous" },
                      { name: "Abril Fatface",     label: "Abril Fatface" },
                      { name: "Black Ops One",     label: "Black Ops One" },
                    ].map((f) => (
                      <button
                        key={f.name}
                        onClick={() => update({ fontFamily: f.name })}
                        className={`w-full px-4 py-2.5 rounded-xl text-left transition-all flex items-center justify-between gap-3 ${
                          config.fontFamily === f.name
                            ? "btn-grad text-white"
                            : "glass text-white/60 hover:text-white hover:bg-white/8"
                        }`}
                      >
                        <span style={{ fontFamily: `'${f.name}', sans-serif`, fontSize: 18, lineHeight: 1 }}>
                          {f.label}
                        </span>
                        {config.fontFamily === f.name && <Check size={13} className="flex-shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-white/50 text-xs mb-2 block">Alignment</label>
                  <div className="flex gap-2">
                    {(["left", "center", "right"] as const).map((a) => (
                      <button key={a} onClick={() => update({ textAlign: a })}
                        className={`flex-1 py-2.5 rounded-lg text-xs font-bold capitalize transition-all ${
                          config.textAlign === a ? "btn-grad text-white" : "glass text-white/45 hover:text-white/75"
                        }`}>
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Preview */}
        <div className="flex-1 flex flex-col items-center justify-start overflow-y-auto py-8 px-6 gap-4">
          <p className="text-white/30 text-xs uppercase tracking-widest font-semibold">Live Preview</p>
          <div style={{
            borderRadius: 10, overflow: "hidden",
            boxShadow: "0 32px 80px rgba(0,0,0,0.7), 0 0 0 2px rgba(255,255,255,0.08)",
          }}>
            <StripPreview config={config} scale={0.28} />
          </div>
          <p className="text-white/22 text-xs">600 × 1800 px — shown at 28%</p>
        </div>
      </div>
    </div>
  );
}

// ─── Admin Login ──────────────────────────────────────────────────────────────

function AdminLogin({ onLogin, onBack }: { onLogin: () => void; onBack?: () => void }) {
  const [email, setEmail] = useState("admin@photobooth.app");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.login(email, password);
      onLogin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center px-6"
      style={{ background: BG }}
    >
      {onBack && (
        <button
          onClick={onBack}
          className="absolute top-5 left-5 text-white/40 hover:text-white transition-colors text-sm"
        >
          ← Booth
        </button>
      )}

      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <EventLogo className="mx-auto mb-6 w-28" />
          <div className="inline-flex items-center gap-2 glass px-5 py-2 rounded-full mb-6">
            <Settings size={15} className="text-cyan-400" />
            <span className="text-white font-black tracking-widest text-sm">ADMIN PANEL</span>
          </div>
          <h1
            className="text-4xl font-black text-white"
            style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
          >
            WELCOME BACK
          </h1>
          <p className="text-white/45 mt-1 text-sm">Sign in to manage your photo booth</p>
        </div>

        <form onSubmit={submit} className="glass-strong rounded-3xl p-8 space-y-5">
          <div>
            <label className="text-white/65 text-sm font-semibold mb-2 block">Email</label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              className="w-full bg-white/8 border border-white/12 rounded-xl px-4 py-4 text-white placeholder:text-white/22 outline-none focus:border-cyan-400 transition-colors text-sm"
            />
          </div>
          <div>
            <label className="text-white/65 text-sm font-semibold mb-2 block">Password</label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              placeholder="Enter any password to demo"
              className="w-full bg-white/8 border border-white/12 rounded-xl px-4 py-4 text-white placeholder:text-white/22 outline-none focus:border-cyan-400 transition-colors text-sm"
            />
          </div>
          <button type="button" className="text-cyan-400 text-sm hover:text-cyan-300 transition-colors">
            Forgot password?
          </button>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="btn-grad w-full py-4 rounded-xl text-white font-black text-lg disabled:opacity-55 flex items-center justify-center gap-2"
            style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
          >
            {loading ? <><RefreshCw size={18} className="animate-spin" /> SIGNING IN…</> : "SIGN IN"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Admin Dashboard Data ─────────────────────────────────────────────────────

// ─── Admin Dashboard ──────────────────────────────────────────────────────────

const DEFAULT_SETTINGS: Record<string, string | boolean> = {
  boothName: "Summer Event Photo Booth 2025", defaultLanguage: "English",
  countdownDuration: "3", autoResetDuration: "15", userInformationForm: true,
  downloadButton: true, printOption: true,
  outputResolution: "600 × 1800 px",
  imageQuality: "High (95%)", photoRetention: "30 days",
};

function SettingsPanel() {
  const [values, setValues] = useState(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.settings().then((data) => setValues((current) => ({ ...current, ...data }))).catch(console.error);
  }, []);
  const update = (key: string, value: string | boolean) => {
    setSaved(false);
    setValues((current) => ({ ...current, [key]: value }));
  };
  const groups = [
    ["Booth Configuration", [["boothName", "Booth Name"], ["defaultLanguage", "Default Language"], ["countdownDuration", "Countdown Duration"], ["autoResetDuration", "Auto-reset Duration"]]],
    ["Features", [["userInformationForm", "User Information Form"], ["downloadButton", "Download Button"], ["printOption", "Print Option"]]],
    ["Image Output", [["outputResolution", "Output Resolution"], ["imageQuality", "Image Quality"], ["photoRetention", "Photo Retention"]]],
  ] as const;
  return (
    <div className="max-w-xl space-y-6">
      {groups.map(([title, fields]) => (
        <div key={title} className="glass rounded-2xl p-6">
          <h3 className="text-white font-bold mb-5 text-sm uppercase tracking-wider text-white/70">{title}</h3>
          <div className="space-y-4">
            {fields.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-6">
                <label className="text-white/65 text-sm">{label}</label>
                {typeof values[key] === "boolean" ? (
                  <Toggle key={`${key}-${values[key]}`} defaultOn={values[key] as boolean} onChange={(value) => update(key, value)} />
                ) : (
                  <input value={values[key] as string} onChange={(event) => update(key, event.target.value)}
                    className="bg-white/8 border border-white/10 rounded-lg px-3 py-2 text-white text-sm outline-none focus:border-cyan-400 transition-colors w-44 text-right" />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <button onClick={async () => { await api.saveSettings(values); setSaved(true); }}
        className="btn-grad px-6 py-3 rounded-xl text-white font-bold text-sm">
        {saved ? "Settings Saved" : "Save Settings"}
      </button>
    </div>
  );
}

function AdminDashboard({
  section, onSection, onLogout,
}: {
  section: AdminSection;
  onSection: (s: AdminSection) => void;
  onLogout: () => void;
}) {
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateConfig[]>([]);
  const [sessions, setSessions] = useState<ApiSession[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<TemplateConfig | null>(null);

  const refreshData = useCallback(async () => {
    let [savedTemplates, savedSessions] = await Promise.all([api.templates(), api.sessions()]);
    setTemplates(savedTemplates as TemplateConfig[]);
    setSessions(savedSessions);
  }, []);

  useEffect(() => {
    refreshData().catch(console.error);
  }, [refreshData]);

  const handleSaveTemplate = async (saved: TemplateConfig) => {
    await api.saveTemplate(saved);
    await refreshData();
    setEditingTemplate(null);
  };

  const handleActivate = async (id: number) => {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    await api.saveTemplate({ ...template, status: "active" });
    await refreshData();
  };

  const handleDuplicate = async (t: TemplateConfig) => {
    const clone: TemplateConfig = {
      ...t,
      id: Date.now(),
      name: `${t.name} (copy)`,
      status: "draft",
      updated: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    };
    await api.saveTemplate(clone);
    await refreshData();
  };

  const handleDeleteTemplate = async (id: number) => {
    await api.deleteTemplate(id);
    await refreshData();
  };

  // Show editor full-screen when editing
  if (editingTemplate !== null) {
    return (
      <>
        <style>{STYLES}</style>
        <TemplateEditor
          initial={editingTemplate}
          onSave={handleSaveTemplate}
          onBack={() => setEditingTemplate(null)}
        />
      </>
    );
  }

  const navItems: { id: AdminSection; label: string; icon: React.ReactNode }[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { id: "templates", label: "Templates", icon: <Film size={18} /> },
    { id: "sessions", label: "Sessions", icon: <Users size={18} /> },
    { id: "settings", label: "Settings", icon: <Settings size={18} /> },
  ];

  const filtered = sessions.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.id.toLowerCase().includes(search.toLowerCase()),
  );
  const todayKey = new Date().toDateString();
  const chartData = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - offset));
    return {
      day: date.toLocaleDateString(undefined, { weekday: "short" }),
      sessions: sessions.filter((item) => new Date(item.time).toDateString() === date.toDateString()).length,
    };
  });
  const activeTemplate = templates.find((template) => template.status === "active");

  const statusCls = (s: string) =>
    s === "downloaded"
      ? "bg-emerald-500/18 text-emerald-400"
      : s === "printed"
        ? "bg-blue-500/18 text-blue-400"
        : "bg-amber-500/18 text-amber-400";

  return (
    <div className="min-h-screen flex" style={{ background: EVENT_NAVY }}>
      {/* Sidebar backdrop on mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 flex flex-col transition-transform duration-300 lg:relative lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{
          background: "rgba(38,25,73,0.97)",
          backdropFilter: "blur(24px)",
          borderRight: "1px solid rgba(255,255,255,0.07)",
        }}
      >
        <div className="p-5 border-b border-white/7">
          <div className="flex items-center gap-3">
            <div>
              <EventLogo className="mb-2 w-24" />
              <p className="text-white/65 text-xs">PhotoBooth Admin Panel</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => { onSection(item.id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all text-left ${
                section === item.id ? "text-white" : "text-white/45 hover:text-white/75 hover:bg-white/4"
              }`}
              style={
                section === item.id
                  ? {
                      background: "linear-gradient(135deg, rgba(213,21,128,0.35), rgba(236,72,153,0.18))",
                      border: "1px solid rgba(213,21,128,0.3)",
                    }
                  : {}
              }
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/7">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-white/40 hover:text-white/75 hover:bg-white/4 text-sm transition-all"
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header
          className="flex items-center gap-4 px-6 py-4 flex-shrink-0"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.07)" }}
        >
          <button className="lg:hidden text-white/55 hover:text-white" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </button>
          <div className="flex-1">
            <h2
              className="text-xl font-black text-white leading-tight"
              style={{ fontFamily: "'Barlow Condensed', 'Arial Narrow', Arial" }}
            >
              {navItems.find((n) => n.id === section)?.label.toUpperCase()}
            </h2>
            <p className="text-white/35 text-xs">Summer Event 2025</p>
          </div>
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-black"
            style={{ background: "linear-gradient(135deg, #2387aa, #29a7d2)" }}
          >
            A
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* ── Dashboard overview ── */}
          {section === "dashboard" && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <StatCard label="Total Sessions" value={String(sessions.length)} color="rgba(41,167,210,0.28)" icon={<Camera size={19} className="text-cyan-300" />} />
                <StatCard label="Strips Generated" value={String(sessions.filter((item) => item.status !== "pending").length)} color="rgba(48,147,202,0.28)" icon={<Film size={19} className="text-sky-300" />} />
                <StatCard label="Downloads" value={String(sessions.filter((item) => item.status === "downloaded").length)} color="rgba(16,185,129,0.28)" icon={<Download size={19} className="text-emerald-300" />} />
                <StatCard label="Prints" value={String(sessions.filter((item) => item.status === "printed").length)} color="rgba(245,158,11,0.28)" icon={<Printer size={19} className="text-amber-300" />} />
                <StatCard label="Today's Sessions" value={String(sessions.filter((item) => new Date(item.time).toDateString() === todayKey).length)} color="rgba(59,130,246,0.28)" icon={<Clock size={19} className="text-blue-300" />} />
                <StatCard label="Active Template" value={activeTemplate?.name || "None"} color="rgba(239,68,68,0.28)" icon={<CheckCircle size={19} className="text-red-300" />} />
              </div>

              <div className="glass rounded-2xl p-6">
                <h3 className="text-white font-bold mb-5 text-sm uppercase tracking-wide">Daily Sessions — Last 7 Days</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData} barSize={26}>
                    <defs>
                      <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2387aa" />
                        <stop offset="100%" stopColor="#29a7d2" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="day" stroke="transparent" tick={{ fill: "rgba(255,255,255,0.38)", fontSize: 12 }} />
                    <YAxis stroke="transparent" tick={{ fill: "rgba(255,255,255,0.38)", fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        background: "#202e59", border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: 12, color: "#fff", fontSize: 13,
                      }}
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    />
                    <Bar dataKey="sessions" radius={[6, 6, 0, 0]} fill="url(#barGrad)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="glass rounded-2xl overflow-hidden">
                <div className="px-6 py-4 flex items-center justify-between border-b border-white/7">
                  <h3 className="text-white font-bold text-sm">Recent Sessions</h3>
                  <button onClick={() => onSection("sessions")} className="text-cyan-400 text-xs hover:text-cyan-300 transition-colors">
                    View all →
                  </button>
                </div>
                <div className="divide-y divide-white/5">
                  {sessions.slice(0, 5).map((s) => (
                    <div key={s.id} className="px-6 py-3.5 flex items-center gap-4 hover:bg-white/3 transition-colors">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-white font-black text-sm flex-shrink-0"
                        style={{ background: "linear-gradient(135deg, #2387aa, #29a7d2)" }}
                      >
                        {s.name[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-sm font-semibold truncate">{s.name}</p>
                        <p className="text-white/38 text-xs">{new Date(s.time).toLocaleString()}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusCls(s.status)}`}>
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ── Templates ── */}
          {section === "templates" && (
            <>
              <div className="flex items-center justify-between">
                <p className="text-white/45 text-sm">{templates.length} template{templates.length !== 1 ? "s" : ""}</p>
                <button
                  onClick={() => setEditingTemplate(makeDefaultTemplate())}
                  className="btn-grad px-5 py-2.5 rounded-xl text-white text-sm font-bold flex items-center gap-2"
                >
                  <Plus size={15} /> New Template
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {templates.map((t) => (
                  <div key={t.id} className="glass rounded-2xl overflow-hidden group">
                    {/* Thumbnail — live render scaled to card width */}
                    <div className="relative overflow-hidden" style={{ height: 200, background: "#000" }}>
                      <div style={{ transform: "scale(0.333)", transformOrigin: "top left", pointerEvents: "none", width: 600 }}>
                        <StripPreview config={t} scale={1} />
                      </div>
                      {/* Status badge */}
                      <div className="absolute top-2.5 left-2.5">
                        {t.status === "active" && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-xs font-bold">ACTIVE</span>
                        )}
                        {t.status === "archived" && (
                          <span className="px-2 py-0.5 rounded-full bg-white/15 text-white/55 text-xs font-bold">ARCHIVED</span>
                        )}
                        {t.status === "draft" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-400 text-xs font-bold">DRAFT</span>
                        )}
                      </div>
                    </div>
                    <div className="p-4">
                      <h4 className="text-white font-semibold text-sm mb-0.5 truncate">{t.name}</h4>
                      <p className="text-white/35 text-xs mb-3">Updated {t.updated}</p>
                      <div className="flex gap-1.5 flex-wrap">
                        <button
                          onClick={() => setEditingTemplate({ ...t })}
                          className="flex-1 glass py-1.5 rounded-lg text-white/55 text-xs hover:text-white hover:bg-white/8 transition-all flex items-center justify-center gap-1"
                        >
                          <Edit3 size={11} /> Edit
                        </button>
                        <button
                          onClick={() => handleDuplicate(t)}
                          className="flex-1 glass py-1.5 rounded-lg text-white/55 text-xs hover:text-white hover:bg-white/8 transition-all flex items-center justify-center gap-1"
                        >
                          <Copy size={11} /> Clone
                        </button>
                        {t.status !== "active" && (
                          <button
                            onClick={() => handleActivate(t.id)}
                            className="flex-1 py-1.5 rounded-lg text-rose-400 text-xs bg-rose-500/14 hover:bg-rose-500/24 transition-all"
                          >
                            Activate
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteTemplate(t.id)}
                          className="glass py-1.5 px-2.5 rounded-lg text-white/35 text-xs hover:text-red-400 hover:bg-red-500/10 transition-all"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ── Sessions ── */}
          {section === "sessions" && (
            <>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/35" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name or session ID…"
                    className="w-full bg-white/6 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-white placeholder:text-white/22 outline-none focus:border-cyan-400 transition-colors text-sm"
                  />
                </div>
                <button className="glass px-5 py-3 rounded-xl text-white/60 text-sm font-medium flex items-center justify-center gap-2 hover:bg-white/8 transition-colors">
                  <Filter size={14} /> Filter
                </button>
                <button className="glass px-5 py-3 rounded-xl text-white/60 text-sm font-medium flex items-center justify-center gap-2 hover:bg-white/8 transition-colors">
                  <Download size={14} /> Export CSV
                </button>
              </div>

              <div className="glass rounded-2xl overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
                      {["Session ID", "Name", "Phone", "Time", "Status", "Actions"].map((h) => (
                        <th key={h} className="px-5 py-4 text-left text-white/35 text-xs font-semibold uppercase tracking-wider">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((s, idx) => (
                      <tr
                        key={s.id}
                        className="hover:bg-white/3 transition-colors"
                        style={idx < filtered.length - 1 ? { borderBottom: "1px solid rgba(255,255,255,0.04)" } : {}}
                      >
                        <td className="px-5 py-4 text-cyan-400 text-sm font-mono">{s.id}</td>
                        <td className="px-5 py-4 text-white text-sm font-medium">{s.name}</td>
                        <td className="px-5 py-4 text-white/55 text-sm">{s.phone}</td>
                        <td className="px-5 py-4 text-white/45 text-sm whitespace-nowrap">{new Date(s.time).toLocaleString()}</td>
                        <td className="px-5 py-4">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${statusCls(s.status)}`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex gap-3">
                            <button className="text-white/35 hover:text-white transition-colors"><Eye size={15} /></button>
                            <a href={api.downloadUrl(s.download_url)} className="text-white/35 hover:text-white transition-colors"><Download size={15} /></a>
                            <button
                              onClick={async () => { await api.deleteSession(s.id); await refreshData(); }}
                              className="text-white/35 hover:text-red-400 transition-colors"
                            ><Trash2 size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ── Settings ── */}
          {section === "settings" && <SettingsPanel />}
          {false && (
            <div className="max-w-xl space-y-6">
              {[
                {
                  title: "Booth Configuration",
                  fields: [
                    { label: "Booth Name", type: "input", value: "Summer Event Photo Booth 2025" },
                    { label: "Default Language", type: "input", value: "English" },
                    { label: "Countdown Duration", type: "input", value: "3", suffix: "sec" },
                    { label: "Auto-reset Duration", type: "input", value: "15", suffix: "sec" },
                  ],
                },
                {
                  title: "Features",
                  fields: [
                    { label: "User Information Form", type: "toggle", value: true },
                    { label: "Download Button", type: "toggle", value: true },
                    { label: "Print Option", type: "toggle", value: false },
                  ],
                },
                {
                  title: "Image Output",
                  fields: [
                    { label: "Output Resolution", type: "input", value: "600 × 1800 px" },
                    { label: "Image Quality", type: "input", value: "High (95%)" },
                    { label: "Photo Retention", type: "input", value: "30 days" },
                  ],
                },
              ].map((group) => (
                <div key={group.title} className="glass rounded-2xl p-6">
                  <h3 className="text-white font-bold mb-5 text-sm uppercase tracking-wider text-white/70">{group.title}</h3>
                  <div className="space-y-4">
                    {group.fields.map((f) => (
                      <div key={f.label} className="flex items-center justify-between gap-6">
                        <label className="text-white/65 text-sm">{f.label}</label>
                        {f.type === "toggle" ? (
                          <Toggle defaultOn={f.value as boolean} />
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              defaultValue={f.value as string}
                              className="bg-white/8 border border-white/10 rounded-lg px-3 py-2 text-white text-sm outline-none focus:border-cyan-400 transition-colors w-44 text-right"
                            />
                            {f.suffix && <span className="text-white/35 text-xs w-7">{f.suffix}</span>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <button className="btn-grad px-6 py-3 rounded-xl text-white font-bold text-sm">
                Save Settings
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// ─── Booth Route ──────────────────────────────────────────────────────────────

function BoothApp() {
  const [template, setTemplate] = useState<BoothTemplate | null>(null);
  const [templateLoading, setTemplateLoading] = useState(true);
  const [templateLoadError, setTemplateLoadError] = useState<string | null>(null);
  useEffect(() => {
    if (FIXED_BUILD) { setTemplateLoading(false); return; }
    loadBoothTemplate().then(setTemplate).catch(() => setTemplateLoadError("Could not load your saved template. Open settings to upload it again or use the default template.")).finally(() => setTemplateLoading(false));
  }, []);

  const [captureMode, setCaptureMode] = useState<CaptureMode>(() => {
    try { return localStorage.getItem("photobooth_capture_mode") === "auto" ? "auto" : "manual"; }
    catch { return "manual"; }
  });
  const changeCaptureMode = (mode: CaptureMode) => {
    setCaptureMode(mode);
    try { localStorage.setItem("photobooth_capture_mode", mode); } catch { /* Keep the selection for this session. */ }
  };
  const [mirrorPhotos, setMirrorPhotos] = useState(() => {
    try { return localStorage.getItem("photobooth_mirror_photos") === "true"; }
    catch { return false; }
  });
  const changeMirrorPhotos = (enabled: boolean) => {
    setMirrorPhotos(enabled);
    try { localStorage.setItem("photobooth_mirror_photos", String(enabled)); } catch { /* Keep the selection for this session. */ }
  };
  const [screen, setScreen] = useState<BoothScreen>("welcome");
  const [selectedFrame, setSelectedFrame] = useState(EVENT_FRAMES[0]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [stripUrl, setStripUrl] = useState<string | null>(null);
  const [downloadPath, setDownloadPath] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [requesting, setRequesting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const startBooth = async (frame: BoothTemplate) => {
    if (requesting) return;
    setRequesting(true);
    setCameraError(null);
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setSelectedFrame(frame);
      setStream(camera);
      setScreen("capture");
    } catch (error) {
      setCameraError(error instanceof Error && error.name === "NotAllowedError"
        ? "Allow camera access in your browser settings, then try again."
        : "Could not open the camera. Check that it is connected and available, then try again.");
    } finally {
      setRequesting(false);
    }
  };

  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach((t) => t.stop());
    setStream(null);
  }, [stream]);

  const resetBooth = useCallback(() => {
    stopCamera();
    setScreen("welcome");
    setCameraError(null);
    setPhotos([]);
    setPhotoIndex(0);
    setStripUrl(null);
    setDownloadPath(null);
    setSaveError(null);
  }, [stopCamera]);

  const handlePhotoCaptured = useCallback(async (dataUrl: string) => {
    const next = [...photos, dataUrl];
    setPhotos(next);
    if (next.length === captureCount(selectedFrame)) {
      await new Promise<void>((res) => setTimeout(res, 700));
      stopCamera();
      setScreen("generating");
      const [url] = await Promise.all([
        buildStrip(next, selectedFrame),
        new Promise<void>((res) => setTimeout(res, 2800)),
      ]);
      setStripUrl(url);
      try {
        const saved = await api.createSession(next, url);
        setDownloadPath(saved.download_url);
      } catch (error) {
        console.error("Could not save photo session", error);
        if (IS_DESKTOP || androidBooth) setSaveError("Could not save photos to this device. Check available disk space and folder permissions, then retry.");
      }
      setScreen("result");
    } else {
      await new Promise<void>((res) => setTimeout(res, 700));
      setPhotoIndex(next.length);
    }
  }, [photos, stopCamera, selectedFrame]);

  const retrySave = async () => {
    if (!stripUrl || saving) return;
    setSaving(true);
    try {
      const saved = await api.createSession(photos, stripUrl);
      setDownloadPath(saved.download_url);
      setSaveError(null);
    } catch { setSaveError("Saving failed. Free some disk space or check folder permissions, then retry."); }
    finally { setSaving(false); }
  };

  const handleDownload = useCallback(() => {
    if (!stripUrl) return;
    const a = document.createElement("a");
    a.href = downloadPath ? api.downloadUrl(downloadPath) : stripUrl;
    a.download = `photo-strip-${Date.now()}.jpg`;
    a.click();
  }, [stripUrl, downloadPath]);

  const renderScreen = () => {
    switch (screen) {
      case "welcome":
        return <WelcomeScreen onStart={() => {
          if (FIXED_BUILD) { void startBooth(FIXED_SHEET_FRAME); return; }
          setCameraError(null);
          setScreen("frames");
        }} onStartCustom={startBooth} requesting={requesting || templateLoading} error={cameraError || templateLoadError} captureMode={captureMode} onCaptureModeChange={changeCaptureMode} mirrorPhotos={mirrorPhotos} onMirrorPhotosChange={changeMirrorPhotos} template={template} onTemplateChange={value => { setTemplate(value); setTemplateLoadError(null); }} />;
      case "frames":
        return <FramePicker onSelect={startBooth} onBack={resetBooth} requesting={requesting} error={cameraError} />;
      case "capture":
        return stream && <CaptureScreen photoIndex={photoIndex} stream={stream} onCapture={handlePhotoCaptured} captureMode={captureMode} mirrorPhotos={mirrorPhotos} frame={selectedFrame} />;
      case "generating":
        return <GeneratingScreen photos={photos} frame={selectedFrame} />;
      case "result":
        return stripUrl
          ? <ResultScreen isPrintSheet={selectedFrame.width === 1200} isPortrait={selectedFrame.windows.length === 1} stripUrl={stripUrl} userName="" onDownload={handleDownload} onNext={() => setScreen("thankyou")} />
          : null;
      case "thankyou":
        return stripUrl ? <ThankYouScreen stripUrl={stripUrl} onReset={resetBooth} /> : null;
      default:
        return null;
    }
  };

  return (
    <div className="booth">
      <div className="booth-backdrop" aria-hidden="true" />
      {renderScreen()}
      {saveError && (
        <div role="alert" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6">
          <div className="rounded-2xl bg-white p-6 max-w-sm text-center text-rose-950">
            <p className="mb-4">{saveError}</p>
            <button onClick={retrySave} disabled={saving} className="btn-grad rounded-xl px-6 py-3 text-white">{saving ? "Saving..." : "Retry save"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Admin Route ──────────────────────────────────────────────────────────────

function AdminApp() {
  const [adminLoggedIn, setAdminLoggedIn] = useState(
    () => Boolean(sessionStorage.getItem("photobooth_admin_token")),
  );
  const [adminSection, setAdminSection] = useState<AdminSection>("dashboard");

  if (!adminLoggedIn) {
    return <AdminLogin onLogin={() => setAdminLoggedIn(true)} onBack={undefined} />;
  }
  return (
    <AdminDashboard
      section={adminSection}
      onSection={setAdminSection}
      onLogout={() => { api.logout(); setAdminLoggedIn(false); }}
    />
  );
}

// ─── Router & App ─────────────────────────────────────────────────────────────

import { createBrowserRouter, RouterProvider } from "react-router";

const router = createBrowserRouter([
  {
    path: "/",
    element: (
      <>
        <style>{STYLES}</style>
        <BoothApp />
      </>
    ),
  },
  {
    path: "/admin",
    element: (
      <>
        <style>{STYLES}</style>
        <AdminApp />
      </>
    ),
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
