export interface App {
  colorScheme?: "light" | "dark";
  onEvent?: (event: string, callback: () => void) => void;
  offEvent?: (event: string, callback: () => void) => void;
  platform: string;
  initData: string;
  ready(): void;
  expand(): void;
  sendData(raw: string): void;
}
declare global {
  interface Window {
    Telegram?: { WebApp: App };
  }
}
export function keyboard(app: App | undefined, location: Location | URL) {
  const query = new URLSearchParams(location.search);
  if (
    app &&
    app.platform &&
    app.platform !== "unknown" &&
    !app.initData &&
    query.get("launch") === "keyboard" &&
    typeof app.sendData === "function"
  )
    return app;
}
