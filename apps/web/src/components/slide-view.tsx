"use client";

import { layoutSlide, SLIDE_H, SLIDE_W, type DeckTheme, type SlideData } from "@akadembot/shared";

const K = 72; // duym -> punkt; viewBox birligi = 1 punkt

/** Serverdagi .pptx bilan bir xil maketni SVG da chizadi. */
/** Git dagi shablon rasmi /premium da, admin yuklaganniki ("@<id>/<fayl>") API orqali. */
const assetUrl = (asset: string) => {
  if (!asset.startsWith("@")) return `/premium/${asset}`;
  const [id, file] = asset.slice(1).split("/");
  return `/api/templates/${id}/asset/${file}`;
};

export function SlideView({
  slide,
  theme,
  index,
  imageUrl,
  label,
}: {
  slide: SlideData;
  theme: DeckTheme;
  index: number;
  imageUrl?: string | null;
  label?: string;
}) {
  const layout = layoutSlide(slide, theme, index);
  return (
    <svg viewBox={`0 0 ${SLIDE_W * K} ${SLIDE_H * K}`} className="block h-auto w-full" role="img" aria-label={label ?? slide.title}>
      <rect width="100%" height="100%" fill={`#${layout.background}`} />
      {layout.elements.map((el, i) => {
        const box = { x: el.x * K, y: el.y * K, width: el.w * K, height: el.h * K };
        if (el.kind === "rect") {
          return <rect key={i} {...box} rx={(el.radius ?? 0) * K} fill={`#${el.fill}`} opacity={1 - (el.transparency ?? 0) / 100} />;
        }
        if (el.kind === "ellipse") {
          return (
            <ellipse key={i} cx={box.x + box.width / 2} cy={box.y + box.height / 2} rx={box.width / 2} ry={box.height / 2} fill={`#${el.fill}`} opacity={1 - (el.transparency ?? 0) / 100} />
          );
        }
        if (el.kind === "picture") {
          return <image key={i} {...box} href={assetUrl(el.asset)} preserveAspectRatio="none" />;
        }
        if (el.kind === "image") {
          return imageUrl ? (
            <image key={i} {...box} href={imageUrl} preserveAspectRatio="xMidYMid slice" />
          ) : (
            <g key={i}>
              <rect {...box} fill={`#${theme.accent}`} opacity={0.85} />
              <circle cx={box.x + box.width * 0.7} cy={box.y + box.height * 0.32} r={box.height * 0.14} fill={`#${theme.accent2}`} />
              <path d={`M${box.x} ${box.y + box.height}l${box.width * 0.36} ${-box.height * 0.46}l${box.width * 0.22} ${box.height * 0.24}l${box.width * 0.16} ${-box.height * 0.14}l${box.width * 0.26} ${box.height * 0.36}z`} fill={`#${theme.onAccent}`} opacity={0.35} />
            </g>
          );
        }
        const justify = el.valign === "middle" ? "center" : el.valign === "bottom" ? "flex-end" : "flex-start";
        return (
          <foreignObject key={i} {...box}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: justify,
                height: "100%",
                overflow: "hidden",
                padding: "0 4px",
                color: `#${el.color}`,
                fontFamily: `${el.font}, sans-serif`,
                fontSize: `${el.size}px`,
                lineHeight: 1.22,
                fontWeight: el.bold ? 700 : 400,
                textAlign: el.align ?? "left",
              }}
            >
              {el.lines.map((line, n) => (
                <div key={n} style={{ display: el.bullet ? "flex" : "block", gap: "0.5em", marginTop: n ? "0.4em" : 0 }}>
                  {el.bullet && <span style={{ color: `#${theme.accent}` }}>•</span>}
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </foreignObject>
        );
      })}
    </svg>
  );
}
