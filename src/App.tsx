import Header from "components/Header";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Publishing } from "pages/publishing/Publishing";
import { Ownership } from "pages/ownership/Ownership";
import React from "react";
import ConnectWalletStep from "components/ConnectWalletStep";
import { createAppKit } from "@reown/appkit/react";
import {
  ethersAdapter,
  metadata,
  networks,
  projectId,
} from "wallet/walletConfig";
import { useWallet } from "wallet/useWallet";

createAppKit({
  adapters: [ethersAdapter],
  networks,
  metadata,
  projectId,
  themeMode: "light",
  features: {
    analytics: true,
    email: false,
    socials: false,
    connectMethodsOrder: ["wallet"],
    swaps: false,
    onramp: false,
  },
});

export function App() {
  const { isConnected } = useWallet();

  return (
    <Router basename="/sdk-publish">
      <div className="flex h-screen w-screen flex-col overflow-y-scroll bg-background-color">
        <Header />
        <Routes>
          {/* Publishing asks to connect a wallet itself, so that its state
              survives switching wallets between signing and publishing */}
          <Route path="/" element={<Publishing />} />
          <Route
            path="/ownership"
            element={
              isConnected ? (
                <Ownership />
              ) : (
                <div className="flex flex-col items-center justify-center">
                  <ConnectWalletStep />
                </div>
              )
            }
          />
        </Routes>
      </div>
    </Router>
  );
}
