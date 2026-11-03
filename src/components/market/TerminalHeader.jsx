import React from "react";
import { NavLink } from "react-router-dom";
import { Radio, Lock } from "lucide-react";

function marketState() {
  const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = et.getDay();
  const minutes = et.getHours() * 60 + et.getMinutes();
  if (day === 0 || day === 6) return { open: false, label: "Closed" };
  if (minutes >= 570 && minutes < 960) return { open: true, label: "Open" };
  return { open: false, label: minutes < 570 ? "Pre-market" : "After hours" };
}

const NAV = [
  { to: "/", label: "Market" },
  { to: "/alerts", label: "Alerts" },
  { to: "/device", label: "Device" },
];

function NavLinks({ className = "" }) {
  return (
    <nav className={`items-center gap-1 ${className}`}>
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          className={({ isActive }) =>
            `rounded-sm px-2.5 py-1 text-[11px] tracking-[0.1em] transition-colors ${
              isActive ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"
            }`
          }
        >
          {item.label.toUpperCase()}
        </NavLink>
      ))}
    </nav>
  );
}

export default function TerminalHeader({ deviceOnline = false, signedOut = false }) {
  const state = marketState();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-8">
        <div className="flex h-14 items-center gap-5">
          <NavLink to="/" className="flex items-center gap-2.5">
            <span className="relative flex h-2 w-2">
              {state.open && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${state.open ? "bg-up" : "bg-muted-foreground"}`} />
            </span>
            <span className="font-heading text-[15px] font-semibold tracking-[0.18em]">TAPELINE</span>
          </NavLink>

          <NavLinks className="hidden sm:flex" />

          <div className="ml-auto flex items-center gap-3">
            <span className="num hidden text-[10px] tracking-[0.1em] text-muted-foreground md:block">
              NY {state.label.toUpperCase()}
            </span>
            <span className="hidden h-4 w-px bg-border md:block" />
            <NavLink
              to="/device"
              className="flex items-center gap-1.5 rounded-sm border border-border px-2 py-1 text-[10px] tracking-[0.12em] transition-colors hover:border-primary/40"
            >
              <Radio className={`h-3 w-3 ${deviceOnline ? "text-up" : "text-muted-foreground"}`} />
              <span className={deviceOnline ? "text-up" : "text-muted-foreground"}>
                {deviceOnline ? "DEVICE LIVE" : "DEVICE OFFLINE"}
              </span>
            </NavLink>
            {signedOut && (
              <NavLink
                to="/login"
                className="flex items-center gap-1 rounded-sm bg-primary px-2.5 py-1 text-[10px] font-medium tracking-[0.1em] text-primary-foreground"
              >
                <Lock className="h-3 w-3" /> SIGN IN
              </NavLink>
            )}
          </div>
        </div>

        <NavLinks className="flex pb-2 sm:hidden" />
      </div>
    </header>
  );
}