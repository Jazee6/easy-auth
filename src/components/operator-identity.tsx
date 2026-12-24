import { useInstanceConfig } from "@/lib/instance-config";

/** The configured operator, or the given wording when the deployment does not name one. */
export function OperatorName({ fallback }: { fallback: string }) {
  const { operator } = useInstanceConfig();
  return operator.name ?? fallback;
}

export function OperatorContact() {
  const { operator } = useInstanceConfig();
  const { contact } = operator;

  return (
    <>
      <OperatorName fallback="the administrator of the Easy Auth instance you use" />
      {contact && (
        <> ({contact.href ? <a href={contact.href}>{contact.label}</a> : contact.label})</>
      )}
    </>
  );
}
