import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

// The custom page's measuring guide: the six numbers a custom jacket is cut from, drawn on photos of
// one man (AI pictures; klaev-photos/custom/measure-guide has their story and the saveable picture).
// Each figure is a plain photo under a drawing in the photo's own coordinates, so the lines stay on the
// body at any width. A swipe rail on phones, two across from 768px, four from 1024px.
export const MEASUREMENTS = [
  { name: "Chest", how: "Around the fullest part, under the armpits. Tape level, arms down, one finger loose." },
  { name: "Shoulder", how: "Across the back, from one shoulder bone tip to the other." },
  { name: "Arm length", how: "From the shoulder bone tip down to the wrist bone, arm slightly bent." },
  { name: "Collar", how: "Around the base of the neck, where a shirt collar sits. One finger loose." },
  { name: "Jacket length", how: "From the bump at the base of the neck, down the back to where you want it to end." },
  { name: "Armhole", how: "Around the top of the arm, up through the armpit and over the shoulder joint." },
] as const;

export const MEASURE_GUIDE_PICTURE = "/custom/how-to-measure.webp";

const INK = "var(--foreground)";

function Badge({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={26} fill={INK} stroke="#fff" strokeWidth={3} />
      <text x={x} y={y} fill="#fff" fontSize={26} fontWeight={600} textAnchor="middle" dominantBaseline="central">
        {n}
      </text>
    </g>
  );
}

function Figure({
  label,
  alt,
  photo,
  viewBox,
  children,
}: {
  label: string;
  alt: string;
  photo?: string;
  viewBox: string;
  children: ReactNode;
}) {
  return (
    <figure className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-muted">
      {photo ? (
        // A plain image: the drawing above it is in this file's own pixels, so it must not be re-cropped.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
      ) : null}
      <svg viewBox={viewBox} role="img" aria-label={alt} className="absolute inset-0 size-full">
        {children}
      </svg>
      <figcaption className="absolute top-3 left-3 rounded-full bg-background/85 px-2.5 py-1 text-[0.8125rem] font-medium">
        {label}
      </figcaption>
    </figure>
  );
}

const line = { fill: "none", stroke: INK, strokeWidth: 4.5, strokeLinecap: "round" } as const;
const behind = { ...line, strokeWidth: 3, strokeDasharray: "4 8" } as const;

const FIGURES = [
  <Figure
    key="front"
    label="Front"
    photo="/custom/measure/front.webp"
    viewBox="0 0 525 700"
    alt="A man from the front, marked 1 for the chest just under the armpits, 4 for the collar at the base of the neck and 6 for the armhole around the shoulder"
  >
    <path d="M226 224 Q264 244 302 224" {...line} />
    <path d="M226 224 Q264 214 302 224" {...behind} />
    <path d="M160 300 Q262 322 364 300" {...line} />
    <path d="M160 300 Q262 286 364 300" {...behind} />
    <ellipse cx="385" cy="290" rx="25" ry="50" transform="rotate(-12 385 290)" {...line} />
    <path d="M428 262 L408 268" {...line} strokeWidth={3} />
    <Badge x={262} y={352} n={1} />
    <Badge x={264} y={270} n={4} />
    <Badge x={456} y={256} n={6} />
  </Figure>,
  <Figure
    key="back"
    label="Back"
    photo="/custom/measure/back.webp"
    viewBox="0 0 525 700"
    alt="The same man from the back, marked 2 for the shoulder from one shoulder tip to the other, 3 for the arm length from the shoulder to the wrist and 5 for the jacket length down the back"
  >
    <path d="M146 248 C190 222 230 210 264 208 C298 210 338 222 382 248" {...line} />
    <path d="M146 236 L146 260 M382 236 L382 260" {...line} />
    <path d="M130 236 C104 270 98 320 95 360 C91 440 97 520 106 572" {...line} stroke="#fff" strokeWidth={9} />
    <path d="M130 236 C104 270 98 320 95 360 C91 440 97 520 106 572" {...line} />
    <path d="M92 575 L120 570" {...line} />
    <path d="M264 208 L264 520 M248 520 L280 520" {...line} />
    <Badge x={176} y={196} n={2} />
    <Badge x={58} y={400} n={3} />
    <Badge x={264} y={380} n={5} />
  </Figure>,
  <Figure
    key="armhole"
    label="Armhole, arm raised"
    photo="/custom/measure/armhole.webp"
    viewBox="0 0 900 1200"
    alt="A tape measure looped around the shoulder with the arm raised, from the top of the shoulder down under the armpit; a dashed line shows the tape going round behind"
  >
    <path d="M655 708 C800 560 770 330 462 316" {...behind} strokeWidth={7} strokeDasharray="8 14" />
    <g transform="scale(1.7)">
      <Badge x={470} y={480} n={6} />
    </g>
  </Figure>,
  <Figure
    key="seam"
    label="The sleeve seam"
    viewBox="34 -59 332 443"
    alt="A T-shirt drawing with the armhole marked: the seam where the sleeve is sewn on"
  >
    <path
      d="M160 52 Q200 82 240 52 L300 70 L356 140 L318 168 L292 140 L292 272 L108 272 L108 140 L82 168 L44 140 L100 70 Z"
      fill="#fff"
      stroke="var(--muted-foreground)"
      strokeOpacity={0.55}
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    <path d="M100 70 Q116 108 108 140" fill="none" stroke="var(--muted-foreground)" strokeOpacity={0.55} strokeWidth={2} />
    <path d="M300 70 Q284 108 292 140" {...line} strokeWidth={5} />
    <path d="M330 98 L306 104" {...line} strokeWidth={2.5} />
    <g transform="translate(350 92) scale(0.6) translate(-350 -92)">
      <Badge x={350} y={92} n={6} />
    </g>
  </Figure>,
];

export function MeasureGuide() {
  return (
    <section aria-labelledby="how-to-measure-title" id="how-to-measure" className="flex flex-col gap-6 pt-16 md:gap-10 md:pt-28">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 px-5 text-center">
        <h2 id="how-to-measure-title" className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
          How to measure.
        </h2>
        <p className="text-lg text-balance text-muted-foreground">Use a soft tape. Measure in inches, over a T-shirt.</p>
      </div>

      {/* The rail's next figure peeks in on phones; two across from 768px, four from 1024px. */}
      <ul className="flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 [scrollbar-width:none] md:mx-auto md:grid md:w-full md:max-w-6xl md:grid-cols-2 md:gap-4 lg:grid-cols-4 md:overflow-visible md:px-8 [&::-webkit-scrollbar]:hidden">
        {FIGURES.map((figure) => (
          <li key={figure.key} className="w-[72%] shrink-0 snap-start md:w-auto">
            {figure}
          </li>
        ))}
        <li aria-hidden className="w-2 shrink-0 md:hidden" />
      </ul>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-5 md:px-8">
        <ol className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {MEASUREMENTS.map((measurement, index) => (
            <li key={measurement.name} className="flex gap-3.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background tabular-nums">
                {index + 1}
              </span>
              <div className="flex flex-col gap-1">
                <span className="font-semibold">{measurement.name}</span>
                <span className="text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">{measurement.how}</span>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-4 rounded-2xl bg-muted p-5 md:flex-row md:items-center md:justify-between md:px-7">
          <div className="flex flex-col gap-1 text-[0.9375rem]">
            <p>Ask someone to measure you. Alone, it comes out wrong.</p>
            <p className="text-muted-foreground">Or measure a jacket that fits you well, laid flat.</p>
          </div>
          <a
            href={MEASURE_GUIDE_PICTURE}
            download="klaev-how-to-measure.webp"
            className="group inline-flex h-11 shrink-0 items-center gap-0.5 self-start text-[0.9375rem] font-medium hover:underline md:self-auto"
          >
            Save the guide
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}
