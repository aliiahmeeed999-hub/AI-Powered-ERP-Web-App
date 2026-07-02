import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Mic, Type, Upload, type LucideIcon } from "lucide-react";

export type AIMagicInputMode = "text" | "voice" | "document";

export interface AIMagicPageControls {
  inputMode: AIMagicInputMode;
  switchMode: (mode: AIMagicInputMode) => void;
  resetConversation: () => void;
  busy: boolean;
  isRecording: boolean;
  aiDisabled: boolean;
  voiceAvailable: boolean;
}

export const AI_INPUT_MODES: {
  id: AIMagicInputMode;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "text", label: "Texte", icon: Type },
  { id: "voice", label: "Voix", icon: Mic },
  { id: "document", label: "Document", icon: Upload },
];

interface AIMagicPageContextValue {
  controls: AIMagicPageControls | null;
  setControls: (controls: AIMagicPageControls | null) => void;
}

const AIMagicPageContext = createContext<AIMagicPageContextValue | null>(null);

function controlsEqual(a: AIMagicPageControls | null, b: AIMagicPageControls | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.inputMode === b.inputMode &&
    a.busy === b.busy &&
    a.isRecording === b.isRecording &&
    a.aiDisabled === b.aiDisabled &&
    a.voiceAvailable === b.voiceAvailable &&
    a.switchMode === b.switchMode &&
    a.resetConversation === b.resetConversation
  );
}

export function AIMagicPageProvider({ children }: { children: ReactNode }) {
  const [controls, setControlsState] = useState<AIMagicPageControls | null>(null);

  const setControls = useCallback((next: AIMagicPageControls | null) => {
    setControlsState((prev) => (controlsEqual(prev, next) ? prev : next));
  }, []);

  const value = useMemo(() => ({ controls, setControls }), [controls, setControls]);

  return <AIMagicPageContext.Provider value={value}>{children}</AIMagicPageContext.Provider>;
}

export function useAIMagicPageControls() {
  return useContext(AIMagicPageContext)?.controls ?? null;
}

export function useRegisterAIMagicPageControls(controls: AIMagicPageControls | null) {
  const ctx = useContext(AIMagicPageContext);
  useEffect(() => {
    if (!ctx) return;
    ctx.setControls(controls);
    return () => ctx.setControls(null);
  }, [ctx, controls]);
}
