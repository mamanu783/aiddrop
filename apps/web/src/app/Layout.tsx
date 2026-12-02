import { Menu } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAccount } from "wagmi";

import { CHAIN_ID } from "../chain/generated/contracts.js";
import { Dialog } from "../ui/Dialog.js";
import { Notice } from "../ui/Notice.js";
import { Footer } from "./Footer.js";
import { WalletButton } from "./WalletButton.js";

const LINKS = [
  ["/", "Ledger"],
  ["/help", "Ask for help"],
  ["/officer", "Field officer"],
  ["/ngo", "NGO"],
] as const;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `relative inline-flex min-h-11 items-center text-sm font-medium transition-colors ${isActive ? "text-ink after:absolute after:inset-x-0 after:bottom-1.5 after:h-[3px] after:rounded-full after:bg-gold-line" : "text-ink-muted hover:text-ink"}`;

/** The frame of every page: header with navigation and Connect, the demo strip, and the footer. */
export function Layout() {
  const { isConnected, chainId } = useAccount();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-hairline bg-page">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <NavLink to="/" end className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight text-ink" aria-label="AidDrop: home">
            <span aria-hidden className="size-2.5 rotate-45 bg-gold-line" />
            AidDrop
          </NavLink>
          <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} end className={linkClass}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <WalletButton />
            <button type="button" onClick={() => setMenu(true)} className="inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink md:hidden" aria-label="Open the menu">
              <Menu aria-hidden className="size-5" />
            </button>
          </div>
        </div>
        <div className="bg-ink text-surface on-ink">
          <p className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-1.5 text-xs sm:px-6 lg:px-8">
            <span className="rounded-sm bg-gold px-1.5 py-px text-[10px] font-bold tracking-[0.14em] text-ink">DEMO</span>
            <span className="sm:hidden">testnet · test QOR · demo data</span>
            <span className="max-sm:hidden">QoreChain testnet · all money is test QOR · every household is demo data</span>
          </p>
        </div>
        {isConnected && chainId !== CHAIN_ID && (
          <div className="mx-auto w-full max-w-6xl px-4 py-2 sm:px-6 lg:px-8">
            <Notice tone="warning">QoreX is on another network. Switch QoreX to QoreChain testnet (qorechain-diana).</Notice>
          </div>
        )}
      </header>
      <Dialog open={menu} onOpenChange={setMenu} title="Menu">
        <nav aria-label="Main" className="grid">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} end onClick={() => setMenu(false)} className={({ isActive }) => `flex min-h-12 items-center border-b border-hairline text-lg ${isActive ? "font-semibold text-ink" : "text-ink-muted"}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </Dialog>
      <main id="main" key={pathname} className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
