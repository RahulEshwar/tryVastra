/** How every look is finished: background colour and the adjustment sliders. */
export interface LookSettings {
  bg_hex: string;
  brightness: number;
  folds: number;
  shadow: number;
  pattern: number;
}

/** "ai": Gemini drapes the poses. "local": the free built-in drape. */
export type Engine = "ai" | "local";

export interface RenderResult {
  template_id: string;
  url: string;
  file: string;
}
