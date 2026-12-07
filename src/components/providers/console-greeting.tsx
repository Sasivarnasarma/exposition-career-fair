"use client";

import { useEffect } from "react";

let greeted = false;

export function ConsoleGreeting() {
  useEffect(() => {
    if (greeted) return;
    greeted = true;
    console.info(
      "%cExposition Industrial Week%c\nInspecting your next opportunity?\nInterested in the source code? Explore it here:\nhttps://github.com/Sasivarnasarma/exposition-industrial-week",
      "color:#e8c896;font:600 20px Georgia,serif;line-height:1.8",
      "color:#b2ada5;font:13px sans-serif;line-height:1.8",
    );
  }, []);
  return null;
}
