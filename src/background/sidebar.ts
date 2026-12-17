import { IS_FIREFOX } from "../shared/platform";

interface FirefoxSidebarAction {
  open(): Promise<void>;
  toggle(): Promise<void>;
}

function firefoxSidebar(): FirefoxSidebarAction | undefined {
  return (chrome as typeof chrome & { sidebarAction?: FirefoxSidebarAction }).sidebarAction;
}

export function setupSidePanelBehavior(): void {
  if (!IS_FIREFOX && chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
  if (IS_FIREFOX && firefoxSidebar()) {
    // Register once at background startup. Calling toggle directly retains the user gesture.
    chrome.action.onClicked.addListener(() => {
      void firefoxSidebar()?.toggle().catch(() => {});
    });
  }
}

export async function openSidePanelForWindow(windowId?: number): Promise<boolean> {
  try {
    if (IS_FIREFOX) {
      const sidebar = firefoxSidebar();
      if (!sidebar) return false;
      // Firefox requires this call before any await in a user-action handler.
      await sidebar.open();
      return true;
    }
    if (!chrome.sidePanel?.open) return false;
    const targetWindowId =
      windowId ?? (await chrome.windows.getCurrent()).id ?? chrome.windows.WINDOW_ID_CURRENT;
    await chrome.sidePanel.open({ windowId: targetWindowId });
    return true;
  } catch {
    // Content-script messages may lack a user gesture; callers use the floating sidebar.
    return false;
  }
}
