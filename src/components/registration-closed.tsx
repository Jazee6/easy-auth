import { Link } from "@tanstack/react-router";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export function RegistrationClosed() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Registration is closed</CardTitle>
        <CardDescription>This instance does not accept new accounts.</CardDescription>
      </CardHeader>
      <CardFooter>
        <Link
          data-slot="button"
          to="/login"
          search={true}
          className={buttonVariants({ className: "w-full" })}
        >
          Log in
        </Link>
      </CardFooter>
    </Card>
  );
}
