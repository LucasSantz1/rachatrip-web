"use client";

import { useRachaTrip } from "../provider";
import { AccountSheet } from "./account";
import { ConfirmDeletion } from "./confirm";
import { ExpenseEditor } from "./expense";
import { HistorySheet } from "./history";
import { PaymentEditor } from "./payment";
import { PersonDetail, PersonEditor } from "./person";
import { PixSheet } from "./pix";
import { RemindersSheet } from "./reminders";
import { ShareSheet } from "./share";
import { TripEditor } from "./trip";
import { TripsSheet } from "./trips";

/** Abre o formulário certo para o estado `editor` do provedor. */
export function Editors() {
  const { editor, trip, isAdmin } = useRachaTrip();
  if (!editor) return null;
  const key = JSON.stringify(editor);
  switch (editor.kind) {
    case "trip":
      return <TripEditor key={key} existing={editor.tripId ? trip : undefined} />;
    case "person":
      return (
        <PersonEditor
          key={key}
          person={trip.participants.find((person) => person.id === editor.personId)}
          continueExpense={editor.continueExpense}
        />
      );
    case "person-detail": {
      const person = trip.participants.find((item) => item.id === editor.personId);
      return person ? <PersonDetail key={key} person={person} /> : null;
    }
    case "expense": {
      if (!trip.participants.length) return isAdmin ? <PersonEditor key="person-first" continueExpense /> : null;
      return <ExpenseEditor key={key} expense={trip.expenses.find((expense) => expense.id === editor.expenseId)} />;
    }
    case "payment":
      return (
        <PaymentEditor
          key={key}
          payment={trip.payments?.find((payment) => payment.id === editor.paymentId)}
          fromId={editor.fromId}
          toId={editor.toId}
          cents={editor.cents}
        />
      );
    case "pix":
      return <PixSheet key={key} fromId={editor.fromId} toId={editor.toId} cents={editor.cents} />;
    case "delete-expense":
    case "delete-person":
    case "delete-payment":
      return <ConfirmDeletion key={key} editor={editor} />;
    case "share":
      return <ShareSheet key={key} />;
    case "account":
      return <AccountSheet key={key} />;
    case "history":
      return trip.sync ? <HistorySheet key={key} /> : null;
    case "trips":
      return <TripsSheet key={key} />;
    case "reminders":
      return <RemindersSheet key={key} />;
    default:
      return null;
  }
}
