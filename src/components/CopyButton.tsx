import React, { useEffect, useState } from "react";

interface CopyButtonProps {
  text: string;
  children?: React.ReactNode;
}

export default function CopyButton({ text, children }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch (e) {
      console.error("Error copying to clipboard", e);
    }
  }

  return (
    <button
      className="shrink-0 rounded-lg bg-default-purple px-3 py-1 text-xs text-text-purple hover:bg-focused-purple hover:text-white"
      onClick={copy}
    >
      {copied ? "Copied" : children ?? "Copy"}
    </button>
  );
}
