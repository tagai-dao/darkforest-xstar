import type { LocationId } from "@df/types";
import { Subject } from "rxjs";
import type { Scope } from "./session";

export const confirmedExchange = new Subject<
  Scope & {
    hash: string;
    planet: LocationId;
    material: number;
    amount: bigint;
    points: bigint;
  }
>();
