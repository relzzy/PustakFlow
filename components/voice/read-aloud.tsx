'use client';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { Button } from '../ui';
import { clampTtsText, type TtsHandler, type VoiceLangCode } from './types';

type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused';

export function ReadAloud({
  text,
  language,
  onSpeak,
}: {
  text: string;
  language: VoiceLangCode;
  onSpeak?: TtsHandler;
}) {
  const [state, setState] = useState<PlaybackState>('idle');
  const [error, setError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  function cleanupAudio() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }

  useEffect(() => cleanupAudio, []);

  async function handlePlay() {
    if (!onSpeak) return;
    if (state === 'paused' && audioRef.current) {
      await audioRef.current.play();
      setState('playing');
      return;
    }
    if (state === 'playing' && audioRef.current) {
      audioRef.current.pause();
      setState('paused');
      return;
    }

    const clipped = clampTtsText(text);
    if (!clipped) return;

    cleanupAudio();
    const controller = new AbortController();
    abortRef.current = controller;
    setState('loading');
    setError('');

    try {
      const { audioBase64, mimeType } = await onSpeak({
        text: clipped,
        language,
        signal: controller.signal,
      });
      controller.signal.throwIfAborted();

      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      urlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        cleanupAudio();
        setState('idle');
      };
      audio.onerror = () => {
        cleanupAudio();
        setState('idle');
        setError('Could not play this audio clip.');
      };
      await audio.play();
      setState('playing');
    } catch (e) {
      if (!controller.signal.aborted) {
        cleanupAudio();
        setState('idle');
        setError(e instanceof Error ? e.message : 'Unable to generate spoken audio.');
      }
    }
  }

  function handleStop() {
    cleanupAudio();
    setState('idle');
    setError('');
  }

  return (
    <div className="voice-bar" aria-label="Read aloud controls">
      <Button
        variant="quiet"
        onClick={handlePlay}
        disabled={!onSpeak || !text.trim() || state === 'loading'}
      >
        {state === 'playing' ? (
          <>
            <Pause size={17} />
            Pause
          </>
        ) : state === 'paused' ? (
          <>
            <Play size={17} />
            Resume
          </>
        ) : state === 'loading' ? (
          <>
            <Volume2 size={17} />
            Preparing audio…
          </>
        ) : (
          <>
            <Volume2 size={17} />
            Listen aloud
          </>
        )}
      </Button>

      {(state === 'playing' || state === 'paused' || state === 'loading') && (
        <Button variant="quiet" onClick={handleStop} aria-label="Stop audio">
          <Square size={15} />
          Stop
        </Button>
      )}

      {!onSpeak && (
        <span className="lesson-hint">Voice playback is temporarily unavailable.</span>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
