import { useId } from 'react';
import s from './mascot.module.css';

export type Mood = 'wave' | 'curious' | 'read' | 'happy' | 'wink';
export function SmritiMascot({
  mood = 'curious',
  portrait = false,
}: {
  mood?: Mood;
  portrait?: boolean;
}) {
  const id = useId();
  const fur = id + '-fur',
    paper = id + '-paper';
  const blink = mood === 'happy';
  return (
    <svg
      className={s.panda}
      data-mood={mood}
      aria-hidden="true"
      viewBox={portrait ? '16 4 150 121' : '0 0 196 174'}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={fur} x1="0" x2="0.25" y1="0" y2="1">
          <stop stopColor="#ffad51" />
          <stop offset=".52" stopColor="#f5793d" />
          <stop offset="1" stopColor="#c9472c" />
        </linearGradient>
        <linearGradient id={paper} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#fffef0" />
          <stop offset="1" stopColor="#ffdfae" />
        </linearGradient>
      </defs>
      {!portrait && (
        <>
          <ellipse cx="94" cy="163" rx="78" ry="7" fill="#432919" opacity=".12" />
          <g className={s.tail}>
            <path d="M116 144c24 3 35-5 39-26 6-33 41-18 35 11-4 23-32 40-76 28Z" fill="#cd4b2b" />
            <path
              d="M154 122q12 0 31 20l-12 11q-11-16-25-19Zm-12 17q12 9 14 21l-15 1q-1-9-11-17Z"
              fill="#ff9a42"
            />
            <path d="M156 115c9-27 39-11 34 12-10-7-23-12-34-12" fill="#ffe3ac" />
          </g>
          <path d="M39 149C39 78 134 66 144 148q-9 18-49 16-48 0-56-15" fill="#532e2a" />
          <path d="M52 103q35 40 81 3l-8 22q-30 23-67 0Z" fill="#a63d29" />
        </>
      )}
      <g className={s.head}>
        {[false, true].map((right) => (
          <g key={String(right)} transform={right ? 'translate(180 0) scale(-1 1)' : undefined}>
            <path d="M33 54Q16 5 33 7q20 0 41 25" fill="#fff4da" stroke="#ad432c" strokeWidth="3" />
            <path d="M39 47q-11-32-2-30t26 18" fill="#693630" />
            <path d="M35 35q4-7 10-4l-1-6 10 10" fill="#ffba75" />
          </g>
        ))}
        <path
          d="M31 57Q42 24 75 22l-5-6q12 0 18 3 7-10 20-9l-5 10 12-3-4 6q30 4 39 34l9-4-3 14 9-1-6 14q4 15-19 29-20 13-50 13-32 0-52-13Q18 97 21 80l-6-14 10 1-4-14Z"
          fill={`url(#${fur})`}
        />
        <path d="M76 31q14-10 29 0-14 0-15 14-3-12-14-14" fill="#ffce77" />
        {[false, true].map((right) => (
          <g key={String(right)} transform={right ? 'translate(180 0) scale(-1 1)' : undefined}>
            <path
              d="M87 113Q44 128 24 87l12 3-7-12q10 6 20-6l12-13q11-8 15 3l8 23Z"
              fill={`url(#${paper})`}
            />
            <path d="M39 90q3-29 23-33 15-1 21 19l-4 14q-17 20-40 0" fill="#773a2b" />
            <path d="M46 57q1-11 15-13t12 7q-4 7-27 6" fill="#fff6d9" />
            {blink || (mood === 'wink' && right) ? (
              <path
                d="M48 79q9-14 21-1"
                fill="none"
                stroke="#301e22"
                strokeWidth="5"
                strokeLinecap="round"
              />
            ) : (
              <g className={s.eyes}>
                <ellipse cx="61" cy="77" rx="13" ry="15.5" fill="#fffaf2" />
                <g className={s.look}>
                  <ellipse cx="63" cy="77.8" rx="10.3" ry="13.2" fill="#2b1b22" />
                  <path d="M56 84q7 4 14 0-8 10-14 0" fill="#a95736" />
                  <circle cx={right ? 67 : 60} cy="72" r="3.5" fill="white" />
                  <circle cx={right ? 60 : 66} cy="79" r="1.55" fill="white" />
                </g>
              </g>
            )}
            <ellipse cx="41" cy="95" rx="8" ry="4.5" fill="#f48769" opacity=".85" />
          </g>
        ))}
        <path d="M64 98q0-14 26-16 26 2 26 16-2 18-26 19-24-1-26-19" fill="#fff9e9" />
        <path d="M80 87q0-6 10-6t10 6q-3 7-10 7t-10-7" fill="#392128" />
        <ellipse cx="87" cy="84.5" rx="3.6" ry="1.5" fill="#986056" />
        {mood === 'read' ? (
          <path
            d="M81 100q9 8 18 0"
            fill="none"
            stroke="#422224"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        ) : (
          <g className={s.smile}>
            <path d="M77 97q13 5 26 0-1 14-13 14T77 97" fill="#452028" />
            <path d="M82 108q7-8 16 0-7 7-16 0" fill="#ff8f7e" />
          </g>
        )}
      </g>
      {!portrait && (
        <>
          <g transform="translate(0 1)">
            <path d="M41 124q22-6 49 4 30-10 50-4v32q-28 0-50 7-25-8-49-7Z" fill="#e5bc78" />
            <path
              d="M46 117q22-2 44 9 26-11 45-9v31H46Z"
              fill="#fff5d3"
              stroke="#bd7840"
              strokeWidth="2"
            />
            <path
              d="M38 121q31 0 52 9 21-9 52-9v37q-31 0-52 8-20-8-52-8Z"
              fill="#145747"
              stroke="#103e36"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M90 132v31M45 127l38 7m15 0 37-7"
              fill="none"
              stroke="#388776"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path d="M68 124l10 2v20l-6-5-4 3Z" fill="#f57b4a" />
            <path d="M113 132q1 10 10 10-9 2-10 11-2-9-10-11 8 0 10-10" fill="#fed371" />
          </g>
          <ellipse
            cx="140"
            cy="143"
            rx="11"
            ry="14"
            fill="#492627"
            transform="rotate(33 140 143)"
          />
          {mood === 'wave' || mood === 'happy' ? (
            <g className={s.wave}>
              <path d="M51 152Q20 148 12 119c-8-28 22-31 24-10q2 12 15 13Z" fill="#542c2a" />
              <circle cx="24" cy="115" r="6" fill="#ec987c" />
              <path
                d="M15 108v-2m8-1v-3m8 6v-2"
                stroke="#ec987c"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <ellipse
              cx="40"
              cy="143"
              rx="11"
              ry="14"
              fill="#492627"
              transform="rotate(-33 40 143)"
            />
          )}
          <g className={s.spark} fill="#edab36">
            <path d="M175 24q1 13 12 14-11 3-12 14-2-11-12-14 10-1 12-14" />
            <path d="M186 13q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8" />
          </g>
        </>
      )}
    </svg>
  );
}
