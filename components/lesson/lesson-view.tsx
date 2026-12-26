'use client';
import {
  LESSON_LANGUAGE_LABELS,
  type LessonLanguage,
  type LessonMode,
  type VerifiedLesson,
  type VerifiedQuote,
} from '@/lib/lesson';
import type { Citation } from '@/lib/source';
import { ShowSource } from '../show-source';
import { ReadAloud } from '../voice/read-aloud';
import { toVoiceLang, type TtsHandler } from '../voice/types';
import { LessonDiagram } from './diagram';

const modeLabels: Record<LessonMode, string> = {
  visual: 'Visual',
  simplified: 'Simplified',
  exam: 'Exam prep',
};

const languageLabels: Record<LessonLanguage, string> = LESSON_LANGUAGE_LABELS;

function EvidenceCite({
  citation,
  page,
  revision,
  jump,
}: {
  citation: VerifiedQuote;
  page?: number;
  revision: string;
  jump: (citation: Citation) => void;
}) {
  return (
    <div className="lesson-cite">
      <blockquote dir="auto">{citation.quote}</blockquote>
      <ShowSource
        source={{
          quote: citation.quote,
          start: citation.start,
          end: citation.end,
          page,
          revision,
        }}
        jump={jump}
      />
    </div>
  );
}

export function LessonView({
  lesson,
  page,
  revision,
  mode,
  language,
  jump,
  onSpeak,
}: {
  lesson: VerifiedLesson;
  page?: number;
  revision: string;
  mode: LessonMode;
  language: LessonLanguage;
  jump: (citation: Citation) => void;
  onSpeak?: TtsHandler;
}) {
  const location = page ? `Page ${page}` : 'Notes';

  return (
    <div className="lesson-view">
      <header className="lesson-header">
        <div className="lesson-meta">
          <span>{location}</span>
          <span>{modeLabels[mode]}</span>
          <span>{languageLabels[language]}</span>
        </div>
        <h3 dir="auto">{lesson.title}</h3>
        <p className="lesson-summary" dir="auto">
          {lesson.summary}
        </p>
        {onSpeak && (
          <ReadAloud
            text={`${lesson.title}. ${lesson.summary}`}
            language={toVoiceLang(language)}
            onSpeak={onSpeak}
          />
        )}
      </header>

      <LessonDiagram diagram={lesson.diagram} page={page} revision={revision} jump={jump} />

      {lesson.sections.length > 0 && (
        <section className="lesson-block" aria-label="Explanation sections">
          <h4>Breakdown</h4>
          <div className="lesson-sections">
            {lesson.sections.map((section, index) => (
              <article key={`${section.heading}-${index}`} className="lesson-card">
                <h5 dir="auto">{section.heading}</h5>
                <p dir="auto">{section.explanation}</p>
                {section.citations.map((citation, cIndex) => (
                  <EvidenceCite
                    key={`${citation.blockId}-${cIndex}`}
                    citation={citation}
                    page={page}
                    revision={revision}
                    jump={jump}
                  />
                ))}
              </article>
            ))}
          </div>
        </section>
      )}

      {lesson.terms.length > 0 && (
        <section className="lesson-block" aria-label="Key terms">
          <h4>Key terms</h4>
          <dl className="lesson-terms">
            {lesson.terms.map((item, index) => (
              <div key={`${item.term}-${index}`} className="lesson-card">
                <dt dir="auto">{item.term}</dt>
                <dd>
                  <p dir="auto">{item.definition}</p>
                  <EvidenceCite citation={item.citation} page={page} revision={revision} jump={jump} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {lesson.table && (
        <section className="lesson-block" aria-label={lesson.table.caption}>
          <h4 dir="auto">{lesson.table.caption}</h4>
          <div className="lesson-table-wrap">
            <table className="lesson-table">
              <thead>
                <tr>
                  {lesson.table.headers.map((header, index) => (
                    <th key={index} scope="col" dir="auto">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lesson.table.rows.map((row, rIndex) => (
                  <tr key={rIndex}>
                    {row.map((cell, cIndex) => (
                      <td key={cIndex} dir="auto">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {lesson.equations.length > 0 && (
        <section className="lesson-block" aria-label="Equations">
          <h4>Equations</h4>
          <div className="lesson-equations">
            {lesson.equations.map((eq, index) => (
              <article key={`${eq.label}-${index}`} className="lesson-card">
                <h5 dir="auto">{eq.label}</h5>
                <pre className="lesson-formula" dir="ltr">
                  {eq.expression}
                </pre>
                <p dir="auto">{eq.explanation}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <p className="disclosure">
        Quotes match the source text. Review explanations, tables, and diagrams for accuracy.
      </p>
    </div>
  );
}
