import { RichMessage } from "@/components/rich-message";
import { useInstanceConfig } from "@/lib/instance-config";
import { m } from "@/paraglide/messages";

/** The configured operator, or the given wording when the deployment does not name one. */
export function OperatorName({ fallback }: { fallback: string }) {
  const { operator } = useInstanceConfig();
  return operator.name ?? fallback;
}

export function OperatorContact() {
  const { operator } = useInstanceConfig();
  const { contact } = operator;
  const name = operator.name ?? m.operator_fallback();
  if (!contact) return name;

  return (
    <RichMessage
      parts={m.operator_contact.parts({ name })}
      tags={{
        contact: () => (contact.href ? <a href={contact.href}>{contact.label}</a> : contact.label),
      }}
    />
  );
}
