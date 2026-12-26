import * as React from "react";

import { useInstanceConfig } from "@/lib/instance-config";
import { htmlLang } from "@/lib/interface-language";
import { cn } from "@/lib/utils";
import { getLocale } from "@/paraglide/runtime";

const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";

interface TurnstileApi {
  render: (
    container: HTMLElement | string,
    options: {
      sitekey: string;
      action?: string;
      theme?: "light" | "dark" | "auto";
      language?: string;
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: (errorCode?: string) => boolean | void;
      "timeout-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | undefined;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) {
    return Promise.resolve();
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<void>((resolve, reject) => {
    let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;

    const handleLoad = () => {
      if (window.turnstile) {
        resolve();
      } else {
        scriptPromise = undefined;
        document.getElementById(TURNSTILE_SCRIPT_ID)?.remove();
        reject(new Error("Cloudflare Turnstile did not initialize"));
      }
    };
    const handleError = () => {
      // Drop the failed element so the next attempt requests the script again.
      scriptPromise = undefined;
      document.getElementById(TURNSTILE_SCRIPT_ID)?.remove();
      reject(new Error("Cloudflare Turnstile script failed to load"));
    };

    if (!script) {
      script = document.createElement("script");
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.addEventListener("load", handleLoad, { once: true });
      script.addEventListener("error", handleError, { once: true });
      document.head.appendChild(script);
      return;
    }

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
  });

  return scriptPromise;
}

export interface TurnstileRef {
  reset: () => void;
}

export interface TurnstileProps {
  onSuccess: (token: string) => void;
  onExpire?: () => void;
  onError?: (error?: unknown) => void;
  action?: string;
  className?: string;
}

export const Turnstile = React.forwardRef<TurnstileRef, TurnstileProps>(function Turnstile(
  { onSuccess, onExpire, onError, action, className },
  ref,
) {
  const { turnstileSiteKey: siteKey } = useInstanceConfig();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const widgetIdRef = React.useRef<string | null>(null);
  const callbacksRef = React.useRef({ onSuccess, onExpire, onError });
  callbacksRef.current = { onSuccess, onExpire, onError };

  const resetWidget = React.useCallback(() => {
    if (window.turnstile && widgetIdRef.current) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, []);

  React.useImperativeHandle(ref, () => ({ reset: resetWidget }), [resetWidget]);

  React.useEffect(() => {
    let active = true;

    if (!siteKey) {
      callbacksRef.current.onError?.(new Error("TURNSTILE_SITE_KEY is not configured"));
      return;
    }

    void loadTurnstileScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) {
          return;
        }

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          language: htmlLang[getLocale()].toLowerCase(),
          size: "flexible",
          callback: (token) => callbacksRef.current.onSuccess(token),
          // Turnstile refreshes and retries by itself. Resetting here as well would
          // restart a failing widget immediately, over and over.
          "expired-callback": () => callbacksRef.current.onExpire?.(),
          "error-callback": (errorCode) => {
            callbacksRef.current.onError?.(errorCode);
            return true;
          },
          "timeout-callback": () => callbacksRef.current.onExpire?.(),
        });
      })
      .catch((error) => {
        if (active) {
          callbacksRef.current.onError?.(error);
        }
      });

    return () => {
      active = false;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [action, resetWidget, siteKey]);

  return (
    <div className={cn("w-full", className)}>
      <div data-slot="turnstile-container" ref={containerRef} className="w-full min-h-[65px]" />
    </div>
  );
});
