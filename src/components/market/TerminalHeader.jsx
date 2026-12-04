import React from "react";
import { NavLink } from "react-router-dom";
import { Radio, Lock, ChevronDown } from "lucide-react";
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
  { to: "/alerts", label: "Alerts" },
  { to: "/device", label: "Device" },
  { to: "/serial", label: "Serial" },
  { to: "/fundamentals", label: "Fundamentals", short: "FUNDS" },
  { to: "/lab", label: "Lab", short: "LAB" },
  { to: "/firmware", label: "Firmware", short: "FWRM" },
];

function NavKeys({ className = "", compact = false }) {
  return (
    <nav className={`items-center gap-1 ${className}`}>
      {NAV.map((item, i) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          className={({ isActive }) =>
            `flex items-baseline ${compact ? "gap-1 px-1.5" : "gap-1.5 px-2"} border py-1 font-mono text-[10px] tracking-[0.12em] transition-colors ${
              isActive
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
            }`
          }
        >
          <span className="text-[8px] opacity-70">F{i + 1}</span>
          <span>{compact ? item.short || item.label.toUpperCase().slice(0, 6) : item.label.toUpperCase()}</span>
        </NavLink>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={`flex items-center gap-1 border border-border py-1 font-mono text-[10px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary ${
              compact ? "px-1.5" : "px-2"
            }`}
          >
            <span className="text-[8px] opacity-70">INS</span>
            <span>INSTRUMENTS</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[190px] rounded-sm border-border bg-popover p-1">
          {INSTRUMENTS.map((item) => (
            <DropdownMenuItem
              key={item.slug}
              asChild
              className="rounded-sm px-2 py-1.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground focus:bg-accent focus:text-primary"
            >
              <NavLink to={item.to}>
                <span className="mr-2 text-[9px] opacity-70">{item.n}</span>
                {item.name.toUpperCase()}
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
    <header className="sticky top-0 z-30 border-b-2 border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="flex h-14 items-center gap-4">
          <NavLink to="/" className="flex items-baseline gap-2.5">
            <span className="relative flex h-2 w-2 translate-y-[-2px]">
              {state.open && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${state.open ? "bg-up" : "bg-muted-foreground"}`} />
            </span>
            <span className="font-heading text-[17px] tracking-[0.18em] text-primary phosphor">NIGHT HERON</span>
            <span className="hidden text-[9px] uppercase tracking-[0.24em] text-muted-foreground lg:block">
              ADV · market terminal
            </span>
          </NavLink>

          <NavKeys className="hidden sm:flex" />

          <div className="ml-auto flex items-center gap-3">
            <span className="num hidden text-[10px] tracking-[0.12em] text-muted-foreground md:block">
              NY {state.label.toUpperCase()}
            </span>
            <span className="hidden h-4 w-px bg-border md:block" />
            <NavLink
              to="/device"
              className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.14em] transition-colors hover:border-primary/50"
            >
              <Radio className={`h-3 w-3 ${deviceOnline ? "text-up" : "text-muted-foreground"}`} />
              <span className={deviceOnline ? "text-up" : "text-muted-foreground"}>
                {deviceOnline ? "DEVICE LIVE" : "DEVICE OFF"}
              </span>
            </NavLink>
            {signedOut && (
              <NavLink
                to="/login"
                className="flex items-center gap-1 bg-primary px-2.5 py-1 font-mono text-[9px] font-medium tracking-[0.12em] text-primary-foreground"
              >
                <Lock className="h-3 w-3" /> SIGN IN
              </NavLink>
            )}
          </div>
        </div>

        <NavKeys className="flex flex-wrap pb-2 sm:hidden" compact />
      </div>

      <NewsChyron deviceKey={deviceKey} />
    </header>
  );
}