import { NextRequest, NextResponse } from "next/server";
import { requireTripAccess } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/api-errors";
import { getHydratedTrip } from "@/lib/trips/trip-service";
import { formatMinorCurrency, toMajorUnits } from "@/lib/utils";

function csvEscape(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await context.params;
    await requireTripAccess(tripId);

    const trip = await getHydratedTrip(tripId);
    if (!trip) {
      throw new ApiError(404, "Trip not found.");
    }

    const cur = trip.baseCurrency;
    const lines: string[] = [];

    lines.push(`TripSplit Report,${csvEscape(trip.name)}`);
    lines.push(`Route,${csvEscape(trip.stops.map((s) => s.locationName).join(" -> "))}`);
    lines.push(`Currency,${cur}`);
    lines.push(
      `Total Cost,${csvEscape(formatMinorCurrency(trip.financials.totalTripCostMinor, cur))}`
    );
    lines.push("");

    lines.push("MEMBER BALANCES");
    lines.push("Member,Role,Status,Total Paid,Actual Consumed,Net Balance");
    for (const b of trip.financials.memberBalances) {
      lines.push(
        [
          csvEscape(b.name),
          b.role,
          b.status,
          toMajorUnits(b.totalPaidMinor, cur),
          toMajorUnits(b.totalConsumedMinor, cur),
          toMajorUnits(b.netBalanceMinor, cur),
        ].join(",")
      );
    }
    lines.push("");

    lines.push("SIMPLIFIED SETTLEMENT PLAN");
    lines.push("From,To,Amount,Status");
    for (const s of trip.settlements) {
      lines.push(
        [
          csvEscape(s.fromMember.user.name),
          csvEscape(s.toMember.user.name),
          toMajorUnits(s.amountMinor, cur),
          s.status,
        ].join(",")
      );
    }
    lines.push("");

    lines.push("EXPENSE LEDGER");
    lines.push("Date,Title,Category,Paid By,Amount,Split Type,Fixed/Prepaid,Participants");
    for (const e of trip.expenses) {
      const partText = e.participants
        .map(
          (p) =>
            `${p.member.user.name}: ${toMajorUnits(p.shareMinor, cur)}${p.explicitInclude ? " (Override)" : ""}`
        )
        .join(" | ");
      lines.push(
        [
          new Date(e.expenseDate).toISOString(),
          csvEscape(e.title),
          e.category,
          csvEscape(e.paidBy.user.name),
          toMajorUnits(e.amountMinor, cur),
          e.splitType,
          e.isFixedPrepaid ? "Yes" : "No",
          csvEscape(partText),
        ].join(",")
      );
    }

    const csv = lines.join("\n");
    const safeName = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}-tripsplit-report.csv"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
