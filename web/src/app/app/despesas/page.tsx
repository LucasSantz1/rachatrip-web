import type { Metadata } from "next";
import { ExpensesView } from "@/components/rachatrip/views/expenses";

export const metadata: Metadata = { title: "Despesas · RachaTrip" };

export default function ExpensesPage() {
  return <ExpensesView />;
}
