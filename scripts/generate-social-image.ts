import { writeFile } from "node:fs/promises";
import { createElement as h } from "react";
import { ImageResponse } from "next/og";

const image = new ImageResponse(
  h("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      width: "100%",
      height: "100%",
      background: "#0c0c0c",
      color: "#f5f0e8",
      padding: "60px 72px",
      borderLeft: "10px solid #e8c896",
    },
    children: [
      h("div", {
        key: "brand",
        style: {
          display: "flex",
          justifyContent: "space-between",
          color: "#e8c896",
          fontSize: 26,
        },
        children: [
          h("span", { key: "name", children: "Exposition" }),
          h("span", { key: "edition", children: "Issue 22" }),
        ],
      }),
      h("div", {
        key: "title",
        style: { display: "flex", flexDirection: "column", gap: 18 },
        children: [
          h("div", {
            key: "event",
            style: { fontSize: 76, fontWeight: 700, letterSpacing: -3 },
            children: "Industrial Week 2027",
          }),
          h("div", {
            key: "interviews",
            style: { fontSize: 32, color: "#e8c896" },
            children: "Meet employers. Take part in industry interviews.",
          }),
          h("div", {
            key: "audience",
            style: { fontSize: 24, color: "#b2ada5" },
            children: "For undergraduates and recent graduates",
          }),
        ],
      }),
      h("div", {
        key: "organisers",
        style: {
          display: "flex",
          flexDirection: "column",
          gap: 10,
          fontSize: 21,
          color: "#b2ada5",
        },
        children: [
          h("span", {
            key: "organiser",
            children: "Organised by IMSSA · University of Kelaniya",
          }),
          h("span", {
            key: "partner",
            children: "In collaboration with IEEE Sri Lanka",
          }),
        ],
      }),
    ],
  }),
  { width: 1200, height: 630 },
);

async function generate() {
  await writeFile(
    "public/images/brand/industrial-week-social.png",
    Buffer.from(await image.arrayBuffer()),
  );
  console.log("Industrial Week social image generated.");
}
generate().catch(() => {
  console.error("Social image generation failed.");
  process.exitCode = 1;
});
