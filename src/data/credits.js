// Single source of truth for the library credits book.
export const CREDITS = {
  title: "cyberphunk credits",
  subtitle: "the city is the album, and its places are songs.",
  sections: [
    {
      heading: "people & agents",
      items: [
        { name: "lane garner", role: "creator, music, creative direction & architecture" },
        { name: "grok bot", role: "dev bot implementation, verification & review" },
        { name: "claude code", role: "code implementation & iteration" },
      ],
    },
    {
      heading: "stack & tools",
      items: [
        { name: "three.js 0.188", role: "3d city, lighting, materials & star globe" },
        { name: "react 19 & @react-three/fiber 9", role: "scene graph, ui & accessibility" },
        { name: "tone.js 15 & web audio api", role: "playable instruments, stems & live drone" },
        { name: "vite 8", role: "fast dev server & production bundling" },
        { name: "github & netlify", role: "source control & dev/production hosting" },
      ],
    },
  ],
};
