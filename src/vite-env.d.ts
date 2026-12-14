/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

interface Window {
  utools: UToolsApi;
  /** 仅在 Electron 桌面应用形态下由 preload 注入 */
  desktop?: import('./infrastructure/desktop/DesktopApi').DesktopApi;
  services: {
    runtime?: {
      platform: string;
      osRelease: string;
    };
    saveTextWithDialog(options: { content: string; filename: string }): 'success' | 'canceled' | 'failed';
    saveImageWithDialog(options: { data: Uint8Array; filename: string }): 'success' | 'canceled' | 'failed';
    detachedNote: {
      notifyParentChanged(noteId: string): void;
      requestAlwaysOnTop(noteId: string, alwaysOnTop: boolean): void;
      requestToggleMaximize(
        noteId: string,
        currentBounds?: { x: number; y: number; width: number; height: number }
      ): void;
      onChildChanged(callback: (noteId: string) => void): () => void;
      onAlwaysOnTopRequested(
        callback: (payload: { noteId: string; alwaysOnTop: boolean }) => void
      ): () => void;
      onToggleMaximizeRequested(
        callback: (payload: {
          noteId: string;
          currentBounds?: { x: number; y: number; width: number; height: number };
        }) => void
      ): () => void;
      onRefreshRequested(callback: () => void): () => void;
      onMaximizeChanged(callback: (isMaximized: boolean) => void): () => void;
      onWindowShown(callback: () => void): () => void;
      notifyReady?(noteId: string): void;
      onReady?(callback: (noteId: string) => void): () => void;
      requestMinimize?(noteId: string): void;
      onMinimizeRequested?(callback: (noteId: string) => void): () => void;
      onDockTransition(callback: (payload: import('./infrastructure/desktop/DesktopApi').DetachedDockTransition) => void): () => void;
      finishDockTransition(noteId: string, id: number): void;
      onDockTransitionFinished(
        callback: (payload: import('./infrastructure/windows/detachedNoteDockingProtocol').DetachedDockTransitionFinished) => void
      ): () => void;
      scheduleDockCallback?(callback: () => void, delay: number, repeat: boolean): () => void;
    };
  };
}

declare const __APP_VERSION__: string

