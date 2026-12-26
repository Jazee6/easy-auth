import { Link } from "@tanstack/react-router";

import { RichMessage } from "@/components/rich-message";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages";

interface LegalLinksProps {
  agreement?: boolean;
  className?: string;
}

const linkClassName = "underline underline-offset-4 hover:text-primary";

export function LegalLinks({ agreement = false, className }: LegalLinksProps) {
  return (
    <p className={cn("text-center text-xs text-balance text-muted-foreground", className)}>
      {agreement ? (
        <RichMessage
          parts={m.legal_agreement.parts()}
          tags={{
            terms: (children) => (
              <Link to="/terms" className={linkClassName}>
                {children}
              </Link>
            ),
            privacy: (children) => (
              <Link to="/privacy" className={linkClassName}>
                {children}
              </Link>
            ),
          }}
        />
      ) : (
        <>
          <Link to="/terms" className={linkClassName}>
            {m.legal_terms()}
          </Link>
          {" · "}
          <Link to="/privacy" className={linkClassName}>
            {m.legal_privacy()}
          </Link>
        </>
      )}
    </p>
  );
}
