import React from "react";
import { NavLink } from "react-router-dom";
import { Radio, Lock, ChevronDown } from "lucide-react";
import { Image } from "@/components/ui/image";
import { BRAND_MARK } from "@/lib/brand";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { INSTRUMENTS } from "@/lib/instruments";
import NewsChyron from "@/components/market/NewsChyron";

function marketState() {
  const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = et.getDay();
  const minutes = et.getHours() * 60 + et.getMinutes();
  if (day === 0 || day === 6) return { open: false, label: "Closed" };
  if (minutes >= 570 && minutes < 960) return { open: true, label: "Open" };
  return { open: false, label: minutes < 570 ? "Pre-mkt" : "Aft-hrs" };
}

const NAV = [
  { to: "/", label: "Market" },
  { to: "/device", label: "Device" },
  { to: "/serial", label: "Serial" },
  { to: "/mesh", label: "Mesh", short: "MESH" },
  { to: "/fundamentals", label: "Fundamentals", short: "FUNDS" },
  { to: "/lab", label: "Lab", short: "LAB" },
  { to: "/firmware", label: "Firmware", short: "FWRM" },
  { to: "/flash", label: "Flash", short: "FLSH" },
];

function NavKeys({ className = "", compact = false }) {
  return (
    <nav className={`items-center ${className}`}>
      {NAV.map((item, i) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          className="group relative flex items-center gap-1.5 px-2 py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors"
        >
          {({ isActive }) => (
            <>
              <span
                className={`text-[8px] tracking-normal ${compact ? "" : "hidden xl:inline"} ${
                  isActive ? "text-primary" : "text-muted-foreground/50 group-hover:text-primary"
                }`}
              >
                {compact ? String(i + 1).padStart(2, "0") : `F${i + 1}`}
              </span>
              <span className={isActive ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"}>
                {compact ? item.short || item.label.toUpperCase().slice(0, 6) : item.label.toUpperCase()}
              </span>
              <span className={`absolute inset-x-1.5 bottom-0 h-[2px] ${isActive ? "bg-primary" : "bg-transparent"}`} />
            </>
          )}
        </NavLink>
      ))}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="keycap ml-1 flex items-center gap-1.5 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground"
          >
            <span className="text-[8px] tracking-normal opacity-60">INS</span>
            <span>Instruments</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[200px] rounded-sm border-border bg-popover p-1">
          {INSTRUMENTS.map((item) => (
            <DropdownMenuItem
              key={item.slug}
              asChild
              className="rounded-sm px-2 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground focus:bg-secondary focus:text-foreground"
            >
              <NavLink to={item.to}>
                <span className="mr-2 text-[9px] opacity-60">{item.n}</span>
                {item.name}
              </NavLink>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

export default function TerminalHeader({ deviceOnline = false, signedOut = false, deviceKey }) {
  const state = marketState();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="flex h-14 items-center gap-3">
          <NavLink to="/" className="flex items-center gap-2.5">
            <Image
              src={BRAND_MARK}
              alt="Night Heron"
              className="h-9 w-9 shrink-0 rounded-md border border-border"
            />
            <span className="flex items-center gap-2">
              <span className="font-heading text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                Night Heron
              </span>
              <span className="relative flex h-1.5 w-1.5">
                {state.open && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-50" />}
                <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${state.open ? "bg-up" : "bg-muted-foreground"}`} />
              </span>
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground lg:block">
              ADV / market terminal
            </span>
          </NavLink>

          <span className="hidden h-5 w-px bg-border sm:block" />

          <NavKeys className="hidden sm:flex" />

          <div className="ml-auto flex items-center gap-2">
            <span className="screen hidden items-center gap-1.5 px-2 py-1 lg:flex">
              <span className={`h-1.5 w-1.5 rounded-full ${state.open ? "bg-up" : "bg-screen-muted"}`} />
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-screen-foreground">
                NY {state.label}
              </span>
            </span>

            <NavLink
              to="/device"
              className="keycap flex items-center gap-1.5 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em]"
            >
              <Radio className={`h-3 w-3 ${deviceOnline ? "text-up" : "text-muted-foreground"}`} />
              <span className={deviceOnline ? "text-foreground" : "text-muted-foreground"}>
                {deviceOnline ? "Device live" : "Device off"}
              </span>
            </NavLink>

            {signedOut && (
              <NavLink
                to="/login"
                className="keycap keycap-primary flex items-center gap-1 px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
              >
                <Lock className="h-3 w-3" /> Sign in
              </NavLink>
            )}
          </div>
        </div>

        <NavKeys className="flex flex-wrap pb-1 sm:hidden" compact />
      </div>

      <NewsChyron deviceKey={deviceKey} />
    </header>
  );
}