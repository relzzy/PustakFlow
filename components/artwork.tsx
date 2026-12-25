/** Original pen-and-ink ornaments. All coordinates are local to the drawing. */
function Sprig({ transform }: { transform: string }) {
  return (
    <g transform={transform} strokeWidth="1.35">
      <path d="M0 0Q-4-77-82-126M-12-52Q-35-86-70-86M-4-21Q-25-52-55-50M-24-73Q-31-92-24-112M-9-35Q0-61-3-80" />
      {[
        'translate(-68 -116) rotate(-59) scale(.93)',
        'translate(-49 -99) rotate(-12) scale(.73)',
        'translate(-53 -86) rotate(-80) scale(.95)',
        'translate(-26 -99) rotate(10) scale(.85)',
        'translate(-31 -70) rotate(-71) scale(.73)',
        'translate(-3 -68) rotate(22) scale(.94)',
        'translate(-43 -50) rotate(-95) scale(.94)',
        'translate(-16 -36) rotate(-67) scale(.72)',
        'translate(-6 -43) rotate(36) scale(.68)',
      ].map((t, i) => (
        <g transform={t} key={t}>
          <path
            d="M0 0Q-19-15-3-47C-3-37 18-16 0 0Z"
            fill={i % 3 === 0 ? 'var(--art-green)' : 'var(--sage)'}
          />
          <path
            d="M0 0Q-3-13-2-38M-1-11L5-21M-2-18L-7-28M-2-23L2-30M-1-8L-6-16"
            stroke={i % 3 === 0 ? 'var(--sage)' : undefined}
            strokeWidth=".9"
          />
        </g>
      ))}
    </g>
  );
}

export function BookArt() {
  return (
    <svg
      className="book-art"
      viewBox="0 0 440 290"
      aria-hidden="true"
      fill="none"
      stroke="var(--pen)"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <pattern
          id="hatch"
          width="4"
          height="4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <path d="M0 0v4" strokeWidth=".95" />
        </pattern>
        <pattern id="sunlines" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0h4" stroke="var(--sun)" strokeWidth="2" />
        </pattern>
      </defs>
      <g stroke="var(--sun)">
        <circle cx="226" cy="122" r="74" fill="url(#sunlines)" strokeWidth="1" />
        <circle cx="226" cy="122" r="74" fill="var(--sun)" opacity=".19" />
        {Array.from({ length: 25 }, (_, i) => (
          <path
            key={i}
            d={`M226 38v-${[17, 7, 10, 5][i % 4]}`}
            transform={`rotate(${(i - 12) * 6} 226 122)`}
            strokeWidth="1.2"
          />
        ))}
      </g>
      <g strokeWidth="1.1" stroke="var(--clay)">
        {[
          [134, 65, 7],
          [319, 48, 8],
          [393, 143, 6],
          [45, 163, 5],
          [158, 38, 3],
          [342, 79, 3],
          [61, 69, 3],
        ].map(([x, y, r]) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${r / 8})`}
            d="M0-10Q1-1 7 0Q1 1 0 10Q-1 1-7 0Q-1-1 0-10Z"
            fill="var(--sun)"
          />
        ))}
        <path
          d="M99 50h.5M112 81h1M290 34h1M81 148h1M327 71h1M386 95h1M151 82h1"
          strokeWidth="2.6"
        />
      </g>
      <Sprig transform="translate(143 182) rotate(-5)" />
      <Sprig transform="translate(315 187) scale(-.87 .87) rotate(-7)" />
      <g strokeWidth=".95" opacity=".68">
        <path d="M15 224h397m-350 8h317m-316 6h38m226 1h23M25 230h16m345 0h41m-96-12h71M36 218h36M128 243h149" />
        <path d="M38 224q171-24 361 0l-39 4-141 13-128-11z" fill="url(#hatch)" />
      </g>
      <path
        d="M36 215L85 119l138 14 127-13 56 93-1 7c-49 1-120 2-165 13-10 10-33 9-42 0-37-10-112-12-161-11Z"
        fill="var(--art-green)"
      />
      <path
        d="M37 215q98 1 164 13c9 8 27 8 37 0 55-11 107-12 166-14"
        stroke="var(--sage)"
        strokeWidth="1.2"
      />
      <path
        d="M48 210l3-16 41-79q71 0 128 23 67-26 126-22l44 77 3 16c-72 2-126 5-160 18q-14 7-29 0-58-15-156-17z"
        fill="var(--parchment)"
      />
      <path
        d="M49 210l3-12q97-3 165 23 65-24 173-23l2 11q-102 3-161 19l-24 1q-55-15-158-19"
        fill="url(#hatch)"
        strokeWidth="1"
      />
      <g strokeWidth="1.1">
        <path d="M52 205q108 0 157 19M55 200q99-1 142 17M90 204q32-1 64 4M388 204q-89-1-157 20M387 199q-90-1-132 16M353 206q-30 0-76 8" />
      </g>
      <path
        d="M50 197l39-86c65-7 112 10 130 28q66-34 129-26l43 83q-123-1-172 30-66-29-169-29Z"
        fill="var(--page)"
      />
      <path
        d="M57 192l39-91c48-2 92-3 124 37l-.5 87C189 188 107 196 57 192Z"
        fill="var(--parchment)"
      />
      <path d="M62 187l41-91c47-3 85-4 117 42l-.5 87C187 178 133 196 62 187Z" fill="var(--page)" />
      <path d="M219 225C184 179 138 196 75 179l37-91c44 13 73-10 108 50Z" fill="var(--page)" />
      <path
        d="M219 225c-11-18-20-27-40-34 11 1 26 3 29-7l1-60 11 14z"
        stroke="none"
        fill="url(#hatch)"
        opacity=".48"
      />
      <g strokeWidth="1.13" opacity=".76">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${-i * 2.85} ${i * 7.15}) scale(${1 + i * 0.019} 1)`}
            d={i === 4 || i === 9 ? 'M120 104q24 4 46 4' : 'M120 104c26 5 52-1 73 15'}
          />
        ))}
      </g>
      <path d="M220 137c35-42 74-37 122-35l40 89q-110-3-163 34Z" fill="var(--parchment)" />
      <path d="M220 137c36-48 70-36 116-43l39 92c-53 1-117 2-156 39Z" fill="var(--page)" />
      <path d="M220 137c39-54 67-36 104-47l41 89c-62 11-106 3-146 46Z" fill="var(--parchment)" />
      <g className="leaf">
        <path d="M220 137c29-53 53-37 94-58l36 87c-49 24-105 3-131 59Z" fill="var(--page)" />
        <path
          d="M220 137q10-17 22-27c-17 27-4 56-9 94l-14 21Z"
          fill="url(#hatch)"
          opacity=".44"
          stroke="none"
        />
        <g strokeWidth="1.14" opacity=".76">
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              transform={`translate(${-i * 9.95} ${i * 7.2}) scale(${1 + i * 0.046} 1)`}
              d={i === 3 || i === 9 ? 'M239 123q8-12 36-17' : 'M239 123c14-19 42-15 65-26'}
            />
          ))}
        </g>
      </g>
      <path
        d="M266 183q10-3 21-4c14 32 8 60 42 78l-22-2-9 13c-31-19-16-52-32-85Z"
        fill="var(--ribbon)"
      />
      <path
        d="M271 186c14 29 0 59 28 76m-17-78c11 26 7 52 33 67"
        stroke="var(--parchment)"
        strokeDasharray="2 3"
        strokeWidth="1"
      />
      <path d="M266 183l21-4 3 8-20 7z" fill="url(#hatch)" stroke="none" />
    </svg>
  );
}

export function SmallArt({ rooms }: { rooms: boolean }) {
  return (
    <svg
      viewBox="0 0 160 118"
      width="160"
      aria-hidden="true"
      fill="var(--page)"
      stroke="var(--pen)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 102h132M42 108h73M21 92h12M127 95h12" />
      <path d="M135 23q0 8 6 8-6 0-6 8 0-8-6-8 6 0 6-8ZM25 43v10m-5-5h10" stroke="var(--sun)" />
      {rooms ? (
        <>
          <path d="M38 102V52a42 42 0 0 1 84 0v50Z" fill="var(--sage)" />
          <path d="M47 102V52a33 33 0 0 1 66 0v50Z" />
          <circle cx="91" cy="51" r="12" fill="var(--sun)" stroke="none" />
          <path d="M47 81q36-30 66 4M47 94q39-25 66-26M80 19v80M47 60h66" />
          <path d="M54 96h46v6H54zM61 90h43v6H61z" fill="var(--ribbon)" />
        </>
      ) : (
        <>
          <rect x="38" y="21" width="84" height="81" rx="6" fill="var(--art-green)" />
          <rect x="38" y="16" width="84" height="79" rx="5" />
          <path d="M38 39h83M54 10v15M72 10v15M90 10v15M108 10v15M57 56h44M57 67h36M57 78h25" />
          <path d="M101 39h12v44l-6-5-6 5Z" fill="var(--ribbon)" />
        </>
      )}
    </svg>
  );
}
