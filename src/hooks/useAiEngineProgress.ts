import {useCallback, useEffect, useRef, useState} from 'react';
import {
  AiEngineWebSocketClient,
  type AiEngineProgressEvent,
  type AiEngineStage,
  type WsConnectionState,
  type WsJobRequest,
} from '../services/aiEngineWs';

export interface UseAiEngineProgressState {
  stage: AiEngineStage;
  progress: number;
  message: string;
  audioUrl: string | null;
  transcription: string | null;
  intent: string | null;
  voiceId: string | null;
  connectionState: WsConnectionState;
  isActive: boolean;
}

const INITIAL_STATE: UseAiEngineProgressState = {
  stage: 'idle',
  progress: 0,
  message: '',
  audioUrl: null,
  transcription: null,
  intent: null,
  voiceId: null,
  connectionState: 'disconnected',
  isActive: false,
};

export function useAiEngineProgress() {
  const [state, setState] = useState<UseAiEngineProgressState>(INITIAL_STATE);
  const clientRef = useRef<AiEngineWebSocketClient | null>(null);

  const ensureClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new AiEngineWebSocketClient({
        onProgress: (event: AiEngineProgressEvent) => {
          setState((prev) => ({
            ...prev,
            stage: event.stage,
            progress: event.progress,
            message: event.message,
            audioUrl: event.audio_url ?? prev.audioUrl,
            transcription: event.transcription ?? prev.transcription,
            intent: event.intent ?? prev.intent,
            voiceId: event.voice_id ?? prev.voiceId,
            isActive: event.stage !== 'idle' && event.stage !== 'done' && event.stage !== 'error',
          }));
        },
        onConnectionChange: (connectionState: WsConnectionState) => {
          setState((prev) => ({...prev, connectionState}));
        },
      });
    }
    return clientRef.current;
  }, []);

  const connectAndSubscribe = useCallback(
    (jobId: string, voiceId?: string) => {
      const client = ensureClient();
      setState({
        ...INITIAL_STATE,
        stage: 'connecting',
        progress: 5,
        message: 'Connecting to AI Engine WebSocket...',
        connectionState: 'connecting',
        isActive: true,
        voiceId: voiceId ?? null,
      });
      client.connect({job_id: jobId, voice_id: voiceId});
    },
    [ensureClient],
  );

  const startProcessJob = useCallback(
    (payload: WsJobRequest) => {
      const client = ensureClient();
      setState({
        ...INITIAL_STATE,
        stage: 'connecting',
        progress: 5,
        message: 'Starting AI voice pipeline...',
        connectionState: 'connecting',
        isActive: true,
        voiceId: payload.voice_id ?? null,
      });
      client.connect(payload);
    },
    [ensureClient],
  );

  const disconnect = useCallback(() => {
    clientRef.current?.close();
  }, []);

  const reset = useCallback(() => {
    clientRef.current?.close();
    setState(INITIAL_STATE);
  }, []);

  // Close cleanly on unmount
  useEffect(() => {
    return () => {
      clientRef.current?.close();
      clientRef.current = null;
    };
  }, []);

  return {
    ...state,
    connectAndSubscribe,
    startProcessJob,
    disconnect,
    reset,
  };
}
