// All available themes.
// muted / dim / dimmer are tuned so text in each stays readable (WCAG AA, 4.5:1 or better)
// on the bg, card and card2 surfaces — the old values were far too faint on phones.
export const THEMES = {
  "dark-purple": {
    label: "Dark Purple",
    bg:      "#0d0a14", bg2:     "#130d1f",
    card:    "#1a1228", card2:   "#221838",
    border:  "#2e2448", border2: "#1e1a30",
    accent:  "#b08af0", accent2: "#7a54c8",
    text:    "#e8daf8", muted:   "#aa9cbf",
    dim:     "#958ba9", dimmer:  "#89829b",
    vdark:   "#1e1a2e",
  },
  "midnight": {
    label: "Midnight",
    bg:      "#080810", bg2:     "#0e0e1a",
    card:    "#12121e", card2:   "#18182a",
    border:  "#252535", border2: "#1a1a28",
    accent:  "#7878ff", accent2: "#5050cc",
    text:    "#d8d8f8", muted:   "#9b9bbf",
    dim:     "#8b8ba9", dimmer:  "#81819c",
    vdark:   "#0c0c18",
  },
  "rose-gold": {
    label: "Rose Gold",
    bg:      "#120a0a", bg2:     "#1e0e0e",
    card:    "#221212", card2:   "#2a1818",
    border:  "#3e2020", border2: "#2a1818",
    accent:  "#e8905a", accent2: "#c06040",
    text:    "#f5ddd5", muted:   "#b89a9a",
    dim:     "#a38a8a", dimmer:  "#948080",
    vdark:   "#180e0e",
  },
  "forest": {
    label: "Dark Forest",
    bg:      "#060e0a", bg2:     "#0a1410",
    card:    "#0e1a12", card2:   "#12201a",
    border:  "#1e3028", border2: "#162018",
    accent:  "#60c880", accent2: "#409060",
    text:    "#d5f0e0", muted:   "#83aa8f",
    dim:     "#779781", dimmer:  "#77897f",
    vdark:   "#0a140e",
  },
  "ocean": {
    label: "Deep Ocean",
    bg:      "#060a12", bg2:     "#0a101e",
    card:    "#0e1622", card2:   "#121c2a",
    border:  "#1a2840", border2: "#141e30",
    accent:  "#48a8e8", accent2: "#2878b8",
    text:    "#d0e8f5", muted:   "#7ea5bf",
    dim:     "#7791a7", dimmer:  "#758791",
    vdark:   "#0a1018",
  },
  "blood": {
    label: "Blood Moon",
    bg:      "#0e0808", bg2:     "#160c0c",
    card:    "#1a1010", card2:   "#221414",
    border:  "#3a1818", border2: "#281010",
    accent:  "#e83030", accent2: "#a82020",
    text:    "#f5d8d8", muted:   "#b89494",
    dim:     "#a98383", dimmer:  "#967979",
    vdark:   "#120c0c",
  },
};

export function getTheme(name) {
  return THEMES[name] || THEMES["dark-purple"];
}

// Mirrors the active theme into CSS variables (--c-bg, --c-accent, …) so styles.css — page background,
// scrollbars, focus rings, skeletons — follows the theme too, and tints the phone's browser bar.
export function applyThemeVars(C) {
  const root = document.documentElement;
  Object.entries(C).forEach(([k, v]) => { if (k !== "label") root.style.setProperty(`--c-${k}`, v); });
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", C.bg);
}
