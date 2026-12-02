import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";

import { ui } from "../ui/styles.js";

/** RainbowKit's connect button (its own modals and state), drawn in the app's style. */
export function WalletButton() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        if (!mounted) return <span aria-hidden className="inline-block h-11 w-36" />;
        if (!account || !chain)
          return (
            <button type="button" onClick={openConnectModal} className={`${ui.primary} min-h-11 px-4 sm:px-5`}>
              <Wallet aria-hidden className="size-4" />
              <span className="sm:hidden">Connect</span>
              <span className="max-sm:hidden">Connect QoreX</span>
            </button>
          );
        if (chain.unsupported)
          return (
            <button type="button" onClick={openChainModal} className={`${ui.secondary} border-pending text-pending`}>
              Wrong network
            </button>
          );
        return (
          <button type="button" onClick={openAccountModal} className={ui.secondary} aria-label={`Account ${account.displayName}: open account details`}>
            <span className="size-2 rounded-full bg-paid-fill" aria-hidden />
            <span className="font-mono text-[13px]">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
