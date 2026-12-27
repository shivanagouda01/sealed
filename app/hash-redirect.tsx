"use client";
import { useEffect } from "react";

// Old share links were /#share=... — health now lives at /health.
export default function HashRedirect() {
  useEffect(() => {
    if (window.location.hash.startsWith("#share=")) {
      window.location.replace("/health" + window.location.hash);
    }
  }, []);
  return null;
}
