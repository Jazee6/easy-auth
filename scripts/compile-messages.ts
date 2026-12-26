import { compile } from "@inlang/paraglide-js";

import { paraglideOptions } from "../paraglide.config";

/** Type checks and tests import src/paraglide, which only a compile creates in a fresh checkout. */
await compile(paraglideOptions);
