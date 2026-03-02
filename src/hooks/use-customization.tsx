import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type AppPalette = "default" | "forest" | "sunset";
export type SidebarPosition = "left" | "right";
export type ChatDensity = "compact" | "comfortable";
export type ChatWallpaper = "pattern" | "plain" | "gradient";
export type BubbleStyle = "rounded" | "soft" | "square";

type CustomizationState = {
  palette: AppPalette;
  sidebarPosition: SidebarPosition;
  chatDensity: ChatDensity;
  chatWallpaper: ChatWallpaper;
  bubbleStyle: BubbleStyle;
};

type CustomizationContextType = CustomizationState & {
  setPalette: (palette: AppPalette) => void;
  setSidebarPosition: (position: SidebarPosition) => void;
  setChatDensity: (density: ChatDensity) => void;
  setChatWallpaper: (wallpaper: ChatWallpaper) => void;
  setBubbleStyle: (style: BubbleStyle) => void;
  resetCustomization: () => void;
};

const STORAGE_KEY = "dozi-customization";

const DEFAULTS: CustomizationState = {
  palette: "default",
  sidebarPosition: "left",
  chatDensity: "comfortable",
  chatWallpaper: "pattern",
  bubbleStyle: "rounded",
};

const CustomizationContext = createContext<CustomizationContextType>({
  ...DEFAULTS,
  setPalette: () => {},
  setSidebarPosition: () => {},
  setChatDensity: () => {},
  setChatWallpaper: () => {},
  setBubbleStyle: () => {},
  resetCustomization: () => {},
});

function readStoredCustomization(): CustomizationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    return {
      palette: parsed?.palette === "forest" || parsed?.palette === "sunset" ? parsed.palette : "default",
      sidebarPosition: parsed?.sidebarPosition === "right" ? "right" : "left",
      chatDensity: parsed?.chatDensity === "compact" ? "compact" : "comfortable",
      chatWallpaper: parsed?.chatWallpaper === "plain" || parsed?.chatWallpaper === "gradient" ? parsed.chatWallpaper : "pattern",
      bubbleStyle: parsed?.bubbleStyle === "soft" || parsed?.bubbleStyle === "square" ? parsed.bubbleStyle : "rounded",
    };
  } catch {
    return DEFAULTS;
  }
}

export function CustomizationProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CustomizationState>(readStoredCustomization);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.appPalette = state.palette;
    root.dataset.sidebarPosition = state.sidebarPosition;
    root.dataset.chatDensity = state.chatDensity;
    root.dataset.chatWallpaper = state.chatWallpaper;
    root.dataset.bubbleStyle = state.bubbleStyle;
  }, [state]);

  const value = useMemo<CustomizationContextType>(() => ({
    ...state,
    setPalette: (palette) => setState((prev) => ({ ...prev, palette })),
    setSidebarPosition: (sidebarPosition) => setState((prev) => ({ ...prev, sidebarPosition })),
    setChatDensity: (chatDensity) => setState((prev) => ({ ...prev, chatDensity })),
    setChatWallpaper: (chatWallpaper) => setState((prev) => ({ ...prev, chatWallpaper })),
    setBubbleStyle: (bubbleStyle) => setState((prev) => ({ ...prev, bubbleStyle })),
    resetCustomization: () => setState(DEFAULTS),
  }), [state]);

  return (
    <CustomizationContext.Provider value={value}>
      {children}
    </CustomizationContext.Provider>
  );
}

export const useCustomization = () => useContext(CustomizationContext);

