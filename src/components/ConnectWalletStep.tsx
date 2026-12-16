import React from "react";
import BaseCard from "./BaseCard";
import Button from "./Button";
import Title from "./Title";
import { useAppKit } from "@reown/appkit/react";

export default function ConnectWalletStep({ message }: { message?: string }) {
  const { open } = useAppKit();

  return (
    <BaseCard>
      <Title title={"Connect your wallet"} />
      {message && <p>{message}</p>}
      <Button onClick={() => open({ view: "Connect" })}>Connect Wallet</Button>
    </BaseCard>
  );
}
