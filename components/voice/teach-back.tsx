'use client';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Mic, Square } from 'lucide-react';
import type { Citation } from '@/lib/source';
import { Button } from '../ui';
import { ShowSource } from '../show-source';
import {
  MAX_STT_BYTES,
  MAX_STT_SECONDS,
  type TeachBackHandler,
  type TeachBackResult,
  type VoiceLangCode,
} from './types';

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const candidate of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/wav']) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return '';
}

export function TeachBackCard({
  language,
  page,
  revision,
  jump,
  onEvaluate,
}: {
  language: VoiceLangCode;
  page?: number;
  revision: string;
  jump: (citation: Citation) => void;
  onEvaluate?: TeachBackHandler;
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TeachBackResult>();

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function stopTracks() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }

  useEffect(
    () => () => {
      abortRef.current?.abort();
      stopTracks();
    },
    [],
  );

  async function submitAudio(blob: Blob) {
    if (!onEvaluate) return;
    if (blob.size === 0) {
      setError('No audio was captured. Try speaking closer to the microphone.');
      return;
    }
    if (blob.size > MAX_STT_BYTES) {
      setError('Recording is too large. Keep your explanation under 30 seconds.');
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError('');
    try {
      const response = await onEvaluate({ audio: blob, language, signal: controller.signal });
      controller.signal.throwIfAborted();
      setResult(response);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : 'Could not evaluate your explanation.');
      }
    } finally {
      if (abortRef.current === controller) setBusy(false);
    }
  }

  async function startRecording() {
    if (!onEvaluate || recording || busy) return;
    setError('');
    setResult(undefined);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      setSeconds(0);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stopTracks();
        setRecording(false);
        void submitAudio(blob);
      };

      recorder.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (prev + 1 >= MAX_STT_SECONDS) {
            recorder.stop();
            return MAX_STT_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      stopTracks();
      setRecording(false);
      setError('Microphone permission was denied. Allow mic access to use Teach-back.');
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  return (
    <section className="teach-back-card" aria-label="Teach-back voice check">
      <div className="lesson-detail-head">
        <h4>Teach it back</h4>
        <span className="lesson-hint">Up to {MAX_STT_SECONDS}s</span>
      </div>
      <p className="lesson-hint">
        Explain this passage out loud in English, Kannada, or Hindi. Sarvam highlights what you
        nailed and what you missed.
      </p>

      <div className="teach-back-controls">
        {recording ? (
          <Button variant="danger" onClick={stopRecording}>
            <Square size={16} />
            Stop · {seconds}s / {MAX_STT_SECONDS}s
          </Button>
        ) : (
          <Button variant="outline" onClick={startRecording} disabled={!onEvaluate || busy}>
            <Mic size={17} />
            {busy ? 'Evaluating…' : 'Record explanation'}
          </Button>
        )}
        {!onEvaluate && (
          <span className="lesson-hint">Connects once Saaras STT (CHE-8) merges.</span>
        )}
      </div>

      {error && <p role="alert">{error}</p>}

      {result && (
        <div className="teach-back-result">
          <p className="teach-transcript" dir="auto">
            <strong>You said:</strong> “{result.transcript}”
          </p>

          {result.evaluation.understood.length > 0 && (
            <div className="teach-group good">
              <h5>
                <CheckCircle2 size={16} aria-hidden="true" />
                Understood
              </h5>
              <ul>
                {result.evaluation.understood.map((item, i) => (
                  <li key={i} dir="auto">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.evaluation.missed.length > 0 && (
            <div className="teach-group missed">
              <h5>
                <AlertCircle size={16} aria-hidden="true" />
                Missed
              </h5>
              <ul>
                {result.evaluation.missed.map((item, i) => (
                  <li key={i} dir="auto">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.evaluation.misconception && (
            <p className="teach-misconception" dir="auto">
              <strong>Watch out:</strong> {result.evaluation.misconception}
            </p>
          )}

          <p className="teach-encouragement" dir="auto">
            {result.evaluation.encouragement}
          </p>

          <div className="lesson-cite">
            <blockquote dir="auto">{result.evaluation.citation.quote}</blockquote>
            <ShowSource
              source={{
                quote: result.evaluation.citation.quote,
                start: result.evaluation.citation.start,
                end: result.evaluation.citation.end,
                page,
                revision,
              }}
              jump={jump}
            />
          </div>
        </div>
      )}
    </section>
  );
}
