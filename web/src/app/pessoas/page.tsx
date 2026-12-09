import type { Metadata } from "next";
import { PeopleView } from "@/components/rachatrip/views/people";

export const metadata: Metadata = { title: "Participantes · RachaTrip" };

export default function PeoplePage() {
  return <PeopleView />;
}
