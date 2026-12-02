import { ConnectButton } from "@rainbow-me/rainbowkit";
import { qorexStatus } from "@aiddrop/chain";
import { NavLink, Outlet } from "react-router-dom";
import { useAccount } from "wagmi";

import { CHAIN_ID } from "../chain/generated/contracts.js";
import { Notice } from "../ui/Notice.js";

const LINKS = [
  ["/", "Donor view"],
  ["/help", "Ask for help"],
  ["/officer", "Field officer"],
  ["/ngo", "NGO console"],
] as const;

export function Layout() {
  const { isConnected, chainId } = useAccount();
  const qorex = qorexStatus();
  return (
    <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 860, margin: "0 auto", padding: "1rem", lineHeight: 1.5 }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between" }}>
        <strong style={{ fontSize: "1.4rem" }}>AidDrop</strong>
        <ConnectButton showBalance={false} />
      </header>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: "1rem", margin: "0.8rem 0", borderBottom: "1px solid #ddd", paddingBottom: "0.6rem" }}>
        {LINKS.map(([to, label]) => (
          <NavLink key={to} to={to} end style={({ isActive }) => ({ fontWeight: isActive ? 700 : 400 })}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Notice>Demo on QoreChain testnet: all money here is test QOR and every household is demo data.</Notice>
      {!qorex.present && <Notice tone="refused">QoreX isn't installed in this browser. Install QoreX to sign approvals.</Notice>}
      {isConnected && chainId !== CHAIN_ID && (
        <Notice tone="refused">QoreX is on another network. Switch QoreX to QoreChain testnet (qorechain-diana).</Notice>
      )}
      <main>
        <Outlet />
      </main>
    </div>
  );
}
